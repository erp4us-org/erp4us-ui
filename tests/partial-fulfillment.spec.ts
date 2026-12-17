import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  createPartialScenario,
  partialOrder,
  partialPermission,
} from '../scripts/mock/partial-fulfillment.mjs';
import { recordReturnTarget } from '../src/record-links';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';
import { openWorkspaceSearch } from './support/workspace-search';
import {
  allocateInitial,
  assertPosition,
  fulfillmentRow,
  replenish,
  reviewDispatch,
} from './support/partial-fulfillment';

const actor = 'b068aac8-d2e9-4eba-bd35-d0fbadc70d34';
const bookmark = `/sales/orders/${partialOrder.id}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const stockGrants = [
  'inventory.warehouse.read',
  'inventory.warehouse-stock.read',
  'inventory.warehouse-stock.journal.read',
  'inventory.warehouse-stock.reserve',
  'inventory.warehouse-stock.settle',
  'inventory.warehouse-stock.transfer',
];

// Order searches live in the central Workspace search (no ID lookup form).
async function findOrderNumber(page: Page, number: string) {
  const goal = await openWorkspaceSearch(page);
  await page.locator('#sales-search-field').selectOption('order_number');
  await goal.fill(number);
  await goal.press('Enter');
}

type Override = (
  route: Route,
  reply: () => { status: number; json?: unknown },
  target: URL,
) => Promise<void> | undefined;

async function setup(
  page: Page,
  origin: string | undefined,
  override?: Override,
) {
  const respond = createPartialScenario(actor);
  const writes: string[] = [];
  await openFixtureWorkspace(
    page,
    origin,
    ['sales.order.read', 'inventory.reservation.read', ...stockGrants],
    (route, target) => {
      const method = route.request().method();
      const body: unknown =
        method === 'GET' ? undefined : route.request().postDataJSON();
      if (target.pathname === '/v1/sales/order-directory')
        return route.fulfill({ json: { items: [], next_after: null } });
      // The combined Sales directory finds the partial order by its number.
      if (target.pathname === '/v1/sales/order-directory/combined') {
        const number = target.searchParams.get('order_number');
        return route.fulfill({
          json: {
            items:
              !number || number === partialOrder.order_number
                ? [
                    {
                      kind: 'partial-delivery',
                      order_number: partialOrder.order_number,
                      order: partialOrder,
                    },
                  ]
                : [],
            next_after: null,
          },
        });
      }
      if (!partialPermission(method, target.pathname, body)) return;
      if (method !== 'GET') writes.push(target.pathname);
      const reply = () =>
        respond(method, target.pathname, target.searchParams, body);
      return override?.(route, reply, target) ?? route.fulfill(reply());
    },
  );
  return writes;
}

test('operator ships six, receives and reallocates four, and reopens the original posting', async ({
  page,
  baseURL,
}, testInfo) => {
  let lostCommand: string | undefined;
  let lostJournalRead = false;
  const writes = await setup(page, baseURL, (route, response, target) => {
    if (
      route.request().method() === 'PUT' &&
      target.pathname.includes('/fulfillment/') &&
      !lostCommand
    ) {
      expect(response().status).toBe(201);
      lostCommand = target.pathname;
      return route.abort('connectionreset');
    }
    if (
      route.request().method() === 'GET' &&
      target.pathname === lostCommand &&
      !lostJournalRead
    ) {
      lostJournalRead = true;
      return route.fulfill({ status: 503 });
    }
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await findOrderNumber(page, partialOrder.order_number);
  await page.getByRole('link', { name: partialOrder.order_number }).click();
  await expect(page).toHaveURL(`${bookmark}&kind=partial-delivery`);
  await expect(fulfillmentRow(page, 'NM-1000')).toContainText('Unknown');
  expect(writes).toHaveLength(0);

  await allocateInitial(page, 'NM-1000', 'SHIPPING');
  await assertPosition(page, 'NM-1000', [10, 6, 0, 10, 4]);
  await allocateInitial(page, 'NM-2000', 'SHIPPING');
  await assertPosition(page, 'NM-2000', [3, 3, 0, 3, 0]);
  await fulfillmentRow(page, 'NM-1000').getByRole('button').click();
  await reviewDispatch(page, '6');
  expect(writes).toHaveLength(2);
  await page.getByRole('button', { name: 'Post reviewed dispatch' }).click();
  await expect(
    page.getByText('The exact request is still unconfirmed.', { exact: false }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Check recorded outcome', exact: true })
    .click();
  await assertPosition(page, 'NM-1000', [10, 0, 6, 4, 4]);
  await assertPosition(page, 'NM-2000', [3, 3, 0, 3, 0]);
  expect(writes).toHaveLength(3);
  const originalJournal = await page
    .getByRole('link', { name: /^Recorded dispatch/ })
    .getAttribute('href');
  expect(originalJournal).toContain(`${bookmark}&kind=partial-delivery#`);
  expect(recordReturnTarget(originalJournal)).toBe(originalJournal);
  await page.screenshot({
    path: testInfo.outputPath('catalog-partial-backorder.png'),
    fullPage: true,
  });

  await replenish(page, 'SOURCE');
  await reviewDispatch(page, '4');
  await page.getByRole('button', { name: 'Post reviewed dispatch' }).click();
  await assertPosition(page, 'NM-1000', [10, 0, 10, 0, 0]);
  await assertPosition(page, 'NM-2000', [3, 3, 0, 3, 0]);
  expect(writes).toHaveLength(6);

  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('link', { name: /^Recorded dispatch/ })
    .first()
    .click();
  await expect(page).toHaveURL(
    new URL(originalJournal ?? '', baseURL).toString(),
  );
  const historical = page.getByRole('region', {
    name: 'Fulfillment journal entry: NM-1000',
  });
  await expect(historical.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(historical).toContainText('Recorded dispatch · 6 EA');
  await expect(historical).toContainText('4 EA');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('catalog-partial-journal-mobile.png'),
    fullPage: true,
  });
  expect(writes).toHaveLength(6);
});

