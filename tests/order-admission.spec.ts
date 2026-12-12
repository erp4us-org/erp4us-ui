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
  customer: { code: 'CUS-ATLAS', name: 'Atlas Handling' },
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
  } = {},
) {
  const writes: unknown[] = [];
  let saved = options.zero ?? false;
  let reads = 0;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    options.readOnly ? permissions : [...permissions, writer],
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
        case endpoint: {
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
            commitments: options.zero
              ? []
              : [{ location_id: bin, quantity: '4' }],
          };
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
        }
        default:
          return undefined;
      }
    },
    [{ ...automationScope, permissions }],
  );
  return { writes, unexpected, reads: () => reads };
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
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-walkthrough');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
}

test('opens the authorized order, replays the same request and reads the scoped commitment after reload', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = await setup(page, baseURL);
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  await page.getByRole('link', { name: order }).click();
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
  { started: 503, message: 'Inventory returned no usable result' },
  { started: 403, message: 'Inventory denied access' },
]) {
  test(`does not offer a write when the admission read returns ${scenario.started}`, async ({
    page,
    baseURL,
  }) => {
    const fixture = await setup(page, baseURL, { started: scenario.started });
    await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
    await page.getByRole('link', { name: order }).click();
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
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  await page.getByRole('link', { name: order }).click();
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
