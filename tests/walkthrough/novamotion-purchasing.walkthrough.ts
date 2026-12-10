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

const root = { sku, revision };
const reservationPath = `/v1/inventory/reservations/${order}/${line}`;
const materialPlan = `${reservationPath}/material-plan`;
const issuedAt = '2026-12-10T09:00:00Z';
const purchaseLine = {
  purchase_line_id: fixtureId(9),
  sku: component,
  revision: null,
  unit: 'EA',
};
const batch = {
  batch_id: fixtureId(1),
  plan_id: plan,
  proposal_id: fixtureId(3),
  order_id: order,
  line_id: line,
  terms_revision: 2,
  policy_id: fixtureId(6),
  policy_revision: 1,
  state: 'issued',
  currency: 'EUR',
  total: '949.00',
  issued_at: issuedAt,
  purchase_orders: [
    {
      purchase_order_id: fixtureId(7),
      supplier: {
        id: fixtureId(8),
        code: 'SUP-01',
        name: 'Automation supplier',
      },
      total: '949.00',
      lines: [
        {
          ...purchaseLine,
          pieces: '4',
          unit_price: '237.25',
          line_total: '949.00',
        },
      ],
    },
  ],
};
const batchPath = `/v1/procurement/proposals/by-plan/${plan}/purchase-orders`;
const receiptPath = `${batchPath}/${fixtureId(7)}/lines/${purchaseLine.purchase_line_id}/receipt-status`;
const shortage = {
  basis: 'frozen_net_plan',
  order_id: order,
  line_id: line,
  plan_id: plan,
  sku,
  product_revision: revision,
  created_at: '2026-12-10T08:55:00Z',
  source_event_id: fixtureId(12),
  material_plan_path: materialPlan,
  unit: 'EA',
  current_allocation: 'not_evaluated',
  expected_open_purchase_supply: 'not_evaluated',
  shortages: [
    {
      sku: component,
      requested: '6',
      reserved: '2',
      uncovered: '4',
      parent_paths: [[root]],
    },
  ],
};
const reservation = {
  order_id: order,
  line_id: line,
  sku,
  product_revision: revision,
  unit: 'EA',
  requested: '3',
  reserved: '0',
  outstanding: '3',
  warehouse_id: fixtureId(10),
  source_event_id: fixtureId(11),
};
const savedPlan = {
  ...reservation,
  id: plan,
  source_event_id: shortage.source_event_id,
  created_at: shortage.created_at,
  production: [{ ...root, requested: '3', reserved: '0', uncovered: '3' }],
  materials: [
    {
      sku: component,
      revision: null,
      requested: '6',
      reserved: '2',
      uncovered: '4',
    },
  ],
};
const expectedSupply = {
  plan_id: plan,
  sku: component,
  batch_id: batch.batch_id,
  issued_at: issuedAt,
  observed_at: '2026-12-10T09:03:00Z',
  balance_status: 'unavailable',
  outstanding_pieces: null,
  lines: [
    {
      ...purchaseLine,
      purchase_order_id: fixtureId(7),
      ordered_pieces: '4',
      delivery: { status: 'unknown' },
    },
  ],
};
const partial = {
  purchase_order_id: fixtureId(7),
  purchase_line_id: purchaseLine.purchase_line_id,
  unit: 'EA',
  ordered_pieces: '4',
  state: 'observed',
  received_pieces: '1',
  open_pieces: '3',
  through_receipt_sequence: 1,
  projected_at: '2026-12-10T09:05:00Z',
};
const complete = {
  ...partial,
  received_pieces: '4',
  open_pieces: '0',
  through_receipt_sequence: 2,
  projected_at: '2026-12-10T09:10:00Z',
};

