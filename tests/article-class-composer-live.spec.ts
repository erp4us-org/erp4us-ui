import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

test('real API: a scoped steward publishes two motor class revisions and the historical Article keeps revision 1', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the pinned Master Data Article lane and disposable synthetic grants.',
  );
  test.setTimeout(60_000);
  const fixture = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
from uuid import uuid4

sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, OTHER_TENANT, token
from smoke import request

suffix = uuid4().hex[:12]
owner = token(subject="synthetic-classification-steward")
status, _, _ = request("/v1/units:register", b'{"code":"KW"}', method="POST", bearer=owner)
assert status in (201, 409), status
definitions = {}
for key, label, constraint in (
    ("pole", "Motor pole pairs", {"type": "integer", "range": {"min": 1, "max": 12}}),
    ("power", "Rated power", {"type": "decimal", "unit": "KW", "range": {"min": "0", "max": "7.5"}}),
    ("replacement", "Peak power", {"type": "decimal", "unit": "KW", "range": {"min": "0", "max": "15"}}),
):
    attribute_id = str(uuid4())
    term = f"{label} {suffix}"
    status, _, _ = request(f"/v1/classification/attributes/{attribute_id}",
        json.dumps({"name": term, "constraint": constraint}).encode(),
        method="PUT", bearer=owner, extra_headers={"X-Erp4us-Classification-Constraints": "numeric-range"})
    assert status == 201, status
    definitions[key] = {"id": attribute_id, "term": term}
status, _, article = request("/v1/articles:register",
    json.dumps({"sku": f"UI-MOTOR-{suffix.upper()}", "name": "Motor history proof"}).encode(),
    method="POST", bearer=token())
