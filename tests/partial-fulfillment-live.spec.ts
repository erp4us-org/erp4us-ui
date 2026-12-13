import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import {
  allocateInitial,
  assertPosition,
  fulfillmentRow,
  replenish,
  reviewDispatch,
} from './support/partial-fulfillment';
import {
  openWorkspaceAccess,
  selectNovaMotion,
} from './support/workspace-preferences';

async function signIn(page: Page, syntheticIdentity: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(syntheticIdentity);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectNovaMotion(page.getByLabel('Company and organization'));
}

test('real API: dispatch six and four on one numbered order, keeping the other line held', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_PARTIAL_FULFILLMENT_E2E !== '1',
    'Requires the pinned Sales and Inventory development owners and MongoDB.',
  );
  test.setTimeout(150_000);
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
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
from inventory_order_admission import seed_warehouse
from partial_fulfillment import PARTIAL, sales
from smoke import request

suffix = uuid4().hex[:8].upper()
shipping_code, source_code, other_code = [f"UI-{code}-{suffix}" for code in ("SHIP", "SOURCE", "OTHER")]
ship_bins, shipping = seed_warehouse(shipping_code, [("A", 6)])
source_bins, source = seed_warehouse(source_code, [("A", 4)])
other_bins, other = seed_warehouse(other_code, [("A", 3)], "NM-2000")
status, _, customers = request("/v1/partners?role=customer&after=BZ")
assert status == 200
customer_id = next(row["id"] for row in customers["items"] if row["code"] == "CUS-ATLAS")
order_id = str(uuid4())
draft = sales(PARTIAL, 201, {
    "id": order_id, "customer_id": customer_id, "shipment_terms": "partial-delivery",
    "lines": [{"sku": sku, "product_revision": "A", "pieces": amount}
              for sku, amount in (("NM-1000", "10"), ("NM-2000", "3"))],
})
order = sales(f"{PARTIAL}/{order_id}/confirmation", 200,
              {"command_id": str(uuid4()), "expected_revision": draft["revision"]})
