import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { openArticleTab } from './support/workspace-search';

const optIn = { 'X-Erp4us-Classification-Multi-Select': 'true' };
const classes = '/products/classifications';
const owner = '/v1/classification';

async function signIn(page: Page, target: string, bearer: string) {
  await page.goto(target);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(target);
}

test('real API: publish and assign multi-select IDs, search exact membership and reopen immutable history', async ({
  page,
  context,
}) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the isolated pinned Article lane.',
  );
  test.setTimeout(90_000);
  const {
    tenant,
    organization,
    otherOrganization,
    definer,
    assigner,
    reader,
    articles,
  } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
from uuid import uuid4

sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
from smoke import request

articles = {}
for kind in ["target", "empty", "unknown", "otherSlot"]:
    body = {"sku": f"UI-FINISH-{uuid4().hex[:12].upper()}", "name": f"Board treatment proof: {kind}"}
    status, _, article = request("/v1/articles:register", json.dumps(body).encode(), method="POST", bearer=token())
    assert status == 201, status
    articles[kind] = article
print(json.dumps({
    "tenant": TENANT, "organization": ORGANIZATION, "otherOrganization": OTHER_ORGANIZATION,
    "definer": token(subject="synthetic-ui-attribute-definer"),
    "assigner": token(subject="synthetic-ui-classification-steward"),
    "reader": token(subject="synthetic-classification-reader"),
    "articles": articles,
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    tenant: string;
    organization: string;
    otherOrganization: string;
    definer: string;
    assigner: string;
    reader: string;
    articles: Record<
      'target' | 'empty' | 'unknown' | 'otherSlot',
      { id: string; sku: string }
    >;
  };
  const scope = `tenant=${tenant}&organization=${organization}`;
  const headers = (bearer: string, org = organization) => ({
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': org,
  });
  const suffix = randomUUID().slice(0, 12);
  const name = `Surface treatments ${suffix}`;
  const german = `Oberflächenbehandlung ${suffix}`;
  const sampleName = `Sample treatments ${suffix}`;
  const className = `Treated boards ${suffix}`;
  const constraint = {
    type: 'multi_select',
    allowed_ids: ['oiled', 'sanded', 'sealed'],
    max_selections: 2,
  };
  const attributes = `${owner}/attributes`;
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT')
      writes.push(new URL(request.url()).pathname);
  });
  await signIn(page, `${classes}/attributes/new?${scope}`, definer);
  await page.getByLabel('Canonical name').fill(name);
  await page.getByLabel('Value type').selectOption('multi_select');
  await page.getByLabel('Allowed choice IDs').fill('sealed\nsanded\noiled');
  await page.getByLabel('Maximum selections').fill('2');
  await page
    .getByRole('group', { name: 'German (DE)' })
    .getByLabel('Label (optional)')
    .fill(german);
  await page.getByRole('button', { name: 'Review definition' }).press('Enter');
  expect(writes).toEqual([]);
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        new URL(response.url()).pathname.startsWith(`${attributes}/`),
    ),
    page.getByRole('button', { name: 'Apply definition' }).press('Enter'),
  ]);
  expect(created.status()).toBe(201);
  expect(
    created.request().headers()['x-erp4us-classification-multi-select'],
  ).toBe('true');
  expect(await created.json()).toEqual({ name, constraint });
  const attributePath = new URL(created.url()).pathname;
  const attributeId = attributePath.split('/').at(-1);
  expect(attributeId).toBeTruthy();
  expect(
    (
      await page.request.get(attributePath, { headers: headers(reader) })
    ).status(),
  ).toBe(406);
  await page
    .getByRole('link', { name: 'Open exact attribute definition' })
    .press('Enter');
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByRole('heading', { name: `${german} · Revision 1` }),
  ).toBeVisible();
  await expect(
    page.getByRole('main').getByText('sanded', { exact: true }),
  ).toBeVisible();
  await setWorkspaceLanguage(page, 'en');

  const sample = randomUUID();
  expect(
    (
      await page.request.put(`${attributes}/${sample}`, {
        headers: { ...headers(definer), ...optIn },
        data: { name: sampleName, constraint },
      })
    ).status(),
  ).toBe(201);
  await signIn(page, `${classes}/new?${scope}`, definer);
  const search = page.getByRole('region', {
    name: 'Find reusable definitions',
  });
  for (const [term, id] of [
    [name, attributeId],
    [sampleName, sample],
  ]) {
    const lookup = search.getByLabel('Exact term');
    await lookup.fill(term ?? '');
    await lookup.press('Enter');
    await search
      .getByRole('button', {
        name: `Add definition: ${term} (${id})`,
        exact: true,
      })
      .press('Enter');
    await expect(
      page.getByRole('checkbox', { name: `Required: ${term}` }),
    ).toBeVisible();
  }
  await page
    .getByRole('checkbox', { name: `Required: ${sampleName}` })
    .press('Space');
  await page.getByLabel('Canonical name').fill(className);
  await page
    .getByRole('button', { name: 'Review class revision' })
    .press('Enter');
  expect(writes).toEqual([attributePath]);
  const [published] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        new URL(response.url()).pathname.startsWith(`${owner}/classes/`),
    ),
    page.getByRole('button', { name: 'Publish class revision' }).press('Enter'),
  ]);
  expect(published.status()).toBe(201);
  expect(
    published.request().headers()['x-erp4us-classification-multi-select'],
  ).toBe('true');
  const classPath = new URL(published.url()).pathname;
  const classId = classPath.split('/').at(-3);
  expect(classId).toBeTruthy();
  const exactClass = `${classes}/${classId}/revisions/1?${scope}`;
  const target = articles.target;
  const detail = `/products/${target.id}?${scope}`;
  const assignmentPath = (id: string, revision: number) =>
    `/v1/articles/${id}/classification/revisions/${revision}`;
  const nominal = (attribute_id: string | undefined, values: string[]) => ({
    attribute_id,
    nominal: { type: 'multi_select', values },
  });
  const assignment = (
    class_revision: number,
    ...values: ReturnType<typeof nominal>[]
  ) => ({
    class_id: classId,
    class_revision,
    values,
  });
  const writer = await context.newPage();
  await signIn(writer, detail, assigner);
  await openArticleTab(writer, 'Classification');
  await writer
    .getByRole('button', { name: 'Edit nominal assignment' })
    .press('Enter');
  await writer
    .getByRole('combobox', {
      name: 'Select a published class revision',
      exact: true,
    })
    .selectOption(classId ?? '');
  await writer
    .getByRole('button', { name: 'Use class revision' })
    .press('Enter');
  const choices = writer.getByRole('group', { name, exact: true });
  const samples = writer.getByRole('group', { name: sampleName, exact: true });
  await choices
    .getByRole('checkbox', { name: 'Record a known selection' })
    .press('Space');
  await choices.getByRole('checkbox', { name: 'sanded' }).press('Space');
  await choices.getByRole('checkbox', { name: 'oiled' }).press('Space');
  await samples
    .getByRole('checkbox', { name: 'Record a known selection' })
    .press('Space');
  await writer
    .getByRole('button', { name: 'Review assignment' })
    .press('Enter');
  const targetRevision = assignmentPath(target.id, 1);
  const [saved] = await Promise.all([
    writer.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        new URL(response.url()).pathname === targetRevision,
    ),
    writer.getByRole('button', { name: 'Apply assignment' }).press('Enter'),
  ]);
  expect(saved.status()).toBe(201);
  expect(
    saved.request().headers()['x-erp4us-classification-multi-select'],
  ).toBe('true');
  expect(await saved.json()).toEqual(
    assignment(
      1,
      nominal(attributeId, ['oiled', 'sanded']),
      nominal(sample, []),
    ),
  );
  expect(
    (
      await writer.request.get(targetRevision, { headers: headers(assigner) })
    ).status(),
  ).toBe(406);
  const exact = writer.getByRole('link', {
    name: 'Open exact assignment revision',
  });
  await expect(exact).toHaveAttribute(
    'href',
    `${detail}&assignment=1#classification`,
  );
  await exact.press('Enter');
  await expect(
    writer.getByRole('definition').filter({ hasText: /^oiled, sanded$/ }),
  ).toBeVisible();
  await expect(
    writer.getByRole('definition').filter({ hasText: /^Known none$/ }),
  ).toBeVisible();

  for (const [id, data] of [
    [
      articles.empty.id,
      assignment(1, nominal(attributeId, []), nominal(sample, [])),
    ],
    [articles.unknown.id, assignment(1, nominal(sample, []))],
    [articles.otherSlot.id, assignment(1, nominal(sample, ['oiled']))],
  ] as const) {
    expect(
      (
        await writer.request.put(assignmentPath(id, 1), {
          headers: { ...headers(assigner), ...optIn },
          data,
        })
      ).status(),
    ).toBe(201);
  }

  await writer
    .getByRole('link', { name: 'Published class revision: 1' })
    .press('Enter');
  await expect(writer).toHaveURL(exactClass);
  const catalog = writer.getByRole('region', {
    name: 'Find Articles by classification',
  });
  const find = catalog.getByRole('button', {
    name: 'Find Articles',
    exact: true,
  });
  await catalog.getByLabel('Attribute filter').selectOption(attributeId ?? '');
  await catalog.getByLabel('Exact choice ID').selectOption('oiled');
  const [found] = await Promise.all([
    writer.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `${classPath}/articles`,
    ),
    find.press('Enter'),
  ]);
  expect(found.status()).toBe(200);
  const query = new URL(found.url()).searchParams;
  expect([...query]).toEqual([
    ['limit', '25'],
    ['attribute_id', attributeId],
    ['type', 'multi_select'],
    ['value', 'oiled'],
  ]);
  expect(
    found.request().headers()['x-erp4us-classification-multi-select'],
  ).toBe('true');
  await expect(catalog.getByRole('link')).toHaveCount(1);
  await expect(
    catalog.getByRole('link', { name: new RegExp(`^${target.sku} ·`) }),
  ).toBeVisible();
  for (const [access, status] of [
    [headers(assigner), 422],
    [{ ...headers(reader), ...optIn }, 403],
    [{ ...headers(assigner, otherOrganization), ...optIn }, 403],
  ] as const) {
    expect(
      (await writer.request.get(found.url(), { headers: access })).status(),
    ).toBe(status);
  }

  expect(
    (
      await page.request.put(`${classPath.slice(0, -1)}2`, {
        headers: { ...headers(definer), ...optIn },
        data: {
          name: className,
          attributes: [{ attribute_id: sample, required: true }],
        },
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await writer.request.put(assignmentPath(target.id, 2), {
        headers: { ...headers(assigner), ...optIn },
        data: assignment(2, nominal(sample, ['oiled'])),
      })
    ).status(),
  ).toBe(201);
  await find.press('Enter');
  await expect(
    catalog.getByText('No Articles match this page and filter.'),
  ).toBeVisible();
  await signIn(writer, `${detail}&assignment=1`, assigner);
  await expect(
    writer.getByRole('definition').filter({ hasText: /^oiled, sanded$/ }),
  ).toBeVisible();
  await expect(
    writer.getByRole('link', { name: 'Published class revision: 1' }),
  ).toBeVisible();
});
