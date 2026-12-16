import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  supplierPriceEndpoint,
  supplierPriceHeader,
  supplierPricePermission,
  supplierPriceRequest,
  supplierPricesRoute,
} from '../src/supplier-prices-api';
import { parseWorkspaceGoal } from '../src/workspace-goal';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceSearch,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const denied = '4e2338a0-6162-447b-89b9-36e5bf392322';
const supplierA = '00000000-0000-4000-8000-000000000101';
const supplierB = '00000000-0000-4000-8000-000000000102';
const articleId = '00000000-0000-4000-8000-000000000103';
const endpoint = `**${supplierPriceEndpoint}`;
const partners = '**/v1/partners?*';
const markup = '<strong data-source-marker>source text</strong>';

const proposed = {
  supplierItemId: 'M-48',
  price: '12.50',
  currency: 'EUR',
  unit: 'EA',
  effectiveDate: '2027-03-17',
};
const outcomes = [
  {
    outcome: {
      status: 'currentPriceUnknown',
      articleId,
      mappingSource: 'master-data.supplier-catalog',
    },
    proposed,
  },
  { outcome: { status: 'duplicateRow' }, proposed },
  {
    outcome: { status: 'conflictingRows' },
    proposed: { ...proposed, supplierItemId: 'M-49' },
  },
  {
    outcome: { status: 'conflictingRows' },
    proposed: { ...proposed, supplierItemId: 'M-49', price: '13.50' },
  },
  {
    outcome: { status: 'mappingNotFound' },
    proposed: { ...proposed, supplierItemId: 'M-50' },
  },
  { outcome: { status: 'invalidRow', reason: 'columns' }, proposed: undefined },
];
const previewRows = outcomes.map((row, index) => ({
  ...row,
  sourceLine: index + 2,
  source: row.proposed ? Object.values(row.proposed).join(',') : markup,
}));
const csv = [supplierPriceHeader, ...previewRows.map((row) => row.source)].join(
  '\n',
);

function gate() {
  let release: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, resolve: () => release?.() };
}

const suppliers = [
  { id: supplierA, code: 'SUP-A', name: 'Example A', roles: ['supplier'] },
  { id: supplierB, code: 'SUP-B', name: 'Example B', roles: ['supplier'] },
];

function scopedSupplier(
  supplier: (typeof suppliers)[number],
  tenantId = tenant,
  organizationId = organization,
) {
  return {
    ...supplier,
    tenant_id: tenantId,
    organization_id: organizationId,
    created_by: supplierA,
    schema_version: 1,
    revision: 1,
  };
}

async function connect(
  page: Page,
  supplierPricePreview = true,
  extra: string[] = [],
) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [organization, other, denied].map((id) => ({
          tenant_id: id === other ? other : tenant,
          organization_id: id,
          permissions: [
            'master-data.partner.read',
            ...(id === denied ? [] : [supplierPricePermission, ...extra]),
          ],
        })),
      },
    }),
  );
  await page.route(partners, (route) => {
    const headers = route.request().headers();
    const org = headers['x-erp4us-organization'];
    const query = new URL(route.request().url()).searchParams;
    // The central search looks up partners live while the goal is typed.
    if (!query.has('role'))
      return route.fulfill({ json: { items: [], next_after: null } });
    expect(query.get('role')).toBe('supplier');
    const items = org === organization ? suppliers : [suppliers[1]];
    return route.fulfill({
      json: {
        items: items.map((item) =>
          scopedSupplier(item, headers['x-erp4us-tenant'], org),
        ),
        next_after: null,
      },
    });
  });
  await connectStockReader(page, 'synthetic-price-reader', undefined, {
    supplierPricePreview,
  });
}

function controls(page: Page) {
  return {
    supplier: page.getByLabel('Supplier', { exact: true }),
    input: page.getByLabel('Price-list CSV', { exact: true }),
    preview: page.getByRole('button', { name: 'Preview CSV' }),
    rows: page.getByRole('table', { name: 'Source rows and preview outcomes' }),
  };
}

test('only exact EN and DE supplier price goals open the preview', () => {
  for (const goal of ['Preview supplier prices', 'Lieferantenpreise prüfen.'])
    expect(parseWorkspaceGoal(goal)).toEqual({ kind: 'supplier-prices' });
  for (const goal of [
    'Preview supplier prices and apply',
    'Update supplier prices',
  ])
    expect(parseWorkspaceGoal(goal)).toBeNull();
});

