import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import policyFixture from './fixtures/supplier-quote-policy-versioned.json';
import { connectStockReader } from './support/stock-threshold-signin';
import { openWorkspaceSearch } from './support/workspace-preferences';
import {
  fillSupplierQuoteTerms,
  halfUpPreviewButton,
  halfUpReviewRegion,
  halfUpSaveButton,
  policyDraftPreview,
  policyPreview,
  policyPreviewButton,
  policyRead,
  policyReadButton,
  policyReviewRegion,
  policySavedRegion,
  previewButton,
  quoteDrafts,
  quotePreview,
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
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, OTHER_TENANT, EXTERNAL_ORGANIZATION, token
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

test('pinned owners: explicitly save, retry and reopen each policy across pack revisions', async ({
  page,
}) => {
  test.skip(
    !backend,
    'Requires the isolated Backend #373 supplier quote rehearsal.',
  );
  test.setTimeout(185_000);
  // A response that never comes fails at its own wait, not at the test end.
  page.setDefaultTimeout(30_000);
  const {
    buyer,
    writer,
    noQuoteGrant,
    article,
    supplier,
    tenant,
    organization,
    otherOrganization,
    otherTenant,
    externalOrganization,
  } = JSON.parse(
    ownerSetup(`
wait_until_ready()
wait_until_ready(f"http://127.0.0.1:{os.getenv('ERP4US_PROCUREMENT_PORT', '8094')}")
for unit in ("EA", "CASE"):
    master("/v1/units:register", {"code": unit})
article = master("/v1/articles:register", {
    "sku": f"UI-PACK-{uuid4().hex[:12].upper()}", "name": "Quote pack fixture",
})
supplier = master("/v1/partners:register", {
    "code": f"UI-QUOTE-{uuid4().hex[:12].upper()}", "name": "Quote supplier fixture", "roles": ["supplier"],
})
master(f"/v1/articles/{article['id']}/purchase-pack-rule", rule)
print(json.dumps({
    "buyer": token(subject="synthetic-quote-buyer"), "writer": token(),
    "noQuoteGrant": token(subject="synthetic-reader"),
    "article": {"id": article["id"], "sku": article["sku"]},
    "supplier": {"id": supplier["id"], "code": supplier["code"]},
    "tenant": TENANT, "organization": ORGANIZATION, "otherOrganization": OTHER_ORGANIZATION,
    "otherTenant": OTHER_TENANT, "externalOrganization": EXTERNAL_ORGANIZATION,
}))
`),
  ) as {
    buyer: string;
    writer: string;
    noQuoteGrant: string;
    article: { id: string; sku: string };
    supplier: { id: string; code: string };
    tenant: string;
    organization: string;
    otherOrganization: string;
    otherTenant: string;
    externalOrganization: string;
  };

  // Session and both business owners are live. A test-only adapter simulates a
  // lost acknowledgement after the actual owner's 201 response.
  // The synthetic writer has both lookup and quote grants in NovaMotion.
  await connectStockReader(page, writer, undefined, {
    supplierQuoteDrafts: true,
  });
  const scope = page.getByLabel('Company and organization');
  await selectNovaMotion(scope);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: quoteTitle }).click();
  const articleInput = page.getByRole('group', {
    name: 'Article',
    exact: true,
  });
  const sku = articleInput.getByLabel('SKU', { exact: true });
  await sku.fill(article.sku);
  await sku.press('Enter');
  await articleInput
    .getByLabel('Matching Articles')
    .selectOption({ label: `${article.sku} · Quote pack fixture` });
  await articleInput
    .getByRole('button', { name: 'Use selected record' })
    .press('Enter');
  await expect(
    articleInput.getByText(`Selected: ${article.sku}`, { exact: false }),
  ).toBeVisible();
  const supplierInput = page.getByRole('group', {
    name: 'Supplier',
    exact: true,
  });
  const code = supplierInput.getByLabel('Supplier code');
  await code.fill(supplier.code);
  await code.press('Enter');
  await supplierInput
    .getByLabel('Matching suppliers')
    .selectOption({ label: `${supplier.code} · Quote supplier fixture` });
  await supplierInput
    .getByRole('button', { name: 'Use selected record' })
    .press('Enter');
  await expect(
    supplierInput.getByText(`Selected: ${supplier.code}`, { exact: false }),
  ).toBeVisible();
  const terms = {
    ...policyFixture.historical_half_even_draft.calculation.terms,
    article_id: article.id,
    supplier_id: supplier.id,
  };
  await fillSupplierQuoteTerms(page, terms);
  const expectedPreview = page.waitForResponse(`**${policyPreview}`);
  await page.getByRole('button', { name: policyPreviewButton }).press('Enter');
  const policyResponse = await expectedPreview;
  expect(policyResponse.status()).toBe(200);
  expect(policyResponse.headers()['cache-control']).toBe('no-store');
  expect(policyResponse.request().postDataJSON()).toEqual(terms);
  const expectedCalculation = policyFixture.half_up_reader_example.calculation;
  expect(await policyResponse.json()).toMatchObject({
    terms,
    unrounded_net: expectedCalculation.unrounded_net,
    rounded_net: expectedCalculation.rounded_net,
    rounding: expectedCalculation.rounding,
  });
  const policyReviewed = page.getByRole('region', { name: policyReviewRegion });
  await expect(policyReviewed).toContainText('EUR 1.005');
  await expect(policyReviewed).toContainText('EUR 1.01');
  await expect(policyReviewed).toContainText(/Revision 2.*away from zero/);
  await expect(page.getByRole('button', { name: saveButton })).toHaveCount(0);

  const preview = page.getByRole('button', { name: previewButton });
  const previewResponse = page.waitForResponse(`**${quotePreview}`);
  await preview.click();
  expect((await previewResponse).request().postDataJSON()).toEqual(terms);
  const reviewed = page.getByRole('region', { name: reviewRegion });
  await expect(policyReviewed).toHaveCount(0);
  await expect(reviewed).toContainText('EUR 1.005');
  await expect(reviewed).toContainText('EUR 1.00');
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
    [article.id],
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
  const policyPath = policyRead(draftId);
  const expectedHistory = page.waitForResponse(`**${policyPath}`);
  const policyReadAction = page.getByRole('button', { name: policyReadButton });
  await policyReadAction.press('Enter');
  const historyResponse = await expectedHistory;
  expect(historyResponse.request().method()).toBe('GET');
  expect(historyResponse.status()).toBe(200);
  expect(historyResponse.headers()['cache-control']).toBe('no-store');
  expect(await historyResponse.json()).toEqual(created);
  const policySaved = page.getByRole('region', { name: policySavedRegion });
  const openBookmark = async (
    id: string,
    snapshot: unknown,
    rounding: RegExp,
  ) => {
    const url = `/supplier-quote-drafts/${id}?tenant=${tenant}&organization=${organization}`;
    const link = page.getByRole('link', { name: 'Open saved supplier quote' });
    await expect(link).toHaveAttribute('href', url);
    const read = page.waitForResponse(`**${policyRead(id)}`);
    await link.press('Enter');
    const response = await read;
    expect(response.request().method()).toBe('GET');
    expect(response.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(response.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(snapshot);
    await expect(page).toHaveURL(url);
    await expect(page.getByRole('main')).toContainText(rounding);
  };
  await expect(policySaved).toContainText('EUR 1.005');
  await expect(policySaved).toContainText('EUR 1.00');
  await expect(policySaved).toContainText('1 CASE = 12 EA');
  await expect(policySaved).toContainText(/Revision 1.*even digit/);
  await openBookmark(draftId, created, /Revision 1.*even digit/);

  const revisePack = (revision: number, stock: string) =>
    ownerSetup(
      `
master(f"/v1/articles/{sys.argv[1]}/purchase-pack-rule", {
    **rule, "expected_revision": int(sys.argv[2]),
    "stock_per_purchase": {"value": sys.argv[3], "unit": "EA"},
})
`,
      [article.id, String(revision), stock],
    );
  revisePack(2, '12');
  await connectStockReader(page, writer, undefined, {
    supplierQuoteDrafts: true,
    supplierQuoteReviewedSave: true,
  });
  await selectNovaMotion(scope);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: quoteTitle }).click();
  // Exact IDs live under each reference's collapsed Technical IDs.
  for (const name of ['Article', 'Supplier'])
    await page
      .getByRole('group', { name, exact: true })
      .locator('details')
      .evaluate((details: HTMLDetailsElement) => {
        details.open = true;
      });
  await page.getByLabel('Article ID', { exact: true }).fill(article.id);
  await page.getByLabel('Supplier ID', { exact: true }).fill(supplier.id);
  await fillSupplierQuoteTerms(page, terms);
  const writerHeaders = {
    Authorization: `Bearer ${writer}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  const halfUpReview = page.getByRole('region', { name: halfUpReviewRegion });
  const saveHalfUp = page.getByRole('button', {
    name: halfUpSaveButton,
    exact: true,
  });
  const reviewHalfUp = async () => {
    const response = page.waitForResponse(`**${policyDraftPreview('*')}`);
    await page
      .getByRole('button', { name: halfUpPreviewButton })
      .press('Enter');
    const reviewed = await response;
    expect(reviewed.status()).toBe(200);
    expect(reviewed.headers()['cache-control']).toBe('no-store');
    expect(reviewed.request().postDataJSON()).toEqual(terms);
    const url = new URL(reviewed.url());
    const draftId = url.pathname.slice(quoteDrafts.length).split('/')[0];
    expect(url.pathname).toBe(policyDraftPreview(draftId));
    expect(url.search).toBe('');
    await expect(halfUpReview).toContainText(draftId);
    await expect(halfUpReview).toContainText('EUR 1.005');
    await expect(halfUpReview).toContainText('EUR 1.01');
    return draftId;
  };
  const staleId = await reviewHalfUp();
  expect(
    (
      await page.request.get(policyRead(staleId), { headers: writerHeaders })
    ).status(),
  ).toBe(404);
  revisePack(3, '10');
  const conflicting = page.waitForResponse(`**${policyRead(staleId)}`);
  await saveHalfUp.press('Enter');
  expect((await conflicting).status()).toBe(409);
  await expect(page.getByText(/review is stale/)).toBeVisible();
  await expect(saveHalfUp).toHaveCount(0);
  expect(
    (
      await page.request.get(policyRead(staleId), { headers: writerHeaders })
    ).status(),
  ).toBe(404);
  revisePack(4, '12');
  const halfUpId = await reviewHalfUp();
  expect(halfUpId).not.toBe(staleId);
  const halfUpPath = policyRead(halfUpId);
  let reviewedBody: string | null = null;
  let halfUpSnapshot: unknown;
  await page.route(
    `**${halfUpPath}`,
    async (route) => {
      const request = route.request();
      expect(request.method()).toBe('POST');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      reviewedBody = request.postData();
      if (!reviewedBody) throw new Error('Missing reviewed save body');
      const [first, concurrent] = await Promise.all([
        route.fetch(),
        page.request.post(halfUpPath, {
          headers: { ...writerHeaders, 'Content-Type': 'application/json' },
          data: reviewedBody,
        }),
      ]);
      expect([first.status(), concurrent.status()].sort()).toEqual([200, 201]);
      halfUpSnapshot = await first.json();
      expect(await concurrent.json()).toEqual(halfUpSnapshot);
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  await saveHalfUp.press('Enter');
  await expect(page.getByText(/save could not be confirmed/)).toBeVisible();
  revisePack(5, '10');
  const sameSave = page.waitForResponse(`**${halfUpPath}`);
  await page.getByRole('button', { name: retryButton }).press('Enter');
  const halfUpRetry = await sameSave;
  expect(halfUpRetry.status()).toBe(200);
  expect(halfUpRetry.request().postData() === reviewedBody).toBe(true);
  expect(await halfUpRetry.json()).toEqual(halfUpSnapshot);
  await id.fill(halfUpId);
  const reopen = page.waitForResponse(`**${halfUpPath}`);
  await policyReadAction.press('Enter');
  expect(await (await reopen).json()).toEqual(halfUpSnapshot);
  await expect(policySaved).toContainText('EUR 1.01');
  await expect(policySaved).toContainText('1 CASE = 12 EA');
  await expect(policySaved).toContainText(/Revision 2.*away from zero/);
  await id.fill(halfUpId);
  await page.getByRole('button', { name: 'Read saved draft' }).press('Enter');
  await expect(page.getByText(/draft was not found/)).toBeVisible();

  // These requests still cross the actual UI development proxy; the owner
  // denies callers without a current quote grant even when the path is valid.
  const deniedHeaders = {
    Authorization: `Bearer ${noQuoteGrant}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  expect(
    (await page.request.get(policyPath, { headers: deniedHeaders })).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post(policyPreview, {
        headers: deniedHeaders,
        data: terms,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post(policyDraftPreview(halfUpId), {
        headers: deniedHeaders,
        data: terms,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post(halfUpPath, {
        headers: { ...deniedHeaders, 'Content-Type': 'application/json' },
        data: reviewedBody ?? '',
      })
    ).status(),
  ).toBe(403);
  for (const [method, path] of [
    ['GET', policyPreview],
    ['HEAD', policyPath],
    ['GET', policyDraftPreview(halfUpId)],
    ['POST', `${policyDraftPreview(halfUpId)}?extra=1`],
    ['POST', policyDraftPreview('not-a-draft-id')],
    ['GET', `${policyPath}/`],
    ['GET', `${policyPath}?extra=1`],
    ['GET', policyRead('not-a-draft-id')],
    ['GET', policyPath.replace('/v1/', '/v2/')],
  ]) {
    // The development proxy rejects these before forwarding.
    const response = await page.request.fetch(path, {
      method,
      headers: deniedHeaders,
    });
    expect(response.status(), `${method} ${path}`).toBe(404);
    expect(await response.text()).toBe('');
  }

  await connectStockReader(page, buyer, undefined, {
    supplierQuoteDrafts: true,
  });
  await selectNovaMotion(scope);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: quoteTitle }).click();
  await expect(
    page.getByRole('button', { name: halfUpPreviewButton }),
  ).toHaveCount(0);
  await id.fill(halfUpId);
  await policyReadAction.press('Enter');
  await expect(policySaved).toContainText('EUR 1.01');
  await openBookmark(halfUpId, halfUpSnapshot, /Revision 2.*away from zero/);
  await page.goBack();
  for (const [tenantId, organizationId] of [
    [tenant, otherOrganization],
    [otherTenant, externalOrganization],
  ]) {
    await selectCompanyScope(scope, tenantId, organizationId);
    await expect(saved).toHaveCount(0);
    await expect(policySaved).toHaveCount(0);
    await id.fill(halfUpId);
    const notFound = page.waitForResponse(`**${halfUpPath}`);
    await policyReadAction.press('Enter');
    expect((await notFound).status()).toBe(404);
    await expect(page.getByText(/draft was not found/)).toBeVisible();
  }
});
import {
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';
