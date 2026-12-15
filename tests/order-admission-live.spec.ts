import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

async function signIn(page: Page, bearer: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectNovaMotion(page.getByLabel('Company and organization'));
}

test('real API: allocate and consume a confirmed Sales line across bins, replay and read the recorded decision', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_ORDER_ADMISSION_E2E !== '1',
    'Requires the pinned Sales, Inventory and MongoDB development lane.',
  );
  test.setTimeout(150_000);
  // Use the same opening-stock setup as the pinned Inventory owner test.
  // Sales owns confirmation; all location placements use Inventory HTTP.
  const fixture = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
from uuid import uuid4

sys.path.insert(0, "tests/integration")
from inventory_order_admission import seed_warehouse
from sales_inventory import confirmed
from smoke import request
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token

code = "UI-ALLOC-" + uuid4().hex[:8].upper()
bins, command = seed_warehouse(code, [("B", 3), ("A", 4)])
status, _, partners = request("/v1/partners?role=customer&after=BZ")
assert status == 200
customer = next(row for row in partners["items"] if row["code"] == "CUS-ATLAS")
order = confirmed(customer["id"], "NM-1000")
print(json.dumps(dict(code=code, bins=bins, command=command, order=order,
    tenant=TENANT, organization=ORGANIZATION, otherOrganization=OTHER_ORGANIZATION,
    operator=token(subject="synthetic-admission-operator"), reader=token())))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 60_000 },
    ),
  ) as {
    code: string;
    bins: { A: string; B: string };
    command: {
      warehouse_id: string;
      expected_order_revision: number;
      expected_warehouse_revision: number;
    };
    order: {
      id: string;
      customer: { code: string; name: string };
      line: { id: string; name: string };
    };
    tenant: string;
    organization: string;
    otherOrganization: string;
    operator: string;
    reader: string;
  };
  const { order, command, bins } = fixture;
  const endpoint = `/v1/inventory/order-admissions/${order.id}/${order.line.id}`;
  const settlementEndpoint = `${endpoint}/settlement`;
  const bookmark = `/sales/orders/${order.id}/warehouse-allocation/${order.line.id}?tenant=${fixture.tenant}&organization=${fixture.organization}`;
  const headers = {
    Authorization: `Bearer ${fixture.operator}`,
    'X-Erp4us-Tenant': fixture.tenant,
    'X-Erp4us-Organization': fixture.organization,
  };
  const stock = `/v1/inventory/warehouses/${command.warehouse_id}/stock?sku=NM-1000&revision=A`;

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await signIn(page, fixture.operator);
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  // Technical IDs are not a search field; open the order by its link.
  await page.evaluate((path) => {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/sales/orders/${order.id}?tenant=${fixture.tenant}&organization=${fixture.organization}`);
  // The line name shows in the line list and in the line summary.
  await expect(
    page.getByText(order.line.name, { exact: false }).first(),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Allocate confirmed line in a warehouse' })
    .click();
  await expect(page).toHaveURL(bookmark);
  await expect(
    page.getByText(`${order.customer.code} · ${order.customer.name}`),
  ).toBeVisible();
  await page
    .getByLabel('Choose an active warehouse')
    .selectOption({ label: `${fixture.code} · ${fixture.code}` });
  await page
    .getByRole('button', { name: 'Review warehouse allocation' })
    .click();
  const review = page.getByRole('region', {
    name: 'Review warehouse allocation',
  });
  await expect(review).toBeVisible();
  expect((await page.request.get(endpoint, { headers })).status()).toBe(404);
  expect(
    (
      await page.request.put(endpoint, {
        headers: { ...headers, Authorization: `Bearer ${fixture.reader}` },
        data: command,
      })
    ).status(),
  ).toBe(403);
  await page.screenshot({
    path: testInfo.outputPath('catalog-admission-desktop-review.png'),
    fullPage: true,
  });

  const writes: unknown[] = [];
  let firstReadAfterWrite = true;
  await page.route(`**${endpoint}`, async (route) => {
    if (route.request().method() === 'PUT') {
      writes.push(route.request().postDataJSON());
      const owner = await route.fetch();
      expect(owner.status()).toBe(writes.length === 1 ? 201 : 200);
      if (writes.length === 1) return route.abort('connectionreset');
      return route.fulfill({ response: owner });
    }
    if (writes.length === 1 && firstReadAfterWrite) {
      firstReadAfterWrite = false;
      return route.abort('connectionreset');
    }
    return route.continue();
  });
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
  await expect(result.getByRole('listitem')).toHaveText([
    'A · A: 4 EA',
    'B · B: 3 EA',
  ]);
  await expect(result).toContainText('7 EA');
  await expect(result).toContainText('3 EA');
  expect(writes).toEqual([command, command]);

  const original = await page.request.get(endpoint, { headers });
  expect(original.status()).toBe(200);
  expect(await original.json()).toMatchObject({
    order_id: order.id,
    line_id: order.line.id,
    requested: '10',
    allocated: '7',
    shortage: '3',
    commitments: [
      { location_id: bins.A, quantity: '4' },
      { location_id: bins.B, quantity: '3' },
    ],
  });
  const observed = await page.request.get(stock, { headers });
  expect(observed.status()).toBe(200);
  expect((await observed.json()).total).toEqual({
    physical: '9',
    reserved: '7',
    available: '2',
  });
  expect(
    (
      await page.request.get(endpoint, {
        headers: {
          ...headers,
          'X-Erp4us-Organization': fixture.otherOrganization,
        },
      })
    ).status(),
  ).toBe(404);

  const settlement = page.getByRole('region', {
    name: 'Settle the warehouse commitment',
  });
  await settlement.getByLabel('Settlement reason').fill('Verified bin issue');
  await settlement.getByRole('button', { name: 'Review consumption' }).click();
  await expect(
    settlement.getByRole('heading', { name: 'Review consumption' }),
  ).toBeFocused();
  await expect(settlement).toContainText('Physical stock change -7 EA', {
    useInnerText: true,
  });
  await expect(settlement).toContainText('Held stock change -7 EA', {
    useInnerText: true,
  });
  await expect(settlement).toContainText('Free stock change 0 EA', {
    useInnerText: true,
  });
  await expect(settlement).toContainText('Shortage 3 EA', {
    useInnerText: true,
  });
  const before = await page.request.get(settlementEndpoint, { headers });
  expect(before.status()).toBe(200);
  const lifecycle = await before.json();
  expect(lifecycle.settlement).toBeNull();
  const decision = {
    action: 'consume',
    reason: 'Verified bin issue',
    warehouse_id: command.warehouse_id,
    expected_warehouse_revision: lifecycle.current_warehouse_revision,
    expected_order_revision: command.expected_order_revision,
    confirmation_event_id: lifecycle.admission.confirmation_event_id,
    commitments: [
      { location_id: bins.A, quantity: '4' },
      { location_id: bins.B, quantity: '3' },
    ],
  };
  expect(
    (
      await page.request.put(settlementEndpoint, {
        headers: { ...headers, Authorization: `Bearer ${fixture.reader}` },
        data: decision,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.get(settlementEndpoint, {
        headers: {
          ...headers,
          'X-Erp4us-Organization': fixture.otherOrganization,
        },
      })
    ).status(),
  ).toBe(404);
  await page.screenshot({
    path: testInfo.outputPath('catalog-settlement-desktop-review.png'),
    fullPage: true,
  });

  const settlementWrites: unknown[] = [];
  let loseReadback = true;
  await page.route(`**${settlementEndpoint}`, async (route) => {
    if (route.request().method() === 'PUT') {
      settlementWrites.push(route.request().postDataJSON());
      const owner = await route.fetch();
      expect(owner.status()).toBe(settlementWrites.length === 1 ? 201 : 200);
      if (settlementWrites.length === 1) return route.abort('connectionreset');
      return route.fulfill({ response: owner });
    }
    if (settlementWrites.length === 1 && loseReadback) {
      loseReadback = false;
      return route.abort('connectionreset');
    }
    return route.continue();
  });
  await settlement
    .getByRole('button', { name: 'Submit reviewed settlement' })
    .click();
  await expect(settlement).toContainText('still unconfirmed');
  await settlement
    .getByRole('button', { name: 'Replay exact decision' })
    .click();
  await expect(
    settlement.getByRole('heading', { name: 'Consumed', exact: true }),
  ).toBeVisible();
  expect(settlementWrites).toEqual([decision, decision]);

  const posted = await page.request.get(settlementEndpoint, { headers });
  expect(posted.status()).toBe(200);
  expect((await posted.json()).settlement).toMatchObject({
    intent: decision,
    quantity: '7',
    physical_delta: '-7',
    effects: decision.commitments.map(({ location_id, quantity }) => ({
      location_id,
      physical_delta: `-${quantity}`,
      held_delta: `-${quantity}`,
      free_delta: '0',
    })),
  });
  const settledStock = await page.request.get(stock, { headers });
  expect(settledStock.status()).toBe(200);
  expect((await settledStock.json()).total).toEqual({
    physical: '2',
    reserved: '0',
    available: '2',
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await signIn(page, fixture.reader);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(bookmark);
  await expect(result.getByRole('listitem')).toHaveCount(2);
  await expect(
    page.getByRole('button', { name: 'Submit reviewed allocation' }),
  ).toHaveCount(0);
  expect(writes).toHaveLength(2);
  await expect(settlement).toContainText('Recorded stock changes');
  await expect(settlement).toContainText('Verified bin issue');
  await expect(settlement.getByRole('button')).toHaveCount(0);
  expect(settlementWrites).toHaveLength(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({
    path: testInfo.outputPath('catalog-settlement-mobile-readback.png'),
    fullPage: true,
  });
});
import { selectNovaMotion } from './support/workspace-preferences';
