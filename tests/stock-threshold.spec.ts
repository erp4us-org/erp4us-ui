import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { parseWorkspaceGoal } from '../src/workspace-goal';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceConversation,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const foreign = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const warehouse = '90909090-9090-4090-8090-909090909090';
const stockUrl = `/v1/inventory/warehouses/${warehouse}/stock-threshold?unit=EA&threshold=10`;
const permission = 'inventory.stock-threshold.read';
const stockPattern = '**/v1/inventory/warehouses/*/stock-threshold?*';
const englishGoal = 'Which items have fewer than 10 pieces available?';
const germanGoal = 'Welche Artikel haben weniger als 10 Stück auf Lager?';
const configuration = {
  tenant_id: tenant,
  organization_id: organization,
  warehouse_id: warehouse,
};
const rows = [
  { sku: 'NM-1000', revision: 'A', available: '0', physical: '12', held: '12' },
  { sku: 'NM-SENSOR', revision: null, available: '8' },
];

function answer(age = 0) {
  return {
    warehouse_id: warehouse,
    unit: 'EA',
    threshold: '10',
    observed_at: new Date(Math.floor((Date.now() - age) / 1000) * 1000)
      .toISOString()
      .replace('.000Z', 'Z'),
    rows,
  };
}

async function connect(
  page: Page,
  { optedIn = true, canRead = true, articles = false } = {},
) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: [
              ...(canRead ? [permission] : []),
              ...(articles ? ['master-data.article.read'] : []),
            ],
          },
          {
            tenant_id: tenant,
            organization_id: foreign,
            permissions: [permission],
          },
          {
            tenant_id: foreign,
            organization_id: organization,
            permissions: [permission],
          },
        ],
      },
    }),
  );
  await connectStockReader(
    page,
    'synthetic-stock-reader',
    optedIn ? configuration : undefined,
  );
}

test('only interprets bounded EN/DE exclusive whole-piece goals', () => {
  for (const goal of [englishGoal, germanGoal])
    expect(parseWorkspaceGoal(goal)).toEqual({
      kind: 'stock',
      threshold: '10',
    });
  for (const goal of [
    englishGoal.replace('10', '1000001'),
    englishGoal.replace('10', '010'),
    englishGoal.replace('10', '0'),
    englishGoal.replace('10', '10.5'),
    englishGoal.replace('pieces', 'kilograms'),
    englishGoal.replace('fewer than', 'at most'),
    `${germanGoal} Lager A`,
  ])
    expect(parseWorkspaceGoal(goal), goal).toBeNull();
});

test('fixture: a missing stock threshold offers the scoped form without reading stock', async ({
  page,
}) => {
  const businessRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session')
      businessRequests.push(path);
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await connect(page);
  const input = page.getByRole('textbox', { name: 'What do you want to do?' });
  const notice = page.locator('#workspace-goal-notice');
  const form = page.getByRole('link', { name: 'Open stock threshold form' });
  const incomplete = englishGoal.replace('10 ', '');
  await input.fill(incomplete);
  await input.press('Enter');
  await expect(input).toHaveValue(incomplete);
  await expect(input).toHaveAccessibleDescription(
    /Specify the threshold in whole pieces/,
  );
  await expect(form).toBeVisible();
  await expect(
    page.getByRole('button', { name: englishGoal, exact: true }),
  ).toBeVisible();
  await form.click();
  await expect(page).toHaveURL(/\/stock-threshold$/);
  await expect(input).toHaveValue(incomplete);
  await expect(page.getByLabel('Warehouse', { exact: true })).toHaveValue('');

  await setWorkspaceLanguage(page, 'de');
  const germanInput = page.getByRole('textbox', {
    name: 'Was möchtest du tun?',
  });
  const germanForm = page.getByRole('link', {
    name: 'Formular zur Bestandsprüfung öffnen',
  });
  const example = page.getByRole('button', { name: germanGoal, exact: true });
  await germanInput.fill(germanGoal.replace('10 ', ''));
  await germanInput.press('Enter');
  await expect(notice).toContainText('Gib die Grenze in ganzen Stückzahlen an');
  await expect(germanForm).toBeVisible();
  expect(
    await page.locator('html').evaluate((element) => element.scrollWidth),
  ).toBe(320);
  const scan = await new AxeBuilder({ page })
    .include('.workspace-entry')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  await example.click();
  await expect(germanInput).toBeFocused();
  await expect(germanInput).toHaveValue(germanGoal);
  await expect(germanForm).toHaveCount(0);
  await expect(notice).toBeEmpty();
  await expect(page.getByLabel('Lager', { exact: true })).toHaveValue('');

  await germanInput.fill(germanGoal.replace('10 ', ''));
  await germanInput.press('Enter');
  await expect(germanForm).toBeVisible();
  await setWorkspaceLanguage(page, 'en');
  // The other organization has the read grant, but no configured warehouse.
  await page
    .getByLabel('Company and organization')
    .selectOption({ value: '1' });
  await expect(input).toHaveValue('');
  await expect(notice).toBeEmpty();
  await expect(form).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: englishGoal, exact: true }),
  ).toHaveCount(0);
  await input.fill(incomplete);
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await expect(form).toHaveCount(0);
  expect(businessRequests).toEqual([]);
});

