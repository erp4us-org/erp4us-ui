import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { forgetWorkspaceSignIn } from './support/preview-browser';
import { recordReturnTarget } from '../src/record-links';
import { decodeDispatch, decodeSavedDispatch } from '../src/sales-dispatch-api';
import {
  holdWorkspaceAccessOnLoad,
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { scope } from './walkthrough/fixture';
import { fixtureAuthorizationRedirect } from './support/fixture-provider';
import { openWorkspaceSearch } from './support/workspace-search';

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
const automationScope = {
  tenant_id: scope.tenant_id,
  organization_id: 'feb9ba8d-4caa-458d-9f07-fa3aa38e2ea1',
};
const automationPending = { ...pending, sku: 'NM2-AUT-00002', pieces: '3' };
const automationShipped = {
  ...shipped,
  sku: automationPending.sku,
  pieces: automationPending.pieces,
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

test('only the saved review decodes pending and shipped Automation evidence in its proof scope', () => {
  const ref = { order, line };
  const requested = {
    id: dispatch,
    pieces: '3',
    revision: 2,
    requestedAt: automationPending.requested_at,
    pin: 'NM2-AUT-00002/A',
  };
  expect(decodeSavedDispatch(automationPending, ref, automationScope)).toEqual({
    ...requested,
    state: 'pending',
  });
  expect(decodeSavedDispatch(automationShipped, ref, automationScope)).toEqual({
    ...requested,
    state: 'shipped',
    postingId: posting,
    postedAt: automationShipped.posted_at,
  });
  for (const otherScope of [
    { ...automationScope, tenant_id: foreign },
    scope,
  ]) {
    expect(() =>
      decodeSavedDispatch(automationShipped, ref, otherScope),
    ).toThrow('Unverified dispatch');
  }
  expect(() => decodeDispatch(automationShipped, ref)).toThrow(
    'Unverified dispatch',
  );
});

async function shipmentFixture(
  page: Page,
  baseURL: string | undefined,
  selectedScope = scope,
) {
  if (!baseURL) throw new Error('The fixture needs a workspace server');
  // The execution origin opts in to browser fixtures like the default one,
  // keeping the signed-out views these links are checked against.
  await page.addInitScript(() =>
    localStorage.setItem('erp4us.browser-fixture-access', 'enabled'),
  );
  const fixture: {
    status: number;
    body: object;
    permissions: string[];
    executionPreview: boolean;
  } = {
    status: 404,
    body: pending,
    permissions: [salesRead],
    executionPreview: true,
  };
  const reads: string[] = [];
  const unexpected: string[] = [];

  await page.route(`${origin}/**`, async (route) => {
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    if (pathname === '/demo-oidc.json')
      return route.fulfill({
        json: {
          issuer,
          clientId: 'erp4us-workspace',
          executionPreview: fixture.executionPreview,
        },
      });
    if (request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${pathname}`);
      return route.abort();
    }
    if (pathname === '/v1/session')
      return route.fulfill({
        json: {
          grants: [
            { ...selectedScope, permissions: fixture.permissions },
            { ...scope, organization_id: otherOrg, permissions: [salesRead] },
          ],
        },
      });
    if (
      pathname === '/v1/sales/order-directory/combined' ||
      pathname === '/v1/sales/order-directory'
    )
      return route.fulfill({ status: 404 });
    if (pathname === '/v1/sales/orders')
      return route.fulfill({ json: { next_after: null, items: [confirmed] } });
    if (pathname === ownerOrder || pathname === ownerDispatch) {
      reads.push(pathname);
      const headers = request.headers();
      expect(headers.authorization).toBe('Bearer synthetic-dispatch-reader');
      expect(headers['x-erp4us-tenant']).toBe(selectedScope.tenant_id);
      expect(headers['x-erp4us-organization']).toBe(
        selectedScope.organization_id,
      );
      expect(search).toBe('');
      if (pathname === ownerOrder) return route.fulfill({ json: confirmed });
      return route.fulfill({ status: fixture.status, json: fixture.body });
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
    const callback = fixtureAuthorizationRedirect(
      route.request().url(),
      new URL('/auth/callback', origin).href,
      'dispatch-fixture',
    );
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(callback)})</script>`,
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
  return { fixture, reads, unexpected, signIn };
}

test('a saved shipment link reopens scoped Sales evidence without writes', async ({
  page,
  baseURL,
}) => {
  // Three denied bookmarks each sign in again.
  test.setTimeout(60_000);
  const { fixture, reads, unexpected, signIn } = await shipmentFixture(
    page,
    baseURL,
  );
  const scopeSelect = page.getByLabel('Company and organization');
  const posted = page.getByRole('heading', {
    name: 'Dispatched — Inventory stock posted',
  });
  const refresh = page.getByRole('button', {
    name: 'Refresh shipment evidence',
  });

  await holdWorkspaceAccessOnLoad(page);
  await page.goto(`${origin}/local-access`);
  await signIn();
  await expect(scopeSelect).toBeVisible();
  const goal = await openWorkspaceSearch(page);
  const beforeLookup = reads.length;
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

  fixture.status = 403;
  await refresh.press('Enter');
  await expect(page.getByText(/owner denied access/)).toBeVisible();
  await expect(lookupResult).toHaveCount(0);
  fixture.status = 200;
  fixture.body = { ...shipped, line_id: foreign };
  await refresh.press('Enter');
  await expect(
    page.getByText(/saved dispatch could not be verified/),
  ).toBeVisible();
  await expect(lookupResult).toHaveCount(0);

  fixture.body = shipped;
  await refresh.press('Enter');
  await expect(posted).toBeVisible();
  await expect(lookupResult).toHaveAttribute('href', bookmark);
  await lookupResult.press('Enter');
  await expect(page).toHaveURL(`${origin}${bookmark}`);
  await expect(posted).toBeVisible();
  // The sales flow leads back to the exact order; without the reservation
  // read the line status stays unlinked. A shipped dispatch completes it.
  const flow = page.getByRole('navigation', { name: 'Sales order navigation' });
  const orderHref = `/sales/orders/${order}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
  await expect(
    page
      .getByRole('navigation', { name: 'Breadcrumbs' })
      .getByRole('link', { name: 'Saved customer order' }),
  ).toHaveAttribute('href', orderHref);
  await expect(flow.getByRole('link', { name: /Order/ })).toHaveAttribute(
    'href',
    orderHref,
  );
  await expect(flow.getByRole('link', { name: /Reservation/ })).toHaveCount(0);
  await expect(flow.locator('[aria-current="step"]')).toHaveText(
    /Shipment\s*·\s*recorded as done/,
  );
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
  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(
    page.getByText(/Sign in through Workspace access/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeLookupReload);
  await openWorkspaceAccess(page);
  await signIn();
  await expect(page).toHaveURL(`${origin}${lookup}`);
  await expect(lookupResult).toHaveAttribute('href', bookmark);
  expect(reads.slice(beforeLookupReload)).toEqual([ownerDispatch]);

  fixture.status = 404;
  fixture.body = pending;
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByTestId('execution-details-open').click();
  const panel = page.getByTestId('dispatch-panel');
  const link = panel.getByRole('link', { name: 'Open saved shipment review' });
  await expect(
    panel.getByText('No saved dispatch was found for this line.'),
  ).toBeVisible();
  await expect(link).toHaveCount(0);
  fixture.status = 200;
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
  expect(reads.slice(beforeReview)).toEqual([ownerDispatch]);

  fixture.body = shipped;
  await page.goBack();
  await expect(page).toHaveURL(`${origin}/sales/orders`);
  await page.goForward();
  await expect(page).toHaveURL(`${origin}${bookmark}`);
  await expect(posted).toBeVisible();
  await expect(
    page.locator(`time[datetime="${shipped.posted_at}"]`),
  ).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: '10 EA' })).toHaveCount(2);
  await expect(page.getByTestId('dispatch-submit')).toHaveCount(0);

  for (const navigate of [
    () => page.reload(),
    () => page.goto(`${origin}${bookmark}`),
  ]) {
    const before = reads.length;
    // A reload in a signed-in tab would first try a silent provider sign-in.
    await forgetWorkspaceSignIn(page);
    await navigate();
    await expect(
      page.getByText(
        /Sign in through Workspace access to review this saved dispatch/,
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
    fixture.status = status;
    fixture.body = body;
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
    if (denied === bookmark) fixture.permissions = [];
    const before = reads.length;
    // A reload in a signed-in tab would first try a silent provider sign-in.
    await forgetWorkspaceSignIn(page);
    // The previous tab may still be finishing a provider sign-in.
    await page.goto(`${origin}${denied}`, { waitUntil: 'commit' });
    await openWorkspaceAccess(page, { returning: true });
    await signIn();
    await expect(page).toHaveURL(`${origin}${denied}`);
    await expect(
      page.getByText(/where you have permission to open this record/),
    ).toBeVisible();
    await expect(posted).toHaveCount(0);
    expect(reads).toHaveLength(before);
  }

  fixture.executionPreview = false;
  const beforeDisabled = reads.length;
  // The signed-in tab may start a silent provider sign-in right after load.
  await page.goto(`${origin}${bookmark}`, { waitUntil: 'commit' });
  await expect(
    page.getByText(/requires the opt-in execution profile/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeDisabled);
  expect(unexpected).toEqual([]);
});

test('Workspace opens the exact Automation posting with read-only Sales access', async ({
  page,
  baseURL,
}) => {
  const { fixture, reads, unexpected, signIn } = await shipmentFixture(
    page,
    baseURL,
    automationScope,
  );
  const automationLookup = lookup.replace(
    scope.organization_id,
    automationScope.organization_id,
  );
  const automationBookmark = bookmark.replace(
    scope.organization_id,
    automationScope.organization_id,
  );
  fixture.status = 200;
  fixture.body = automationPending;
  await holdWorkspaceAccessOnLoad(page);
  await page.goto(`${origin}/local-access`);
  await signIn();
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Show saved shipment ${order} ${line}`);
  await goal.press('Enter');
  await expect(page).toHaveURL(`${origin}${automationLookup}`);
  const pendingReview = page.getByRole('region', {
    name: 'Dispatch requested — stock posting pending',
  });
  await expect(pendingReview).toContainText('NM2-AUT-00002/A');
  await expect(
    pendingReview.locator('dd').filter({ hasText: '3 EA' }),
  ).toHaveCount(1);
  await expect(
    pendingReview.locator(`time[datetime="${pending.requested_at}"]`),
  ).toBeVisible();
  await expect(pendingReview).toContainText(
    'Unknown — there is no verified stock posting yet.',
  );
  await expect(pendingReview.getByText(posting)).toHaveCount(0);
  const exact = pendingReview.getByRole('link', {
    name: 'Open saved shipment review',
  });
  await expect(exact).toHaveAttribute('href', automationBookmark);
  expect(reads).toEqual([ownerDispatch]);

  fixture.body = automationShipped;
  await exact.press('Enter');
  await expect(page).toHaveURL(`${origin}${automationBookmark}`);
  const postedReview = page.getByRole('region', {
    name: 'Dispatched — Inventory stock posted',
  });
  await expect(postedReview).toContainText('NM2-AUT-00002/A');
  await expect(
    postedReview.locator('dd').filter({ hasText: '3 EA' }),
  ).toHaveCount(2);
  await expect(
    postedReview.locator(`time[datetime="${automationShipped.posted_at}"]`),
  ).toBeVisible();
  await expect(page.getByTestId('dispatch-submit')).toHaveCount(0);

  const beforeReload = reads.length;
  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(
    page.getByText(/Sign in through Workspace access/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeReload);
  await openWorkspaceAccess(page);
  await signIn();
  await expect(page).toHaveURL(`${origin}${automationBookmark}`);
  await expect(postedReview).toBeVisible();
  expect(reads.slice(beforeReload)).toEqual([ownerDispatch]);

  const selector = page.getByLabel('Company and organization');
  const beforeScopeSwitch = reads.length;
  await selector.selectOption('1');
  await expect(
    page.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(postedReview).toHaveCount(0);
  expect(reads).toHaveLength(beforeScopeSwitch);
  await selector.selectOption('0');
  await expect(postedReview).toBeVisible();

  const refresh = page.getByRole('button', {
    name: 'Refresh shipment evidence',
  });
  for (const badRecord of [
    { ...automationShipped, dispatch_id: foreign },
    { ...automationShipped, order_id: foreign },
    { ...automationShipped, line_id: foreign },
    { ...automationShipped, sku: 'NM2-AUT-00001' },
    { ...automationShipped, sku: 'NM-1000' },
    { ...automationShipped, product_revision: 'B' },
    { ...automationShipped, order_revision: 1 },
    { ...automationShipped, pieces: '4' },
    { ...automationShipped, terms: 'partial' },
    { ...automationShipped, unit: 'CASE' },
    { ...automationShipped, state: 'partial' },
    { ...automationShipped, posting_id: null },
    { ...automationShipped, posted_at: 'yesterday' },
    { ...automationShipped, state: 'pending' },
  ]) {
    fixture.body = badRecord;
    const before = reads.length;
    await refresh.press('Enter');
    await expect.poll(() => reads.length).toBe(before + 1);
    await expect(refresh).toBeEnabled();
    await expect(
      page.getByText(/saved dispatch could not be verified/),
    ).toBeVisible();
    await expect(postedReview).toHaveCount(0);
    await expect(page.getByText(posting)).toHaveCount(0);
  }

  fixture.body = automationShipped;
  await page.setViewportSize({ width: 390, height: 844 });
  await setWorkspaceLanguage(page, 'de');
  const germanGoal = await openWorkspaceSearch(page);
  await germanGoal.fill(`Zeige gespeicherten Versand ${order} ${line}`);
  await germanGoal.press('Enter');
  await expect(page).toHaveURL(`${origin}${automationLookup}`);
  const germanReview = page.getByRole('region', {
    name: 'Versandt — Bestand wurde gebucht',
  });
  await expect(germanReview).toContainText('NM2-AUT-00002/A');
  await expect(germanReview).toContainText('3 EA');
  await expect(
    germanReview.locator(`time[datetime="${shipped.posted_at}"]`),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(reads.every((path) => path === ownerDispatch)).toBe(true);
  expect(unexpected).toEqual([]);
});
