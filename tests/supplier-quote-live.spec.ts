import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  fillSupplierQuote,
  fixtureTerms,
  previewButton,
  quoteDrafts,
  quoteTitle,
  retryButton,
  reviewRegion,
  saveButton,
  savedRegion,
} from './support/supplier-quote';

const backend = process.env.ERP4US_SUPPLIER_QUOTE_BACKEND;

function ownerSetup(code: string, args: string[] = []) {
  return execFileSync(
    'python3',
    [
      '-B',
      '-c',
      `
import json
import os
import sys
from pathlib import Path
from uuid import uuid4
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
from smoke import request, wait_until_ready
rule = json.loads(Path("contracts/examples/procurement/supplier-quote-draft-v1.json").read_text())["revise_pack_rule"]

def master(path, body):
    status, _, data = request(path, json.dumps(body).encode())
    assert status in (201, 409) if path == "/v1/units:register" else status == 201
    return data

${code}
`,
      ...args,
    ],
    { cwd: backend, encoding: 'utf8', timeout: 125_000 },
  );
}

test('pinned owners: retry a lost acknowledgement after a pack revision, then read the frozen draft', async ({
  page,
}) => {
  test.skip(
    !backend,
    'Requires the isolated Backend #364 supplier quote rehearsal.',
  );
  test.setTimeout(155_000);
  const { buyer, article, supplier, tenant, organization, otherOrganization } =
    JSON.parse(
      ownerSetup(`
wait_until_ready()
wait_until_ready(f"http://127.0.0.1:{os.getenv('ERP4US_PROCUREMENT_PORT', '8094')}")
for unit in ("EA", "CASE"):
    master("/v1/units:register", {"code": unit})
article = master("/v1/articles:register", {
    "sku": f"UI-PACK-{uuid4().hex[:12].upper()}", "name": "Quote pack fixture",
})["id"]
supplier = master("/v1/partners:register", {
    "code": f"UI-QUOTE-{uuid4().hex[:12].upper()}", "name": "Quote supplier fixture", "roles": ["supplier"],
})["id"]
master(f"/v1/articles/{article}/purchase-pack-rule", rule)
print(json.dumps({
    "buyer": token(subject="synthetic-quote-buyer"), "article": article, "supplier": supplier,
    "tenant": TENANT, "organization": ORGANIZATION, "otherOrganization": OTHER_ORGANIZATION,
}))
`),
    ) as {
      buyer: string;
      article: string;
      supplier: string;
      tenant: string;
      organization: string;
      otherOrganization: string;
    };

  // Session and both business owners are live. A test-only adapter simulates a
  // lost acknowledgement after the actual owner's 201 response.
  await connectStockReader(page, buyer, undefined, {
    supplierQuoteDrafts: true,
  });
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ label: 'NovaMotion' });
  await page.getByRole('link', { name: quoteTitle }).click();
  await fillSupplierQuote(page, {
    ...fixtureTerms,
    article_id: article,
    supplier_id: supplier,
  });
  const preview = page.getByRole('button', { name: previewButton });
  await preview.click();
  const reviewed = page.getByRole('region', { name: reviewRegion });
  await expect(reviewed).toContainText('EUR 0.108');
  await expect(reviewed).toContainText('EUR 0.11');
  await expect(reviewed).toContainText('1 CASE = 12 EA');
  let created: unknown;
  let writeBody: string | null = null;
  let draftId = '';
  await page.route(
    `**${quoteDrafts}*`,
    async (route) => {
      const request = route.request();
      expect(request.method()).toBe('POST');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      created = await response.json();
      draftId = new URL(request.url()).pathname.slice(quoteDrafts.length);
      writeBody = request.postData();
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: saveButton }).press('Enter');
  await expect(page.getByText(/save could not be confirmed/)).toBeVisible();
  ownerSetup(
    `
master(f"/v1/articles/{sys.argv[1]}/purchase-pack-rule", {
    **rule, "expected_revision": 1, "stock_per_purchase": {"value": "10", "unit": "EA"},
})
`,
    [article],
  );

  const retryResponse = page.waitForResponse(`**${quoteDrafts}${draftId}`);
  await page.getByRole('button', { name: retryButton }).press('Enter');
  const replayed = await retryResponse;
  expect(replayed.request().postData()).toBe(writeBody);
  expect(replayed.status()).toBe(200);
  expect(await replayed.json()).toEqual(created);

  const saved = page.getByRole('region', { name: savedRegion });
  await expect(saved).toContainText(draftId);
  const id = page.getByLabel('Saved draft ID');
  await id.fill(draftId);
  await page.getByRole('button', { name: 'Read saved draft' }).press('Enter');
  await expect(page.getByText(/original saved evidence/)).toBeVisible();
  await expect(saved).toContainText('1 CASE = 12 EA');
  await expect(saved).toContainText('Revision 1');
  await scope.selectOption({
    label: `${tenant.slice(0, 8)} / ${otherOrganization.slice(0, 8)}`,
  });
  await expect(saved).toHaveCount(0);
  await id.fill(draftId);
  await page.getByRole('button', { name: 'Read saved draft' }).press('Enter');
  await expect(page.getByText(/draft was not found/)).toBeVisible();
});