test('fixture: a German goal requires warehouse selection and shows exact owner evidence', async ({
  page,
}) => {
  const reads: string[] = [];
  await page.route(stockPattern, async (route) => {
    const request = route.request();
    reads.push(request.method());
    expect(
      new URL(request.url()).pathname + new URL(request.url()).search,
    ).toBe(stockUrl);
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    await route.fulfill({ json: answer() });
  });
  await connect(page);
  const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
  await goal.fill(germanGoal.replace('10', '17'));
  await goal.press('Enter');
  await expect(page).toHaveURL(/\/stock-threshold$/);
  await expect(page.getByLabel('Available pieces strictly below')).toHaveValue(
    '17',
  );
  const warehouseInput = page.getByLabel('Warehouse', { exact: true });
  await expect(warehouseInput).toHaveValue('');
  await page.getByRole('button', { name: 'Check available stock' }).click();
  await expect(warehouseInput).toBeFocused();
  expect(reads).toEqual([]);
  await warehouseInput.press('ArrowDown');
  await expect(warehouseInput).toHaveValue(warehouse);
  await page.getByLabel('Available pieces strictly below').fill('010');
  await page.getByRole('button', { name: 'Check available stock' }).click();
  await expect(
    page.getByLabel('Available pieces strictly below'),
  ).toBeFocused();
  expect(reads).toEqual([]);
  await page.getByLabel('Available pieces strictly below').fill('10');
  await page.getByLabel('Available pieces strictly below').press('Enter');
  await expect(
    page.getByRole('row', { name: 'NM-1000 A 0 12 12' }),
  ).toBeVisible();
  await expect(
    page.getByRole('row', {
      name: 'NM-SENSOR Unrevisioned 8 Not evidenced Not evidenced',
    }),
  ).toBeVisible();
  await expect(page.getByText('Pieces (EA)')).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute('datetime', /\dZ$/);
  await expect(
    page.getByRole('button', { name: /Find Article by SKU/ }),
  ).toHaveCount(0);
  expect(reads).toEqual(['GET']);
  await page.setViewportSize({ width: 320, height: 720 });
  const scan = await new AxeBuilder({ page })
    .include('main')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  expect(
    await page.locator('html').evaluate((element) => element.scrollWidth),
  ).toBe(320);
});

