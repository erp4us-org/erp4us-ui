import { expect, test } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';
import {
  closeWorkspaceSearch,
  openWorkspaceSearch,
  searchPage,
  workspaceSearchDialog,
} from './support/workspace-search';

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

test('fixture: repeated directory visits and verified records are suggested once, and reset keeps recent records', async ({
  page,
  baseURL,
}) => {
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['procurement.purchase-order.read'],
    (route, url) => {
      if (route.request().method() !== 'GET') return undefined;
      if (
        url.pathname ===
        `/v1/procurement/proposals/by-plan/${purchaseOrder.plan_id}/purchase-orders`
      )
        return route.fulfill({ status: 404 });
      if (url.pathname === '/v1/procurement/purchase-orders')
        return route.fulfill({
          json: { items: [purchaseOrder], next_cursor: null },
        });
      return undefined;
    },
  );
  const nav = page.getByRole('navigation', { name: 'Modules' });
  const main = page.getByRole('main');
  const dialog = workspaceSearchDialog(page);
  const frequent = dialog.getByRole('listbox', { name: 'Frequently used' });
  for (let visit = 1; visit <= 2; visit++) {
    await nav.getByRole('link', { name: 'Purchase orders' }).click();
    await main.getByRole('link', { name: number }).click();
    await expect(main.getByRole('heading', { name: number })).toBeVisible();
    await nav.getByRole('link', { name: 'Workspace', exact: true }).click();
    await openWorkspaceSearch(page);
    if (visit === 1) {
      await expect(frequent).toHaveCount(0);
      await closeWorkspaceSearch(page);
    }
  }
  await expect(frequent.getByRole('option')).toHaveCount(2);
  await expect(frequent).toContainText(number);
  await expect(
    dialog.getByRole('option').filter({ hasText: number }),
  ).toHaveCount(1);
  const saved = () =>
    page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('erp4us.search.'))
        .map((key) => localStorage.getItem(key)),
    );
  expect(await saved()).toEqual(['["purchase-orders","purchase-orders"]']);
  await dialog
    .getByRole('button', { name: 'Reset frequently used suggestions' })
    .press('Enter');
  await expect(frequent).toHaveCount(0);
  await expect(dialog.getByRole('combobox')).toBeFocused();
  await expect(
    dialog.getByRole('listbox', { name: 'Recently opened' }),
  ).toContainText(number);
  expect(await saved()).toEqual(['[]']);
  expect(unexpected).toEqual([]);
});

test('fixture: stored preferences cannot suggest a denied area or an arbitrary route', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(({ tenant_id, organization_id }) => {
    const key = `erp4us.search.areas.${tenant_id}.${organization_id}.b068aac8-d2e9-4eba-bd35-d0fbadc70d34`;
    localStorage.setItem(
      key,
      JSON.stringify([
        'products',
        'products',
        '/other',
        '/other',
        'warehouse',
        'warehouse',
      ]),
    );
  }, scope);
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['inventory.warehouse.read'],
    (route, url) =>
      url.pathname === '/v1/inventory/warehouses'
        ? route.fulfill({ json: { rows: [warehouse], next_after: null } })
        : undefined,
  );
  const input = await openWorkspaceSearch(page);
  const options = workspaceSearchDialog(page)
    .getByRole('listbox', { name: 'Frequently used' })
    .getByRole('option');
  await expect(options).toHaveCount(1);
  await expect(options).toHaveAccessibleName('Warehouses');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.getByText(warehouse.name).first()).toBeVisible();
  expect(unexpected).toEqual([]);
});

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
    page.getByRole('button', { name: 'Search purchase orders' }),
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
  await searchPage(page, 'main');
  const input = await openWorkspaceSearch(page);
  await input.fill('');
  const frequent = workspaceSearchDialog(page).getByRole('listbox', {
    name: 'Frequently used',
  });
  await expect(frequent.getByRole('option')).toHaveCount(1);
  await expect(frequent).toContainText('main');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('main');
  await expect(input).toBeFocused();
  await closeWorkspaceSearch(page);
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await expect(page.locator('.search-home-input')).toBeVisible();
  await openWorkspaceSearch(page);
  await expect(frequent).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
