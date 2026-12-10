import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { recordReturnTarget } from '../src/record-links';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { scope } from './walkthrough/fixture';

const origin = 'http://127.0.0.1:14200';
const issuer = 'https://127.0.0.1:19443/realms/erp4us-execution';
const id = (n: number) => `18500000-0000-4000-8000-00000000000${n}`;
const [order, line, dispatch, posting, otherOrg, foreign, customer] = [
  1, 2, 3, 4, 5, 6, 7,
].map(id);
const ownerOrder = `/v1/sales/orders/${order}`;
const ownerDispatch = `${ownerOrder}/lines/${line}/dispatch`;
const bookmarkPath = `/shipment-reviews/${order}/${line}/${dispatch}`;
const bookmark = `${bookmarkPath}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const lookup = `/shipment-reviews/lookup/${order}/${line}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const salesRead = 'sales.order.read';
const confirmed = {
  id: order,
  customer: { id: customer, name: 'Synthetic customer', code: 'C-185' },
  status: 'confirmed',
  revision: 2,
  currency: 'EUR',
  total: '24900.00',
  line: {
    id: line,
    sku: 'NM-1000',
    product_revision: 'A',
    pieces: '10',
    unit_price: '2490.00',
    unit: 'EA',
    shipment_terms: 'ship-complete',
  },
};
const pending = {
  dispatch_id: dispatch,
  order_id: order,
  line_id: line,
  order_revision: 2,
  terms: 'ship-complete',
  sku: 'NM-1000',
  product_revision: 'A',
  unit: 'EA',
  pieces: '10',
  requested_at: '2026-12-10T01:00:00Z',
  state: 'pending',
};
const shipped = {
  ...pending,
  state: 'shipped',
  posting_id: posting,
  posted_at: '2026-12-10T02:00:00Z',
};

test('shipment sign-in return targets require exact selectors and identifiers', () => {
  expect(recordReturnTarget(bookmark)).toBe(bookmark);
  expect(recordReturnTarget(lookup)).toBe(lookup);
  for (const invalid of [
    bookmarkPath,
    `${bookmark}&tenant=${scope.tenant_id}`,
    `${bookmark}&command=1`,
    bookmark.replace(dispatch, '00000000-0000-0000-0000-000000000000'),
    bookmark.replace(dispatch, `${dispatch};state=shipped`),
    `https://example.test${bookmark}`,
    lookup.split('?')[0],
    lookup.replace(line, `${line};dispatch=${dispatch}`),
  ]) {
    expect(recordReturnTarget(invalid)).toBeNull();
  }
});

