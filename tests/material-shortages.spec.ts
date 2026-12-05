import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherTenant = '7ce39b13-bd32-46be-8cf5-e2f2341dd853';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const order = '242a290f-4bbc-438e-aefe-e3697a8bcd16';
const line = 'f77b278a-9b67-4c7e-b8ca-04ce05e84fb8';
const plan = 'bab4121a-fff3-4f06-ba4a-0f38e73bbd51';
const sourceEvent = '6ed2ef3a-ebe6-4748-81d1-ca06399fd826';
const reservationPath = `/v1/inventory/reservations/${order}/${line}`;
const sourcePath = `${reservationPath}/material-plan`;
const shortagePath = `${sourcePath}/${plan}/shortages`;
const reservationPage = `/sales/orders/${order}/reservations/${line}`;

const root = { sku: 'NM-1000', revision: 'A' };
const leaf = {
  sku: 'NM-ENDPLATE',
  requested: '20',
  reserved: '8',
  uncovered: '12',
  parent_paths: [
    [root, { sku: 'NM-1100', revision: 'A' }],
    [root, { sku: 'NM-1200', revision: 'B' }],
  ],
};
const frozen = {
  basis: 'frozen_net_plan',
  order_id: order,
  line_id: line,
  plan_id: plan,
  sku: root.sku,
  product_revision: root.revision,
  created_at: '2026-12-05T13:00:00Z',
  source_event_id: sourceEvent,
  material_plan_path: sourcePath,
  unit: 'EA',
  current_allocation: 'not_evaluated',
  expected_open_purchase_supply: 'not_evaluated',
  shortages: [leaf],
};

async function signIn(page: Page) {
  const permissions = [
    'manufacturing.plan.read',
    'inventory.material-plan.read',
    'inventory.reservation.read',
  ];
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: ['inventory.material-plan.read'],
          },
          {
            tenant_id: otherTenant,
            organization_id: otherOrganization,
            permissions: permissions.slice(0, 2),
          },
        ],
      },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-material-planner');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(
    page.getByRole('link', { name: 'Explain material shortages' }),
  ).toBeVisible();
}

async function usePlanForm(page: Page) {
  await page.getByRole('link', { name: 'Explain material shortages' }).click();
  await page.getByLabel('Sales order ID').fill(order);
  await page.getByLabel('Sales line ID').fill(line);
  await page.getByLabel('Inventory plan ID').fill(plan);
}

test('fixture: a workspace goal reads shared historical demand once, with keyboard-accessible paths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const methods: string[] = [];
  await page.route('**/v1/inventory/**', (route) => {
    methods.push(route.request().method());
    expect(new URL(route.request().url()).pathname).toBe(shortagePath);
    expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    return route.fulfill({ json: frozen });
  });
  await signIn(page);
  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Explain material shortages');
  await goal.press('Enter');
  await expect(page.getByLabel('Inventory plan ID')).toBeVisible();
  expect(methods).toEqual([]);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await expect(page).toHaveURL(/\/material-shortages$/);
  const result = page.getByRole('region', {
    name: 'Historical shortages at netting time',
  });
  await expect(
    result.getByRole('heading', { name: 'NM-ENDPLATE · 12 EA uncovered' }),
  ).toHaveCount(1);
  await expect(result.getByText('20 EA', { exact: true })).toHaveCount(1);
  await expect(result.getByText('8 EA', { exact: true })).toHaveCount(1);
  const paths = result.getByText('Pinned assembly paths · NM-ENDPLATE');
  await paths.focus();
  await page.keyboard.press('Enter');
  await expect(
    result.getByRole('listitem').filter({ hasText: /^NM-1100 \/ A$/ }),
  ).toBeVisible();
  await expect(
    result.getByRole('listitem').filter({ hasText: /^NM-1200 \/ B$/ }),
  ).toBeVisible();
  await expect(page.getByText(sourceEvent)).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute(
    'datetime',
    frozen.created_at,
  );
  await expect(
    page.getByRole('link', { name: 'Open source material plan' }),
  ).toHaveAttribute('href', reservationPage);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(methods).toEqual(['GET']);

  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(result).toHaveCount(0);
  await expect(
    page.getByText('Access to shortage evidence is denied', { exact: false }),
  ).toBeVisible();
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await expect(page.locator('#workspace-goal-notice')).toContainText(
    'not available',
  );
  expect(methods).toEqual(['GET']);
});

