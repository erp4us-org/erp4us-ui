import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import {
  closeWorkspaceSearch,
  openWorkspaceSearch,
  workspaceSearchDialog,
} from './support/workspace-search';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  personalSettings,
  selectCompanyScope,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '8af68084-19d6-4e31-8203-f9f4708b9bee';
const plan = '00000001-0000-4000-8000-000000000001';
const orderId = '00000002-0000-4000-8000-000000000001';
const lineId = '00000003-0000-4000-8000-000000000001';
const otherLineId = '00000003-0000-4000-8000-000000000002';
const supplierId = '00000004-0000-4000-8000-000000000001';
const batch = '00000005-0000-4000-8000-000000000001';
const number = 'PO-00000001';
const salesOrder = '00000006-0000-4000-8000-000000000001';
const salesLine = '00000007-0000-4000-8000-000000000001';
const order = {
  plan_id: plan,
  batch_id: batch,
  issued_at: '2026-03-20T09:46:40Z',
  state: 'issued',
  currency: 'EUR',
  purchase_order_number: number,
  order: {
    purchase_order_id: orderId,
    supplier: { id: supplierId, code: 'FIX-SUP', name: 'Historic Supplier' },
    total: '12.00',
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
      {
        purchase_line_id: otherLineId,
        sku: 'FIX-B',
        revision: null,
        unit: 'EA',
        pieces: '2',
        unit_price: '2.00',
        line_total: '4.00',
      },
    ],
  },
  receipt_evidence: [
    {
      purchase_line_id: otherLineId,
      state: 'unknown',
      received_pieces: null,
      through_receipt_sequence: null,
      projected_at: null,
    },
    {
      purchase_line_id: lineId,
      state: 'observed',
      received_pieces: '1',
      through_receipt_sequence: 2,
      projected_at: '2026-03-21T09:46:40Z',
    },
  ],
};

async function signIn(page: Page, grants: string[]) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '2fe61841-322a-452b-8663-88c08a69ce61',
        grants: [organization, otherOrganization].map((organization_id) => ({
          tenant_id: tenant,
          organization_id,
          permissions: grants,
        })),
      },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-directory-demo');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectCompanyScope(
    page.getByLabel('Company and organization'),
    tenant,
    organization,
  );
}

