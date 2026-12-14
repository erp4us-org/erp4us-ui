import { expect, test } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';
import { openWorkspaceSearch } from './support/workspace-search';

// The central search must keep each page's own link rules: pages that accept
// only their scope keep the search in memory instead of adding `q`.
const scopeQuery = `tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const denied =
  'This link does not identify a company and organization where you have permission to open this record.';
const orderId = '00000002-0000-4000-8000-000000000001';
const lineId = '00000003-0000-4000-8000-000000000001';
const number = 'PO-00000001';
const purchaseOrder = {
  plan_id: '00000001-0000-4000-8000-000000000001',
  batch_id: '00000005-0000-4000-8000-000000000001',
  issued_at: '2026-12-10T09:46:40Z',
  state: 'issued',
  currency: 'EUR',
  purchase_order_number: number,
  order: {
    purchase_order_id: orderId,
    supplier: {
      id: '00000004-0000-4000-8000-000000000001',
      code: 'FIX-SUP',
      name: 'Reference Supplier',
    },
    total: '8.00',
    lines: [
      {
        purchase_line_id: lineId,
        sku: 'FIX-A',
        revision: 'A',
        unit: 'EA',
        pieces: '4',
        unit_price: '2.00',
        line_total: '8.00',
      },
    ],
  },
  receipt_evidence: [
    {
      purchase_line_id: lineId,
      state: 'unknown',
      received_pieces: null,
      through_receipt_sequence: null,
      projected_at: null,
    },
  ],
};
const warehouse = {
  id: '49e7372b-0b8d-4363-b610-99ce38348825',
  code: 'A-MAIN',
  name: 'Main store',
  active: true,
  revision: 1,
  linked_existing: true,
};

test('fixture: searching purchase orders from the header keeps the scoped link; an order number opens the order', async ({
  page,
  baseURL,
}) => {
  const reads: Record<string, string>[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['procurement.purchase-order.read'],
    async (route, url) => {
      if (
        `${route.request().method()} ${url.pathname}` !==
        'GET /v1/procurement/purchase-orders'
      )
        return undefined;
      const query = Object.fromEntries(url.searchParams);
      reads.push(query);
      const match =
        !query['supplier_code'] || query['supplier_code'] === 'FIX-SUP';
      return route.fulfill({
        json: { items: match ? [purchaseOrder] : [], next_cursor: null },
      });
    },
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Purchase orders' })
    .click();
  await expect(page.getByRole('link', { name: number })).toBeVisible();

  await expect(
    page.getByRole('button', { name: 'Search Purchase orders' }),
  ).toBeVisible();
  let goal = await openWorkspaceSearch(page);
  await page.locator('#directory-search-by').selectOption('supplier');
  await goal.fill('FIX-SUP');
  await goal.press('Enter');
  await expect
    .poll(() => reads.at(-1))
    .toEqual(expect.objectContaining({ supplier_code: 'FIX-SUP' }));
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.getByText(denied)).toHaveCount(0);
  await expect(page.getByRole('link', { name: number })).toBeVisible();

  // The exact number is a goal, not a page filter, and opens the order.
  goal = await openWorkspaceSearch(page);
  await goal.fill(number);
  await goal.press('Enter');
  await expect(page).toHaveURL(`/purchase-orders/${number}?${scopeQuery}`);
  await expect(page.getByRole('heading', { name: number })).toBeVisible();

  // The German goal reaches the same directory.
  goal = await openWorkspaceSearch(page);
  await goal.fill('Bestellungen finden');
  await goal.press('Enter');
  await expect(page).toHaveURL(`/purchase-orders?${scopeQuery}`);
  expect(unexpected).toEqual([]);
});

test('fixture: searching warehouses by name from the header keeps the scoped link', async ({
  page,
  baseURL,
}) => {
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['inventory.warehouse.read'],
    async (route, url) => {
      if (
        `${route.request().method()} ${url.pathname}` !==
        'GET /v1/inventory/warehouses'
      )
        return undefined;
      return route.fulfill({ json: { rows: [warehouse], next_after: null } });
    },
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Warehouses' })
    .click();
  await expect(page.getByText(warehouse.name).first()).toBeVisible();
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Main');
  await goal.press('Enter');
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.getByText(denied)).toHaveCount(0);
  await expect(page.getByText(warehouse.name).first()).toBeVisible();
  expect(unexpected).toEqual([]);
});
