import { execFileSync } from 'node:child_process';
import { expect, test, type Request } from '@playwright/test';

test('real API: discover a customer, confirm and reopen a numbered order in its issuing scope', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_SALES_DIRECTORY_E2E !== '1',
    'Requires the pinned Sales and Master Data owners with MongoDB.',
  );
  const { bearer, tenant, organization, otherTenant } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_TENANT, token
print(json.dumps(dict(bearer=token(), tenant=TENANT, organization=ORGANIZATION, otherTenant=OTHER_TENANT)))
`,
      ],
      { cwd: '..', encoding: 'utf8' },
    ),
  ) as {
    bearer: string;
    tenant: string;
    organization: string;
    otherTenant: string;
  };
  const desktop = { width: 1440, height: 900 };
  await page.setViewportSize(desktop);
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const scope = page.getByLabel('Company and organization');
  await selectNovaMotion(scope);
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page
    .getByRole('main')
    .getByRole('button', { name: 'New draft', exact: true })
    .click();

  const draft = page
    .locator('form')
    .filter({ has: page.getByRole('heading', { name: 'New draft' }) });
  await draft.getByRole('button', { name: 'Choose customer' }).click();
  const customerQuery = page.getByRole('textbox', {
    name: 'Customer name or code',
  });
  await customerQuery.fill('Atlas Handling');
  await customerQuery.press('Enter');
  await page
    .getByRole('button', {
      name: 'CUS-ATLAS · Atlas Handling Technologies GmbH',
    })
    .click();
  const product = draft.getByRole('option', { name: /^NM-1000 ·/ });
  await expect(product).toHaveCount(1);
  await draft
    .getByLabel('Article and revision')
    .selectOption((await product.getAttribute('value')) ?? '');
  await draft.getByLabel('Pieces', { exact: true }).fill('2');
  const draftWrite = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/sales/orders' &&
      response.request().method() === 'POST',
  );
  await draft.getByRole('button', { name: 'Save draft' }).click();
  const saved = await draftWrite;
  expect(saved.status(), await saved.text()).toBe(201);
  const { id } = (await saved.json()) as { id: string };
  await expect(
    page.getByRole('link', { name: 'Open saved order' }),
  ).toBeVisible();
  // Saved drafts have no number yet. Sales lists orders by ID, so on a
  // shared Backend the new draft can sit on a later page.
  const row = page
    .getByRole('row')
    .filter({ has: page.locator(`a[href*="${id}"]`) });
  await expect(async () => {
    if (await row.count()) return;
    await page
      .getByRole('button', { name: 'Next page' })
      .click({ timeout: 2000 });
    throw new Error('Draft not on this page yet');
  }).toPass({ timeout: 60_000, intervals: [500] });
  await expect(row).toContainText('Draft · number assigned on confirmation');
  await row.getByRole('button', { name: 'Review confirmation' }).click();
  const confirmation = page.waitForResponse(
    `**/v1/sales/orders/${id}/confirmation`,
  );
  await page.getByRole('button', { name: 'Confirm order' }).click();
  const confirmed = await confirmation;
  expect(confirmed.ok()).toBeTruthy();
  const number = confirmed.headers()['sales-order-number'];
  expect(number).toMatch(/^SO-\d{8,19}$/);
  // A numbered row shows the order number instead of the technical ID.
  const numberedRow = page.getByRole('row').filter({
    has: page.getByRole('link', { name: number, exact: true }),
  });
  const confirmedLink = page.getByRole('link', {
    name: 'Open confirmed order',
  });
  await expect(confirmedLink).toBeVisible();
  await expect(
    numberedRow.getByRole('link', { name: number, exact: true }),
  ).toBeVisible();
  await confirmedLink.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-confirmation.png'),
  });

  const search = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === 'GET' &&
      url.pathname === '/v1/sales/order-directory/combined' &&
      url.searchParams.get('order_number') === number
    );
  });
  await findSalesOrders(page, 'order_number', number);
  expect((await search).status(), 'Exact order number search').toBe(200);
  // The confirmation row already showed this number before the search.
  await expect(
    page.getByRole('button', {
      name: `Remove filter: Order number: ${number}`,
    }),
  ).toBeVisible();
  const numberLink = numberedRow.getByRole('link', {
    name: number,
    exact: true,
  });
  await expect(numberLink).toBeVisible();
  await expect(numberedRow).toContainText(
    'CUS-ATLAS · Atlas Handling Technologies GmbH',
  );
  await expect(numberedRow).toContainText('EUR 4,980.00');
  await numberLink.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-search.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await numberLink.scrollIntoViewIfNeeded();
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-mobile-search.png'),
  });
  await page.setViewportSize(desktop);

  const bookmark = `/sales/orders/${id}?tenant=${tenant}&organization=${organization}&kind=legacy`;
  await expect(numberLink).toHaveAttribute('href', bookmark);
  const salesRequests: string[] = [];
  const recordSalesRequest = (request: Request) => {
    const { pathname, search } = new URL(request.url());
    if (pathname.startsWith('/v1/sales/'))
      salesRequests.push(`${request.method()} ${pathname}${search}`);
  };
  page.on('request', recordSalesRequest);
  try {
    await numberLink.press('Enter');
    await expect(page.getByRole('heading', { name: number })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('EUR 2,490.00');
    expect(salesRequests).toEqual([
      `GET /v1/sales/order-directory?limit=25&order_id=${id}`,
    ]);
  } finally {
    page.off('request', recordSalesRequest);
  }
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-opening.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-mobile.png'),
    fullPage: true,
  });

  // The token has a grant in that tenant but no Sales directory permission there.
  const denial = await page.request.get(
    `/v1/sales/order-directory?order_id=${id}`,
    {
      headers: {
        Authorization: `Bearer ${bearer}`,
        'X-Erp4us-Tenant': otherTenant,
        'X-Erp4us-Organization': organization,
      },
    },
  );
  expect(denial.status()).toBe(403);
  const forbidden = bookmark.replace(tenant, otherTenant);
  await page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, forbidden);
  await expect(
    page.getByText('where you have permission to open this record', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: number })).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('catalog-sales-tenant-denial.png'),
  });
});
import { selectNovaMotion } from './support/workspace-preferences';
import { findSalesOrders } from './support/workspace-search';
