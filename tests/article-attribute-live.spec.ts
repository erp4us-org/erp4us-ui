import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

async function signIn(page: Page, destination: string, bearer: string) {
  await page.goto(destination);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
}

test('real API: a scoped steward reviews bounded motor pole pairs; a reader can only reopen the immutable definition', async ({
  page,
  context,
}) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the disposable pinned Article lane and its synthetic definer.',
  );
  const {
    definer,
    reader,
    tenant,
    organization,
    foreignOrganization,
    foreignTenant,
  } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, OTHER_TENANT, token
print(json.dumps({
    "definer": token(subject="synthetic-ui-attribute-definer"),
    "reader": token(subject="synthetic-classification-reader"),
    "tenant": TENANT, "organization": ORGANIZATION,
    "foreignOrganization": OTHER_ORGANIZATION, "foreignTenant": OTHER_TENANT,
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    definer: string;
    reader: string;
    tenant: string;
    organization: string;
    foreignOrganization: string;
    foreignTenant: string;
  };
  const attributes = '/products/classifications/attributes';
  await signIn(page, attributes, definer);
  await page
    .getByRole('link', { name: 'Create a reusable attribute' })
    .press('Enter');
  const name = page.getByLabel('Canonical name');
  const canonical = `Motor pole pairs ${randomUUID()}`;
  await name.fill(canonical);
  const type = page.getByLabel('Value type');
  const lower = page.getByLabel('Lower bound');
  const upper = page.getByLabel('Upper bound');
  await type.selectOption('decimal');
  await lower.fill('0');
  await upper.fill('100');
  await page
    .getByLabel('Unit', { exact: true })
    .fill(`Z${randomUUID().slice(0, 8).toUpperCase()}`);
  const review = page.getByRole('button', { name: 'Review definition' });
  const apply = page.getByRole('button', { name: 'Apply definition' });
  const back = page.getByRole('button', { name: 'Back to editing' });
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT')
      writes.push(new URL(request.url()).pathname);
  });
  const nextWrite = () =>
    page.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' &&
        response.url().includes('/v1/classification/attributes/'),
    );
  await review.press('Enter');
  expect(writes).toEqual([]);
  const rejected = nextWrite();
  await apply.press('Enter');
  expect((await rejected).status()).toBe(422);
  await expect(
    page.getByText(/the unit is not registered in this scope/),
  ).toBeVisible();
  await back.press('Enter');

  await type.selectOption('integer');
  await lower.fill('12');
  await upper.fill('1');
  await review.press('Enter');
  expect(writes).toHaveLength(1);
  const inverted = nextWrite();
  await apply.press('Enter');
  expect((await inverted).status()).toBe(422);
  await expect(page.getByText(/the lower bound must not exceed/)).toBeVisible();
  await back.press('Enter');

  await lower.fill('1');
  await upper.fill('12');
  const de = page.getByRole('group', { name: 'German (DE)' });
  const en = page.getByRole('group', { name: 'English (EN)' });
  await de.getByLabel('Label (optional)').fill('Motorpolpaare');
  await de.getByLabel('Synonyms').fill('Polpaarzahl');
  await en.getByLabel('Label (optional)').fill('Motor pole pairs');
  const synonym = `Pole-pair count ${canonical.split(' ').at(-1)}`;
  await en.getByLabel('Synonyms').fill(synonym);
  await review.press('Enter');
  expect(writes).toHaveLength(2);
  const created = nextWrite();
  await apply.press('Enter');
  const response = await created;
  expect(response.status()).toBe(201);
  const request = response.request();
  const ownerUrl = new URL(response.url());
  const id = ownerUrl.pathname.split('/').at(-1);
  const body = {
    name: canonical,
    constraint: { type: 'integer', range: { min: 1, max: 12 } },
    localizations: {
      de: { label: 'Motorpolpaare', synonyms: ['Polpaarzahl'] },
      en: { label: 'Motor pole pairs', synonyms: [synonym] },
    },
  };
  expect(request.postDataJSON()).toEqual(body);
  expect(request.headers()['x-erp4us-classification-constraints']).toBe(
    'numeric-range',
  );
  expect(new Set(writes).size).toBe(3);
  await expect(
    page.getByText(/Master Data confirms the reviewed definition/),
  ).toBeVisible();
  const bookmark = `${attributes}/${id}/revisions/1?tenant=${tenant}&organization=${organization}`;
  const open = page.getByRole('link', {
    name: 'Open exact attribute definition',
  });
  await expect(open).toHaveAttribute('href', bookmark);
  await open.press('Enter');
  await expect(
    page.getByRole('heading', { name: /Motor pole pairs · Revision 1/ }),
  ).toBeVisible();
  await expect(page.getByText(synonym, { exact: true })).toBeVisible();
  await expect(page.getByText('Inclusive bounds: 1 – 12')).toBeVisible();

  for (const [
    bearer,
    requestedTenant,
    requestedOrganization,
    target,
    status,
  ] of [
    [reader, tenant, organization, ownerUrl.href, 403],
    [definer, tenant, foreignOrganization, ownerUrl.href, 403],
    [definer, foreignTenant, organization, ownerUrl.href, 403],
    [definer, tenant, organization, ownerUrl.href, 409],
  ] as const) {
    const result = await page.request.put(target, {
      headers: {
        Authorization: `Bearer ${bearer}`,
        'X-Erp4us-Tenant': requestedTenant,
        'X-Erp4us-Organization': requestedOrganization,
        'X-Erp4us-Classification-Constraints': 'numeric-range',
      },
      data: { ...body, name: 'Must not overwrite' },
    });
    expect(result.status()).toBe(status);
  }
  await page
    .getByRole('link', { name: 'Reusable attribute definitions' })
    .press('Enter');
  await page.getByLabel('Exact term').fill(synonym);
  await page.getByRole('button', { name: 'Find exact matches' }).press('Enter');
  await expect(
    page.getByRole('link', { name: /Motor pole pairs/ }),
  ).toHaveAttribute('href', bookmark);

  await signIn(
    page,
    `${attributes}/${id}/revisions/1?tenant=${tenant}&organization=${foreignOrganization}`,
    definer,
  );
  await expect(
    page.getByText(/where you have permission to open this record/),
  ).toBeVisible();
  await expect(page.getByText(synonym, { exact: true })).toHaveCount(0);

  const readerPage = await context.newPage();
  try {
    await signIn(readerPage, `${attributes}/new`, reader);
    await expect(
      readerPage.getByText(/does not grant permission to define/),
    ).toBeVisible();
    await expect(
      readerPage.getByRole('button', { name: 'Apply definition' }),
    ).toHaveCount(0);
    await signIn(readerPage, bookmark, reader);
    await expect(
      readerPage.getByText(canonical, { exact: true }),
    ).toBeVisible();
    await expect(
      readerPage.getByText('Inclusive bounds: 1 – 12'),
    ).toBeVisible();
    await setWorkspaceLanguage(readerPage, 'de');
    await expect(
      readerPage.getByRole('heading', { name: /Motorpolpaare · Revision 1/ }),
    ).toBeVisible();
    await expect(
      readerPage.getByText('Polpaarzahl', { exact: true }),
    ).toBeVisible();
  } finally {
    await readerPage.close();
  }
});
