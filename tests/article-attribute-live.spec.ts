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

test('real API: a scoped steward creates an immutable localized Article attribute; a reader can only reopen it', async ({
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
  const canonical = `Galvanized ${randomUUID()}`;
  await name.fill(canonical);
  const type = page.getByLabel('Value type');
  await type.selectOption('decimal');
  await page
    .getByLabel('Unit', { exact: true })
    .fill(`Z${randomUUID().slice(0, 8).toUpperCase()}`);
  const review = page.getByRole('button', { name: 'Review definition' });
  const apply = page.getByRole('button', { name: 'Apply definition' });
  await review.press('Enter');
  const rejected = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes('/v1/classification/attributes/'),
  );
  await apply.press('Enter');
  expect((await rejected).status()).toBe(422);
  await expect(
    page.getByText(/Master Data rejected the definition/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to editing' }).press('Enter');

  await type.selectOption('boolean');
  const de = page.getByRole('group', { name: 'German (DE)' });
  const en = page.getByRole('group', { name: 'English (EN)' });
  await de.getByLabel('Label (optional)').fill('Verzinkt');
  await de.getByLabel('Synonyms').fill('Zinkbeschichtet');
  await en.getByLabel('Label (optional)').fill('Galvanized');
  await en.getByLabel('Synonyms').fill('Zinc coated');
  await review.press('Enter');
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes('/v1/classification/attributes/'),
  );
  await apply.press('Enter');
  const response = await created;
  expect(response.status()).toBe(201);
  const request = response.request();
  const ownerUrl = new URL(response.url());
  const id = ownerUrl.pathname.split('/').at(-1);
  const body = {
    name: canonical,
    constraint: { type: 'boolean' },
    localizations: {
      de: { label: 'Verzinkt', synonyms: ['Zinkbeschichtet'] },
      en: { label: 'Galvanized', synonyms: ['Zinc coated'] },
    },
  };
  expect(request.postDataJSON()).toEqual(body);
  expect(request.headers()['x-erp4us-classification-types']).toBe('boolean');
  expect(new URL((await rejected).url()).pathname).not.toBe(ownerUrl.pathname);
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
    page.getByRole('heading', { name: /Galvanized · Revision 1/ }),
  ).toBeVisible();
  await expect(page.getByText('Zinc coated', { exact: true })).toBeVisible();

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
        'X-Erp4us-Classification-Types': 'boolean',
      },
      data: { ...body, name: 'Must not overwrite' },
    });
    expect(result.status()).toBe(status);
  }
  await signIn(
    page,
    `${attributes}/${id}/revisions/1?tenant=${tenant}&organization=${foreignOrganization}`,
    definer,
  );
  await expect(
    page.getByText(/where you have permission to open this record/),
  ).toBeVisible();
  await expect(page.getByText('Zinc coated', { exact: true })).toHaveCount(0);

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
    await setWorkspaceLanguage(readerPage, 'de');
    await expect(
      readerPage.getByRole('heading', { name: /Verzinkt · Revision 1/ }),
    ).toBeVisible();
    await expect(
      readerPage.getByText('Zinkbeschichtet', { exact: true }),
    ).toBeVisible();
  } finally {
    await readerPage.close();
  }
});
