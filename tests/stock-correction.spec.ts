import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { selectCompanyScope } from './support/workspace-preferences';

// Stock corrections and stock imports (erp4us#683, erp4us-ui#408).
// Synthetic data only.
const tenant = 'd8a4c7e1-3b2f-4a6d-9e5c-1f0b2a3c4d5e';
const organization = '6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b';
const actor = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const warehouse = '33333333-4444-4555-8666-777777777777';
const order = '44444444-5555-4666-8777-888888888888';
const importId = '55555555-6666-4777-8888-999999999999';
const read = 'inventory.reservation.read';
const write = 'inventory.stock-correction.write';
const each = (value: string) => ({ value, unit: 'EA' });
const withdrawal = {
  sales_order_id: order,
  line_id: '66666666-7777-4888-8999-aaaaaaaaaaaa',
  delivery_date: '2027-01-20',
  quantity: each('2'),
};
const outcome = {
  sku: 'NM-1000',
  product_revision: 'A',
  warehouse_id: warehouse,
  expected: each('10'),
  counted: each('7'),
  difference: each('-3'),
  available: each('0'),
  allocations: [],
  withdrawals: [withdrawal],
};
const correction = {
  correction_id: '77777777-8888-4999-8aaa-bbbbbbbbbbbb',
  ...outcome,
  reason: 'Broken in transport',
  recorded_at: '2026-12-15T10:00:00Z',
  recorded_by: actor,
};
const directory = {
  items: [
    {
      kind: 'legacy',
      order_number: 'SO-00000042',
      order: {
        id: order,
        status: 'confirmed',
        revision: 2,
        customer: {
          id: '88888888-9999-4aaa-8bbb-cccccccccccc',
          revision: 1,
          name: 'Atlas Handling GmbH',
          code: 'CUS-ATLAS',
        },
        currency: 'EUR',
        line: {
          id: withdrawal.line_id,
          sku: 'NM-1000',
          product_revision: 'A',
          name: 'Modular handling system',
          quantity: each('2'),
          unit_price: {
            amount: '2490.00',
            currency: 'EUR',
            per: each('1'),
          },
          net: { amount: '4980.00', currency: 'EUR' },
        },
        total: { amount: '4980.00', currency: 'EUR' },
      },
    },
  ],
  next_after: null,
};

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
  await page.route('**/v1/sales/order-directory/combined**', (route) =>
    route.fulfill({ json: directory }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-stock-demo');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectCompanyScope(
    page.getByLabel('Company and organization'),
    tenant,
    organization,
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Warehouses' })
    .click();
}

test('A count is checked against the expected stock and booked on request', async ({
  page,
}) => {
  const bookings: Record<string, unknown>[] = [];
  let history: (typeof correction)[] = [];
  await page.route('**/v1/inventory/stock-corrections**', (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith('/preview')) {
      expect(Object.fromEntries(url.searchParams)).toEqual({
        sku: 'NM-1000',
        product_revision: 'A',
        counted: '7',
      });
      return route.fulfill({ json: outcome });
    }
    if (request.method() === 'POST') {
      bookings.push(request.postDataJSON() as Record<string, unknown>);
      // The first booking meets changed stock.
      if (bookings.length === 1)
        return route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          json: { type: 'about:blank', status: 409, title: 'Conflict' },
        });
      history = [correction];
      return route.fulfill({ status: 201, json: correction });
    }
    return route.fulfill({ json: { items: history } });
  });
  await signIn(page, [read, write, 'sales.order.read']);
  await page.getByRole('link', { name: 'Correct stock', exact: true }).click();
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Correct stock', level: 1 }),
  ).toBeVisible();

  await main.getByLabel('Article no.').fill('nm-1000');
  await main.getByLabel('Material revision').fill('A');
  await main.getByLabel('Counted pieces (EA)').fill('7');
  await main.getByRole('button', { name: 'Check', exact: true }).click();
  // The reason is asked for before anything is checked.
  await expect(main.getByLabel('Reason')).toBeFocused();
  await main.getByLabel('Reason').fill('Broken in transport');
  await main.getByRole('button', { name: 'Check', exact: true }).click();

  const facts = main.getByRole('region', { name: /What would be booked/ });
  await expect(facts.getByRole('definition')).toHaveText([
    '10 EA',
    '7 EA',
    '−3 EA',
    '0 EA',
  ]);
  await expect(
    facts.getByRole('link', { name: 'SO-00000042 · Atlas Handling GmbH' }),
  ).toBeVisible();
  await expect(facts).toContainText('2 EA');
  await expect(
    main.getByText('No corrections for this article yet.'),
  ).toBeVisible();
  const audit = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(bookings).toEqual([]);

  await facts.getByRole('button', { name: 'Book correction' }).click();
  await expect(
    facts.getByText('The stock changed since the check. Check again.'),
  ).toBeVisible();
  await expect(
    facts.getByRole('button', { name: 'Book correction' }),
  ).toHaveCount(0);
  await main.getByRole('button', { name: 'Check', exact: true }).click();
  await facts.getByRole('button', { name: 'Book correction' }).click();
  await expect(facts.getByText(/Booked \w/)).toBeVisible();

  expect(bookings).toHaveLength(2);
  expect(bookings[1]).toEqual({
    command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    sku: 'NM-1000',
    product_revision: 'A',
    counted: each('7'),
    expected: each('10'),
    reason: 'Broken in transport',
  });
  // A new check is a new command.
  expect(bookings[1]?.['command_id']).not.toBe(bookings[0]?.['command_id']);

  const earlier = main.getByRole('region', { name: /Earlier corrections/ });
  await expect(earlier.getByRole('row')).toHaveCount(2);
  await expect(earlier).toContainText('10 → 7 EA');
  await expect(earlier).toContainText('Broken in transport');
});