test('bounds rows and the exact encoded JSON body, including escaping and multibyte text', () => {
  const row = `${supplierPriceHeader}\r\n`;
  expect(supplierPriceRequest(supplierA, row)).toBeNull();
  expect(
    supplierPriceRequest(supplierA, `${row}${'x\n'.repeat(21)}`),
  ).toBeNull();
  expect(
    supplierPriceRequest(supplierA, `${row}${'"'.repeat(2048)}`),
  ).toBeNull();
  expect(
    supplierPriceRequest(supplierA, `${row}${'ä'.repeat(2048)}`),
  ).toBeNull();
  expect(
    supplierPriceRequest(supplierA, `${row}${'x\r\n'.repeat(20)}`)?.lines,
  ).toEqual(Array(20).fill('x'));
});

test('keyboard goal and scoped read-only query preserve exact source, proposals and outcomes', async ({
  page,
}) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/v1/') && request.method() !== 'GET')
      posts.push(`${request.method()} ${url.pathname}`);
  });
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { supplierId: supplierA, rows: previewRows } }),
  );
  await connect(page);
  // Typed words bring up the example; Enter on the chosen option opens it.
  const goal = await openWorkspaceSearch(page);
  await goal.fill('supplier prices');
  const option = page.getByRole('option', { name: 'Preview supplier prices' });
  await expect(option).toBeVisible();
  // Rendering trails each key press, so wait for the highlight to move.
  for (
    let step = 0;
    step < 8 && (await option.getAttribute('aria-selected')) !== 'true';
    step++
  ) {
    const before = await goal.getAttribute('aria-activedescendant');
    await goal.press('ArrowDown');
    await expect
      .poll(() => goal.getAttribute('aria-activedescendant'))
      .not.toBe(before);
  }
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await goal.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${supplierPricesRoute}$`));
  const { supplier, input, preview, rows } = controls(page);
  await expect(preview).toBeEnabled();
  await expect(supplier).toHaveValue('');
  expect(posts).toEqual([]);
  await preview.press('Enter');
  await expect(supplier).toBeFocused();
  await supplier.press('ArrowDown');
  await expect(supplier).toHaveValue(supplierA);
  await preview.press('Enter');
  await expect(input).toBeFocused();
  await input.fill(csv);
  await input.press('Tab');
  await expect(preview).toBeFocused();
  const request = page.waitForRequest(endpoint);
  await preview.press('Enter');
  const sent = await request;
  expect(sent.postDataJSON()).toEqual({ supplierId: supplierA, csv });
  expect(await sent.headerValue('x-erp4us-tenant')).toBe(tenant);
  expect(await sent.headerValue('x-erp4us-organization')).toBe(organization);
  expect(await sent.headerValue('authorization')).toBe(
    'Bearer synthetic-price-reader',
  );
  await expect(rows.getByRole('row')).toHaveCount(7);
  await expect(
    rows.getByRole('row').nth(1).getByText('12.50 EUR / EA', { exact: true }),
  ).toBeVisible();
  await expect(
    rows.getByText('Mapping found; current price unknown'),
  ).toBeVisible();
  await expect(rows.getByText(articleId)).toBeVisible();
  await expect(rows.getByText('Duplicate row', { exact: true })).toBeVisible();
  await expect(rows.getByText('Conflicting rows', { exact: true })).toHaveCount(
    2,
  );
  await expect(rows.getByText('No supplier item mapping')).toBeVisible();
  await expect(rows.getByText('Unexpected columns')).toBeVisible();
  await expect(rows.getByRole('cell', { name: markup })).toBeVisible();
  await expect(rows.locator('[data-source-marker]')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /save|apply|approve/i }),
  ).toHaveCount(0);
  expect(posts).toEqual([`POST ${supplierPriceEndpoint}`]);

  await page.setViewportSize({ width: 320, height: 720 });
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByRole('heading', {
      name: 'Lieferantenpreise prüfen',
      exact: true,
    }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('loading, transport failure, denial, wrong-supplier evidence and unavailable mapping are distinct', async ({
  page,
}) => {
  const response = gate();
  const pending = { status: 503 };
  const unavailable = previewRows.map((row) =>
    row.outcome.status === 'currentPriceUnknown' ||
    row.outcome.status === 'mappingNotFound'
      ? { ...row, outcome: { status: 'mappingUnavailable' } }
      : row,
  );
  const replies = [
    pending,
    { status: 403 },
    { json: { supplierId: supplierB, rows: previewRows } },
    {
      json: {
        supplierId: supplierA,
        rows: [
          { ...previewRows[0], currentPrice: '10.00' },
          ...previewRows.slice(1),
        ],
      },
    },
    { json: { supplierId: supplierA, rows: unavailable } },
  ];
  await page.route(endpoint, async (route) => {
    const reply = replies.shift();
    if (reply === pending) await response.promise;
    await route.fulfill(reply ?? { status: 500 });
  });
  await connect(page);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: 'Supplier price-list preview' }).click();
  const { supplier, input, preview, rows } = controls(page);
  await supplier.selectOption(supplierA);
  await input.fill(csv);
  try {
    await preview.click();
    await expect(page.getByText('Checking supplier prices …')).toBeVisible();
    await expect(preview).toBeDisabled();
    await expect(rows).toHaveCount(0);
  } finally {
    response.resolve();
  }
  const error = page.getByText('The price preview is unavailable. Try again.');
  await expect(error).toBeVisible();
  await expect(input).toHaveValue(csv);
  await preview.click();
  await expect(
    page.getByText(
      'You do not have access to this preview in the selected organization.',
    ),
  ).toBeVisible();
  await expect(rows).toHaveCount(0);
  await preview.click();
  await expect(error).toBeVisible();
  await expect(rows).toHaveCount(0);
  await preview.click();
  await expect(error).toBeVisible();
  await expect(rows).toHaveCount(0);
  await preview.click();
  await expect(rows.getByText('Mapping lookup unavailable')).toHaveCount(2);
});

test('scope changes cancel a pending preview, clear inputs and require both grants', async ({
  page,
}) => {
  const release = gate();
  await page.route(endpoint, async (route) => {
    await release.promise;
    await route.fulfill({ json: { supplierId: supplierA, rows: previewRows } });
  });
  await connect(page);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: 'Supplier price-list preview' }).click();
  const { supplier, input, preview, rows } = controls(page);
  const scope = page.getByLabel('Company and organization');
  await supplier.selectOption(supplierA);
  await input.fill(csv);
  try {
    const sent = page.waitForRequest(endpoint);
    await preview.click();
    await sent;
    await scope.selectOption('1');
    await expect(supplier).toHaveValue('');
    await expect(input).toHaveValue('');
    await expect(
      supplier.getByRole('option', { name: /Example A/ }),
    ).toHaveCount(0);
    await expect(
      supplier.getByRole('option', { name: /Example B/ }),
    ).toHaveCount(1);
    await expect(
      page.getByText('The access context changed.', { exact: false }),
    ).toBeVisible();
  } finally {
    release.resolve();
  }
  await expect(rows).toHaveCount(0);
  await scope.selectOption('2');
  await expect(
    page.getByText(
      'You do not have access to this preview in the selected organization.',
    ),
  ).toBeVisible();
  await expect(supplier).toHaveCount(0);
  await openWorkspaceSearch(page);
  await expect(
    page.getByRole('link', { name: 'Supplier price-list preview' }),
  ).toHaveCount(0);
  await scope.selectOption('0');
  await expect(input).toHaveValue('');
  await expect(supplier).toHaveValue('');
});

test('the default runtime does not advertise or call the preview', async ({
  page,
}) => {
  const calls: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === '/v1/partners' || pathname === supplierPriceEndpoint)
      calls.push(pathname);
  });
  await page.goto(supplierPricesRoute);
  await expect(
    page.getByText('Supplier price-list preview is not enabled.'),
  ).toBeVisible();
  await connect(page, false);
  await openWorkspaceSearch(page);
  await expect(
    page.getByRole('link', { name: 'Supplier price-list preview' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Preview supplier prices', exact: true }),
  ).toHaveCount(0);
  await page.goto(supplierPricesRoute);
  await expect(
    page.getByText('Supplier price-list preview is not enabled.'),
  ).toBeVisible();
  expect(calls).toEqual([]);
});

test('supplier paging preserves CSV and rejects a foreign supplier page', async ({
  page,
}) => {
  await connect(page);
  let foreign = true;
  await page.route(partners, (route) => {
    const after = new URL(route.request().url()).searchParams.get('after');
    if (after) {
      expect(after).toBe('SUP-A');
      return route.fulfill({
        json: {
          items: [
            scopedSupplier(
              suppliers[1],
              tenant,
              foreign ? other : organization,
            ),
          ],
          next_after: null,
        },
      });
    }
    return route.fulfill({
      json: { items: [scopedSupplier(suppliers[0])], next_after: 'SUP-A' },
    });
  });
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: 'Supplier price-list preview' }).click();
  const { supplier, input, preview } = controls(page);
  await supplier.selectOption(supplierA);
  await input.fill(csv);
  await page.getByRole('button', { name: 'Next page' }).press('Enter');
  await expect(supplier).toBeFocused();
  await expect(
    page.getByText('The supplier list is unavailable. Try again.'),
  ).toBeVisible();
  await expect(preview).toBeDisabled();
  await expect(supplier.getByRole('option')).toHaveCount(1);
  foreign = false;
  await page.getByRole('button', { name: 'Retry supplier list' }).click();
  await expect(supplier.getByRole('option', { name: /Example B/ })).toHaveCount(
    1,
  );
  await expect(supplier).toHaveValue('');
  await expect(input).toHaveValue(csv);
});

test('unmapped supplier items are bound to checked articles only on explicit request', async ({
  page,
}) => {
  const boundArticle = '00000000-0000-4000-8000-000000000104';
  const imports: unknown[] = [];
  let bound = false;
  await page.route(endpoint, (route) =>
    route.fulfill({
      json: {
        supplierId: supplierA,
        rows: previewRows.map((row) =>
          bound && row.proposed?.supplierItemId === 'M-50'
            ? {
                ...row,
                outcome: {
                  status: 'currentPriceUnknown',
                  articleId: boundArticle,
                  mappingSource: 'master-data.supplier-catalog',
                },
              }
            : row,
        ),
      },
    }),
  );
  await page.route('**/v1/articles:find-by-sku?*', (route) => {
    const sku = new URL(route.request().url()).searchParams.get('sku');
    return sku === 'NM-MOTOR-48'
      ? route.fulfill({
          json: { id: boundArticle, sku, name: 'Servo motor 48 V, 750 W' },
        })
      : route.fulfill({ status: 404, json: {} });
  });
  const replies = [409, 204];
  await page.route('**/v1/supplier-catalog:import', (route) => {
    imports.push(route.request().postDataJSON());
    const status = replies.shift() ?? 503;
    bound = status === 204;
    return route.fulfill({ status });
  });
  await connect(page, true, [
    'master-data.supplier-catalog.import',
    'master-data.article.read',
  ]);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: 'Supplier price-list preview' }).click();
  const { supplier, input, preview } = controls(page);
  await supplier.selectOption(supplierA);
  await input.fill(csv);
  await preview.click();

  const panel = page.getByRole('region', {
    name: 'Bind supplier items to articles',
  });
  const items = panel.getByRole('table', { name: 'Unmapped supplier items' });
  await expect(items.getByRole('row')).toHaveCount(2);
  const sku = panel.getByLabel('Article no. M-50');
  await sku.fill('NOPE');
  await panel.getByRole('button', { name: 'Check articles' }).click();
  await expect(items).toContainText('No article with this article no.');
  await expect(
    panel.getByRole('button', { name: /Record bindings/ }),
  ).toHaveCount(0);

  await sku.fill('NM-MOTOR-48');
  await panel.getByRole('button', { name: 'Check articles' }).click();
  await expect(items).toContainText('Servo motor 48 V, 750 W');
  expect(imports).toEqual([]);

  const record = panel.getByRole('button', { name: 'Record bindings (1)' });
  await record.click();
  await expect(panel).toContainText('already bound differently');
  await record.click();
  const binding = {
    bindings: [
      { supplierId: supplierA, value: 'M-50', articleId: boundArticle },
    ],
  };
  expect(imports).toEqual([binding, binding]);
  await expect(
    page.getByText('Bindings recorded. The preview was read again'),
  ).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(
    controls(page).rows.getByText('No supplier item mapping'),
  ).toHaveCount(0);
});
