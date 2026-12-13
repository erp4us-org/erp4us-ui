import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { stubWorkspaceSignIn } from './support/stock-threshold-signin';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('real API: traverse over 128 Article matches, prioritize an exact SKU and edit with readback', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the pinned Master Data Article lane.',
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
  await stubWorkspaceSignIn(page, bearer, undefined, {
    workspaceArticleSearch: true,
  });
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const scope = page.getByRole('combobox', {
    name: 'Company and organization',
  });
  await selectNovaMotion(scope);
  await page.getByRole('link', { name: 'Open products' }).click();
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Register product' }).click();
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const sku = `UI-${suffix}`;
  const name = `Motor ${suffix} Zenith`;
  const headers = {
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  await main.getByLabel('SKU', { exact: true }).fill(sku);
  await main.getByLabel('Name', { exact: true }).fill(name);
  await main.getByRole('button', { name: 'Save product' }).click();
  await expect(main.getByRole('heading', { name })).toBeVisible();
  const detail = page.url();
  for (let index = 1; index <= 140; index++) {
    const sequence = String(index).padStart(3, '0');
    const response = await page.request.post('/v1/articles:register', {
      headers,
      data: {
        sku: `UI-${suffix}-${sequence}`,
        name: `Motor ${suffix} ${sequence}`,
      },
    });
    expect(response.status(), `Seed Article ${sequence}`).toBe(201);
  }
  const rival = await page.request.post('/v1/articles:register', {
    headers,
    data: { sku: `A-${suffix}`, name: `Earlier ${sku}` },
  });
  expect(rival.status()).toBe(201);

  const listRead = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/articles' &&
      response.request().method() === 'GET',
  );
  await page
    .getByRole('link', { name: 'Products', exact: true })
    .first()
    .click();
  expect((await listRead).status()).toBe(200);
  await expect(
    main.getByRole('table', { name: 'Article catalog' }),
  ).toBeVisible();
  const goal = page.getByRole('banner').getByRole('textbox');
  const allResults = page.getByRole('link', { name: 'Show all results' });
  const articleType = main.getByRole('link', { name: 'Articles', exact: true });
  await goal.fill('motor');
  await goal.press('Enter');
  await allResults.click();
  await articleType.click();
  await expect(
    main.getByRole('table', { name: 'Articles', exact: true }),
  ).toContainText(/motor/i);
  await page.screenshot({ path: testInfo.outputPath('catalog-motor.png') });
  const sort = main.getByLabel('Sort by');
  const table = main.getByRole('table', { name: 'Articles', exact: true });
  await goal.fill(sku.toLowerCase());
  await goal.press('Enter');
  await allResults.click();
  await articleType.click();
  await sort.selectOption('name');
  await expect(table.getByRole('link').first()).toHaveText(sku);
  await expect(table.getByRole('link').nth(1)).toHaveText(`A-${suffix}`);

  await goal.fill(`Motor ${suffix}`);
  const firstSearchPage = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/articles:search-page' &&
      response.request().postDataJSON().query === `Motor ${suffix}`,
  );
  await goal.press('Enter');
  expect((await firstSearchPage).status()).toBe(200);
  await allResults.click();
  await articleType.click();
  await expect(
    main.getByText(`Motor ${suffix}`, { exact: true }),
  ).toBeVisible();
  const next = main.getByRole('button', { name: 'Next page' });
  const previous = main.getByRole('button', { name: 'Previous page' });
  for (let start = 1; start <= 140; start += 20) {
    const expected = Array.from(
      { length: 20 },
      (_, offset) => `UI-${suffix}-${String(start + offset).padStart(3, '0')}`,
    );
    await expect(table.getByRole('link')).toHaveText(expected);
    await next.press('Enter');
  }
  await expect(table.getByRole('link')).toHaveText([sku]);
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(table.getByRole('link').last()).toHaveText(`UI-${suffix}-140`);
  await next.click();
  const result = main.getByRole('link', { name: sku, exact: true });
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
  await main.getByRole('button', { name: 'Save product' }).click();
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
import {
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';