test('A stock spreadsheet is checked, names the affected orders and is booked on confirmation', async ({
  page,
}) => {
  const rows = [
    {
      row: 2,
      key: 'NM-1000',
      product_revision: 'A',
      status: 'changed',
      expected: 10,
      counted: 7,
      withdrawals: [{ sales_order_id: order, quantity: 2 }],
    },
    {
      row: 3,
      key: 'NM-2000',
      status: 'new',
      expected: 0,
      counted: 40,
    },
    {
      row: 4,
      key: 'NM-3000',
      status: 'error',
      errors: [
        'The quantity 1.5 is not a whole number of pieces from 0 to 1000000',
      ],
    },
  ];
  const checked = {
    id: importId,
    kind: 'stock',
    status: 'checked',
    created_at: '2026-12-15T09:00:00Z',
    created_by: actor,
    ignored_columns: [],
    check: {
      counts: { new: 1, changed: 1, unchanged: 0, error: 1 },
      withdrawals: [{ sales_order_id: order, quantity: 2 }],
      rows,
    },
    result: null,
  };
  const booked = {
    ...checked,
    status: 'applied',
    result: {
      applied_at: '2026-12-15T09:05:00Z',
      applied_by: actor,
      counts: { booked: 2, unchanged: 0, error: 1 },
      rows: rows.map((row) =>
        row.status === 'error' ? row : { ...row, status: 'booked' },
      ),
    },
  };
  let applies = 0;
  await page.route('**/v1/inventory/stock-imports**', (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/v1/inventory/stock-imports')
      return route.fulfill({ status: 201, json: checked });
    if (path.endsWith('/apply')) {
      applies += 1;
      return route.fulfill({ json: booked });
    }
    return route.fulfill({ json: applies ? booked : checked });
  });
  await signIn(page, [read, write, 'sales.order.read']);
  await page.getByRole('link', { name: 'Import stock', exact: true }).click();
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Import stock', level: 1 }),
  ).toBeVisible();
  const template = main.getByRole('link', { name: 'Stock count' });
  expect(
    decodeURIComponent((await template.getAttribute('href')) ?? ''),
  ).toContain('sku,quantity,product_revision,reason');

  await main.getByLabel('Choose file').setInputFiles({
    name: 'count.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('sku,quantity\nNM-1000,7\nNM-2000,40\nNM-3000,1.5\n'),
  });
  const table = main.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table.getByRole('row', { name: /NM-2000/ })).toContainText(
    'Opening stock',
  );
  await expect(table.getByRole('row', { name: /NM-3000/ })).toContainText(
    'Quantity 1.5: whole pieces from 0 to 1000000',
  );
  await expect(
    main.getByRole('link', { name: 'SO-00000042 · Atlas Handling GmbH' }),
  ).toBeVisible();
  const audit = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);

  expect(applies).toBe(0);
  await main.getByRole('button', { name: 'Book 2 rows' }).click();
  await expect(main.getByText(/Booked \w{3} /)).toBeVisible();
  expect(applies).toBe(1);
  await expect(table.getByRole('row', { name: /NM-1000/ })).toContainText(
    'Booked',
  );
});

test('Reading stock without the booking grant checks counts but books nothing', async ({
  page,
}) => {
  await page.route('**/v1/inventory/stock-corrections**', (route: Route) =>
    new URL(route.request().url()).pathname.endsWith('/preview')
      ? route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          json: { type: 'about:blank', status: 409, title: 'Conflict' },
        })
      : route.fulfill({ json: { items: [] } }),
  );
  await signIn(page, [read]);
  await expect(
    page.getByRole('link', { name: 'Import stock', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Correct stock', exact: true }).click();
  const main = page.getByRole('main');
  await main.getByLabel('Article no.').fill('NM-1000');
  await main.getByLabel('Counted pieces (EA)').fill('3');
  await main.getByLabel('Reason').fill('Stock count');
  await main.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(
    main.getByText(/Cannot book now: the company has no warehouse yet/),
  ).toBeVisible();
});
