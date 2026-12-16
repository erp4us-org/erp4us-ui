import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';
import {
  automationScope,
  openFixtureWorkspace,
  scope,
} from './walkthrough/fixture';

const order = '10000000-0000-4000-8000-000000000001';
const line = '10000000-0000-4000-8000-000000000002';
const event = '10000000-0000-4000-8000-000000000003';
const warehouse = '10000000-0000-4000-8000-000000000004';
const bin = '10000000-0000-4000-8000-000000000005';
const url = `/sales/orders/${order}/warehouse-allocation/${line}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const endpoint = `/v1/inventory/order-admissions/${order}/${line}`;
const settlementEndpoint = `${endpoint}/settlement`;
const warehousePath = `/v1/inventory/warehouses/${warehouse}`;
const layout = {
  id: warehouse,
  code: 'NORTH',
  name: 'North warehouse',
  active: true,
  revision: 3,
  linked_existing: false,
};
const sales = {
  id: order,
  status: 'confirmed',
  revision: 2,
  confirmation_event_id: event,
  customer: {
    id: '10000000-0000-4000-8000-000000000006',
    code: 'CUS-ATLAS',
    name: 'Atlas Handling',
  },
  line: {
    id: line,
    sku: 'NM-1000',
    name: 'Modular handling system',
    product_revision: 'A',
    unit: 'EA',
    pieces: '10',
    unit_price: '20.00',
  },
  currency: 'EUR',
  total: '200.00',
};
const permissions = [
  'sales.order.read',
  'inventory.reservation.read',
  'inventory.warehouse.read',
];
const writer = 'inventory.warehouse-stock.reserve';

async function setup(
  page: Page,
  baseURL: string | undefined,
  options: {
    readOnly?: boolean;
    reject?: number;
    started?: number;
    zero?: boolean;
    settlement?: 'open' | 'lost' | 'stale' | 'legacy' | 'denied' | 'invalid';
    reservation?: { requested: string; reserved: string; outstanding: string };
  } = {},
) {
  const writes: unknown[] = [];
  const settlementWrites: unknown[] = [];
  let saved =
    options.zero || (options.settlement && options.settlement !== 'legacy');
  let reads = 0;
  let currentRevision = 5;
  let terminal: object | null = null;
  let dropRead = false;
  const admitted = {
    order_id: order,
    line_id: line,
    order_revision: 2,
    confirmation_event_id: event,
    warehouse_id: warehouse,
    warehouse_revision: 3,
    sku: sales.line.sku,
    product_revision: 'A',
    unit: 'EA',
    requested: '10',
    allocated: options.zero ? '0' : '4',
    shortage: options.zero ? '10' : '6',
    commitments: options.zero ? [] : [{ location_id: bin, quantity: '4' }],
  };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    options.readOnly
      ? permissions
      : [
          ...permissions,
          options.settlement ? 'inventory.warehouse-stock.settle' : writer,
        ],
    (route, target) => {
      switch (target.pathname) {
        case '/v1/sales/orders':
          return route.fulfill({ json: { items: [sales], next_after: null } });
        case `/v1/sales/orders/${order}`:
          return route.fulfill({ json: sales });
        case '/v1/inventory/warehouses':
          return route.fulfill({
            json: {
              rows: [
                { ...layout, id: bin, code: 'CLOSED', active: false },
                layout,
              ],
              next_after: null,
            },
          });
        case warehousePath:
          return route.fulfill({ json: layout });
        case `${warehousePath}/locations`:
          return route.fulfill({
            json: {
              warehouse_revision: 3,
              next_after: null,
              rows: [
                {
                  id: bin,
                  parent_id: null,
                  code: 'A',
                  name: 'Assembly bin',
                  active: true,
                },
              ],
            },
          });
        case settlementEndpoint: {
          if (!options.settlement) return route.fulfill({ status: 404 });
          if (options.settlement === 'legacy')
            return route.fulfill({ status: 409 });
          if (options.settlement === 'denied')
            return route.fulfill({ status: 403 });
          if (route.request().method() === 'GET') {
            if (dropRead) {
              dropRead = false;
              return route.fulfill({ status: 503 });
            }
            return route.fulfill({
              json: {
                admission:
                  options.settlement === 'invalid'
                    ? { ...admitted, confirmation_event_id: warehouse }
                    : admitted,
                current_warehouse_revision: currentRevision,
                settlement: terminal,
              },
            });
          }
          const intent = route.request().postDataJSON() as { action: string };
          settlementWrites.push(intent);
          if (options.settlement === 'stale' && settlementWrites.length === 1) {
            currentRevision++;
            return route.fulfill({ status: 409 });
          }
          const consume = intent.action === 'consume';
          terminal ??= {
            actor: 'b068aac8-d2e9-4eba-bd35-d0fbadc70d34',
            recorded_at: '2026-12-12T10:15:00Z',
            intent,
            quantity: admitted.allocated,
            physical_delta: consume ? '-4' : '0',
            effects: options.zero
              ? []
              : [
                  {
                    location_id: bin,
                    physical_delta: consume ? '-4' : '0',
                    held_delta: '-4',
                    free_delta: consume ? '0' : '4',
                  },
                ],
          };
          if (options.settlement === 'lost' && settlementWrites.length === 1) {
            dropRead = true;
            return route.abort('connectionreset');
          }
          return route.fulfill({
            status: settlementWrites.length === 1 ? 201 : 200,
            json: terminal,
          });
        }
        case endpoint:
          if (route.request().method() === 'GET') {
            reads++;
            if (options.started)
              return route.fulfill({ status: options.started });
            if (writes.length === 1 && !options.reject)
              return route.fulfill({ status: 503 });
            return saved
              ? route.fulfill({ json: admitted })
              : route.fulfill({ status: 404 });
          }
          if (route.request().method() !== 'PUT') return undefined;
          writes.push(route.request().postDataJSON());
          if (options.reject) return route.fulfill({ status: options.reject });
          saved = true;
          return writes.length === 1
            ? route.abort('connectionreset')
            : route.fulfill({ json: admitted });
        // The order's supply card reads the line reservation.
        case `/v1/inventory/reservations/${order}/${line}`:
          return route.fulfill(
            options.reservation
              ? {
                  json: {
                    order_id: order,
                    line_id: line,
                    warehouse_id: warehouse,
                    sku: sales.line.sku,
                    product_revision: 'A',
                    unit: 'EA',
                    source_event_id: event,
                    ...options.reservation,
                  },
                }
              : { status: 404 },
          );
        default:
          return undefined;
      }
    },
    [{ ...automationScope, permissions }],
  );
  return { writes, settlementWrites, unexpected, reads: () => reads };
}

async function review(page: Page) {
  await expect(page.getByRole('option', { name: /CLOSED/ })).toHaveCount(0);
  await page
    .getByLabel('Choose an active warehouse')
    .selectOption({ label: 'NORTH · North warehouse' });
  await page
    .getByRole('button', { name: 'Review warehouse allocation' })
    .press('Enter');
  await expect(
    page.getByRole('region', { name: 'Review warehouse allocation' }),
  ).toContainText('Reviewed warehouse revision');
  await expect(
    page.getByRole('heading', { name: 'Review warehouse allocation' }),
  ).toBeFocused();
}

async function signInAndReturn(page: Page) {
  // The header can render before the lazy bookmark route finishes loading.
  await expect(
    page.getByText('Sign in through Workspace access to open this order.'),
  ).toBeVisible();
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-walkthrough');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const returned = page.getByRole('link', {
    name: 'Return to the requested view',
  });
  await expect(returned).toHaveAttribute('href', url);
  await returned.click();
  await expect(page).toHaveURL(url);
}

test('opens the authorized order, replays the same request and reads the scoped commitment after reload', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = await setup(page, baseURL);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByRole('link', { name: 'Order number unavailable' }).click();
  await expect(
    page.getByText('Modular handling system', { exact: false }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Allocate confirmed line in a warehouse' })
    .click();
  await expect(page).toHaveURL(url);
  await review(page);
  expect(fixture.writes).toEqual([]);
  await page
    .getByRole('button', { name: 'Submit reviewed allocation' })
    .click();
  await expect(
    page.getByText('The exact request is still unconfirmed.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Replay exact decision' }).click();
  const result = page.getByRole('region', {
    name: 'Original warehouse commitment',
  });
  await expect(result).toContainText('A · Assembly bin: 4 EA');
  await expect(result).toContainText('6 EA');
  expect(fixture.writes).toEqual(
    Array(2).fill({
      warehouse_id: warehouse,
      expected_order_revision: 2,
      expected_warehouse_revision: 3,
    }),
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goBack();
  await expect(
    page.getByRole('link', { name: 'Allocate confirmed line in a warehouse' }),
  ).toBeVisible();
  await page.goForward();
  await expect(result).toBeVisible();
  await page.reload();
  await expect(result).toHaveCount(0);
  await signInAndReturn(page);
  await expect(result).toBeVisible();
  expect(fixture.writes).toHaveLength(2);
  expect(fixture.unexpected).toEqual([]);
});

for (const scenario of [
  {
    reject: 409,
    message: 'a legacy reservation or other admission may already exist',
  },
  {
    reject: 404,
    message:
      'Inventory did not find the order, line, warehouse or allocation operation',
  },
  { reject: 403, message: 'Inventory denied access' },
]) {
  test(`blocks another allocation review after owner PUT ${scenario.reject}`, async ({
    page,
    baseURL,
  }) => {
    const fixture = await setup(page, baseURL, { reject: scenario.reject });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await signInAndReturn(page);
    await review(page);
    await page
      .getByRole('button', { name: 'Submit reviewed allocation' })
      .click();
    await expect(
      page.getByText(scenario.message, { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Review warehouse allocation' }),
    ).toHaveCount(0);
    expect(fixture.writes).toHaveLength(1);
  });
}

for (const scenario of [
  {
    started: 405,
    message: 'does not support reading located order commitments',
  },
  { started: 503, message: 'could not be read right now' },
  { started: 403, message: 'Inventory denied access' },
]) {
  test(`does not offer a write when the admission read returns ${scenario.started}`, async ({
    page,
    baseURL,
  }) => {
    const fixture = await setup(page, baseURL, { started: scenario.started });
    await page.getByRole('link', { name: 'Sales', exact: true }).click();
    await page.getByRole('link', { name: 'Order number unavailable' }).click();
    await page
      .getByRole('link', { name: 'Allocate confirmed line in a warehouse' })
      .click();
    await expect(
      page.getByText(scenario.message, { exact: false }),
    ).toBeVisible();
    await expect(page.getByLabel('Choose an active warehouse')).toHaveCount(0);
    expect(fixture.writes).toEqual([]);
  });
}

test('a reader can open a zero allocation; switching scope hides the record and does not reread in the other scope', async ({
  page,
  baseURL,
}) => {
  const fixture = await setup(page, baseURL, { readOnly: true, zero: true });
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByRole('link', { name: 'Order number unavailable' }).click();
  await page
    .getByRole('link', { name: 'Allocate confirmed line in a warehouse' })
    .click();
  await expect(page.getByText('No bin stock was committed.')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review warehouse allocation' }),
  ).toHaveCount(0);
  const reads = fixture.reads();
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(
    page.getByRole('heading', { name: 'Original warehouse commitment' }),
  ).toHaveCount(0);
  expect(fixture.reads()).toBe(reads);
  expect(fixture.unexpected).toEqual([]);
});

test('reviews exact consumption, prevents duplicate submission and replays unchanged after a lost response', async ({
  page,
  baseURL,
}, testInfo) => {
  const fixture = await setup(page, baseURL, { settlement: 'lost' });
  await page.goto(url);
  await signInAndReturn(page);
  const result = page.getByRole('region', {
    name: 'Settle the warehouse commitment',
  });
  await expect(result).toContainText('Current warehouse revision: 5');
  await result.getByRole('button', { name: 'Review consumption' }).click();
  await expect(result).toContainText('Enter a reason');
  await result.getByLabel('Settlement reason').fill('Confirmed pick');
  await result
    .getByRole('button', { name: 'Review consumption' })
    .press('Enter');
  await expect(
    result.getByRole('heading', { name: 'Review consumption' }),
  ).toBeFocused();
  await expect(result).toContainText('A · Assembly bin: 4 EA');
  await expect(result).toContainText('Physical stock change -4 EA', {
    useInnerText: true,
  });
  await expect(result).toContainText('Held stock change -4 EA', {
    useInnerText: true,
  });
  await expect(result).toContainText('Free stock change 0 EA', {
    useInnerText: true,
  });
  await expect(result).toContainText('Shortage 6 EA', { useInnerText: true });
  await expect(result).toContainText(event);
  expect(fixture.settlementWrites).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('fixture-settlement-desktop.png'),
    fullPage: true,
  });

  const submit = result.getByRole('button', {
    name: 'Submit reviewed settlement',
  });
  await submit.dblclick();
  await expect(result).toContainText('still unconfirmed');
  expect(fixture.settlementWrites).toHaveLength(1);
  await result.getByRole('button', { name: 'Replay exact decision' }).click();
  await expect(
    result.getByRole('heading', { name: 'Consumed', exact: true }),
  ).toBeFocused();
  await expect(result).toContainText('Confirmed pick');
  await expect(result).toContainText('2026-12-12 10:15:00 UTC');
  const expected = {
    action: 'consume',
    reason: 'Confirmed pick',
    warehouse_id: warehouse,
    expected_warehouse_revision: 5,
    expected_order_revision: 2,
    confirmation_event_id: event,
    commitments: [{ location_id: bin, quantity: '4' }],
  };
  expect(fixture.settlementWrites).toEqual([expected, expected]);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await signInAndReturn(page);
  await expect(result).toContainText('Recorded stock changes');
  await expect(result).toContainText('b068aac8-d2e9-4eba-bd35-d0fbadc70d34');
  await expect(result.getByRole('button')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('fixture-settlement-mobile.png'),
    fullPage: true,
  });
  expect(fixture.settlementWrites).toHaveLength(2);
  expect(fixture.unexpected).toEqual([]);
});

test('rejects a stale release, then reviews the new layout revision and closes a zero hold without consuming', async ({
  page,
  baseURL,
}) => {
  const fixture = await setup(page, baseURL, {
    settlement: 'stale',
    zero: true,
  });
  await page.goto(url);
  await signInAndReturn(page);
  const result = page.getByRole('region', {
    name: 'Settle the warehouse commitment',
  });
  await expect(
    result.getByRole('button', { name: 'Review consumption' }),
  ).toHaveCount(0);
  await result.getByLabel('Settlement reason').fill('Close empty hold');
  const review = result.getByRole('button', { name: 'Review release' });
  await review.click();
  const submit = result.getByRole('button', {
    name: 'Submit reviewed settlement',
  });
  await submit.click();
  await expect(result).toContainText('Inventory rejected the settlement');
  await expect(review).toBeDisabled();
  await page
    .getByRole('button', { name: 'Read order and commitment again' })
    .click();
  await review.click();
  await submit.click();
  await expect(
    result.getByRole('heading', { name: 'Released', exact: true }),
  ).toBeVisible();
  await expect(result).toContainText('Free stock change 0 EA', {
    useInnerText: true,
  });
  expect(fixture.settlementWrites).toEqual(
    [5, 6].map((revision) => ({
      action: 'release',
      reason: 'Close empty hold',
      warehouse_id: warehouse,
      expected_warehouse_revision: revision,
      expected_order_revision: 2,
      confirmation_event_id: event,
      commitments: [],
    })),
  );
});

test('scope changes discard the review; releasing a positive hold restores free stock without consuming', async ({
  page,
  baseURL,
}) => {
  const fixture = await setup(page, baseURL, { settlement: 'open' });
  await page.goto(url);
  await signInAndReturn(page);
  const result = page.getByRole('region', {
    name: 'Settle the warehouse commitment',
  });
  const selector = page.getByLabel('Company and organization');
  const selected = await selector.inputValue();
  const reason = result.getByLabel('Settlement reason');
  const review = result.getByRole('button', { name: 'Review release' });
  await reason.fill('Release booked stock');
  await review.click();
  await expect(result).toContainText('Physical stock change 0 EA', {
    useInnerText: true,
  });
  await expect(result).toContainText('Held stock change -4 EA', {
    useInnerText: true,
  });
  await expect(result).toContainText('Free stock change 4 EA', {
    useInnerText: true,
  });
  const submit = result.getByRole('button', {
    name: 'Submit reviewed settlement',
  });
  await selector.selectOption({ index: 1 });
  await expect(result).toHaveCount(0);
  await selector.selectOption(selected);
  await expect(reason).toHaveValue('');
  await expect(submit).toHaveCount(0);
  expect(fixture.settlementWrites).toEqual([]);
  await reason.fill('Release booked stock');
  await review.click();
  await submit.click();
  await expect(
    result.getByRole('heading', { name: 'Released', exact: true }),
  ).toBeVisible();
  await expect(result).toContainText('Free stock change 4 EA', {
    useInnerText: true,
  });
  expect(fixture.settlementWrites).toEqual([
    {
      action: 'release',
      reason: 'Release booked stock',
      warehouse_id: warehouse,
      expected_warehouse_revision: 5,
      expected_order_revision: 2,
      confirmation_event_id: event,
      commitments: [{ location_id: bin, quantity: '4' }],
    },
  ]);
});

for (const scenario of [
  {
    settlement: 'open',
    readOnly: true,
    message: 'Settling requires the Inventory settlement permission.',
  },
  {
    settlement: undefined,
    zero: true,
    message: 'The current hold status is unknown.',
  },
  { settlement: 'denied', message: 'Inventory denied access' },
  {
    settlement: 'invalid',
    message: 'Inventory did not return usable settlement evidence',
  },
  { settlement: 'legacy', message: 'A legacy reservation owns this line.' },
] as const) {
  test(`reads without a write when settlement is ${scenario.settlement ?? 'unsupported'}`, async ({
    page,
    baseURL,
  }) => {
    const fixture = await setup(page, baseURL, scenario);
    await page.goto(url);
    await signInAndReturn(page);
    await expect(
      page.getByText(scenario.message, { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Review release' }),
    ).toHaveCount(0);
    if (scenario.settlement === 'legacy') {
      await expect(
        page.getByRole('link', { name: 'Check reservation' }),
      ).toHaveAttribute(
        'href',
        `/sales/orders/${order}/reservations/${line}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`,
      );
    }
    expect(fixture.settlementWrites).toEqual([]);
    expect(fixture.unexpected).toEqual([]);
  });
}

test('the confirmed order shows its supply from the line reservation', async ({
  page,
  baseURL,
}) => {
  const fixture = await setup(page, baseURL, {
    readOnly: true,
    reservation: { requested: '10', reserved: '6', outstanding: '4' },
  });
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByRole('link', { name: 'Order number unavailable' }).click();
  const supply = page.getByRole('region', { name: 'Supply' });
  await expect(supply.getByText('4 EA missing')).toBeVisible();
  await expect(supply).toContainText('Ordered by the customer');
  await expect(supply).toContainText('6 EA');
  await expect(
    supply.getByRole('link', { name: /Open line status/ }),
  ).toHaveAttribute(
    'href',
    `/sales/orders/${order}/reservations/${line}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`,
  );
  // The reservation stage leads to the same line status; without the
  // execution preview the shipment stays a neutral step.
  const flow = page.getByRole('navigation', { name: 'Sales order navigation' });
  await expect(flow.getByRole('link', { name: /Reservation/ })).toHaveAttribute(
    'href',
    `/sales/orders/${order}/reservations/${line}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`,
  );
  await expect(flow.getByRole('link', { name: /Shipment/ })).toHaveCount(0);
  // Without the material plan grant no plan is read or claimed.
  await expect(supply).not.toContainText('materials');
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
  // The line status keeps the same flow and leads back to the exact order.
  await flow.getByRole('link', { name: /Reservation/ }).click();
  const orderHref = `/sales/orders/${order}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
  const lineFlow = page.getByRole('navigation', {
    name: 'Sales order navigation',
  });
  await expect(
    page
      .getByRole('navigation', { name: 'Breadcrumbs' })
      .getByRole('link', { name: 'Saved customer order' }),
  ).toHaveAttribute('href', orderHref);
  await expect(lineFlow.getByRole('link', { name: /Order/ })).toHaveAttribute(
    'href',
    orderHref,
  );
  await expect(lineFlow.getByRole('link', { name: /Shipment/ })).toHaveCount(0);
  await expect(page.getByRole('main').getByText('4 EA missing')).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});
