import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { simulateBom } from '../scripts/mock/bom.mjs';
import {
  createStockRunScenario,
  stockRunPermission,
  stockRunPermissions,
} from '../scripts/mock/stock-runs.mjs';
import { captureDesignReference } from './support/design-reference';
import {
  recordStockRun,
  reviewStockPosting,
  reviewStockRun,
} from './support/stock-run';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const sibling = '8af68084-19d6-4e31-8203-f9f4708b9bee';
const actor = '77ced91e-b988-4121-a4ed-f77055df87f5';

async function openFixture(page: Page) {
  const simulator = createStockRunScenario(actor);
  const faults = {
    dropCompletion: false,
    denyCompletion: false,
    conflictPost: false,
  };
  const writes: { path: string; body: unknown }[] = [];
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
          permissions: [
            'manufacturing.plan.read',
            'inventory.warehouse.read',
            'inventory.warehouse-stock.read',
            'inventory.warehouse-stock.journal.read',
            ...(id === organization
              ? stockRunPermissions
              : [stockRunPermissions[0]]),
          ],
        })),
      },
    }),
  );
  await page.route(/\/v1\/(?:manufacturing|inventory)\//, async (route) => {
    const request = route.request();
    const method = request.method();
    const { pathname: path, searchParams } = new URL(request.url());
    if (path.startsWith('/v1/manufacturing/boms')) {
      const json = simulateBom(path, searchParams, method, 'stock-runs');
      return route.fulfill({
        status: typeof json.status === 'number' ? json.status : 200,
        json,
      });
    }
    if (!stockRunPermission(method, path))
      return route.fulfill({ status: 404 });
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    if (request.headers()['x-erp4us-organization'] !== organization)
      return route.fulfill({ status: 404 });
    const body = request.postData()
      ? (request.postDataJSON() as unknown)
      : undefined;
    if (method === 'POST') writes.push({ path, body });
    if (
      method === 'GET' &&
      path.endsWith('/completion') &&
      faults.denyCompletion
    )
      return route.fulfill({ status: 403 });
    if (method === 'POST' && path.endsWith('/posting') && faults.conflictPost)
      return route.fulfill({ status: 409 });
    const reply = simulator(method, path, searchParams, body);
    if (
      method === 'POST' &&
      path.endsWith('/completion') &&
      faults.dropCompletion
    )
      return route.abort();
    return route.fulfill(reply);
  });
  await page.goto(
    `/manufacturing/boms?tenant=${tenant}&organization=${organization}`,
  );
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-stock-run-fixture');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'NovaMotion / Operations' });
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  return { writes, faults };
}

