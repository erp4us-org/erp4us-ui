import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import {
  openWorkspaceSearch,
  workspaceSearchDialog,
} from './support/workspace-search';
import {
  firstPurchaseNumber,
  historicalPurchaseId,
  seedPurchaseDirectory,
} from './support/seed-purchase-directory';

const owner = '/v1/procurement/purchase-orders';
const directorySku = 'UI-PO-ARTICLE';
const articleName = 'Directory fixture article';
const supplierCode = 'UI-PO-SUPPLIER';
const supplierName = 'Directory fixture supplier';
const setup =
  'Pinned Backend #543 Procurement and Master Data with disposable MongoDB and synthetic signed identities; receipt observer disabled';

test('real API: browse issued and historical purchases, open supplier and article, and distinguish denial and outage', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_PURCHASE_DIRECTORY_E2E !== '1',
    'Requires the pinned sources and disposable Procurement Compose project.',
  );
  test.setTimeout(120000);
  const {
    bearer,
    reader,
    tenant,
    organization,
    otherTenant,
    otherOrganization,
  } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_TENANT, OTHER_ORGANIZATION, token
print(json.dumps(dict(bearer=token(), reader=token(subject="synthetic-reader"),
    tenant=TENANT, organization=ORGANIZATION, otherTenant=OTHER_TENANT, otherOrganization=OTHER_ORGANIZATION)))
    `,
      ],
      { cwd: '..', encoding: 'utf8' },
    ),
  ) as Record<
    | 'bearer'
    | 'reader'
    | 'tenant'
    | 'organization'
    | 'otherTenant'
    | 'otherOrganization',
    string
  >;
  const headers = {
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  const registered = await page.request.post('/v1/partners:register', {
    headers,
    data: { code: supplierCode, name: supplierName, roles: ['supplier'] },
  });
  expect(registered.status()).toBe(201);
  const { id: supplierId } = (await registered.json()) as { id: string };
  const registeredArticle = await page.request.post('/v1/articles:register', {
    headers,
    data: { sku: directorySku, name: articleName },
  });
  expect(registeredArticle.status(), 'Register the directory article').toBe(
    201,
  );
  const { id: articleId } = (await registeredArticle.json()) as { id: string };
  // Use different frozen and current Master Data names to prove each owner is read.
  seedPurchaseDirectory(
    tenant,
    organization,
    { id: supplierId, code: supplierCode, name: 'Supplier name at issuance' },
    directorySku,
  );

  const list = '/purchase-orders';
  const scopeQuery = `tenant=${tenant}&organization=${organization}`;
  const bookmark = `${list}/${firstPurchaseNumber}?${scopeQuery}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectNovaMotion(page.getByLabel('Company and organization'));
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Purchase orders' })
    .click();

  const table = page.getByRole('table', { name: 'Issued purchase orders' });
  const historical = page.getByRole('link', {
    name: /Historical order without a number/,
  });
  const first = page.getByRole('link', {
    name: firstPurchaseNumber,
    exact: true,
  });
  await expect(first).toHaveAttribute('href', bookmark);
  await expect(table.getByRole('row')).toHaveCount(11);
  await expect(historical).toHaveCount(0);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(first).toHaveCount(0);
  await expect(historical).toHaveAttribute(
    'href',
    `${list}/${historicalPurchaseId}?${scopeQuery}`,
  );
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(first).toHaveAttribute('href', bookmark);
  await page.getByRole('button', { name: 'Next page' }).click();
  await historical.click();
  await expect(
    page.getByRole('heading', { name: 'Historical order without a number' }),
  ).toBeVisible();
  await expect(page.getByText('No receipt recorded yet')).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: 'Purchase orders' })
    .click();
  // The directory filters through the central search, one field at a time.
  const find = async (field: 'supplier' | 'sku', text: string) => {
    const goal = await openWorkspaceSearch(page);
    await page.locator('#directory-search-by').selectOption(field);
    await goal.fill(text);
    // Pick the page search: Enter may open a live catalog result instead.
    await workspaceSearchDialog(page)
      .getByRole('option', { name: new RegExp(`^Search for “${text}”`) })
      .click();
  };
  await find('sku', 'NO-MATCH');
  await expect(
    page.getByText('No issued orders match these filters in this scope.'),
  ).toBeVisible();
  await find('supplier', supplierCode);
  await expect(first).toBeVisible();
  // A PO number in the central search is a goal that opens the order, not a
  // page filter; the fixture lanes cover the order filter.
  await captureDesignReference(
    page,
    testInfo,
    'purchase-directory-live-desktop',
    setup,
  );
  await first.press('Enter');
  await expect(
    page.getByRole('heading', { name: firstPurchaseNumber }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toContainText(
    'Supplier name at issuance',
  );
  await expect(page.getByRole('cell', { name: '12 EA' })).toBeVisible();
  await expect(page.getByText('No receipt recorded yet')).toBeVisible();
  await captureDesignReference(
    page,
    testInfo,
    'purchase-detail-live-desktop',
    setup,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  await captureDesignReference(
    page,
    testInfo,
    'purchase-detail-live-mobile',
    setup,
  );

  // The order names its supplier as issued; the profile shows the current name.
  const openSupplier = page.getByRole('link', {
    name: 'Supplier name at issuance',
  });
  await expect(openSupplier).toHaveAttribute(
    'href',
    `/partners/${supplierId}?${scopeQuery}&role=supplier`,
  );
  await openSupplier.click();
  await expect(page.getByRole('heading', { name: supplierName })).toBeVisible();
  // Returning reads each line's Article by its exact SKU to show its name.
  const articleLookup = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === 'GET' &&
      url.pathname === '/v1/articles:find-by-sku' &&
      url.searchParams.get('sku') === directorySku
    );
  });
  await page.goBack();
  await expect(page).toHaveURL(bookmark);
  await expect(
    page.getByRole('heading', { name: firstPurchaseNumber }),
  ).toBeVisible();
  const article = await articleLookup;
  expect(article.status(), 'Resolve the exact SKU in Master Data').toBe(200);
  expect(await article.json()).toMatchObject({
    id: articleId,
    sku: directorySku,
    tenant_id: tenant,
    organization_id: organization,
  });
  await page.getByRole('link', { name: articleName }).press('Enter');
  await expect(page).toHaveURL(`/products/${articleId}?${scopeQuery}`);
  await expect(page.getByRole('main')).toContainText(articleName);
  await expect(page.getByRole('main')).toContainText(directorySku);

  for (const denied of [
    { ...headers, Authorization: `Bearer ${reader}` },
    { ...headers, 'X-Erp4us-Tenant': otherTenant },
    { ...headers, 'X-Erp4us-Organization': otherOrganization },
  ]) {
    expect(
      (
        await page.request.get(
          `${owner}?purchase_order_number=${firstPurchaseNumber}`,
          { headers: denied },
        )
      ).status(),
    ).toBe(403);
  }
  await page.goBack();
  await page.evaluate(
    (foreign) => {
      history.pushState(null, '', foreign);
      dispatchEvent(new PopStateEvent('popstate'));
    },
    bookmark.replace(tenant, otherTenant),
  );
  await expect(
    page.getByText(/where you have permission to open this record/),
  ).toBeVisible();
  await expect(page.getByText('Supplier name at issuance')).toHaveCount(0);

  const procurement = (action: 'stop' | 'start') =>
    execFileSync('docker', ['compose', action, 'procurement'], {
      cwd: '..',
      stdio: 'ignore',
      timeout: 25000,
    });
  procurement('stop');
  try {
    // The phone viewport opens the module tree from the Menu drawer.
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Modules' })
      .getByRole('link', { name: 'Purchase orders' })
      .first()
      .click();
    await expect(
      page.getByText('The purchase order directory is unavailable.'),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText('No issued orders match these filters in this scope.'),
    ).toHaveCount(0);
  } finally {
    procurement('start');
  }
  await expect
    .poll(
      async () =>
        (await page.request.get(owner, { headers, timeout: 5000 })).status(),
      { timeout: 30000 },
    )
    .toBe(200);
  await page.getByRole('button', { name: 'Retry purchase order read' }).click();
  await expect(first).toBeVisible();
});
import { selectNovaMotion } from './support/workspace-preferences';
