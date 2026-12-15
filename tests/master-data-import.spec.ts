import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { selectCompanyScope } from './support/workspace-preferences';

const tenant = 'd8a4c7e1-3b2f-4a6d-9e5c-1f0b2a3c4d5e';
const organization = '6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b';
const actor = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const importId = '22222222-3333-4444-8555-666666666666';
const check = 'master-data.import.check';
const apply = 'master-data.import.apply';

const counts = (values: Partial<Record<string, number>>) => ({
  new: 0,
  changed: 0,
  unchanged: 0,
  error: 0,
  created: 0,
  updated: 0,
  ...values,
});
const checked = {
  id: importId,
  kind: 'partners',
  status: 'checked',
  created_at: '2026-12-15T09:00:00Z',
  created_by: actor,
  ignored_columns: ['Note'],
  check: {
    counts: counts({ new: 2, changed: 1, unchanged: 1, error: 1 }),
    rows: [
      { row: 2, key: 'CUS-ALPHA', status: 'new' },
      { row: 3, key: 'SUP-BETA', status: 'new' },
      {
        row: 4,
        key: 'CUS-GAMMA',
        status: 'changed',
        changes: ['address', 'payment_days'],
      },
      { row: 5, key: 'CUS-DELTA', status: 'unchanged' },
      {
        row: 6,
        key: '',
        status: 'error',
        errors: ['code: 1-32 letters, digits or hyphens'],
      },
    ],
  },
  result: null,
};
const applied = {
  ...checked,
  status: 'applied',
  result: {
    applied_at: '2026-12-15T09:05:00Z',
    applied_by: actor,
    counts: counts({ created: 2, updated: 1, unchanged: 1, error: 1 }),
    rows: [
      { row: 2, key: 'CUS-ALPHA', status: 'created' },
      { row: 3, key: 'SUP-BETA', status: 'created' },
      {
        row: 4,
        key: 'CUS-GAMMA',
        status: 'updated',
        changes: ['address', 'payment_days'],
      },
      { row: 5, key: 'CUS-DELTA', status: 'unchanged' },
      {
        row: 6,
        key: '',
        status: 'error',
        errors: ['code: 1-32 letters, digits or hyphens'],
      },
    ],
  },
};
const csv = 'code,name,roles,Note\nCUS-ALPHA,Alpha GmbH,customer,x\n';

async function signIn(page: Page, grants: string[]) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: actor,
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: grants,
          },
        ],
      },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-import-demo');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectCompanyScope(
    page.getByLabel('Company and organization'),
    tenant,
    organization,
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Master data' })
    .click();
  await page.getByRole('link', { name: 'Import', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Import', level: 1 }),
  ).toBeVisible();
}

test('A spreadsheet is checked row by row and imported only on confirmation', async ({
  page,
}) => {
  const uploads: { type: string | null; body: string }[] = [];
  let applies = 0;
  await page.route('**/v1/imports**', async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/v1/imports') {
      uploads.push({
        type: await request.headerValue('content-type'),
        body: request.postData() ?? '',
      });
      return route.fulfill({ status: 201, json: checked });
    }
    if (path === `/v1/imports/${importId}/apply`) {
      applies += 1;
      return route.fulfill({ json: applied });
    }
    return route.fulfill({ json: applies ? applied : checked });
  });
  await signIn(page, [check, apply]);
  const main = page.getByRole('main');

  // Templates download as CSV header rows.
  const template = main.getByRole('link', { name: 'Customers and suppliers' });
  await expect(template).toHaveAttribute('download', 'partners.csv');
  expect(
    decodeURIComponent((await template.getAttribute('href')) ?? ''),
  ).toContain(
    'code,name,roles,contact,street,postal_code,city,country,payment_days,currency,language',
  );
  await expect(main.getByRole('link', { name: 'Articles' })).toHaveAttribute(
    'download',
    'articles.csv',
  );

  await main.getByLabel('Choose file').setInputFiles({
    name: 'customers.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(
    main.getByRole('heading', { name: 'Customers and suppliers' }),
  ).toBeVisible();
  expect(uploads).toEqual([{ type: 'text/csv', body: csv }]);
  await expect(page).toHaveURL(new RegExp(`import=${importId}`));
  await expect(main.getByText('Ignored columns: Note')).toBeVisible();
  const table = main.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table.getByRole('row', { name: /CUS-GAMMA/ })).toContainText(
    'Changed',
  );
  await expect(table.getByRole('row', { name: /CUS-GAMMA/ })).toContainText(
    'address, payment days',
  );
  await expect(main.getByText('Rows with errors are skipped.')).toBeVisible();

  const audit = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);

  await main.getByRole('button', { name: /^Error/ }).click();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Customer/supplier number missing');
  await expect(table).toContainText('6');

  expect(applies).toBe(0);
  await main.getByRole('button', { name: 'Import 3 rows' }).click();
  await expect(main.getByText(/Imported \w/)).toBeVisible();
  expect(applies).toBe(1);
  await expect(table.getByRole('row')).toHaveCount(6);
  await expect(table.getByRole('row', { name: /CUS-ALPHA/ })).toContainText(
    'Created',
  );
  await expect(
    main.getByRole('button', { name: /Import \d+ rows/ }),
  ).toHaveCount(0);

  await main.getByRole('button', { name: 'Import another file' }).click();
  await expect(main.getByLabel('Choose file')).toBeAttached();
  await expect(page).not.toHaveURL(/import=/);
  // Going back reads the same import from its link.
  await page.goBack();
  await expect(main.getByText(/Imported \w/)).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(6);
});

test('An unreadable file shows the reason and checking alone cannot import', async ({
  page,
}) => {
  let reject = true;
  await page.route('**/v1/imports**', async (route: Route) => {
    if (route.request().method() === 'POST' && reject) {
      reject = false;
      return route.fulfill({
        status: 422,
        contentType: 'application/problem+json',
        json: {
          type: 'about:blank',
          title: 'Unprocessable Entity',
          status: 422,
          detail: 'The file has no rows below the header',
        },
      });
    }
    return route.fulfill({ status: 201, json: checked });
  });
  await signIn(page, [check]);
  const main = page.getByRole('main');
  const file = main.getByLabel('Choose file');
  await file.setInputFiles({
    name: 'empty.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('code,name,roles\n'),
  });
  await expect(
    main.getByText(
      'The file could not be read: The file has no rows below the header',
    ),
  ).toBeVisible();
  await file.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('x'),
  });
  await expect(
    main.getByText('Upload a CSV or Excel file (XLSX).'),
  ).toBeVisible();

  await file.setInputFiles({
    name: 'customers.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(
    main.getByText('You can check files but not import them.'),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: /Import \d+ rows/ }),
  ).toHaveCount(0);
});
