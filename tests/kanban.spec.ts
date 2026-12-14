import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createKanbanScenario, kanbanPoint } from '../scripts/mock/kanban.mjs';
import {
  kanbanActions,
  reviewKanbanSetup,
  selectKanbanSnapshots,
} from './support/kanban';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { openWorkspaceSearch } from './support/workspace-search';

const inventory = '/v1/inventory';
const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const sibling = '8af68084-19d6-4e31-8203-f9f4708b9bee';
const actor = 'bd0bf80d-d628-4e16-9e90-d5a7c3a8028f';
const query = `tenant=${tenant}&organization=${organization}`;
const pointLink = `/warehouses/kanban/points/${kanbanPoint}?${query}`;

async function open(page: Page, reader = false) {
  const simulator = createKanbanScenario(actor);
  const writes: { method: string; path: string; body: unknown }[] = [];
  let loseSignal = false;
  let denyExactRequest = false;
  let rejectFulfillment = false;
  let denyRequests = false;
  const reads = [
    'inventory.kanban.read',
    'inventory.warehouse.read',
    'inventory.warehouse-stock.read',
    'inventory.warehouse-stock.journal.read',
  ];
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: actor,
        grants: [organization, sibling].map((id) => ({
          tenant_id: tenant,
          organization_id: id,
          tenant_name: 'NovaMotion',
          organization_name: id === organization ? 'Operations' : 'Service',
          permissions:
            !reader && id === organization
              ? [
                  ...reads,
                  'inventory.kanban.setup',
                  'inventory.kanban.signal',
                  'inventory.kanban.fulfill',
                ]
              : reads,
        })),
      },
    }),
  );
  await page.route(`**${inventory}/**`, async (route) => {
    const request = route.request();
    const method = request.method();
    const { pathname: path, searchParams } = new URL(request.url());
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    if (request.headers()['x-erp4us-organization'] !== organization)
      return route.fulfill({ status: 403 });
    const body =
      method === 'GET' ? undefined : (request.postDataJSON() as unknown);
    if (body) writes.push({ method, path, body });
    if (
      path === `${inventory}/kanban/requests` &&
      method === 'GET' &&
      denyRequests
    )
      return route.fulfill({ status: 403 });
    if (
      path.startsWith(`${inventory}/kanban/requests/`) &&
      method === 'GET' &&
      denyExactRequest
    )
      return route.fulfill({ status: 403 });
    if (path.endsWith('/fulfillment') && rejectFulfillment) {
      rejectFulfillment = false;
      return route.fulfill({ status: 409 });
    }
    const result = simulator(method, path, searchParams, body);
    if (loseSignal && method === 'POST' && path.endsWith('/requests')) {
      loseSignal = false;
      return route.abort();
    }
    await route.fulfill(result);
  });
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-kanban-fixture');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'NovaMotion / Operations' });
  return {
    writes,
    dropSignalReply: () => {
      loseSignal = true;
    },
    denyExactRead: (denied: boolean) => {
      denyExactRequest = denied;
    },
    staleNextRefill: () => {
      rejectFulfillment = true;
    },
    denyRequestList: () => {
      denyRequests = true;
    },
  };
}