test('fixture: review whole pieces, replay original actuals, and recover a stock conflict', async ({
  page,
}) => {
  const { writes, faults } = await openFixture(page);
  const main = page.getByRole('main');
  await reviewStockRun(page, 'CUT-BLANK', ['RAW-BAR', 'Z-CAP']);
  await main.getByRole('button', { name: 'Edit actuals' }).press('Enter');
  await expect(main.getByLabel('Planned output (EA)')).toBeFocused();
  await main.getByLabel('Unexplained good-output shortfall (EA)').fill('');
  await main.getByRole('button', { name: 'Review completion' }).click();
  await expect(
    main.getByText('Select an active bin.', { exact: false }),
  ).toBeVisible();
  expect(writes).toHaveLength(0);
  await main.getByLabel('Unexplained good-output shortfall (EA)').fill('3');
  await main.getByRole('button', { name: 'Review completion' }).press('Enter');

  faults.dropCompletion = true;
  await main
    .getByRole('button', { name: 'Record reviewed completion' })
    .click();
  await expect(
    main.getByText('The write is still unconfirmed.', { exact: false }),
  ).toBeVisible();
  faults.denyCompletion = true;
  await main.getByRole('button', { name: 'Read run evidence again' }).click();
  await expect(
    main.getByText('The owner denied this operation', { exact: false }),
  ).toBeVisible();
  faults.denyCompletion = false;
  faults.dropCompletion = false;
  await main
    .getByRole('button', { name: 'Retry the same reviewed command' })
    .click();
  await expect(main.getByText('Recorded by Manufacturing')).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[1]).toEqual(writes[0]);
  await expect(main.getByText('Posted by Inventory')).toHaveCount(0);
  await expect(
    main.getByRole('row', { name: /CUT-BLANK A No balance recorded/ }),
  ).toBeVisible();

  await reviewStockPosting(page);
  await main.getByRole('button', { name: 'Cancel' }).press('Enter');
  await expect(
    main.getByRole('button', { name: 'Review stock posting' }),
  ).toBeFocused();
  await reviewStockPosting(page);
  faults.conflictPost = true;
  await main.getByRole('button', { name: 'Post reviewed stock' }).click();
  await expect(
    main.getByText('Inventory rejected this post.', { exact: false }),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Review stock posting' }),
  ).toHaveCount(0);
  faults.conflictPost = false;
  await main.getByRole('button', { name: 'Read run evidence again' }).click();
  await reviewStockPosting(page);
  await main.getByRole('button', { name: 'Post reviewed stock' }).click();
  await expect(main.getByText('Posted by Inventory')).toBeVisible();
  await expect(
    main
      .getByRole('region', { name: 'Warehouse journal readback' })
      .getByRole('row'),
  ).toHaveCount(4);
  await expect(
    main.getByRole('row', { name: /CUT-BLANK A 7 7 0/ }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
  const bomValue = main.locator('erp-stock-run-actuals dd').first();
  await expect
    .poll(async () => (await bomValue.boundingBox())?.width ?? 0)
    .toBeGreaterThan(140);
  expect(
    (
      await new AxeBuilder({ page })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await setWorkspaceLanguage(page, 'de');
  await expect(main.getByText('Im Lager gebucht')).toBeVisible();
  await page
    .getByLabel('Mandant und Organisation')
    .selectOption({ label: 'NovaMotion / Service' });
  await expect(main.getByText('Im Lager gebucht')).toHaveCount(0);
  await expect(main.getByText('NovaMotion / Operations')).toBeVisible();
});

test('mock profile: capture the running two-stage stock run', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_STOCK_RUN_MOCK_E2E !== '1',
    'Run with npm run start:mock.',
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/__mock');
  await page
    .getByRole('combobox', { name: 'Scenario', exact: true })
    .selectOption('stock-runs');
  await page.getByRole('button', { name: 'Apply and reset' }).click();
  await page
    .getByRole('link', { name: 'Open stockable production runs' })
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Workspace access' })
    .click();
  // Workspace access forwards straight to the provider and back.
  await expect(page).toHaveURL(
    (url) => url.pathname === '/manufacturing/stock-runs',
    { timeout: 20_000 },
  );
  const main = page.getByRole('main');
  const capture = (name: string) =>
    captureDesignReference(
      page,
      testInfo,
      `stock-run-${name}`,
      'Running mock build: NovaMotion stock-runs scenario',
      process.env.GITHUB_SHA,
    );
  await main.getByRole('link', { name: 'BOM Explorer' }).click();
  await expect(main.getByRole('link', { name: /CUT-BLANK/ })).toBeVisible();
  await capture('released-boms');
  await reviewStockRun(page, 'CUT-BLANK', ['RAW-BAR', 'Z-CAP']);
  await capture('actuals-review');
  await recordStockRun(page);
  await reviewStockPosting(page);
  await main.getByRole('button', { name: 'Post reviewed stock' }).click();
  await expect(
    main.getByRole('row', { name: /CUT-BLANK A 7 7 0/ }),
  ).toBeVisible();
  await expect(
    main.getByRole('row', { name: /CUT-BLANK \/ A 7 [a-f0-9-]{36}/ }),
  ).toBeVisible();
  await main
    .getByRole('heading', { name: 'Warehouse journal readback' })
    .evaluate((heading) => heading.scrollIntoView({ block: 'center' }));
  await capture('blank-posted');
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: 'Stockable production runs' })
    .click();
  await main.getByRole('link', { name: 'BOM Explorer' }).click();
  await reviewStockRun(page, 'FINISHED-SHAFT', ['CUT-BLANK']);
  await recordStockRun(page);
  await reviewStockPosting(page);
  await main.getByRole('button', { name: 'Post reviewed stock' }).click();
  await expect(
    main.getByRole('row', { name: /FINISHED-SHAFT B 7 7 0/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await main
    .getByRole('heading', { name: 'Finished shaft', exact: true })
    .evaluate((heading) => heading.scrollIntoView({ block: 'center' }));
  await capture('shaft-posted-mobile');
});