test('review a shortage, the issued purchase and recorded partial receipt', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.skip(
    baseURL !== 'http://127.0.0.1:4200',
    'Uses the Automation receiving profile.',
  );
  let receipt = partial;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'inventory.material-plan.read',
      'inventory.reservation.read',
      'manufacturing.plan.read',
      'procurement.purchase-order.read',
    ],
    (route, url) => {
      if (route.request().method() !== 'GET') return undefined;
      if (url.pathname === reservationPath && !url.search)
        return route.fulfill({ json: reservation });
      if (url.pathname === materialPlan && !url.search)
        return route.fulfill({ json: savedPlan });
      if (url.pathname === `${materialPlan}/procurement-handoff` && !url.search)
        return route.fulfill({
          json: { plan_id: plan, event_id: fixtureId(17), state: 'published' },
        });
      if (url.pathname === `${materialPlan}/${plan}/shortages` && !url.search)
        return route.fulfill({ json: shortage });
      if (
        url.pathname === `${batchPath}/expected-supply` &&
        url.search === `?sku=${component}`
      )
        return route.fulfill({ json: expectedSupply });
      if (url.pathname === batchPath && !url.search)
        return route.fulfill({ json: batch });
      if (url.pathname === receiptPath && !url.search)
        return route.fulfill({ json: receipt });
      return undefined;
    },
    [],
    {
      selectedScope: automationScope,
      settings: {
        purchaseSupplyEvidence: true,
        automationPurchaseReceiptStatus: true,
      },
    },
  );
  const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
  const checkPurchase = page.getByRole('button', {
    name: `Check purchase evidence · ${component}`,
  });
  const receiptPanel = page.locator('erp-purchase-receipt-status');
  const checkReceipt = receiptPanel.getByRole('button', {
    name: `Check receipt status: ${component}`,
  });
  const purchaseBookmark = `/issued-purchases/${plan}/${batch.batch_id}?${scopeQuery}`;

  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'novamotion-purchasing-v1',
    'NovaMotion shortage and purchase review',
    async (caption) => {
      await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
      await caption(
        'Start from a saved plan for three NovaMotion Automation units.',
        5000,
      );
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await expect(checkPurchase).toBeVisible();
      await checkPurchase.scrollIntoViewIfNeeded();
      await caption(
        'At planning time: 6 components needed, 2 reserved, 4 uncovered.',
        6000,
      );
      await checkPurchase.click();
      const supply = page.getByRole('heading', {
        name: 'Expected supply · issued purchase lines',
      });
      await expect(supply).toBeVisible();
      await supply.scrollIntoViewIfNeeded();
      await caption(
        'The issued line covers 4 pieces. Expected supply is not a receipt.',
        6000,
      );
      await page
        .getByRole('link', { name: 'Open source material plan' })
        .click();
      const review = page.getByRole('link', {
        name: 'Open issued purchase review',
      });
      await expect(review).toHaveAttribute('href', purchaseBookmark);
      await review.scrollIntoViewIfNeeded();
      await caption(
        'Follow the source plan to its already-issued purchase review.',
        5500,
      );
      await review.click();
      await expect(page).toHaveURL(purchaseBookmark);
      await expect(
        page.getByRole('heading', { name: 'Issued purchase orders' }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: 'Hide Workspace search' })
        .click();
      await expect(checkReceipt).toBeVisible();
      await checkReceipt.scrollIntoViewIfNeeded();
      await caption(
        'The issued purchase is fixture data. This clip starts after approval and issue.',
        5400,
      );
      await checkReceipt.click();
      await expect(receiptPanel.locator('dd')).toHaveText([
        '4 EA',
        '1 EA',
        '3 EA',
      ]);
      await receiptPanel.locator('dl').scrollIntoViewIfNeeded();
      await caption(
        'First receipt snapshot: 4 ordered, 1 received, 3 open.',
        6500,
        'poster.png',
      );
      receipt = complete;
      await checkReceipt.click();
      await expect(receiptPanel.locator('dd')).toHaveText([
        '4 EA',
        '4 EA',
        '0 EA',
      ]);
      await receiptPanel.locator('dl').scrollIntoViewIfNeeded();
      await caption(
        'Later fixture snapshot: 4 received, 0 open. This check is read-only.',
        6500,
      );
      expect(unexpected).toEqual([]);
    },
    'Browser fixture',
  );
});
