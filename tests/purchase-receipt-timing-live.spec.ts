import { execFileSync } from 'node:child_process';
import { openWorkspaceAccess } from './support/workspace-preferences';
import { expect, test } from '@playwright/test';

const backend = process.env.ERP4US_RECEIPT_TIMING_BACKEND;

test('pinned owners: buyer reads confirmed commitments and exact receipt timing through the UI', async ({
  page,
}) => {
  test.skip(
    !backend,
    'Requires the isolated Backend #338 receipt timing rehearsal.',
  );

  // Discover the issued lines from the already exercised owner fixture, and
  // mint the same fixture's short-lived reader in memory. No owner is mocked.
  const {
    token,
    tenant,
    organization,
    foreignOrganization,
    plan,
    order,
    supplier,
    lines,
  } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
from novamotion_scenario import ORDERS, SALES, INVENTORY, PROCUREMENT, call, fixture_id
from purchase_receipt_timing import READER

sales = call(f"{ORDERS}/{fixture_id('order')}", origin=SALES)
plan = call(f"/v1/inventory/reservations/{sales['id']}/{sales['line']['id']}/material-plan", origin=INVENTORY)
batch = call(f"/v1/procurement/proposals/by-plan/{plan['id']}/purchase-orders", origin=PROCUREMENT)
purchase, = batch["purchase_orders"]
print(json.dumps({
    "token": token(subject=READER), "tenant": TENANT, "organization": ORGANIZATION,
    "foreignOrganization": OTHER_ORGANIZATION, "plan": plan["id"],
    "order": purchase["purchase_order_id"], "supplier": purchase["supplier"]["code"],
    "lines": {row["sku"]: row for row in purchase["lines"]},
}))
`,
      ],
      { cwd: backend, encoding: 'utf8', timeout: 30_000 },
    ),
  ) as {
    token: string;
    tenant: string;
    organization: string;
    foreignOrganization: string;
    plan: string;
    order: string;
    supplier: string;
    lines: Record<
      'NM-SENSOR' | 'NM-SPINDLE',
      { purchase_line_id: string; pieces: string }
    >;
  };

  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(token);
  const session = page.waitForResponse('**/v1/session');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  expect((await session).status()).toBe(200);
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({
      json: {
        issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
        clientId: 'erp4us-workspace',
        purchaseReceiptTiming: true,
      },
    }),
  );
  // Reload public settings via client navigation, preserving the in-memory
  // bearer and verified session. The sign-in provider itself is not needed.
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await openWorkspaceAccess(page);
  await expect(
    page.getByRole('button', { name: 'Sign in with Keycloak' }),
  ).toBeVisible();

  const section = page.getByRole('region', {
    name: 'Supplier commitment evidence',
  });
  const action = section.getByRole('button', {
    name: 'Check commitments and receipt timing',
  });
  async function checkLine(sku: keyof typeof lines) {
    const line = lines[sku];
    const path = `/v2/procurement/proposals/by-plan/${plan}/purchase-orders/${order}/lines/${line.purchase_line_id}/delivery-reliability/receipt-timing`;
    // The purchase order line opens its confirmation with its IDs.
    await page.evaluate((target) => {
      history.pushState(null, '', target);
      dispatchEvent(new PopStateEvent('popstate'));
    }, `/supplier-confirmations?plan=${plan}&order=${order}&line=${line.purchase_line_id}`);
    await page
      .getByLabel('How to enter the confirmation')
      .selectOption('paste');
    await page
      .getByRole('textbox', { name: 'Source excerpt' })
      .fill(
        `Supplier: ${supplier}\nPurchase order: ${order}\nLine: ${line.purchase_line_id}\nQuantity: ${line.pieces} EA\nDelivery date: 2026-03-23`,
      );
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    const pending = page.waitForResponse(
      (response) => new URL(response.url()).pathname === path,
    );
    await action.press('Enter');
    const response = await pending;
    expect(response.status()).toBe(200);
    expect(response.request().method()).toBe('GET');
    expect(new URL(response.url()).search).toBe('');
    expect(response.headers()['cache-control']).toBe('no-store');
    const headers = await response.request().allHeaders();
    // Use a boolean assertion so a failed assertion never prints the bearer.
    expect(headers['authorization'] === `Bearer ${token}`).toBe(true);
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    await expect(section.getByRole('status')).toContainText(
      'Delivery reliability: Unknown',
    );
    await expect(section).toContainText(
      'Source: Inventory confirmed purchase receipts',
    );
    await expect(section).toContainText('Snapshot observed at (UTC)');
    return path;
  }

  const sensorPath = await checkLine('NM-SENSOR');
  await expect(section.locator('.review-summary time')).toHaveText([
    'Mar 20, 2026',
    'Mar 23, 2026',
  ]);
  const lots = section.getByRole('listitem');
  await expect(lots).toHaveCount(2);
  for (const [index, pieces, accepted] of [
    [0, '4 EA', '2026-03-23T09:00:00'],
    [1, '6 EA', '2026-03-20T15:00:00'],
  ] as const) {
    const lot = lots.nth(index);
    await expect(lot).toContainText(pieces);
    await expect(lot.locator('time').nth(0)).toHaveAttribute(
      'datetime',
      new RegExp(`^${accepted}`),
    );
    const posting = await lot.locator('time').nth(1).getAttribute('datetime');
    expect(Date.parse(posting ?? '')).toBeGreaterThan(
      Date.parse(`${accepted}Z`),
    );
  }

  await checkLine('NM-SPINDLE');
  await expect(lots).toHaveCount(1);
  await expect(lots.first()).toContainText(
    'Physical acceptance (receiver-attested, UTC) Unknown',
  );
  await expect(lots.first().locator('time')).toHaveCount(1);
  await expect(lots.first()).toContainText('ERP posting (UTC)');

  const denied = await page.request.get(sensorPath, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Erp4us-Tenant': tenant,
      'X-Erp4us-Organization': foreignOrganization,
    },
  });
  expect(denied.status()).toBe(403);
});