test('stale reviews require a fresh read and owner denial is shown without a zero position', async ({
  page,
  baseURL,
}) => {
  let reject = false;
  const writes = await setup(page, baseURL, (route, _response, target) => {
    if (
      target.pathname.includes(partialOrder.lines[1].id) &&
      target.pathname.endsWith('/fulfillment')
    )
      return route.fulfill({ status: 403 });
    if (
      reject &&
      route.request().method() === 'PUT' &&
      target.pathname.includes('/fulfillment/')
    )
      return route.fulfill({ status: 409 });
  });
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await findOrderNumber(page, partialOrder.order_number);
  await page.getByRole('link', { name: partialOrder.order_number }).click();
  const denied = fulfillmentRow(page, 'NM-2000');
  await expect(denied.getByRole('rowheader')).toContainText(/denied/i);
  await expect(denied.getByRole('cell')).toHaveText(['3 EA', '', '', '', '']);
  await allocateInitial(page, 'NM-1000', 'SHIPPING');
  await assertPosition(page, 'NM-1000', [10, 6, 0, 10, 4]);
  reject = true;
  await reviewDispatch(page, '6');
  await page.getByRole('button', { name: 'Post reviewed dispatch' }).click();
  const stale = fulfillmentRow(page, 'NM-1000');
  await expect(stale.getByRole('rowheader')).toContainText(/stale/i);
  await expect(stale.getByRole('cell')).toHaveText(['10 EA', '', '', '', '']);
  await expect(
    page.getByRole('button', { name: 'Review dispatch', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Refresh fulfillment evidence' })
    .click();
  await assertPosition(page, 'NM-1000', [10, 6, 0, 10, 4]);
  expect(writes).toHaveLength(2);
});