test('Today opens the matching owner filter, keeps favorites in scope and distinguishes missing evidence from zero', async ({
  page,
}) => {
  const permission = 'procurement.purchase-order.read';
  const restricted = '717b620a-dd7a-4a05-aa8d-22d4cfda59f4';
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '2fe61841-322a-452b-8663-88c08a69ce61',
        display_name: 'Alex Meyer',
        grants: [organization, otherOrganization, restricted].map(
          (organization_id) => ({
            tenant_id: tenant,
            organization_id,
            permissions:
              organization_id === restricted
                ? ['master-data.article.read']
                : [permission],
          }),
        ),
      },
    }),
  );
  const attention = (overdue: number, unconfirmed: number) => ({
    items: [
      {
        key: 'overdue_purchase_orders',
        count: overdue,
        filter: { overdue: true },
      },
      {
        key: 'unconfirmed_purchase_orders',
        count: unconfirmed,
        filter: { unconfirmed: true },
      },
    ],
  });
  const scopes: string[] = [];
  let response = 200;
  await page.route('**/v1/workspace/attention-today', (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    const scope = request.headers()['x-erp4us-organization'];
    scopes.push(scope);
    return route.fulfill({
      status: response,
      json: scope === organization ? attention(0, 2) : attention(0, 0),
    });
  });
  const requests: URLSearchParams[] = [];
  await page.route('**/v1/procurement/order-purchase-orders?*', (route) => {
    requests.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { items: [], next_cursor: null } });
  });
  await page.route('**/v1/procurement/purchase-orders?*', (route) =>
    route.fulfill({ json: { items: [order], next_cursor: null } }),
  );
  await connectStockReader(page, 'synthetic-today', undefined, {
    workspaceAttention: true,
  });
  const picker = page.getByLabel('Company and organization');
  await selectCompanyScope(picker, tenant, organization);
  const home = page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Workspace', exact: true });
  await home.click();
  const main = page.getByRole('main');
  const today = main.getByRole('region', { name: 'Today' });
  await expect(
    main.getByRole('heading', {
      name: /^Good (morning|afternoon|evening), Alex$/,
    }),
  ).toBeVisible();
  await expect(today.getByRole('link')).toHaveCount(1);
  const link = today.getByRole('link', {
    name: /2 Purchase orders awaiting supplier confirmation/,
  });
  await expect(link).toHaveAttribute(
    'href',
    `/purchase-orders?tenant=${tenant}&organization=${organization}&view=unconfirmed`,
  );
  const readsOnHome = scopes.length;
  const search = await openWorkspaceSearch(page);
  const dialog = workspaceSearchDialog(page);
  const options = dialog.getByRole('listbox').getByRole('option');
  await expect(options).toHaveCount(1);
  await expect(options).toHaveAccessibleName(
    '2 Purchase orders awaiting supplier confirmation',
  );
  await search.press('ArrowDown');
  await expect(options).toHaveAttribute('aria-selected', 'true');
  expect(scopes).toHaveLength(readsOnHome);
  await search.press('Enter');
  await expect(page).toHaveURL(
    `/purchase-orders?tenant=${tenant}&organization=${organization}&view=unconfirmed`,
  );
  await expect(
    main.getByText('No open purchase orders are awaiting confirmation.'),
  ).toBeVisible();
  expect(requests.map((params) => Object.fromEntries(params))).toEqual([
    { limit: '50', unconfirmed: 'true' },
  ]);
  await main
    .getByRole('button', {
      name: /Remove filter: Awaiting supplier confirmation/,
    })
    .click();
  await expect(page).not.toHaveURL(/view=/);
  await main.getByRole('link', { name: number }).click();
  await expect(main.getByRole('heading', { name: number })).toBeVisible();
  await home.click();
  const recent = main.getByRole('region', { name: 'Recently opened' });
  await expect(recent).toBeVisible();
  await openWorkspaceSearch(page);
  await expect(
    dialog.getByRole('listbox', { name: 'Recently opened' }),
  ).toContainText(number);
  await closeWorkspaceSearch(page);
  await recent.getByRole('button', { name: /Add to favorites/ }).press('Enter');
  const favorites = main.getByRole('region', { name: 'Favorites' });
  await expect(favorites.getByRole('link')).toHaveAttribute(
    'href',
    `/purchase-orders/${number}?tenant=${tenant}&organization=${organization}`,
  );
  await expect(recent).toHaveCount(0);
  await openWorkspaceSearch(page);
  await expect(
    dialog.getByRole('listbox', { name: 'Favorites' }),
  ).toContainText(number);
  await expect(options.filter({ hasText: number })).toHaveCount(1);
  await options.filter({ hasText: number }).click();
  await expect(main.getByRole('heading', { name: number })).toBeVisible();
  await openWorkspaceSearch(page);
  await expect(options.filter({ hasText: number })).toHaveCount(0);
  await closeWorkspaceSearch(page);
  await home.click();
  await expect(favorites).toBeVisible();
  await link.press('Enter');
  await expect(
    main.getByText('No open purchase orders are awaiting confirmation.'),
  ).toBeVisible();
  const readsOnList = scopes.length;
  await openWorkspaceSearch(page);
  await expect(options).toHaveCount(1);
  await expect(options).toContainText(number);
  expect(scopes).toHaveLength(readsOnList);
  await closeWorkspaceSearch(page);
  await home.click();
  await expect(favorites).toBeVisible();
  await selectCompanyScope(picker, tenant, otherOrganization);
  await expect.poll(() => scopes.at(-1)).toBe(otherOrganization);
  await expect(today).toContainText('Nothing needs your attention right now.');
  await expect(today.getByRole('link')).toHaveCount(0);
  await expect(main).not.toContainText(number);
  await openWorkspaceSearch(page);
  await expect(options).toHaveCount(0);
  await closeWorkspaceSearch(page);
  response = 503;
  await selectCompanyScope(picker, tenant, organization);
  await expect(today).toContainText('Some counts could not be loaded.');
  await expect(main).not.toContainText(number);
  response = 403;
  await today.getByRole('button', { name: 'Try again' }).click();
  // A denied count is not zero: Today says nothing rather than "nothing".
  await expect(today).toHaveCount(0);
  await openWorkspaceSearch(page);
  await expect(options).toHaveCount(0);
  await closeWorkspaceSearch(page);
  await selectCompanyScope(picker, tenant, restricted);
  await expect(today).toHaveCount(0);
  expect(scopes).not.toContain(restricted);
});

