import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import { enterWorkspaceGoal } from './support/workspace-search';
import {
  openProductsPage,
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';

test('real API: traverse over 128 Article matches, prioritize an exact SKU and edit with readback', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the pinned Master Data article lane.',
  );
  test.setTimeout(90_000);
  const { bearer, tenant, organization, otherOrganization } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
print(json.dumps({
    "bearer": token(), "tenant": TENANT, "organization": ORGANIZATION,
    "otherOrganization": OTHER_ORGANIZATION,
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    bearer: string;
    tenant: string;
    organization: string;
    otherOrganization: string;
  };
  await page.setViewportSize({ width: 1280, height: 800 });
  await connectStockReader(page, bearer, undefined, {
    workspaceArticleSearch: true,
  });
  const scope = page.getByRole('combobox', {
    name: 'Company and organization',
  });
  await selectNovaMotion(scope);
  await openProductsPage(page);
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Register article' }).click();
  const suffix = `7${randomUUID().slice(0, 7).toUpperCase()}`;
  const sku = `UI-${suffix}`;
  const motorQuery = `Motor ${suffix}`;
  const name = `${motorQuery} Zenith`;
  const headers = {
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  await main.getByLabel('Article no.', { exact: true }).fill(sku);
  await main.getByLabel('Name', { exact: true }).fill(name);
  await main.getByRole('button', { name: 'Save article' }).click();
  await expect(main.getByRole('heading', { name })).toBeVisible();
  const detail = page.url();
  const comparisonCount = 140;
  // Give binary name order and SKU order different sequences across all pages.
  const nameSortedSkus = Array.from(
    { length: comparisonCount },
    (_, index) => `${sku}-${String(comparisonCount - index).padStart(3, '0')}`,
  );
  for (const [index, comparisonSku] of nameSortedSkus.entries()) {
    const sequence = String(index + 1).padStart(3, '0');
    const response = await page.request.post('/v1/articles:register', {
      headers,
      data: {
        sku: comparisonSku,
        name: `${motorQuery} ${sequence}`,
      },
    });
    expect(response.status(), `Seed article ${sequence}`).toBe(201);
  }
  const rival = await page.request.post('/v1/articles:register', {
    headers,
    data: { sku: `A-${suffix}`, name: `Earlier ${sku}` },
  });
  expect(rival.status()).toBe(201);

  // Browsing reads the Article catalog with its traits.
  const listRead = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/articles:catalog' &&
      response.request().method() === 'POST',
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Articles', exact: true })
    .click();
  expect((await listRead).status()).toBe(200);
  await expect(
    main.getByRole('table', { name: 'Article catalog' }),
  ).toBeVisible();
  // On the catalog page the search filters that page; search from the record.
  await page.goBack();
  await expect(page).toHaveURL(detail);
  const allResults = page.getByRole('link', { name: 'Show all results' });
  const articleType = main.getByRole('link', { name: 'Articles', exact: true });
  const articleResults = main.getByRole('region', {
    name: 'Articles',
    exact: true,
  });
  const table = articleResults.getByRole('table', {
    name: 'Articles',
    exact: true,
  });
  const rows = table.getByRole('link');
  const pageSize = 50;
  const showArticles = async () => {
    await allResults.click();
    await articleType.click();
    await expect(articleType).toHaveAttribute('aria-current', 'page');
  };
  const sortBy = articleResults.getByLabel('Sort by', { exact: true });
  const sortByName = async (query: string) => {
    const [response] = await Promise.all([
      page.waitForResponse((response) => {
        const request = response.request();
        return (
          new URL(response.url()).pathname === '/v1/articles:catalog' &&
          request.method() === 'POST' &&
          request.postDataJSON().query === query &&
          request.postDataJSON().sort === 'name'
        );
      }),
      sortBy.selectOption('name'),
    ]);
    expect(response.status(), 'Master Data name-sorted search').toBe(200);
    expect(response.request().postDataJSON()).toEqual({
      query,
      filters: {},
      after: null,
      sort: 'name',
      limit: pageSize,
    });
    await expect(page).toHaveURL(/[?&]articleSort=name(?:&|$)/);
  };
  await enterWorkspaceGoal(page, 'motor');
  await showArticles();
  await expect(table).toContainText(/motor/i);
  await page.screenshot({ path: testInfo.outputPath('catalog-motor.png') });

  const exactQuery = sku.toLowerCase();
  await enterWorkspaceGoal(page, exactQuery);
  await showArticles();
  await sortByName(exactQuery);
  // An eligible exact SKU precedes even a match with an earlier binary name.
  await expect(rows.first()).toHaveText(sku);
  await expect(rows.nth(1)).toHaveText(`A-${suffix}`);

  const bookmark = page.url();
  expect(new URL(bookmark).searchParams.get('q')).toBe(exactQuery);
  const result = table.getByRole('link', { name: sku, exact: true });
  await result.click();
  await expect(page).toHaveURL(detail);
  await page.goBack();
  await expect(page).toHaveURL(bookmark);
  await expect(sortBy).toHaveValue('name');
  await expect(rows.first()).toHaveText(sku);
  await selectCompanyScope(scope, tenant, otherOrganization);
  await expect(
    main.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(result).toHaveCount(0);
  await selectNovaMotion(scope);
  await expect(rows.first()).toHaveText(sku);

  await enterWorkspaceGoal(page, motorQuery);
  await showArticles();
  await expect(main.getByText(motorQuery, { exact: true })).toBeVisible();
  // A fresh search starts in relevance order. Select name for this query too.
  await expect(sortBy).toHaveValue('relevance');
  await sortByName(motorQuery);
  const next = articleResults.getByRole('button', { name: 'Next page' });
  const previous = articleResults.getByRole('button', {
    name: 'Previous page',
  });
  const sorted = [...nameSortedSkus, sku];
  for (let start = 0; start < sorted.length; start += pageSize) {
    await expect(rows).toHaveText(sorted.slice(start, start + pageSize));
    if (start + pageSize < sorted.length) await next.press('Enter');
  }
  const lastStart = Math.floor(comparisonCount / pageSize) * pageSize;
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(rows).toHaveText(sorted.slice(lastStart - pageSize, lastStart));
  await next.click();
  await expect(rows).toHaveText(sorted.slice(lastStart));
  await result.scrollIntoViewIfNeeded();
  await expect(result).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('catalog-desktop.png') });
  await page.setViewportSize({ width: 360, height: 800 });
  await result.scrollIntoViewIfNeeded();
  await expect(result).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('catalog-mobile.png') });
  await result.click();
  await expect(page).toHaveURL(detail);
  await main.getByRole('button', { name: 'Edit name' }).click();
  await main.getByLabel('Name', { exact: true }).fill(`${name} revised`);
  const rename = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith('/rename') &&
      response.request().method() === 'POST',
  );
  await main.getByRole('button', { name: 'Save article' }).click();
  expect((await rename).status(), 'Master Data rename response').toBe(200);
  await expect(
    main.getByText('Article name saved and read back.'),
  ).toBeVisible();
  await expect(
    main.getByRole('heading', { name: `${name} revised` }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('catalog-edit-readback.png'),
  });

  await selectCompanyScope(scope, tenant, otherOrganization);
  await expect(
    main.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(main.getByRole('button', { name: 'Edit name' })).toHaveCount(0);
  const articleId = new URL(detail).pathname.split('/').at(-1);
  const response = await page.request.post(`/v1/articles/${articleId}/rename`, {
    headers: { ...headers, 'X-Erp4us-Organization': otherOrganization },
    data: { name: 'Denied name', expectedRevision: 2 },
  });
  expect(response.status()).toBe(403);
  await selectNovaMotion(scope);
  await expect(
    main.getByRole('heading', { name: `${name} revised` }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get('organization')).toBe(
    organization,
  );
});
