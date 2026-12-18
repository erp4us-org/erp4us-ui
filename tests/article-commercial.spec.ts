import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  selectCompanyScope,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

// Article commercial facts (master-data-v1.yaml, erp4us#647) with synthetic
// records: Master Data owns kind, prices and the preferred supplier.
const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const actor = '2fe61841-322a-452b-8663-88c08a69ce61';
const articleId = '30c9748a-99e0-4b79-a841-72168b19cc1f';
const scopeFields = { tenant_id: tenant, organization_id: organization };
const supplier = {
  ...scopeFields,
  id: '00000020-0000-4000-8000-000000000001',
  code: 'FIX-SUP',
  name: 'Fixture Supplier GmbH',
  roles: ['supplier'],
  schema_version: 1,
  revision: 1,
};
const other = {
  ...supplier,
  id: '00000020-0000-4000-8000-000000000002',
  code: 'ALT-SUP',
  name: 'Alternate Supplier AG',
};
const eur = (amount: string) => ({
  amount,
  currency: 'EUR',
  per: { value: '1', unit: 'EA' },
});
const write = 'master-data.article-commercial.write';
const base = ['master-data.article.read', 'master-data.partner.read'];
const scope = `tenant=${tenant}&organization=${organization}`;

type Article = Record<string, unknown> & { revision: number };

