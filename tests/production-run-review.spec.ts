import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { scope } from './walkthrough/fixture';

const origin = 'http://127.0.0.1:14200';
const issuer = 'https://127.0.0.1:19443/realms/erp4us-execution';
const id = (n: number) => `18300000-0000-4000-8000-00000000000${n}`;
const [order, line, plan, run, completion, otherOrg, otherRun, otherTenant] = [
  1, 2, 3, 4, 5, 6, 7, 8,
].map(id);
const sku = 'NM-1200';
const bookmark = `${origin}/production-runs/${order}/${line}/${plan}/${sku}/A/${run}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const lookup = `${origin}/production-runs/lookup/${order}/${line}/${sku}/A?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const owner = `/v1/manufacturing/orders/${order}/lines/${line}/production-runs/${sku}/A`;
const permissions = ['manufacturing.production-run.read', 'sales.order.read'];
const fields = {
  order_id: order,
  line_id: line,
  plan_id: plan,
  run_id: run,
  sku,
  revision: 'A',
  unit: 'EA',
  output_pieces: '10',
  inputs: [{ sku: 'NM-MOTOR', revision: 'A', pieces: '10' }],
};

test('saved Manufacturing run links reopen only verified owner evidence', async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error('The browser fixture needs a workspace server');
  const reads: string[] = [];
  const unexpected: string[] = [];
  let releaseStatus = 404;
  let releaseId = run;
  let releasePlan = plan;
  let completionStatus = 404;
  let completionRun = run;
  let readerPermissions = permissions;
  await page.route(`${origin}/**`, async (route) => {
    const request = route.request();
    const { pathname, search } = new URL(request.url());
    if (request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${pathname}`);
      return route.abort();
    }
    if (pathname === '/demo-oidc.json')
      return route.fulfill({
        json: { issuer, clientId: 'erp4us-workspace', executionPreview: true },
      });
    if (pathname === '/v1/session')
      return route.fulfill({
        json: {
          grants: [
            { ...scope, permissions: readerPermissions },
            { ...scope, organization_id: otherOrg, permissions },
          ],
        },
      });
    if (pathname === '/v1/sales/orders')
      return route.fulfill({
        json: {
          next_after: null,
          items: [
            {
              id: order,
              customer: {
                id: id(9),
                name: 'Synthetic customer',
                code: 'C-183',
              },
              status: 'confirmed',
              revision: 1,
              currency: 'EUR',
              total: '24900.00',
              line: {
                id: line,
                sku: 'NM-1000',
                product_revision: 'A',
                pieces: '10',
                unit_price: '2490.00',
                unit: 'EA',
              },
            },
          ],
        },
      });
    if (pathname.startsWith('/v1/manufacturing/')) {
      reads.push(pathname);
      const headers = request.headers();
      expect(headers['x-erp4us-tenant']).toBe(scope.tenant_id);
      expect(headers['x-erp4us-organization']).toBe(scope.organization_id);
      if (pathname === `${owner}/release` && releaseStatus === 200)
        return route.fulfill({
          json: {
            ...fields,
            state: 'released',
            run_id: releaseId,
            plan_id: releasePlan,
            released_at: '2026-12-10T01:00:00Z',
          },
        });
      if (pathname === `${owner}/completion` && completionStatus === 200)
        return route.fulfill({
          json: {
            ...fields,
            state: 'completion_recorded',
            run_id: completionRun,
            completion_id: completion,
            recorded_at: '2026-12-10T02:00:00Z',
          },
        });
      return route.fulfill({
        status:
          pathname === `${owner}/release`
            ? releaseStatus
            : pathname === `${owner}/completion`
              ? completionStatus
              : 404,
      });
    }
    if (/^\/v\d+\//.test(pathname)) {
      unexpected.push(`${request.method()} ${pathname}`);
      return route.abort();
    }
    // Serve the same source/static UI under the reviewed execution origin.
    const response = await route.fetch({
      url: new URL(pathname + search, baseURL).href,
      maxRedirects: 0,
    });
    await route.fulfill({ response });
  });
  await page.route(`${issuer}/protocol/openid-connect/auth?**`, (route) => {
    const state =
      new URL(route.request().url()).searchParams.get('state') ?? '';
    const result = new URL('/auth/callback', origin);
    result.search = new URLSearchParams({
      state,
      code: 'run-fixture',
    }).toString();
    // Start a new navigation so Playwright routes the callback at the virtual origin.
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(result.href)})</script>`,
    });
  });
  await page.route(`${issuer}/protocol/openid-connect/token`, (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': origin },
      json: { access_token: 'synthetic-run-reader', token_type: 'Bearer' },
    }),
  );
  const signIn = () =>
    page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  const scopeSelect = page.getByLabel('Company and organization');
  const verified = page.getByRole('heading', {
    name: `Released instructions · ${sku}/A`,
  });
  const actuals = page.getByRole('heading', { name: 'Accepted actuals' });
  const refresh = page.getByRole('button', {
    name: 'Refresh run evidence',
    exact: true,
  });

  await page.goto(`${origin}/local-access`);
  await signIn();
  await expect(scopeSelect).toBeVisible();
  await setWorkspaceLanguage(page, 'de');
  const goal = page.locator('#workspace-goal');
  const example = page.getByRole('button', {
    name: 'Zeige gespeicherten Fertigungslauf',
  });
  await example.press('Enter');
  await expect(goal).toBeFocused();
  const beforeLookup = reads.length;
  await goal.fill(
    `Zeige gespeicherten Fertigungslauf ${order} ${line} ${sku}/B`,
  );
  await goal.press('Enter');
  await expect(
    page.getByText(/Eine Fertigungslauf-ID allein reicht/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeLookup);

  releaseStatus = completionStatus = 200;
  await goal.fill(
    `Zeige gespeicherten Fertigungslauf ${order} ${line} ${sku}/A`,
  );
  await goal.press('Enter');
  await expect(page).toHaveURL(lookup);
  await setWorkspaceLanguage(page, 'en');
  await expect(actuals).toBeVisible();
  const lookupResult = page.getByRole('link', {
    name: 'Open saved run review',
  });
  await expect(lookupResult).toHaveAttribute(
    'href',
    bookmark.slice(origin.length),
  );
  expect(reads.slice(beforeLookup)).toEqual([
    `${owner}/release`,
    `${owner}/completion`,
  ]);

  for (const navigate of [() => page.reload(), () => page.goto(lookup)]) {
    const before = reads.length;
    await navigate();
    await expect(
      page.getByText(
        /Sign in through Local demo access to review this saved run/,
      ),
    ).toBeVisible();
    expect(reads).toHaveLength(before);
    await openWorkspaceAccess(page);
    await signIn();
    await expect(page).toHaveURL(lookup);
    await expect(actuals).toBeVisible();
    expect(reads.slice(before)).toEqual([
      `${owner}/release`,
      `${owner}/completion`,
    ]);
  }
  await lookupResult.press('Enter');
  await expect(page).toHaveURL(bookmark);
  await expect(actuals).toBeVisible();

  releaseStatus = completionStatus = 404;
  await page.getByRole('link', { name: 'Sales orders' }).click();
  await page.getByTestId('execution-details-open').click();
  const panel = page.getByTestId(`execution-${sku}-A`);
  const link = panel.getByRole('link', {
    name: `Open saved run review: ${sku}/A`,
  });
  await expect(panel.getByText('No saved release was found.')).toBeVisible();
  await expect(link).toHaveCount(0);
  releaseStatus = 200;
  await panel.getByTestId('execution-refresh').click();
  await expect(link).toHaveAttribute('href', bookmark.slice(origin.length));
  await link.click();
  await expect(page).toHaveURL(bookmark);
  await expect(verified).toBeVisible();
  await expect(
    page.getByText(
      'No accepted completion was found. Completed quantities are unknown.',
    ),
  ).toBeVisible();
  await expect(page.getByText('10 EA', { exact: true })).toBeVisible();
  await expect(actuals).toHaveCount(0);

  completionStatus = 200;
  await page.goBack();
  await expect(page).toHaveURL(`${origin}/sales/orders`);
  const readCount = reads.length;
  await page.goForward();
  await expect(page).toHaveURL(bookmark);
  await expect(actuals).toBeVisible();
  expect(reads.slice(readCount)).toEqual([
    `${owner}/release`,
    `${owner}/completion`,
  ]);
  await expect(
    page.getByText(`Completion recorded: ${completion}`),
  ).toBeVisible();
  await expect(page.getByText('Measured good output (EA): 10')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Accepted actuals' }),
  ).toContainText(
    'does not confirm that Inventory posted the material consumption or the finished goods, or that it reserved those goods for the order',
  );
  await expect(page.getByText('2026-12-10T02:00:00Z')).toHaveAttribute(
    'datetime',
    '2026-12-10T02:00:00Z',
  );

  for (const navigate of [() => page.reload(), () => page.goto(bookmark)]) {
    const before = reads.length;
    await navigate();
    await expect(
      page.getByText(
        'Sign in through Local demo access to review this saved run.',
      ),
    ).toBeVisible();
    await expect(verified).toHaveCount(0);
    expect(reads).toHaveLength(before);
    await openWorkspaceAccess(page);
    await signIn();
    await expect(page).toHaveURL(bookmark);
    await expect(actuals).toBeVisible();
    expect(reads.slice(before)).toEqual([
      `${owner}/release`,
      `${owner}/completion`,
    ]);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', {
    name: 'Saved production run',
  });
  await expect(guide).toContainText(
    '10 planned pieces do not establish that 10 were made',
  );
  await expect(guide).toContainText(
    'release and completion IDs and timestamps',
  );
  await expect(guide).toContainText(
    'direct inputs to consume and the planned good output',
  );
  await expect(guide).toContainText(
    'or that it reserved those goods for the order',
  );
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await setWorkspaceLanguage(page, 'de');
  await page.getByRole('button', { name: 'Hilfe zum Bereich' }).press('Enter');
  const guideDe = page.getByRole('complementary', {
    name: 'Gespeicherter Fertigungslauf',
  });
  await expect(guideDe).toContainText(
    'zu verbrauchenden Einsatzteile und die geplante Gutmenge',
  );
  await expect(guideDe).toContainText(
    'weder die Buchung des Materialverbrauchs',
  );
  await expect(guideDe).toContainText(
    'Reservierung der Fertigware für den Auftrag',
  );
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press('Escape');
  await setWorkspaceLanguage(page, 'en');

  const beforeSwitch = reads.length;
  await scopeSelect.selectOption('1');
  await expect(
    page.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(actuals).toHaveCount(0);
  expect(reads).toHaveLength(beforeSwitch);
  await scopeSelect.selectOption('0');
  await expect(actuals).toBeVisible();

  const unavailable = page.getByText(/Owner evidence could not be verified/);
  completionRun = otherRun;
  await refresh.click();
  await expect(unavailable).toBeVisible();
  await expect(verified).toBeVisible();
  await expect(actuals).toHaveCount(0);
  completionRun = run;

  for (const mismatch of ['run', 'plan']) {
    releaseId = mismatch === 'run' ? otherRun : run;
    releasePlan = mismatch === 'plan' ? otherRun : plan;
    const beforeMismatch = reads.length;
    await refresh.click();
    // The previous review can already show the same unavailable message.
    await expect.poll(() => reads.length).toBeGreaterThan(beforeMismatch);
    await expect(refresh).toBeEnabled();
    await expect(unavailable).toBeVisible();
    await expect(verified).toHaveCount(0);
    expect(reads.slice(beforeMismatch)).toEqual([`${owner}/release`]);
  }
  for (const [status, message] of [
    [404, /exact saved release was not found/],
    [403, /owner denied access/],
    [503, /Owner evidence could not be verified/],
  ] as const) {
    releaseStatus = status;
    await refresh.click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(actuals).toHaveCount(0);
  }

  for (const denied of [
    bookmark.replace(scope.tenant_id, otherTenant),
    bookmark.replace(scope.organization_id, otherTenant),
    bookmark,
  ]) {
    if (denied === bookmark) readerPermissions = ['sales.order.read'];
    const beforeDenial = reads.length;
    await page.goto(denied);
    await openWorkspaceAccess(page);
    await signIn();
    await expect(page).toHaveURL(denied);
    await expect(
      page.getByText(/where you have permission to open this record/),
    ).toBeVisible();
    await expect(actuals).toHaveCount(0);
    expect(reads).toHaveLength(beforeDenial);
  }
  expect(unexpected).toEqual([]);
});