test('fixture: set up and edit a point, signal once, review both bins and read back completed stock', async ({
  page,
}) => {
  const fixture = await open(page);
  const { main, action } = kanbanActions(page);
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Open Kanban replenishment');
  await goal.press('Enter');
  await expect(page).toHaveURL(`/warehouses/kanban?${query}`);
  await expect(
    main.getByText('No requests match these filters.'),
  ).toBeVisible();
  await reviewKanbanSetup(
    page,
    'NM-FERRULE',
    {
      warehouse: 'CENTRAL · Central stores',
      bin: 'Ferrule rack · RACK-01',
    },
    {
      warehouse: 'LINE · Assembly warehouse',
      bin: 'Assembly refill bin · LINE-02',
    },
  );
  expect(fixture.writes).toHaveLength(0);
  await action('Save reviewed point').press('Enter');
  await expect(
    main.getByRole('heading', { name: 'Replenishment point · NM-FERRULE' }),
  ).toBeVisible();

  await action('Review empty-container signal').press('Enter');
  await expect(
    main.getByRole('heading', { name: 'Review empty-container signal' }),
  ).toBeFocused();
  await action('Cancel').press('Enter');
  await expect(action('Review empty-container signal')).toBeFocused();
  await action('Review empty-container signal').press('Enter');
  expect(fixture.writes).toHaveLength(1);
  fixture.dropSignalReply();
  await action('Signal empty container').press('Enter');
  await expect(action('Check owner readback')).toBeVisible();
  expect(fixture.writes).toHaveLength(2);
  fixture.denyExactRead(true);
  await action('Check owner readback').press('Enter');
  await expect(
    main.getByText('Inventory denied access', { exact: false }),
  ).toBeVisible();
  expect(fixture.writes).toHaveLength(2);
  fixture.denyExactRead(false);
  await action('Retry the exact reviewed command').click();
  await expect(
    main.getByRole('heading', { name: 'Replenishment request · NM-FERRULE' }),
  ).toBeVisible();
  expect(fixture.writes[2]).toEqual(fixture.writes[1]);
  const requestUrl = page.url();

  await main.getByRole('link', { name: 'Open replenishment point' }).click();
  await action('Edit replenishment point').click();
  await main.getByLabel('Container size (whole EA)').fill('1200');
  await action('Review point settings').click();
  await action('Save reviewed point').click();
  await expect(
    main.getByText('Inventory confirmed the reviewed decision.'),
  ).toBeVisible();
  await expect(main.getByText('1200 EA', { exact: true })).toBeVisible();
  await main
    .getByRole('table')
    .getByRole('link', { name: /^NM-FERRULE/ })
    .click();
  await expect(page).toHaveURL(requestUrl);
  await expect(main.getByText('1000 EA', { exact: true })).toBeVisible();

  await action('Review current bin snapshots').click();
  await expect(
    main.getByText('Inventory can receive into this active bin', {
      exact: false,
    }),
  ).toBeVisible();
  await selectKanbanSnapshots(main);
  fixture.staleNextRefill();
  await action('Post reviewed refill').click();
  await expect(
    main.getByText('Inventory rejected the review.', { exact: false }),
  ).toBeVisible();
  await expect(action('Post reviewed refill')).toHaveCount(0);
  expect(fixture.writes).toHaveLength(5);
  await action('Review current bin snapshots').click();
  await selectKanbanSnapshots(main);
  await action('Post reviewed refill').click();
  await expect(
    main
      .getByRole('region', { name: 'Recorded movement' })
      .getByText('1000 EA'),
  ).toBeVisible();
  expect(fixture.writes).toHaveLength(6);
  expect(fixture.writes[5].body).toEqual({
    source_snapshot: { warehouse_revision: 1, stock_revision: 3 },
    destination_snapshot: { warehouse_revision: 1, stock_revision: 0 },
  });
  const balances = main.getByRole('region', { name: 'Current bin stock' });
  await expect(balances.getByText('600 EA', { exact: true })).toBeVisible();
  await expect(balances.getByText('200 EA', { exact: true })).toBeVisible();
  await main.getByRole('link', { name: 'Replenishment requests' }).click();
  await main
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('outstanding');
  await action('Apply filters').click();
  await expect(
    main.getByText('No requests match these filters.'),
  ).toBeVisible();
  await main
    .getByRole('combobox', { name: 'Status', exact: true })
    .selectOption('completed');
  await action('Apply filters').click();
  await expect(
    main.getByRole('row', { name: /NM-FERRULE.*Completed/ }),
  ).toBeVisible();
  await expect(goal).toHaveCount(1);
  expect(fixture.writes).toHaveLength(6);
});

test('fixture: scoped bookmarks, denied reads and a keyboard-readable mobile list', async ({
  page,
}) => {
  const fixture = await open(page, true);
  const { main, action } = kanbanActions(page);
  await page.setViewportSize({ width: 360, height: 800 });
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Open Kanban replenishment');
  await goal.press('Enter');
  await expect(
    main.getByText('No requests match these filters.'),
  ).toBeVisible();
  fixture.denyRequestList();
  await action('Read again').click();
  await expect(main.getByText('No requests match these filters.')).toHaveCount(
    0,
  );
  await expect(main.getByText(/permission|access/i)).toBeVisible();
  await main
    .getByText('Open a point by reference', { exact: true })
    .press('Enter');
  await main
    .getByRole('textbox', { name: 'Point ID', exact: true })
    .fill(kanbanPoint);
  await action('Open replenishment point').press('Enter');
  await expect(page).toHaveURL(pointLink);
  await expect(
    main.getByRole('heading', { name: 'Replenishment point · NM-FERRULE' }),
  ).toBeVisible();
  await expect(action('Edit replenishment point')).toHaveCount(0);
  await expect(action('Review empty-container signal')).toHaveCount(0);
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'NovaMotion / Service' });
  await expect(
    main.getByRole('heading', { name: 'Replenishment point · NM-FERRULE' }),
  ).toHaveCount(0);
  await expect(
    main.getByText(/select.*scope|select.*organization|select.*company/i),
  ).toBeVisible();
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'NovaMotion / Operations' });
  await setWorkspaceLanguage(page, 'de');
  await expect(
    main.getByRole('heading', { name: 'Nachschubpunkt · NM-FERRULE' }),
  ).toBeVisible();
  expect(
    await main.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  const { violations } = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(violations).toEqual([]);
  expect(fixture.writes).toHaveLength(0);
});