async function serve(page: Page, grants: string[], commercial?: object) {
  let article: Article = {
    ...scopeFields,
    id: articleId,
    sku: 'NM-BRACKET',
    name: 'Steel bracket',
    revision: 4,
    ...(commercial ? { commercial } : {}),
  };
  const writes: unknown[] = [];
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: actor,
        grants: [{ ...scopeFields, permissions: grants }],
      },
    }),
  );
  await page.route(`**/v1/articles/${articleId}`, (route) =>
    route.fulfill({ json: article }),
  );
  await page.route(`**/v1/articles/${articleId}/set-commercial`, (route) => {
    const body = route.request().postDataJSON();
    writes.push(body);
    if (body.expected_revision !== article.revision)
      return route.fulfill({ status: 409, json: {} });
    const { expected_revision: _revision, ...facts } = body;
    void _revision;
    article = {
      ...article,
      revision: article.revision + 1,
      commercial: {
        ...facts,
        updated_at: '2026-12-14T10:00:00Z',
        updated_by: actor,
      },
    };
    return route.fulfill({ json: article });
  });
  await page.route('**/v1/partners/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    const match = [supplier, other].find((partner) => partner.id === id);
    return match
      ? route.fulfill({ json: match })
      : route.fulfill({ status: 404, json: {} });
  });
  await page.route('**/v1/partners?*', (route) =>
    route.fulfill({ json: { items: [other], next_after: null } }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-commercial-demo');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectCompanyScope(
    page.getByLabel('Company and organization'),
    tenant,
    organization,
  );
  await page.evaluate((path) => {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, `/products/${articleId}?${scope}`);
  return writes;
}

test('Commercial facts show the owner prices and supplier and replace them at the reviewed revision', async ({
  page,
}) => {
  const writes = await serve(page, [...base, write], {
    kind: 'bought_in_part',
    sales_price: eur('18.9'),
    purchase_price: {
      amount: '72.5',
      currency: 'EUR',
      per: { value: '10', unit: 'EA' },
    },
    preferred_supplier: {
      partner_id: supplier.id,
      lead_time_days: 14,
      supplier_article_number: 'FS-4711',
    },
    minimum_stock: { value: '20', unit: 'EA' },
    updated_at: '2026-12-01T09:00:00Z',
    updated_by: actor,
  });
  const facts = page.locator('#article-commercial');
  await expect(facts).toContainText('Bought-in part');
  await expect(facts).toContainText('EUR 18.90 per 1 EA');
  await expect(facts).toContainText('EUR 72.50 per 10 EA');
  await expect(facts.getByRole('link', { name: /FIX-SUP/ })).toHaveAttribute(
    'href',
    `/partners/${supplier.id}?${scope}`,
  );
  await expect(facts).toContainText('14 days');
  await expect(facts).toContainText('Minimum stock 20 EA');
  await expect(facts).toContainText('Supplier article numberFS-4711');
  expect(
    (await new AxeBuilder({ page }).include('#article-commercial').analyze())
      .violations,
  ).toEqual([]);

  await facts.getByRole('button', { name: 'Edit prices and supplier' }).click();
  await expect(
    facts.getByLabel('Sales price in EUR per EA (optional)'),
  ).toHaveValue('18.9');
  // A price on another basis is kept as saved, never reinterpreted.
  await expect(facts).toContainText('kept as saved');
  await facts.getByLabel('Article kind').selectOption('spare_part');
  await facts
    .getByLabel('Sales price in EUR per EA (optional)')
    .fill('1,2345678');
  await facts.getByRole('button', { name: 'Save prices and supplier' }).click();
  await expect(
    facts.getByText('These details were not accepted.'),
  ).toBeVisible();
  expect(writes).toEqual([]);
  await facts.getByLabel('Sales price in EUR per EA (optional)').fill('21,50');
  await facts.getByRole('button', { name: 'Choose supplier' }).click();
  const supplierQuery = page.getByRole('textbox', {
    name: 'Supplier name or code',
  });
  await supplierQuery.fill('ALT');
  await supplierQuery.press('Enter');
  await page.getByRole('button', { name: /ALT-SUP/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await facts.getByLabel('Lead time in days').fill('21');
  await facts.getByLabel('Supplier article number (optional)').fill('ALT 88/2');
  await facts.getByLabel('Minimum stock in pieces (optional)').fill('25');
  // Each unit ships with its own serial number (erp4us#687).
  await facts.getByLabel('Serial numbers').check();
  await facts.getByRole('button', { name: 'Save prices and supplier' }).click();
  await expect(facts.getByText('Prices and supplier saved.')).toBeVisible();
  expect(writes).toEqual([
    {
      expected_revision: 4,
      kind: 'spare_part',
      sales_price: eur('21.5'),
      purchase_price: {
        amount: '72.5',
        currency: 'EUR',
        per: { value: '10', unit: 'EA' },
      },
      preferred_supplier: {
        partner_id: other.id,
        lead_time_days: 21,
        supplier_article_number: 'ALT 88/2',
      },
      minimum_stock: { value: '25', unit: 'EA' },
      serial_numbered: true,
    },
  ]);
  await expect(facts).toContainText('Spare part');
  await expect(facts).toContainText('One per unit, entered at shipment');
  await expect(facts.getByRole('link', { name: /ALT-SUP/ })).toBeVisible();
  // The page now holds the revision Master Data assigned.
  await expect(
    page.getByRole('main').locator('dt:has-text("Revision") + dd').first(),
  ).toHaveText('5');

  await setWorkspaceLanguage(page, 'de');
  await expect(facts).toContainText('Ersatzteil');
  await expect(facts).toContainText('EUR 21,50 pro 1 EA');
});

test('Without the write grant or facts the section only reports what Master Data holds', async ({
  page,
}) => {
  await serve(page, base);
  const facts = page.locator('#article-commercial');
  await expect(facts).toContainText(
    'Prices and preferred supplier are not set yet.',
  );
  await expect(
    facts.getByRole('button', { name: 'Edit prices and supplier' }),
  ).toHaveCount(0);
});

test('Removing the supplier clears it and a stale revision asks for a fresh read', async ({
  page,
}) => {
  const writes = await serve(page, [...base, write], {
    kind: 'machine',
    preferred_supplier: { partner_id: supplier.id, lead_time_days: 3 },
  });
  const facts = page.locator('#article-commercial');
  await expect(facts.getByRole('link', { name: /FIX-SUP/ })).toBeVisible();
  await facts.getByRole('button', { name: 'Edit prices and supplier' }).click();
  await facts.getByRole('button', { name: 'Remove supplier' }).click();
  await expect(facts.getByLabel('Lead time in days')).toHaveCount(0);
  await facts.getByRole('button', { name: 'Save prices and supplier' }).click();
  await expect(facts.getByText('Prices and supplier saved.')).toBeVisible();
  expect(writes).toEqual([
    {
      expected_revision: 4,
      kind: 'machine',
      minimum_stock: null,
      serial_numbered: false,
    },
  ]);
  await expect(facts).toContainText('Not set');
});

test('Prices by quantity show from 1 EA on, are edited as rows and refused breaks say why', async ({
  page,
}) => {
  const step = (from: string, amount: string) => ({
    from: { value: from, unit: 'EA' },
    price: eur(amount),
  });
  const writes = await serve(page, [...base, write], {
    kind: 'spare_part',
    sales_price: eur('21.9'),
    sales_price_breaks: [step('10', '18.5'), step('50', '16.9')],
    purchase_price: eur('12.4'),
  });
  const facts = page.locator('#article-commercial');
  const sales = facts.getByRole('table', { name: 'Sales price by quantity' });
  await expect(sales.getByRole('row')).toHaveText([
    /From quantity.*Unit price/,
    /1\sEA\s*EUR\s21\.90/,
    /10\sEA\s*EUR\s18\.50/,
    /50\sEA\s*EUR\s16\.90/,
  ]);
  await expect(
    facts.getByRole('table', { name: 'Purchase price by quantity' }),
  ).toHaveCount(0);

  await facts.getByRole('button', { name: 'Edit prices and supplier' }).click();
  const salesRows = facts.getByRole('group', {
    name: 'Sales price by quantity (optional)',
  });
  await expect(salesRows.getByLabel('From quantity, row 2')).toHaveValue('10');
  await salesRows
    .getByRole('button', { name: 'Remove quantity price 3' })
    .click();
  const purchaseRows = facts.getByRole('group', {
    name: 'Purchase price by quantity (optional)',
  });
  await purchaseRows
    .getByRole('button', { name: 'Add quantity price' })
    .click();
  await purchaseRows.getByLabel('From quantity, row 2').fill('1');
  await purchaseRows.getByLabel('Unit price, row 2').fill('11,20');
  const save = facts.getByRole('button', { name: 'Save prices and supplier' });
  await save.click();
  await expect(
    facts.getByText('Each quantity must be above 1 and above the quantity'),
  ).toBeVisible();
  expect(writes).toEqual([]);
  await purchaseRows.getByLabel('From quantity, row 2').fill('40');
  await save.click();
  await expect(facts.getByText('Prices and supplier saved.')).toBeVisible();
  expect(writes).toEqual([
    {
      expected_revision: 4,
      kind: 'spare_part',
      minimum_stock: null,
      serial_numbered: false,
      sales_price: eur('21.9'),
      purchase_price: eur('12.4'),
      sales_price_breaks: [step('10', '18.5')],
      purchase_price_breaks: [step('40', '11.2')],
    },
  ]);
  await expect(
    facts.getByRole('table', { name: 'Purchase price by quantity' }),
  ).toContainText(/EUR\s11\.20/);

  // Master Data's reason for a refusal is shown in plain words.
  await page.route(`**/v1/articles/${articleId}/set-commercial`, (route) =>
    route.fulfill({
      status: 422,
      contentType: 'application/problem+json',
      json: {
        status: 422,
        detail: 'A price break uses the currency and unit of its price',
      },
    }),
  );
  await facts.getByRole('button', { name: 'Edit prices and supplier' }).click();
  await save.click();
  await expect(
    facts.getByText(
      'Prices by quantity use the currency and unit of their price.',
    ),
  ).toBeVisible();
});