assert status == 201, status
print(json.dumps({
    "tenant": TENANT, "organization": ORGANIZATION,
    "otherOrganization": OTHER_ORGANIZATION, "otherTenant": OTHER_TENANT,
    "definer": token(subject="synthetic-ui-attribute-definer"),
    "assigner": token(subject="synthetic-ui-classification-steward"),
    "reader": token(subject="synthetic-classification-reader"),
    "definitions": definitions, "articleId": article["id"], "suffix": suffix,
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    tenant: string;
    organization: string;
    otherOrganization: string;
    otherTenant: string;
    definer: string;
    assigner: string;
    reader: string;
    definitions: Record<
      'pole' | 'power' | 'replacement',
      { id: string; term: string }
    >;
    articleId: string;
    suffix: string;
  };
  const { tenant, organization, definitions, suffix } = fixture;
  const classes = '/products/classifications';
  const scope = `tenant=${tenant}&organization=${organization}`;
  const headers = (bearer: string, company = tenant, org = organization) => ({
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': company,
    'X-Erp4us-Organization': org,
  });
  const signIn = async (target: string, bearer: string) => {
    await page.goto(target);
    await openWorkspaceAccess(page);
    await page.getByLabel('Demo token').fill(bearer);
    const [session] = await Promise.all([
      page.waitForResponse('**/v1/session'),
      page.getByRole('button', { name: 'Use for this session' }).press('Enter'),
    ]);
    expect(session.status(), 'Master Data session status').toBe(200);
    await expect(page.getByLabel('Company and organization')).toBeVisible();
    await page
      .getByRole('link', { name: 'Return to the requested view' })
      .click();
    await expect(page).toHaveURL(target);
  };
  const addDefinition = async ({ id, term }: { id: string; term: string }) => {
    const input = page.getByLabel('Exact term');
    const add = page.getByRole('button', {
      name: `Add definition: ${term} (${id})`,
      exact: true,
    });
    await expect(input).toBeEditable();
    await input.fill(term);
    await expect(input).toHaveValue(term);
    const [lookup] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === 'GET' &&
          new URL(response.url()).pathname ===
            '/v1/classification/attributes/resolve',
        { timeout: 10_000 },
      ),
      (async () => {
        await input.press('Enter');
        await expect(add, `Definition result for ${term}`).toBeVisible({
          timeout: 8_000,
        });
      })(),
    ]);
    expect(lookup.status(), 'Master Data definition lookup status').toBe(200);
    const query = new URL(lookup.url()).searchParams;
    expect(query.get('locale')).toBe('en');
    expect(query.get('term')).toBe(term);
    const requestHeaders = lookup.request().headers();
    expect(requestHeaders['x-erp4us-tenant']).toBe(tenant);
    expect(requestHeaders['x-erp4us-organization']).toBe(organization);
    expect(requestHeaders['x-erp4us-classification-constraints']).toBe(
      'numeric-range',
    );
    expect(await lookup.json()).toEqual({
      outcome: 'unique',
      matches: [{ id, revision: 1, label: term }],
    });
    await add.press('Enter');
    await expect(
      page.getByRole('checkbox', { name: `Required: ${term}` }),
    ).toBeVisible();
  };
  const writes: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'PUT' &&
      request.url().includes('/v1/classification/classes/')
    )
      writes.push(new URL(request.url()).pathname);
  });
  const apply = async (status: number) => {
    const response = page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        response.url().includes('/v1/classification/classes/'),
    );
    await page
      .getByRole('button', { name: 'Publish class revision' })
      .press('Enter');
    const result = await response;
    expect(result.status()).toBe(status);
    return new URL(result.url()).pathname;
  };

  await signIn(classes, fixture.definer);
  const compose = page.getByRole('link', { name: 'Compose an Article class' });
  await expect(compose).toHaveAttribute('href', `${classes}/new?${scope}`);
  await compose.press('Enter');
  await expect(page).toHaveURL(`${classes}/new?${scope}`);
  await expect(
    page.getByRole('heading', {
      name: 'Compose an Article class',
      exact: true,
    }),
  ).toBeVisible();
  await addDefinition(definitions.pole);
  await page
    .getByRole('checkbox', { name: `Required: ${definitions.pole.term}` })
    .press('Space');
  await addDefinition(definitions.power);
  const canonical = `Motor ${suffix}`;
  await page.getByLabel('Canonical name').fill(canonical);
  await page
    .getByRole('group', { name: 'German (DE)' })
    .getByLabel('Label (optional)')
    .fill(`Elektromotor ${suffix}`);
  const review = page.getByRole('button', { name: 'Review class revision' });
  await review.press('Enter');
  expect(writes).toEqual([]);
  const firstPath = await apply(201);
  const classId = firstPath.split('/').at(-3);
  expect(classId).toBeTruthy();
  const originalBookmark = `${classes}/${classId}/revisions/1?${scope}`;
  const exact = page.getByRole('link', { name: 'Open exact class revision' });
  await expect(exact).toHaveAttribute('href', originalBookmark);
  await exact.press('Enter');
  await expect(
    page.getByRole('heading', {
      name: new RegExp(`${canonical} · Revision 1`),
    }),
  ).toBeVisible();

  const assignmentPath = `/v1/articles/${fixture.articleId}/classification`;
  const assignment = {
    class_id: classId,
    class_revision: 1,
    values: [
      {
        attribute_id: definitions.pole.id,
        nominal: { type: 'integer', value: 4 },
      },
      {
        attribute_id: definitions.power.id,
        nominal: { type: 'decimal', value: '7.5', unit: 'KW' },
      },
    ],
  };
  const saved = await page.request.put(`${assignmentPath}/revisions/1`, {
    headers: headers(fixture.assigner),
    data: assignment,
  });
  expect(saved.status()).toBe(201);

  const successorBookmark = `${classes}/${classId}/revisions/1/new?${scope}`;
  const successor = page.getByRole('link', {
    name: 'Compose the next class revision',
  });
  await expect(successor).toHaveAttribute('href', successorBookmark);
  await successor.press('Enter');
  await expect(page.getByLabel('Canonical name')).toHaveValue(canonical);
  await page
    .getByRole('button', { name: `Remove slot: ${definitions.power.term}` })
    .press('Enter');
  await addDefinition(definitions.replacement);
  await review.press('Enter');
  expect(writes).toEqual([firstPath]);
  const secondPath = await apply(201);
  expect(secondPath).toBe(firstPath.replace(/\/1$/, '/2'));
  await expect(exact).toHaveAttribute(
    'href',
    `${classes}/${classId}/revisions/2?${scope}`,
  );
  await exact.press('Enter');
  await expect(
    page.getByText(definitions.replacement.term, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(definitions.power.term, { exact: true }),
  ).toHaveCount(0);

  // An older bookmark still proposes exactly its successor; a concurrent or
  // already published revision must be read back rather than overwritten.
  await signIn(successorBookmark, fixture.definer);
  await expect(page.getByLabel('Canonical name')).toHaveValue(canonical);
  expect(writes).toEqual([firstPath, secondPath]);
  await review.press('Enter');
  expect(await apply(409)).toBe(secondPath);
  await expect(
    page.getByText(/exact revision contains different details/),
  ).toBeVisible();
  expect(writes).toEqual([firstPath, secondPath, secondPath]);

  const oldAssignment = await page.request.get(assignmentPath, {
    headers: headers(fixture.assigner),
  });
  expect(oldAssignment.status()).toBe(200);
  expect(await oldAssignment.json()).toEqual(assignment);
  const nextPath = secondPath.replace(/\/2$/, '/3');
  const nextBody = {
    name: canonical,
    attributes: [{ attribute_id: definitions.pole.id, required: true }],
  };
  for (const deniedHeaders of [
    headers(fixture.reader),
    headers(fixture.definer, tenant, fixture.otherOrganization),
    headers(fixture.definer, fixture.otherTenant),
  ]) {
    expect(
      (
        await page.request.put(nextPath, {
          headers: deniedHeaders,
          data: nextBody,
        })
      ).status(),
    ).toBe(403);
  }
  const duplicate = await page.request.put(nextPath, {
    headers: headers(fixture.definer),
    data: {
      ...nextBody,
      attributes: [...nextBody.attributes, ...nextBody.attributes],
    },
  });
  expect(duplicate.status()).toBe(422);
  expect(
    (
      await page.request.get(nextPath, { headers: headers(fixture.definer) })
    ).status(),
  ).toBe(404);

  await signIn(originalBookmark, fixture.reader);
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByRole('heading', {
      name: new RegExp(`Elektromotor ${suffix} · Revision 1`),
    }),
  ).toBeVisible();
  await expect(
    page.getByText(definitions.power.term, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Nächste Klassenrevision zusammenstellen' }),
  ).toHaveCount(0);
});