test('fixture: classic navigation reads the exact saved plan and preserves partial evidence', async ({
  page,
}) => {
  await page.route(`**${reservationPath}`, (route) =>
    route.fulfill({
      json: {
        order_id: order,
        line_id: line,
        sku: root.sku,
        product_revision: root.revision,
        requested: '10',
        reserved: '0',
        outstanding: '10',
        unit: 'EA',
        source_event_id: sourceEvent,
      },
    }),
  );
  await page.route(`**${sourcePath}`, (route) =>
    route.fulfill({
      json: {
        id: plan,
        order_id: order,
        line_id: line,
        production: [],
        materials: [],
      },
    }),
  );
  await page.route(`**${sourcePath}/procurement-handoff`, (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({
      json: { ...frozen, shortages: [{ ...leaf, parent_paths: null }] },
    }),
  );
  await signIn(page);
  await usePlanForm(page);
  await page.getByRole('button', { name: 'Read frozen shortages' }).click();
  await page.getByRole('link', { name: 'Open source material plan' }).click();
  await expect(page).toHaveURL(new RegExp(`${reservationPage}$`));
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Explain material shortages' })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/material-shortages/${order}/${line}/${plan}$`),
  );
  await expect(
    page.getByText(
      'Pinned assembly paths are unavailable for this saved plan.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'NM-ENDPLATE · 12 EA uncovered' }),
  ).toBeVisible();
});

test('fixture: distinguishes denied, missing, stale and unavailable evidence and can retry', async ({
  page,
}) => {
  const responses = [
    { status: 403 },
    { status: 404 },
    { status: 409 },
    { status: 503 },
    { json: { ...frozen, shortages: [leaf, leaf] } },
    { json: { ...frozen, plan_id: order } },
    { json: { ...frozen, shortages: [] } },
  ];
  let readCount = 0;
  await page.route(`**${shortagePath}`, (route) => {
    expect(route.request().method()).toBe('GET');
    return route.fulfill(responses[readCount++]);
  });
  await signIn(page);
  await usePlanForm(page);
  const read = page.getByRole('button', { name: 'Read frozen shortages' });
  for (const message of [
    'Access to shortage evidence is denied',
    'No frozen plan is available',
    'The selected plan ID no longer matches',
    'Inventory could not provide verifiable shortage evidence',
    'Inventory could not provide verifiable shortage evidence',
    'Inventory could not provide verifiable shortage evidence',
  ]) {
    const finished = page.waitForResponse((response) =>
      response.url().endsWith(shortagePath),
    );
    await read.click();
    await finished;
    await expect(page.getByRole('main').getByRole('status')).toContainText(
      message,
    );
    await expect(
      page.getByRole('region', {
        name: 'Historical shortages at netting time',
      }),
    ).toHaveCount(0);
  }
  await read.click();
  await expect(
    page.getByText('This plan had no uncovered leaf material at netting time.'),
  ).toBeVisible();
  await expect(
    page.getByText(/does not establish build readiness/),
  ).toBeVisible();
  await expect(page.getByLabel('Inventory plan ID')).toHaveValue(plan);

  await page.getByLabel('Inventory plan ID').fill(order);
  await expect(
    page.getByRole('region', { name: 'Historical shortages at netting time' }),
  ).toHaveCount(0);
  expect(readCount).toBe(responses.length);

  await page.getByLabel('Company and organization').selectOption({ index: 2 });
  await expect(page.getByLabel('Inventory plan ID')).toHaveValue('');
  await expect(
    page.getByText('This plan had no uncovered leaf material at netting time.'),
  ).toHaveCount(0);
  expect(readCount).toBe(responses.length);
});