test('Purchase directory disambiguates receipt evidence, preserves scoped links, and supports keyboard and narrow layouts', async ({
  page,
}, testInfo) => {
  const reads: URLSearchParams[] = [];
  await page.route('**/v1/procurement/purchase-orders?*', (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    reads.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { items: [order], next_cursor: null } });
  });
  // Procurement's issued batch names the sales order line it was planned for.
  await page.route(
    `**/v1/procurement/proposals/by-plan/${plan}/purchase-orders`,
    (route) => {
      expect(route.request().method()).toBe('GET');
      return route.fulfill({
        json: {
          batch_id: batch,
          plan_id: plan,
          proposal_id: '00000008-0000-4000-8000-000000000001',
          order_id: salesOrder,
          line_id: salesLine,
          terms_revision: 1,
          policy_id: '00000009-0000-4000-8000-000000000001',
          policy_revision: 1,
          state: 'issued',
          currency: 'EUR',
          total: '12.00',
          issued_at: order.issued_at,
          purchase_orders: [order.order],
        },
      });
    },
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, [
    'procurement.purchase-order.read',
    'master-data.partner.read',
    'sales.order.read',
    'inventory.reservation.read',
  ]);
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Purchase orders' })
    .press('Enter');
  await expect(page.getByRole('link', { name: number })).toBeVisible();
  // The directory lends the central search its "search by" field.
  const goal = await openWorkspaceSearch(page);
  await page.locator('#directory-search-by').selectOption('supplier');
  await goal.fill('FIX-SUP');
  await goal.press('Enter');
  await expect(
    page
      .getByRole('list', { name: 'Active filters' })
      .getByRole('button', { name: 'Remove filter: “FIX-SUP”' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: number })).toBeVisible();
  await expect
    .poll(() => reads.length > 1 && Object.fromEntries(reads[1]))
    .toEqual({
      supplier_code: 'FIX-SUP',
      state: 'issued',
      limit: '10',
    });
  await captureDesignReference(
    page,
    testInfo,
    'purchase-directory-fixture-desktop',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: number }).press('Enter');
  await expect(page.getByRole('heading', { name: number })).toBeVisible();
  expect(Object.fromEntries(reads[2])).toEqual({
    purchase_order_number: number,
    limit: '2',
  });
  const table = page.getByRole('table', { name: 'Issued lines' });
  const observed = table.getByRole('row').filter({ hasText: 'FIX-A' });
  await expect(observed).toContainText('4 EA');
  await expect(observed).toContainText('1 of 4 EA');
  await expect(
    table.getByRole('row').filter({ hasText: 'FIX-B' }),
  ).toContainText('No receipt recorded yet');
  await expect(
    page.getByRole('link', { name: 'Historic Supplier' }),
  ).toHaveAttribute(
    'href',
    `/partners/${supplierId}?tenant=${tenant}&organization=${organization}&role=supplier`,
  );
  await expect(page.getByRole('button', { name: /Open article/ })).toHaveCount(
    0,
  );
  // The need stage leads to the issued batch, as does the provenance.
  const flow = page.getByRole('navigation', { name: 'Purchase order steps' });
  await expect(flow.getByRole('link', { name: /Need/ })).toHaveAttribute(
    'href',
    `/issued-purchases/${plan}/${batch}?tenant=${tenant}&organization=${organization}`,
  );
  // The receipt stage and the facts lead to the planned sales order line.
  await expect(
    flow.getByRole('link', { name: /Goods receipt/ }),
  ).toHaveAttribute(
    'href',
    `/sales/orders/${salesOrder}/reservations/${salesLine}?tenant=${tenant}&organization=${organization}`,
  );
  await expect(
    page.getByRole('link', { name: 'Saved customer order' }),
  ).toHaveAttribute(
    'href',
    `/sales/orders/${salesOrder}?tenant=${tenant}&organization=${organization}`,
  );
  await expect(flow.locator('[aria-current="step"]')).toHaveText(
    /Purchase order\s*·\s*recorded as done/,
  );
  await page.getByText('Technical IDs', { exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Open issued batch' }),
  ).toHaveAttribute(
    'href',
    `/issued-purchases/${plan}/${batch}?tenant=${tenant}&organization=${organization}`,
  );
  await page.getByText('Technical IDs', { exact: true }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await setWorkspaceLanguage(page, 'de');
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Farbschema').selectOption('dark');
  await settings.click();
  const lines = page.getByRole('table', { name: 'Ausgelöste Positionen' });
  await expect(lines.getByRole('row', { name: /FIX-A/ })).toBeVisible();
  const action = lines.getByRole('link', { name: /FIX-A/ }).last();
  await action.focus();
  await expect(action).toBeFocused();
  await expect(action).toBeInViewport();
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await captureDesignReference(
    page,
    testInfo,
    'purchase-detail-fixture-mobile',
  );
  expect(
    await lines.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);

  // A line opens the supplier's confirmation with what the order says.
  await setWorkspaceLanguage(page, 'en');
  await page
    .getByRole('link', { name: 'Review delivery dates: FIX-A' })
    .click();
  await expect(page.getByRole('main')).toContainText(
    `${number} · FIX-A · Historic Supplier, 4 EA ordered`,
  );
  await expect(page.getByLabel('Supplier code')).toHaveValue('FIX-SUP');
  await expect(page.getByLabel('Entered quantity')).toHaveValue('4');
});

