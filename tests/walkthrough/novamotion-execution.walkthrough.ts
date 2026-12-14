import { expect, test } from '@playwright/test';
import { automationScope, openFixtureWorkspace } from './fixture';
import {
  component,
  fixtureId,
  line,
  order,
  plan,
  revision,
  scopeQuery,
  sku,
} from './novamotion';
import { recordWalkthrough } from './recording';
import {
  openWorkspaceSearch,
  workspaceGoal,
} from '../support/workspace-search';

const savedRun = {
  order_id: order,
  line_id: line,
  plan_id: plan,
  run_id: fixtureId(13),
  sku,
  revision,
  unit: 'EA',
  output_pieces: '3',
  inputs: [{ sku: component, revision: null, pieces: '6' }],
};
const released = {
  ...savedRun,
  state: 'released',
  released_at: '2026-12-10T09:15:00Z',
};
const completed = {
  ...savedRun,
  state: 'completion_recorded',
  completion_id: fixtureId(14),
  recorded_at: '2026-12-10T09:20:00Z',
};
const shipped = {
  order_id: order,
  line_id: line,
  dispatch_id: fixtureId(15),
  order_revision: 2,
  terms: 'ship-complete',
  sku,
  product_revision: revision,
  unit: 'EA',
  pieces: '3',
  requested_at: '2026-12-10T09:25:00Z',
  state: 'shipped',
  posting_id: fixtureId(16),
  posted_at: '2026-12-10T09:26:00Z',
};
const runPath = `/v1/manufacturing/orders/${order}/lines/${line}/production-runs/${sku}/${revision}`;
const dispatchPath = `/v1/sales/orders/${order}/lines/${line}/dispatch`;

test('open saved Automation production and dispatch outcomes', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.skip(!baseURL?.endsWith(':14200'), 'Uses the opt-in execution profile.');
  const records = new Map<string, object>([
    [`${runPath}/release`, released],
    [`${runPath}/completion`, completed],
    [dispatchPath, shipped],
  ]);
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['manufacturing.production-run.read', 'sales.order.read'],
    (route, url) => {
      const record = records.get(url.pathname);
      return record && route.request().method() === 'GET' && !url.search
        ? route.fulfill({ json: record })
        : undefined;
    },
    [],
    { selectedScope: automationScope, settings: { executionPreview: true } },
  );
  const goal = workspaceGoal(page);
  const submit = page.getByRole('button', { name: 'Continue', exact: true });
  const instructions = page.getByRole('region', {
    name: `Released instructions · ${sku}/${revision}`,
  });
  const actuals = page.getByRole('region', { name: 'Accepted actuals' });
  const posted = page.getByRole('region', {
    name: 'Dispatched — Inventory stock posted',
  });

  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'novamotion-execution-v1',
    'NovaMotion saved production and dispatch',
    async (caption) => {
      await openWorkspaceSearch(page);
      await goal.fill(
        `Show saved production run ${order} ${line} ${sku}/${revision}`,
      );
      await caption(
        'Look up a saved run by Sales order, line and assembly revision.',
        5200,
      );
      await submit.click();
      const runReview = instructions.getByRole('link', {
        name: 'Open saved run review',
      });
      await expect(runReview).toHaveAttribute(
        'href',
        `/production-runs/${order}/${line}/${plan}/${sku}/${revision}/${savedRun.run_id}?${scopeQuery}`,
      );
      await instructions.scrollIntoViewIfNeeded();
      await caption(
        'Released instructions call for 6 components and 3 finished units.',
        6200,
      );
      await runReview.click();
      await expect(actuals).toContainText('Measured good output (EA): 3');
      await expect(actuals).toContainText(`${component}: 6 EA`);
      await actuals.scrollIntoViewIfNeeded();
      await caption(
        'The saved run shows accepted actuals from the completion fixture.',
        6600,
        'poster.png',
      );
      await openWorkspaceSearch(page);
      await goal.fill(`Show saved shipment ${order} ${line}`);
      await caption(
        'Use the same order and line to find the saved dispatch.',
        5200,
      );
      await submit.click();
      const shipmentReview = posted.getByRole('link', {
        name: 'Open saved shipment review',
      });
      await expect(shipmentReview).toHaveAttribute(
        'href',
        `/shipment-reviews/${order}/${line}/${shipped.dispatch_id}?${scopeQuery}`,
      );
      await shipmentReview.click();
      await expect(posted).toContainText(shipped.posting_id);
      await expect(
        posted.locator('dd').filter({ hasText: '3 EA' }),
      ).toHaveCount(2);
      await posted.scrollIntoViewIfNeeded();
      await caption(
        'The dispatch fixture shows 3 EA posted to Inventory, with a posting ID.',
        6800,
      );
      await caption(
        'These are saved records. Release, completion and dispatch are not performed here.',
        5400,
      );
      expect(unexpected).toEqual([]);
    },
    'Browser fixture',
  );
});
