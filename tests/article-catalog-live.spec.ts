import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('real API: browse scoped Articles, search motor and edit with the verified revision', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the pinned Master Data Article lane.',
  );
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
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const scope = page.getByRole('combobox', {
    name: 'Company and organization',
  });
  await scope.selectOption({ label: 'NovaMotion' });
  await page.getByRole('link', { name: 'Open products' }).click();
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Register product' }).click();
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const sku = `UI-${suffix}`;
  const name = `Motor ${suffix}`;
  await main.getByLabel('SKU', { exact: true }).fill(sku);
  await main.getByLabel('Name', { exact: true }).fill(name);
  await main.getByRole('button', { name: 'Save product' }).click();
  await expect(main.getByRole('heading', { name })).toBeVisible();
  const detail = page.url();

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
  await goal.fill('motor');
  await goal.press('Enter');
  await expect(main.getByLabel('Search by SKU or name')).toHaveValue('motor');
  await expect(
    main.getByRole('table', { name: 'Article catalog' }),
  ).toContainText(/motor/i);
  await page.screenshot({ path: testInfo.outputPath('catalog-motor.png') });
  // The owner limits broad matches; use the unique suffix to target this test's Article.
  await main.getByLabel('Search by SKU or name').fill(name);
  await main.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    main.getByText(`Search by SKU or name: ${name}`, { exact: true }),
  ).toBeVisible();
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

  await scope.selectOption({
    label: `${tenant.slice(0, 8)} / ${otherOrganization.slice(0, 8)}`,
  });
  await expect(
    main.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(main.getByRole('button', { name: 'Edit name' })).toHaveCount(0);
  const articleId = new URL(detail).pathname.split('/').at(-1);
  const response = await page.request.post(`/v1/articles/${articleId}/rename`, {
    headers: {
      Authorization: `Bearer ${bearer}`,
      'X-Erp4us-Tenant': tenant,
      'X-Erp4us-Organization': otherOrganization,
    },
    data: { name: 'Denied name', expected_revision: 2 },
  });
  expect(response.status()).toBe(403);
  await scope.selectOption({ label: 'NovaMotion' });
  await expect(
    main.getByRole('heading', { name: `${name} revised` }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get('organization')).toBe(
    organization,
  );
});