test('a saved shipment link reopens scoped Sales evidence without writes', async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error('The fixture needs a workspace server');
  let dispatchStatus = 404;
  let dispatchBody: object = pending;
  let permissions = [salesRead];
  let executionPreview = true;
  const reads: string[] = [];
  const unexpected: string[] = [];

  await page.route(`${origin}/**`, async (route) => {
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    if (pathname === '/demo-oidc.json')
      return route.fulfill({
        json: { issuer, clientId: 'erp4us-workspace', executionPreview },
      });
    if (request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${pathname}`);
      return route.abort();
    }
    if (pathname === '/v1/session')
      return route.fulfill({
        json: {
          grants: [
            { ...scope, permissions },
            { ...scope, organization_id: otherOrg, permissions: [salesRead] },
          ],
        },
      });
    if (pathname === '/v1/sales/orders')
      return route.fulfill({ json: { next_after: null, items: [confirmed] } });
    if (pathname === ownerOrder || pathname === ownerDispatch) {
      reads.push(pathname);
      const headers = request.headers();
      expect(headers.authorization).toBe('Bearer synthetic-dispatch-reader');
      expect(headers['x-erp4us-tenant']).toBe(scope.tenant_id);
      expect(headers['x-erp4us-organization']).toBe(scope.organization_id);
      expect(search).toBe('');
      if (pathname === ownerOrder) return route.fulfill({ json: confirmed });
      return route.fulfill({ status: dispatchStatus, json: dispatchBody });
    }
    if (/^\/v\d+\//.test(pathname)) {
      unexpected.push(`${request.method()} ${pathname}`);
      return route.abort();
    }
    const response = await route.fetch({
      url: new URL(pathname + search, baseURL).href,
      maxRedirects: 0,
    });
    await route.fulfill({ response });
  });
  await page.route(`${issuer}/protocol/openid-connect/auth?**`, (route) => {
    const state =
      new URL(route.request().url()).searchParams.get('state') ?? '';
    const callback = new URL('/auth/callback', origin);
    callback.search = new URLSearchParams({
      state,
      code: 'dispatch-fixture',
    }).toString();
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(callback.href)})</script>`,
    });
  });
  await page.route(`${issuer}/protocol/openid-connect/token`, (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': origin },
      json: { access_token: 'synthetic-dispatch-reader', token_type: 'Bearer' },
    }),
  );
  const signIn = () =>
    page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  const scopeSelect = page.getByLabel('Company and organization');
  const posted = page.getByRole('heading', {
    name: 'Dispatched — Inventory stock posted',
  });
  const refresh = page.getByRole('button', {
    name: 'Refresh shipment evidence',
  });

  await page.goto(`${origin}/local-access`);
  await signIn();
  await expect(scopeSelect).toBeVisible();
  const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
  const example = page.getByRole('button', { name: 'Show saved shipment' });
  const beforeLookup = reads.length;
  await example.press('Enter');
  await expect(goal).toBeFocused();
  for (const invalid of [
    `Show saved shipment ${dispatch}`,
    `Show saved shipment ${order} ${line} or ${foreign}`,
  ]) {
    await goal.fill(invalid);
    await goal.press('Enter');
    await expect(
      page.getByText(/A dispatch ID alone cannot be looked up/),
    ).toBeVisible();
    await expect(goal).toHaveAttribute('aria-invalid', 'true');
  }
  expect(reads).toHaveLength(beforeLookup);
  await goal.fill(`Show saved shipment ${order} ${line}`);
  await goal.press('Enter');
  await expect(page).toHaveURL(`${origin}${lookup}`);
  await expect(
    page.getByText(/exact saved dispatch was not found/),
  ).toBeVisible();
  const lookupResult = page.getByRole('link', {
    name: 'Open saved shipment review',
  });
  await expect(lookupResult).toHaveCount(0);
  expect(reads.slice(beforeLookup)).toEqual([ownerDispatch]);

  dispatchStatus = 403;
  await refresh.press('Enter');
  await expect(page.getByText(/owner denied access/)).toBeVisible();
  await expect(lookupResult).toHaveCount(0);
  dispatchStatus = 200;
  dispatchBody = { ...shipped, line_id: foreign };
  await refresh.press('Enter');
  await expect(
    page.getByText(/saved dispatch could not be verified/),
  ).toBeVisible();
  await expect(lookupResult).toHaveCount(0);

  dispatchBody = shipped;
  await refresh.press('Enter');
  await expect(posted).toBeVisible();
  await expect(lookupResult).toHaveAttribute('href', bookmark);
  await lookupResult.press('Enter');
  await expect(page).toHaveURL(`${origin}${bookmark}`);
  await expect(posted).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`${origin}${lookup}`);
  await expect(posted).toBeVisible();
  const beforeLookupScopeChange = reads.length;
  await scopeSelect.selectOption('1');
  await expect(
    page.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(posted).toHaveCount(0);
  await expect(lookupResult).toHaveCount(0);
  expect(reads).toHaveLength(beforeLookupScopeChange);
  await scopeSelect.selectOption('0');
  await expect(lookupResult).toHaveAttribute('href', bookmark);
  const beforeLookupReload = reads.length;
  await page.reload();
  await expect(
    page.getByText(/Sign in through Local demo access/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeLookupReload);
  await openWorkspaceAccess(page);
  await signIn();
  await expect(page).toHaveURL(`${origin}${lookup}`);
  await expect(lookupResult).toHaveAttribute('href', bookmark);
  expect(reads.slice(beforeLookupReload)).toEqual([ownerDispatch]);

  dispatchStatus = 404;
  dispatchBody = pending;
  await page.getByRole('link', { name: 'Sales orders' }).click();
  await page.getByTestId('execution-details-open').click();
  const panel = page.getByTestId('dispatch-panel');
  const link = panel.getByRole('link', { name: 'Open saved shipment review' });
  await expect(
    panel.getByText('No saved dispatch was found for this line.'),
  ).toBeVisible();
  await expect(link).toHaveCount(0);
  dispatchStatus = 200;
  await panel.getByTestId('dispatch-refresh').click();
  await expect(link).toHaveAttribute('href', bookmark);
  const beforeReview = reads.length;
  await link.click();
  await expect(page).toHaveURL(`${origin}${bookmark}`);
  await expect(
    page.getByRole('heading', {
      name: 'Dispatch requested — stock posting pending',
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Unknown — there is no verified stock posting yet.'),
  ).toBeVisible();
  await expect(posted).toHaveCount(0);
  await expect(page.locator('dd').filter({ hasText: '10 EA' })).toHaveCount(1);
  await expect(
    page.getByRole('region', {
      name: 'Dispatch requested — stock posting pending',
    }),
  ).toContainText('Partial shipments and backorders are outside this review');
  expect(reads.slice(beforeReview)).toEqual([ownerDispatch]);

  dispatchBody = shipped;
  await page.goBack();
  await expect(page).toHaveURL(`${origin}/sales/orders`);
  await page.goForward();
  await expect(page).toHaveURL(`${origin}${bookmark}`);
  await expect(posted).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: posting })).toContainText(
    shipped.posted_at,
  );
  await expect(page.locator('dd').filter({ hasText: '10 EA' })).toHaveCount(2);
  await expect(
    page.getByRole('region', { name: 'Dispatched — Inventory stock posted' }),
  ).toContainText(
    'Carrier handoff, delivery to the customer and proof of delivery are outside this review.',
  );
  await expect(page.getByTestId('dispatch-submit')).toHaveCount(0);

  for (const navigate of [
    () => page.reload(),
    () => page.goto(`${origin}${bookmark}`),
  ]) {
    const before = reads.length;
    await navigate();
    await expect(
      page.getByText(
        /Sign in through Local demo access to review this saved dispatch/,
      ),
    ).toBeVisible();
    await expect(posted).toHaveCount(0);
    expect(reads).toHaveLength(before);
    await openWorkspaceAccess(page);
    await signIn();
    await expect(page).toHaveURL(`${origin}${bookmark}`);
    await expect(posted).toBeVisible();
    expect(reads.slice(before)).toEqual([ownerDispatch]);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  await expect(
    page.getByRole('complementary', { name: 'Saved shipment review' }),
  ).toContainText('EA means individual pieces');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await setWorkspaceLanguage(page, 'de');
  await page.getByRole('button', { name: 'Hilfe zum Bereich' }).press('Enter');
  const guideDe = page.getByRole('complementary', {
    name: 'Gespeicherter Versand',
  });
  await expect(guideDe).toContainText(
    'Teillieferungen und Lieferrückstände sind nicht abgedeckt',
  );
  await expect(guideDe).toContainText(
    'Zustellung beim Kunden und Zustellnachweis sind nicht Teil dieser Prüfung.',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await setWorkspaceLanguage(page, 'en');

  const beforeSwitch = reads.length;
  await scopeSelect.selectOption('1');
  await expect(
    page.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(posted).toHaveCount(0);
  expect(reads).toHaveLength(beforeSwitch);
  await scopeSelect.selectOption('0');
  await expect(posted).toBeVisible();

  for (const [status, body, message] of [
    [404, shipped, /exact saved dispatch was not found/],
    [403, shipped, /owner denied access/],
    [503, shipped, /saved dispatch could not be verified/],
    [
      200,
      { ...shipped, dispatch_id: foreign },
      /saved dispatch could not be verified/,
    ],
    [
      200,
      { ...shipped, order_id: foreign },
      /saved dispatch could not be verified/,
    ],
    [
      200,
      { ...shipped, line_id: foreign },
      /saved dispatch could not be verified/,
    ],
    [
      200,
      { ...shipped, posting_id: null },
      /saved dispatch could not be verified/,
    ],
    [
      200,
      { ...shipped, state: 'partial' },
      /saved dispatch could not be verified/,
    ],
  ] as const) {
    dispatchStatus = status;
    dispatchBody = body;
    const before = reads.length;
    await refresh.click();
    await expect.poll(() => reads.length).toBe(before + 1);
    await expect(refresh).toBeEnabled();
    await expect(page.getByText(message)).toBeVisible();
    await expect(posted).toHaveCount(0);
    await expect(page.getByText(posting)).toHaveCount(0);
  }

  for (const denied of [
    bookmark.replace(scope.tenant_id, foreign),
    bookmark.replace(scope.organization_id, foreign),
    bookmark,
  ]) {
    if (denied === bookmark) permissions = [];
    const before = reads.length;
    await page.goto(`${origin}${denied}`);
    await openWorkspaceAccess(page);
    await signIn();
    await expect(page).toHaveURL(`${origin}${denied}`);
    await expect(
      page.getByText(/where you have permission to open this record/),
    ).toBeVisible();
    await expect(posted).toHaveCount(0);
    expect(reads).toHaveLength(before);
  }

  executionPreview = false;
  const beforeDisabled = reads.length;
  await page.goto(`${origin}${bookmark}`);
  await expect(
    page.getByText(/requires the opt-in execution profile/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeDisabled);
  expect(unexpected).toEqual([]);
});
