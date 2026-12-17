import { expect, test, type Page, type Route } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// Multi-line Sales orders, cancellation and the order confirmation PDF
// (erp4us#657). Synthetic data only.
const money = (amount: string) => ({ amount, currency: 'EUR' });
const line = (
  id: string,
  sku: string,
  name: string,
  pieces: string,
  price: string,
  net: string,
  discount?: string,
) => ({
  id,
  sku,
  product_revision: 'A',
  name,
  quantity: { value: pieces, unit: 'EA' },
  unit_price: { ...money(price), per: { value: '1', unit: 'EA' } },
  ...(discount ? { discount_percent: discount } : {}),
  net: money(net),
});
const customer = {
  id: '00000000-0000-4000-8000-000000000201',
  revision: 1,
  name: 'Atlas Handling Technologies GmbH',
  code: 'CUS-ATLAS',
  profile: { currency: 'EUR' },
};
const multi = {
  id: '00000000-0000-4000-8000-000000000101',
  status: 'confirmed',
  revision: 3,
  customer,
  currency: 'EUR',
  lines: [
    line(
      '00000000-0000-4000-8000-000000000301',
      'NM-1000',
      'Modular handling system',
      '2',
      '2490.00',
      '4482.00',
      '10',
    ),
    line(
      '00000000-0000-4000-8000-000000000302',
      'NM-2000',
      'Gripper module',
      '1500',
      '1.25',
      '1875.00',
    ),
  ],
  subtotal: money('6357.00'),
  discount: { percent: '5', amount: money('317.85') },
  total: money('6039.15'),
  delivery_date: '2027-01-29',
};
const cancelled = {
  id: '00000000-0000-4000-8000-000000000102',
  status: 'cancelled',
  revision: 3,
  customer,
  currency: 'EUR',
  lines: [
    line(
      '00000000-0000-4000-8000-000000000303',
      'NM-1000',
      'Modular handling system',
      '1',
      '2490.00',
      '2490.00',
    ),
  ],
  line: line(
    '00000000-0000-4000-8000-000000000303',
    'NM-1000',
    'Modular handling system',
    '1',
    '2490.00',
    '2490.00',
  ),
  subtotal: money('2490.00'),
  total: money('2490.00'),
  cancellation: {
    reason: 'Customer moved the project to next year.',
    cancelled_at: '2026-12-10T09:30:00Z',
    cancelled_by: '00000000-0000-4000-8000-000000000901',
  },
};
const entries = [
  { order_number: 'SO-00000101', order: multi },
  { order_number: 'SO-00000102', order: cancelled },
];
const detail = (id: string) =>
  `/sales/orders/${id}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
// Navigate inside the app: the fixture session lives in memory only.
const visit = (page: Page, path: string) =>
  page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);

test('fixture: multi-line and cancelled orders read with lines, totals, delivery date and reason', async ({
  page,
  baseURL,
}) => {
  const pdfReads: string[] = [];
  let pdfStatus = 503;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read', 'inventory.reservation.read'],
    (route, url) => {
      if (route.request().method() !== 'GET') return undefined;
      if (url.pathname === '/v1/sales/order-directory/combined')
        return route.fulfill({
          json: {
            items: entries.map((entry) => ({ kind: 'legacy', ...entry })),
            next_after: null,
          },
        });
      if (url.pathname === '/v1/sales/order-directory') {
        const id = url.searchParams.get('order_id');
        const items = id
          ? entries.filter((entry) => entry.order.id === id)
          : entries;
        return route.fulfill({ json: { items, next_after: null } });
      }
      if (url.pathname === `/v1/sales/orders/${multi.id}/pdf`) {
        pdfReads.push(url.pathname);
        return pdfStatus === 200
          ? route.fulfill({
              status: 200,
              contentType: 'application/pdf',
              body: '%PDF-1.7 synthetic',
            })
          : route.fulfill({ status: pdfStatus });
      }
      if (url.pathname === '/v1/partners')
        return route.fulfill({
          json: { items: [{ ...customer, ...scope }], next_after: null },
        });
      if (url.pathname === '/v1/manufacturing/products')
        return route.fulfill({ json: [] });
      return undefined;
    },
  );
  const main = page.getByRole('main');
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  const multiRow = main.getByRole('row', { name: /SO-00000101/ });
  await expect(multiRow).toContainText('NM-1000 (A) · 2 EA + 1 more line');
  await expect(multiRow).toContainText('Confirmed');
  // A multi-line order has no single reservation link in the list.
  await expect(
    multiRow.getByRole('link', { name: 'Check reservation' }),
  ).toHaveCount(0);
  const cancelledRow = main.getByRole('row', { name: /SO-00000102/ });
  await expect(cancelledRow).toContainText('Cancelled');
  await expect(
    cancelledRow.getByRole('link', { name: 'Check reservation' }),
  ).toHaveCount(0);

  await visit(page, detail(multi.id));
  await expect(
    main.getByRole('heading', { name: 'SO-00000101' }),
  ).toBeVisible();
  const lines = main.getByRole('table', { name: 'Order lines' });
  await expect(lines.getByRole('row')).toHaveCount(3);
  const first = lines.getByRole('row', { name: /Modular handling system/ });
  await expect(first).toContainText('EUR 2,490.00');
  await expect(first).toContainText('10%');
  await expect(first).toContainText('EUR 4,482.00');
  await expect(
    first.getByRole('link', { name: 'Check reservation' }),
  ).toHaveAttribute(
    'href',
    new RegExp(`/sales/orders/${multi.id}/reservations/${multi.lines[0].id}`),
  );
  const second = lines.getByRole('row', { name: /Gripper module/ });
  await expect(second).toContainText('1,500 EA');
  await expect(second).toContainText('–');
  await expect(main).toContainText('Requested delivery date');
  await expect(main).toContainText('Jan 29, 2027');
  await expect(main).toContainText('Subtotal');
  await expect(main).toContainText('EUR 6,357.00');
  await expect(main).toContainText('Document discount (5%)');
  await expect(main).toContainText('− EUR 317.85');
  await expect(main).toContainText('EUR 6,039.15');

  // Without the change and cancel grants the page offers neither.
  await expect(main.getByRole('button', { name: 'Change order' })).toHaveCount(
    0,
  );
  await expect(main.getByRole('button', { name: 'Cancel order' })).toHaveCount(
    0,
  );
  const open = main.getByRole('button', { name: 'Open order confirmation' });
  await open.click();
  await expect(main).toContainText('The order confirmation could not be read.');
  pdfStatus = 200;
  const popup = page.waitForEvent('popup');
  await open.click();
  await popup;
  expect(pdfReads).toHaveLength(2);

  await visit(page, detail(cancelled.id));
  await expect(main.getByRole('heading', { name: /Status:/ })).toContainText(
    'Cancelled',
  );
  await expect(main).toContainText('Customer moved the project to next year.');
  await expect(main).toContainText('Cancelled on');
  await expect(main).toContainText('Not set');
  // A single-line order keeps the line card, not the table.
  await expect(main.getByRole('table', { name: 'Order lines' })).toHaveCount(0);
  await expect(
    main.getByRole('heading', { name: 'Order line', exact: true }),
  ).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('fixture: an order whose cancellation and status disagree is not shown', async ({
  page,
  baseURL,
}) => {
  const broken = { ...cancelled, status: 'confirmed' };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    (route, url) =>
      route.request().method() === 'GET' &&
      url.pathname === '/v1/sales/order-directory'
        ? route.fulfill({
            json: {
              items: [{ order_number: 'SO-00000102', order: broken }],
              next_after: null,
            },
          })
        : undefined,
  );
  await visit(page, detail(cancelled.id));
  const main = page.getByRole('main');
  await expect(main).toContainText('Sales could not verify this order');
  await expect(main).not.toContainText(cancelled.cancellation.reason);
  expect(unexpected).toEqual([]);
});

test('fixture: a legacy line without a product revision still reads (Sales 4.1)', async ({
  page,
  baseURL,
}) => {
  // A Master Data article sold as it is carries no product revision.
  const [first, second] = multi.lines;
  const { product_revision: _omitted, ...plain } = second;
  // It may be priced per 100 EA (erp4us#673); Sales computes the net.
  const perHundred = {
    ...plain,
    unit_price: {
      ...plain.unit_price,
      amount: '23.78',
      per: { value: '100', unit: 'EA' },
    },
  };
  const order = { ...multi, lines: [first, perHundred] };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    (route, url) =>
      route.request().method() === 'GET' &&
      url.pathname === '/v1/sales/order-directory'
        ? route.fulfill({
            json: {
              items: [{ order_number: 'SO-00000101', order }],
              next_after: null,
            },
          })
        : undefined,
  );
  await visit(page, detail(multi.id));
  const main = page.getByRole('main');
  await expect(main).toContainText('Gripper module');
  await expect(main).toContainText('NM-1000 / A');
  await expect(main).toContainText('NM-2000');
  await expect(main).not.toContainText('NM-2000 /');
  await expect(main).not.toContainText('NM-2000 v');
  await expect(main).toContainText('EUR 23.78 / 100 EA');
  await expect(main).not.toContainText(' / 1 EA');
  await expect(main).not.toContainText('Sales could not verify this order');
  expect(unexpected).toEqual([]);
});

test('fixture: Sales keeps the offered version separate from product revisions and rejects invalid evidence', async ({
  page,
  baseURL,
}) => {
  const [first, second] = multi.lines;
  const { product_revision: _omitted, ...goods } = second;
  const version = {
    article_id: '68000000-0000-4000-8000-000000000001',
    version_id: '68000000-0000-4000-8000-000000000002',
    label: 'v1.7',
  };
  let offered = { ...goods, article_version: version };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    (route, url) => {
      if (
        route.request().method() !== 'GET' ||
        url.pathname !== '/v1/sales/order-directory'
      )
        return;
      const order = { ...multi, lines: [offered, first] };
      return route.fulfill({
        json: {
          items: [{ order_number: 'SO-00000101', order }],
          next_after: null,
        },
      });
    },
  );
  const main = page.getByRole('main');
  await visit(page, '/sales/orders');
  await expect(main).toContainText('NM-2000 v1.7 · 1,500 EA');
  await visit(page, detail(multi.id));
  await expect(main).toContainText('NM-2000 v1.7');
  await expect(main).toContainText('NM-1000 / A');
  for (const bad of [
    { ...goods, article_version: { ...version, label: 'v01.7' } },
    { ...goods, article_version: { ...version, version_id: '' } },
    { ...second, article_version: version },
  ]) {
    await visit(page, '/');
    await expect(page.locator('.search-home-input')).toBeVisible();
    offered = bad;
    await visit(page, detail(multi.id));
    await expect(main).toContainText('Sales could not verify this order');
    await expect(main).not.toContainText('NM-2000');
  }
  expect(unexpected).toEqual([]);
});

test('fixture: change and cancel send the reviewed revision, retry with the same command and read the order again', async ({
  page,
  baseURL,
}) => {
  let current: Record<string, unknown> = multi;
  const commands: { path: string; body: Record<string, unknown> }[] = [];
  const answers: ((route: Route) => Promise<void>)[] = [];
  let reads = 0;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read', 'sales.order.change', 'sales.order.cancel'],
    (route, url) => {
      const method = route.request().method();
      if (method === 'GET' && url.pathname === '/v1/sales/order-directory') {
        reads += 1;
        return route.fulfill({
          json: {
            items: [{ order_number: 'SO-00000101', order: current }],
            next_after: null,
          },
        });
      }
      if (
        method === 'POST' &&
        url.pathname.startsWith(`/v1/sales/orders/${multi.id}/`)
      ) {
        commands.push({
          path: url.pathname,
          body: route.request().postDataJSON(),
        });
        const answer = answers.shift();
        return answer ? answer(route) : route.fulfill({ status: 500 });
      }
      return undefined;
    },
  );
  await visit(page, detail(multi.id));
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'SO-00000101' }),
  ).toBeVisible();
  await main.getByRole('button', { name: 'Change order' }).click();
  const change = main.getByRole('form', { name: 'Change order' });
  const save = change.getByRole('button', { name: 'Save change' });
  await save.click();
  await expect(main).toContainText('Nothing changed yet.');
  const gripper = change.getByLabel('Pieces · Gripper module');
  await gripper.fill('1001');
  await save.click();
  await expect(main).toContainText('Enter whole pieces from 1 to 1000');
  expect(commands).toHaveLength(0);

  await gripper.fill('1000');
  await change.getByLabel('Requested delivery date').fill('2027-02-15');
  answers.push((route) => route.fulfill({ status: 503 }));
  await save.click();
  await expect(main).toContainText('Sales did not confirm the result.');
  const changed = {
    ...multi,
    revision: 4,
    delivery_date: '2027-02-15',
    lines: [
      multi.lines[0],
      line(
        multi.lines[1].id,
        'NM-2000',
        'Gripper module',
        '1000',
        '1.25',
        '1250.00',
      ),
    ],
  };
  answers.push((route) => {
    current = changed;
    return route.fulfill({ json: changed });
  });
  const before = reads;
  await save.click();
  await expect(main).toContainText('Feb 15, 2027');
  await expect(main.getByRole('row', { name: /Gripper module/ })).toContainText(
    '1,000 EA',
  );
  expect(reads).toBe(before + 1);
  expect(commands).toHaveLength(2);
  const [first, second] = commands;
  expect(first.path).toBe(`/v1/sales/orders/${multi.id}/change`);
  expect(second.body).toEqual(first.body);
  expect(first.body).toEqual({
    command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    expected_revision: 3,
    delivery_date: '2027-02-15',
    lines: [
      { id: multi.lines[0].id, quantity: { value: '2', unit: 'EA' } },
      { id: multi.lines[1].id, quantity: { value: '1000', unit: 'EA' } },
    ],
  });

  await main
    .locator('#sales-order-facts')
    .getByRole('button', { name: 'More actions' })
    .click();
  await main.getByRole('button', { name: 'Cancel order' }).click();
  const cancel = main.getByRole('form', { name: 'Cancel order' });
  const confirm = cancel.getByRole('button', { name: 'Cancel this order' });
  await confirm.click();
  await expect(main).toContainText('Enter a reason of at most 500 characters.');
  await cancel.getByLabel('Reason').fill('Customer withdrew the order.');
  answers.push((route) => route.fulfill({ status: 409 }));
  await confirm.click();
  await expect(main).toContainText('The order changed in the meantime.');
  expect(commands[2]).toEqual({
    path: `/v1/sales/orders/${multi.id}/cancellation`,
    body: {
      command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      expected_revision: 4,
      reason: 'Customer withdrew the order.',
    },
  });
  expect(commands[2].body['command_id']).not.toBe(first.body['command_id']);
  await main.getByRole('button', { name: 'Read order again' }).last().click();
  await expect(main.getByRole('form', { name: 'Cancel order' })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('mock profile: multi-line and cancelled orders in the NovaMotion sandbox', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_STOCK_RUN_MOCK_E2E !== '1',
    'Run with npm run start:mock.',
  );
  await page.goto('/__mock');
  await page
    .getByRole('combobox', { name: 'Scenario', exact: true })
    .selectOption('normal');
  await page.getByRole('button', { name: 'Apply and reset' }).click();
  await page.getByRole('link', { name: 'Return to Workspace' }).click();
  await page.goto('/sales/orders');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Workspace access' }).click();
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await expect(main.getByRole('row', { name: /SO-00000002/ })).toContainText(
    'NM-SENSOR (A) · 20 EA',
  );
  await expect(main.getByRole('row', { name: /SO-00000003/ })).toContainText(
    'Cancelled',
  );
  await main.getByRole('link', { name: 'SO-00000002' }).click();
  await expect(
    main.getByRole('table', { name: 'Order lines' }).getByRole('row'),
  ).toHaveCount(3);
  await expect(main).toContainText('EUR 1,151.11');
  const popup = page.waitForEvent('popup');
  await main.getByRole('button', { name: 'Open order confirmation' }).click();
  await popup;
});

test('fixture: a change adds a new line from the catalog with an optional price and discount', async ({
  page,
  baseURL,
}) => {
  const bodies: Record<string, unknown>[] = [];
  let productReads = 0;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read', 'sales.order.change', 'manufacturing.plan.read'],
    (route, url) => {
      const method = route.request().method();
      if (method === 'GET' && url.pathname === '/v1/sales/order-directory')
        return route.fulfill({
          json: {
            items: [{ order_number: 'SO-00000101', order: multi }],
            next_after: null,
          },
        });
      if (method === 'GET' && url.pathname === '/v1/manufacturing/products') {
        productReads += 1;
        return route.fulfill({
          json: [
            {
              sku: 'NM-3000',
              revision: 'B',
              name: 'Linear axis',
              price_eur: '980.00',
            },
          ],
        });
      }
      if (
        method === 'POST' &&
        url.pathname === `/v1/sales/orders/${multi.id}/change`
      ) {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ status: 422 });
      }
      return undefined;
    },
  );
  await visit(page, detail(multi.id));
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Change order' }).click();
  const change = main.getByRole('form', { name: 'Change order' });
  await change.getByRole('button', { name: 'Add line' }).click();
  const added = change.getByRole('group', { name: 'New line 1' });
  await expect(added.getByLabel('Article')).toContainText(
    'NM-3000 · Linear axis (B) · EUR 980.00',
  );
  const save = change.getByRole('button', { name: 'Save change' });
  await save.click();
  await expect(main).toContainText('Choose an article for every new line');
  await added.getByLabel('Article').selectOption('NM-3000@B');
  await added.getByLabel('Pieces').fill('3');
  await added.getByLabel('Unit price in EUR (optional)').fill('950,5');
  await added.getByLabel('Line discount in % (optional)').fill('5');
  // Sales changes kept lines only within 1–1000 EA.
  await save.click();
  await expect(main).toContainText('Enter whole pieces from 1 to 1000');
  await change.getByLabel('Pieces · Gripper module').fill('1000');
  await save.click();
  await expect(main).toContainText('Sales refused the command');
  expect(productReads).toBe(1);
  expect(bodies).toEqual([
    {
      command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      expected_revision: 3,
      lines: [
        { id: multi.lines[0].id, quantity: { value: '2', unit: 'EA' } },
        { id: multi.lines[1].id, quantity: { value: '1000', unit: 'EA' } },
        {
          sku: 'NM-3000',
          product_revision: 'B',
          quantity: { value: '3', unit: 'EA' },
          unit_price: {
            amount: '950.5',
            currency: 'EUR',
            per: { value: '1', unit: 'EA' },
          },
          discount_percent: '5',
        },
      ],
    },
  ]);
  expect(unexpected).toEqual([]);
});