test('Purchase directory distinguishes old owner, denied, empty and stale context', async ({
  page,
}) => {
  let response = 404;
  const scopes: string[] = [];
  await page.route('**/v1/procurement/purchase-orders?*', (route) => {
    const scope = route.request().headers()['x-erp4us-organization'];
    scopes.push(scope);
    return route.fulfill({
      status: response,
      json: { items: scope === organization ? [order] : [], next_cursor: null },
    });
  });
  await signIn(page, ['procurement.purchase-order.read']);
  await page.getByRole('link', { name: 'Purchase orders' }).click();
  await expect(
    page.getByText('The purchase order directory is unavailable.'),
  ).toBeVisible();
  response = 200;
  await page.getByRole('button', { name: 'Retry purchase order read' }).click();
  await page.getByRole('link', { name: number }).click();
  await expect(page.getByRole('heading', { name: number })).toBeVisible();
  await expect(page.getByText('Historic Supplier')).toBeVisible();
  const scope = page.getByLabel('Company and organization');
  await selectCompanyScope(scope, tenant, otherOrganization);
  await expect(page.getByText('Historic Supplier')).toHaveCount(0);
  await expect(
    page.getByText(/select.*company and organization/i).first(),
  ).toBeVisible();
  expect(scopes).toEqual([organization, organization, organization]);

  // The module comes first; its own list entry follows below it.
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Purchase orders' })
    .first()
    .click();
  await expect(
    page.getByText('No issued orders match these filters in this scope.'),
  ).toBeVisible();
  response = 403;
  const goal = await openWorkspaceSearch(page);
  await goal.press('Enter');
  await expect(
    page.getByText('Purchase order access was denied or your session expired.'),
  ).toBeVisible();
  expect(scopes).toEqual([
    organization,
    organization,
    organization,
    otherOrganization,
    otherOrganization,
  ]);
});