test('fixture: direct form distinguishes empty, missing, denied, oversize, stale, unavailable and malformed evidence', async ({
  page,
}) => {
  let respond = { status: 200, json: { ...answer(), rows: [] as typeof rows } };
  await page.route(stockPattern, (route) => route.fulfill(respond));
  await connect(page);
  await openWorkspaceConversation(page);
  await page
    .getByRole('link', { name: 'Check stock below a threshold' })
    .click();
  await page.getByLabel('Warehouse', { exact: true }).selectOption(warehouse);
  const submit = page.getByRole('button', { name: 'Check available stock' });
  for (const [status, message] of [
    [200, /None are below/],
    [404, /no recorded catalog balance evidence/],
    [403, /access|permission/i],
    [422, /more than 256 balances/],
    [503, /could not verify a fresh, consistent snapshot/],
    [206, /unavailable/i],
  ] as const) {
    respond = { status, json: { ...answer(), rows: [] } };
    await submit.click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(
      message,
    );
    await expect(page.getByRole('table')).toHaveCount(0);
  }
  respond = { status: 200, json: answer(60_000) };
  await submit.click();
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'no longer current',
  );
  respond = { status: 200, json: { ...answer(), warehouse_id: foreign } };
  await submit.click();
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    /unavailable/i,
  );
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('fixture: an authorized snapshot expires while displayed', async ({
  page,
}) => {
  await page.clock.install({ time: new Date() });
  await page.route(stockPattern, (route) => route.fulfill({ json: answer() }));
  await connect(page);
  await openWorkspaceConversation(page);
  await page
    .getByRole('link', { name: 'Check stock below a threshold' })
    .click();
  await page.getByLabel('Warehouse', { exact: true }).selectOption(warehouse);
  await page.getByRole('button', { name: 'Check available stock' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.clock.fastForward(31_000);
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('status')).toContainText(
    'no longer current',
  );
});

test('fixture: a pending read cannot repopulate the answer after a scope round trip', async ({
  page,
}) => {
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(stockPattern, async (route) => {
    await blocked;
    await route.fulfill({ json: answer() });
  });
  await connect(page);
  await openWorkspaceConversation(page);
  await page
    .getByRole('link', { name: 'Check stock below a threshold' })
    .click();
  const select = page.getByLabel('Warehouse', { exact: true });
  const scope = page.getByLabel('Company and organization');
  await select.selectOption(warehouse);
  const started = page.waitForRequest((request) =>
    request.url().endsWith(stockUrl),
  );
  await page.getByRole('button', { name: 'Check available stock' }).click();
  await started;
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().endsWith(stockUrl),
  });
  try {
    await scope.selectOption({ index: 1 });
    await cancelled;
    await scope.selectOption({ index: 0 });
  } finally {
    release();
  }
  await expect(select).toHaveValue('');
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('fixture: no read without opt-in, permission or matching tenant and organization', async ({
  page,
}) => {
  const reads: string[] = [];
  await page.route(stockPattern, (route) => {
    reads.push(route.request().url());
    return route.fulfill({ json: answer() });
  });
  const link = page.getByRole('link', {
    name: 'Check stock below a threshold',
  });
  const scope = page.getByLabel('Company and organization');
  await connect(page, { optedIn: false });
  await openWorkspaceConversation(page);
  await expect(link).toHaveCount(0);
  await connect(page, { canRead: false });
  await openWorkspaceConversation(page);
  await expect(link).toHaveCount(0);
  await connect(page);
  await openWorkspaceConversation(page);
  await link.click();
  const select = page.getByLabel('Warehouse', { exact: true });
  await select.selectOption(warehouse);
  await page.getByRole('button', { name: 'Check available stock' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  for (const index of [1, 2]) {
    await scope.selectOption({ index });
    await openWorkspaceConversation(page);
    await expect(link).toHaveCount(0);
    await expect(select).toHaveCount(0);
    await expect(page.getByRole('table')).toHaveCount(0);
    const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
    await goal.fill(englishGoal);
    await goal.press('Enter');
    await expect(
      page.getByText(/not available in the selected access/i),
    ).toBeVisible();
  }
  await scope.selectOption({ index: 0 });
  await expect(select).toHaveValue('');
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(reads).toHaveLength(1);
});

test('fixture: Article links are produced by an exact authorized SKU lookup', async ({
  page,
}) => {
  await page.route(stockPattern, (route) => route.fulfill({ json: answer() }));
  const skuReads: string[] = [];
  await page.route('**/v1/articles:find-by-sku**', (route) => {
    const request = route.request();
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (request.method() === 'HEAD') return route.fulfill({ status: 204 });
    expect(request.method()).toBe('GET');
    skuReads.push(new URL(request.url()).searchParams.get('sku') ?? '');
    return route.fulfill({
      json: {
        id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
        sku: 'NM-1000',
        name: 'Fixture socket',
        revision: 1,
      },
    });
  });
  await connect(page, { articles: true });
  await openWorkspaceConversation(page);
  await page
    .getByRole('link', { name: 'Check stock below a threshold' })
    .click();
  await page.getByLabel('Warehouse', { exact: true }).selectOption(warehouse);
  await page.getByRole('button', { name: 'Check available stock' }).click();
  await page
    .getByRole('button', { name: 'Find Article by SKU NM-1000' })
    .click();
  await expect(
    page.getByRole('link', { name: 'NM-1000 — Fixture socket' }),
  ).toHaveAttribute(
    'href',
    `/products/242a290f-4bbc-438e-aefe-e3697a8bcd16?tenant=${tenant}&organization=${organization}`,
  );
  expect(skuReads).toEqual(['NM-1000']);
});
