import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import {
  allocateInitial,
  assertPosition,
  fulfillmentRow,
  replenish,
  reviewDispatch,
} from './support/partial-fulfillment';
import {
  openWorkspaceAccess,
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';
import { openWorkspaceSearch, workspaceGoal } from './support/workspace-search';

const directory = '/v1/sales/order-directory/combined';

function setFixtureNumber(id: string, oldNumber: string, newNumber: string) {
  execFileSync(
    'python3',
    [
      '-c',
      `
import sys
sys.path.insert(0, "tests/integration")
from partial_fulfillment import set_fixture_number
set_fixture_number({"id": sys.argv[1]}, sys.argv[2], sys.argv[3])
`,
      id,
      oldNumber,
      newNumber,
    ],
    { cwd: '..', timeout: 15_000 },
  );
}

async function signIn(page: Page, syntheticIdentity: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(syntheticIdentity);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectNovaMotion(page.getByLabel('Company and organization'));
}

test('real API: find both order kinds by number, then dispatch six and four from the partial order', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_PARTIAL_FULFILLMENT_E2E !== '1',
    'Requires the pinned Sales and Inventory development owners and MongoDB.',
  );
  test.setTimeout(180_000);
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
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, OTHER_TENANT, token
from inventory_order_admission import seed_warehouse
from partial_fulfillment import ORDERS, PARTIAL, SALES, sales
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
# The two stores may legitimately share one client-generated UUID. Fill more
# than one real page, keeping the legitimate business numbers distinct.
legacy = {"customer_id": customer_id, "sku": "NM-1000", "product_revision": "A", "pieces": "1"}
for _ in range(25):
    sales(ORDERS, 201, legacy | {"id": str(uuid4())})
sales(ORDERS, 201, legacy | {"id": order_id})
status, headers, _ = request(f"{ORDERS}/{order_id}/confirmation",
    json.dumps({"command_id": str(uuid4()), "expected_revision": 1}).encode(), origin=SALES)
assert status == 200
print(json.dumps(dict(order=order, legacyNumber=headers["Sales-Order-Number"],
    shippingCode=shipping_code, sourceCode=source_code, otherCode=other_code,
    tenant=TENANT, organization=ORGANIZATION, otherOrganization=OTHER_ORGANIZATION, otherTenant=OTHER_TENANT,
    shipping=shipping["warehouse_id"], shipBin=ship_bins["A"], other=other["warehouse_id"], otherBin=other_bins["A"],
    operator=token(subject="synthetic-admission-operator"), reader=token(),
    observer=token(subject="synthetic-sales-observer"))))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 60_000 },
    ),
  ) as {
    order: { id: string; order_number: string; lines: { id: string }[] };
    legacyNumber: string;
    shippingCode: string;
    sourceCode: string;
    otherCode: string;
    tenant: string;
    organization: string;
    otherOrganization: string;
    otherTenant: string;
    shipping: string;
    shipBin: string;
    other: string;
    otherBin: string;
    operator: string;
    reader: string;
    observer: string;
  };
  const { order, legacyNumber } = fixture;
  const backendSha = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: '..',
    encoding: 'utf8',
  }).trim();
  const setup = `Pinned Sales and Inventory ${backendSha}, disposable MongoDB and synthetic signed actors`;
  const bookmark = `/sales/orders/${order.id}?tenant=${fixture.tenant}&organization=${fixture.organization}`;
  const partialBookmark = `${bookmark}&kind=partial-delivery`;
  const legacyBookmark = `${bookmark}&kind=legacy`;
  const endpoint = `/v1/inventory/order-admissions/${order.id}/${order.lines[0].id}/fulfillment`;
  const headers = {
    Authorization: `Bearer ${fixture.operator}`,
    'X-Erp4us-Tenant': fixture.tenant,
    'X-Erp4us-Organization': fixture.organization,
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await signIn(page, fixture.operator);

  const results = page.getByRole('table', { name: 'Saved orders' });
  const readDirectory = () =>
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === directory &&
        response.request().method() === 'GET',
    );
  const browse = readDirectory();
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  let response = await browse;
  const opened = new Set<string>();
  const next = page.getByRole('button', { name: 'Next page' });
  for (let count = 0; count < 10; count++) {
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      items: unknown[];
      next_after: string | null;
    };
    const links = results.locator('a[href*="&kind="]');
    await expect(links).toHaveCount(body.items.length);
    for (const href of await links.evaluateAll((elements) =>
      elements.map((link) => link.getAttribute('href') ?? ''),
    )) {
      expect(opened.has(href)).toBe(false);
      opened.add(href);
    }
    if (!body.next_after) {
      await expect(next).toHaveCount(0);
      break;
    }
    const follow = readDirectory();
    await next.click();
    response = await follow;
    expect(new URL(response.url()).searchParams.get('after')).toBe(
      body.next_after,
    );
  }
  expect(opened.size).toBeGreaterThan(25);
  expect(opened.has(legacyBookmark)).toBe(true);
  expect(opened.has(partialBookmark)).toBe(true);

  const scope = page.getByLabel('Company and organization');
  const goal = workspaceGoal(page);
  const field = page.getByLabel('Exact reference');
  const search = page.getByRole('button', { name: 'Find orders' });
  const partialLink = results.getByRole('link', {
    name: order.order_number,
    exact: true,
  });
  const legacyLink = results.getByRole('link', {
    name: legacyNumber,
    exact: true,
  });

  async function findNumber(number: string, viaGoal = false) {
    const read = page.waitForResponse((reply) => {
      const url = new URL(reply.url());
      return (
        url.pathname === directory &&
        url.searchParams.get('order_number') === number
      );
    });
    if (viaGoal) {
      await openWorkspaceSearch(page);
      await goal.fill(number);
      await goal.press('Enter');
    } else {
      await page.getByLabel('Search orders by').selectOption('order_number');
      await field.fill(number);
      await search.click();
    }
    const reply = await read;
    const params = new URL(reply.url()).searchParams;
    expect(params.has('order_id')).toBe(false);
    expect(params.has('after')).toBe(false);
    return reply;
  }

  expect((await findNumber(legacyNumber)).status()).toBe(200);
  await expect(legacyLink).toHaveAttribute('href', legacyBookmark);
  await legacyLink.press('Enter');
  await expect(page.getByRole('heading', { name: legacyNumber })).toBeVisible();
  await page.goBack();
  await expect(field).toHaveValue(legacyNumber);
  await expect(legacyLink).toBeVisible();

  const foreign = { ...headers, 'X-Erp4us-Tenant': fixture.otherTenant };
  const denied = await page.request.get(
    `${directory}?order_number=${order.order_number}`,
    {
      headers: { ...foreign, Authorization: `Bearer ${fixture.observer}` },
    },
  );
  expect(denied.status()).toBe(403);
  for (const [tenant, organization] of [
    [fixture.otherTenant, fixture.organization],
    [fixture.tenant, fixture.otherOrganization],
  ]) {
    await selectCompanyScope(scope, tenant, organization);
    expect((await findNumber(order.order_number, true)).status()).toBe(200);
    await expect(
      page.getByText('No orders match this reference', { exact: false }),
    ).toBeVisible();
    await expect(partialLink).toHaveCount(0);
  }
  await selectNovaMotion(scope);

  setFixtureNumber(order.id, order.order_number, legacyNumber);
  try {
    expect((await findNumber(legacyNumber, true)).status()).toBe(409);
    await expect(
      page.getByText('More than one order has this number', { exact: false }),
    ).toBeVisible();
    await expect(legacyLink).toHaveCount(0);
    await captureDesignReference(
      page,
      testInfo,
      'combined-sales-ambiguity',
      setup,
    );
  } finally {
    setFixtureNumber(order.id, legacyNumber, order.order_number);
  }

  expect((await findNumber(order.order_number, true)).status()).toBe(200);
  await expect(partialLink).toHaveAttribute('href', partialBookmark);
  await partialLink.scrollIntoViewIfNeeded();
  await captureDesignReference(page, testInfo, 'combined-sales-exact', setup);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  await partialLink.scrollIntoViewIfNeeded();
  await captureDesignReference(page, testInfo, 'combined-sales-mobile', setup);
  await page.setViewportSize({ width: 1280, height: 900 });
  await partialLink.press('Enter');
  await expect(page).toHaveURL(partialBookmark);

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
  const journalBookmark = `${partialBookmark}#fulfillment/${order.lines[0].id}/${commandId}`;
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