print(json.dumps(dict(order=order, shippingCode=shipping_code, sourceCode=source_code, otherCode=other_code,
    tenant=TENANT, organization=ORGANIZATION, otherOrganization=OTHER_ORGANIZATION,
    shipping=shipping["warehouse_id"], shipBin=ship_bins["A"], other=other["warehouse_id"], otherBin=other_bins["A"],
    operator=token(subject="synthetic-admission-operator"), reader=token())))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 60_000 },
    ),
  ) as {
    order: { id: string; order_number: string; lines: { id: string }[] };
    shippingCode: string;
    sourceCode: string;
    otherCode: string;
    tenant: string;
    organization: string;
    otherOrganization: string;
    shipping: string;
    shipBin: string;
    other: string;
    otherBin: string;
    operator: string;
    reader: string;
  };
  const { order } = fixture;
  const bookmark = `/sales/orders/${order.id}?tenant=${fixture.tenant}&organization=${fixture.organization}`;
  const endpoint = `/v1/inventory/order-admissions/${order.id}/${order.lines[0].id}/fulfillment`;
  const headers = {
    Authorization: `Bearer ${fixture.operator}`,
    'X-Erp4us-Tenant': fixture.tenant,
    'X-Erp4us-Organization': fixture.organization,
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await signIn(page, fixture.operator);
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  await page.getByLabel('Search orders by').selectOption('order_id');
  await page.getByLabel('Exact reference').fill(order.id);
  await page.getByRole('button', { name: 'Find orders' }).click();
  await page.getByRole('link', { name: order.order_number }).click();
  await expect(page).toHaveURL(bookmark);

  await allocateInitial(page, 'NM-1000', fixture.shippingCode);
  await assertPosition(page, 'NM-1000', [10, 6, 0, 10, 4]);
  await allocateInitial(page, 'NM-2000', fixture.otherCode);
  await assertPosition(page, 'NM-2000', [3, 3, 0, 3, 0]);
  await fulfillmentRow(page, 'NM-1000').getByRole('button').click();
  await reviewDispatch(page, '6');
  const pendingLink = page.getByRole('link', {
    name: /^Fulfillment journal entry/,
  });
  const commandId = (await pendingLink.getAttribute('href'))?.split('/').at(-1);
  expect(commandId).toMatch(/^[a-f0-9-]{36}$/);
  const commandPath = `${endpoint}/${commandId}`;

  const currentResponse = await page.request.get(endpoint, { headers });
  expect(currentResponse.status()).toBe(200);
  const current = (await currentResponse.json()) as {
    current_warehouse_revision: number;
  };
  const postedCommand = {
    action: 'dispatch',
    pieces: '6',
    expected_revision: 1,
    expected_warehouse_revision: current.current_warehouse_revision,
  };
  // The standard fixture can read Sales orders and Inventory reservations,
  // but cannot settle warehouse stock.
  const readerHeaders = {
    ...headers,
    Authorization: `Bearer ${fixture.reader}`,
  };
  expect((await page.request.get(commandPath, { headers })).status()).toBe(404);
  expect(
    (
      await page.request.put(commandPath, {
        headers: readerHeaders,
        data: postedCommand,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.put(commandPath, {
        headers: {
          ...headers,
          'X-Erp4us-Organization': fixture.otherOrganization,
        },
        data: postedCommand,
      })
    ).status(),
  ).toBe(404);

  let droppedRead = false;
  await page.route(`**${commandPath}`, async (route) => {
    if (route.request().method() === 'PUT') {
      expect(route.request().postDataJSON()).toEqual(postedCommand);
      const owner = await route.fetch();
      expect(owner.status()).toBe(201);
      return route.abort('connectionreset');
    }
    if (!droppedRead) {
      droppedRead = true;
      return route.fulfill({ status: 503 });
    }
    return route.continue();
  });
  await page.getByRole('button', { name: 'Post reviewed dispatch' }).click();
  await expect(
    page.getByText('The exact request is still unconfirmed.', { exact: false }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Check recorded outcome', exact: true })
    .click();
  await assertPosition(page, 'NM-1000', [10, 0, 6, 4, 4]);
  await assertPosition(page, 'NM-2000', [3, 3, 0, 3, 0]);
  await page.screenshot({
    path: testInfo.outputPath('catalog-partial-live-backorder.png'),
    fullPage: true,
  });

  await replenish(page, fixture.sourceCode);
  await reviewDispatch(page, '4');
  await page.getByRole('button', { name: 'Post reviewed dispatch' }).click();
  await assertPosition(page, 'NM-1000', [10, 0, 10, 0, 0]);
  await assertPosition(page, 'NM-2000', [3, 3, 0, 3, 0]);
  const transferred = await page.request.get(
    `/v1/inventory/warehouses/${fixture.shipping}/stock?sku=NM-1000&revision=A&location_id=${fixture.shipBin}`,
    { headers },
  );
  expect(transferred.status()).toBe(200);
  expect(await transferred.json()).toMatchObject({
    total: { physical: '0', reserved: '0', available: '0' },
  });
  const otherStock = await page.request.get(
    `/v1/inventory/warehouses/${fixture.other}/stock?sku=NM-2000&revision=A&location_id=${fixture.otherBin}`,
    { headers },
  );
  expect(otherStock.status()).toBe(200);
  expect(await otherStock.json()).toMatchObject({
    total: { physical: '3', reserved: '3', available: '0' },
  });
  const oldEntry = await page.request.get(commandPath, {
    headers: readerHeaders,
  });
  expect(oldEntry.status()).toBe(200);
  expect(await oldEntry.json()).toMatchObject({
    intent: postedCommand,
    position: { shipped: '6', held: '0', backordered: '4' },
    effects: [
      {
        location_id: fixture.shipBin,
        physical_delta: '-6',
        held_delta: '-6',
        free_delta: '0',
      },
    ],
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const originalPosting = page
    .getByRole('link', { name: /^Recorded dispatch/ })
    .first();
  const journalBookmark = `${bookmark}#fulfillment/${order.lines[0].id}/${commandId}`;
  await expect(originalPosting).toHaveAttribute('href', journalBookmark);
  await originalPosting.click();
  const journal = page.getByRole('region', {
    name: 'Fulfillment journal entry: NM-1000',
  });
  await expect(journal).toContainText('Recorded dispatch · 6 EA');
  await page.reload();
  await signIn(page, fixture.reader);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(journalBookmark);
  await expect(journal).toContainText('Recorded dispatch · 6 EA');
  await expect(
    page.getByRole('button', { name: 'Review dispatch', exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('catalog-partial-live-journal-mobile.png'),
    fullPage: true,
  });
});
