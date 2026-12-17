import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import { openWorkspaceSearch } from './support/workspace-search';

const backend = process.env.ERP4US_PLANNED_QUOTE_BACKEND;

test('pinned owners: classic workspace goal leads to scoped saved offers before purchase terms exist', async ({
  page,
}) => {
  test.skip(
    !backend,
    'Requires the isolated Backend #384 discovery rehearsal.',
  );
  test.setTimeout(180_000);

  // Reuse the pinned owner's synthetic plan and quote exercises. The browser
  // uses their live owner data and a signed fixture token with a simulated IdP.
  const {
    order,
    line,
    plan,
    plannedSku,
    revision,
    supplier,
    tenant,
    org,
    bearer,
  } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, token
from novamotion_scenario import (
    INVENTORY, LINES, MASTER_DATA, PROCUREMENT, SALES, SCENARIO, eventually,
    partner, seed_material_plan, seed_order, wait_until_ready,
)
from procurement_configured_selection import prepare
from smoke import request

for owner in (MASTER_DATA, SALES, INVENTORY, PROCUREMENT):
    wait_until_ready(owner)
order = seed_order(partner("customer", SCENARIO["customer"]))
plan, _, _ = seed_material_plan(order)
base = f"/v1/procurement/proposals/by-plan/{plan['id']}"

def read_proposal():
    status, _, proposal = request(base, origin=PROCUREMENT)
    assert status in (200, 404)
    return proposal if status == 200 else None

proposal = eventually(read_proposal, "Procurement proposal from the Inventory handoff")
def quote_call(body=None, *, target, **kwargs):
    return request(target, json.dumps(body).encode() if body is not None else None,
                   origin=PROCUREMENT, **kwargs)

# The owner's supplier-quote rehearsal registers these units before prepare().
for unit in ("EA", "CASE"):
    status, _, _ = request("/v1/units:register", json.dumps({"code": unit}).encode(),
                           origin=MASTER_DATA)
    assert status in (201, 409), f"Could not register fixture unit {unit}: HTTP {status}"

offers = prepare(proposal, quote_call, {sku: row["unit_price"] for sku, row in LINES.items()})
print(json.dumps({
    "order": plan["order_id"], "line": plan["line_id"], "plan": plan["id"],
    "plannedSku": offers["line"]["sku"], "revision": offers["line"]["revision"],
    "supplier": offers["compatible"]["calculation"]["supplier"],
    "tenant": TENANT, "org": ORGANIZATION, "bearer": token(),
}))
`,
      ],
      { cwd: backend, encoding: 'utf8', timeout: 120_000 },
    ),
  ) as {
    order: string;
    line: string;
    plan: string;
    plannedSku: string;
    revision: string | null;
    supplier: { id: string; code: string; name: string };
    tenant: string;
    org: string;
    bearer: string;
  };

  await connectStockReader(page, bearer, undefined, {
    plannedQuoteSelection: true,
  });
  const writes: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/v1/procurement/') && request.method() !== 'GET')
      writes.push(path);
  });
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await page
    .getByRole('link', {
      name: 'Open the reservation to find saved supplier offers',
    })
    .click();
  const panel = page.getByRole('region', {
    name: 'Configured quote on the planned purchase line',
  });
  await panel
    .getByLabel('Exact planned purchase line')
    .selectOption(`${plannedSku}/${revision ?? ''}`);
  const lookup = panel.getByRole('button', { name: 'Find saved offers' });
  const path = `/v1/procurement/proposals/by-plan/${plan}/configured-quote-drafts`;
  const pending = page.waitForResponse(
    (response) => new URL(response.url()).pathname === path,
  );
  await lookup.press('Enter');
  const response = await pending;
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(response.request().method()).toBe('GET');
  const headers = await response.request().allHeaders();
  expect(headers['authorization'] === `Bearer ${bearer}`).toBe(true);
  expect(headers['x-erp4us-tenant']).toBe(tenant);
  expect(headers['x-erp4us-organization']).toBe(org);
  expect(Object.fromEntries(new URL(response.url()).searchParams)).toEqual({
    sku: plannedSku,
    ...(revision === null ? {} : { revision }),
  });
  const offers = panel.getByRole('table', { name: /Saved supplier offers/ });
  const first = offers.getByRole('row', { name: /FIRST-OFFER/ });
  await expect(first).toContainText('20 EA');
  await expect(offers.getByRole('row')).toHaveCount(6);
  await panel
    .getByText('Filter by supplier (optional)', { exact: true })
    .click();
  const picker = panel.locator('erp-supplier-quote-reference');
  await picker.getByRole('button', { name: 'Choose supplier' }).click();
  await page
    .getByRole('dialog')
    .getByLabel('Supplier code')
    .fill(supplier.code);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Matching suppliers')
    .selectOption(supplier.id);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Use selected record' })
    .click();
  await expect(offers).toHaveCount(0);
  const filtered = page.waitForResponse(
    (reply) => new URL(reply.url()).pathname === path,
  );
  await lookup.click();
  const filteredResponse = await filtered;
  expect(filteredResponse.status()).toBe(200);
  expect(new URL(filteredResponse.url()).searchParams.get('supplier_id')).toBe(
    supplier.id,
  );
  await expect(offers.getByRole('row')).toHaveCount(5);
  await expect(first).toContainText(`${supplier.code} · ${supplier.name}`);
  await expect(
    panel.getByRole('button', { name: 'Confirm quote selection' }),
  ).toHaveCount(0);
  expect(writes).toEqual([]);
});
