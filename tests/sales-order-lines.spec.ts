import { expect, test, type Page } from '@playwright/test';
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
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  const multiRow = main.getByRole('row', { name: /SO-00000101/ });
  await expect(multiRow).toContainText('NM-1000 (A) · 2 EA');
  await expect(multiRow).toContainText('NM-2000 (A) · 1500 EA');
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
  await expect(first).toContainText('10 %');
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
  await expect(main).toContainText('Document discount (5 %)');
  await expect(main).toContainText('− EUR 317.85');
  await expect(main).toContainText('EUR 6,039.15');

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
