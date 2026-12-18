import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { forgetWorkspaceSignIn } from './support/preview-browser';
import { decodeCompletion, decodeRelease } from '../src/execution-preview-api';
import { recordReturnTarget } from '../src/record-links';
import { runLookupRef, runPins } from '../src/production-run-ref';
import {
  holdWorkspaceAccessOnLoad,
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { scope } from './walkthrough/fixture';
import { fixtureAuthorizationRedirect } from './support/fixture-provider';
import { enterWorkspaceGoal } from './support/workspace-search';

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
const automationSku = 'NM2-AUT-00002';
const automationScope = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: 'feb9ba8d-4caa-458d-9f07-fa3aa38e2ea1',
};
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
// Backend #459/#461 quantities and pins; IDs and times are browser fixtures.
const automationFields = {
  ...fields,
  sku: automationSku,
  output_pieces: '3',
  inputs: [{ sku: 'NM2-AUT-00001', revision: null, pieces: '6' }],
};
const released = { state: 'released', released_at: '2026-12-10T01:00:00Z' };
const recorded = {
  state: 'completion_recorded',
  completion_id: completion,
  recorded_at: '2026-12-10T02:00:00Z',
};
const automationQuery = `tenant=${automationScope.tenant_id}&organization=${automationScope.organization_id}`;
const automationLookup = `/production-runs/lookup/${order}/${line}/${automationSku}/A?${automationQuery}`;
const automationBookmark = `/production-runs/${order}/${line}/${plan}/${automationSku}/A/${run}?${automationQuery}`;

test('Automation return targets and owner evidence bind the exact run selectors', () => {
  expect(recordReturnTarget(automationLookup)).toBe(automationLookup);
  expect(recordReturnTarget(automationBookmark)).toBe(automationBookmark);
  for (const target of [automationLookup, automationBookmark]) {
    expect(recordReturnTarget(target.replace('/A', '/B'))).toBeNull();
    expect(
      recordReturnTarget(target.replace(automationSku, 'NM2-AUT-00001')),
    ).toBeNull();
  }
  expect(runPins).toEqual(['NM-1100', 'NM-1200', 'NM-1000']);
  const ref = runLookupRef([order, line, automationSku, 'A']);
  if (!ref) throw new Error('Missing Automation run lookup');
  const savedRef = { ...ref, plan };
  const release = decodeRelease({ ...automationFields, ...released }, savedRef);
  expect(release).toEqual({
    id: run,
    plan,
    releasedAt: released.released_at,
    output: '3',
    inputs: automationFields.inputs,
  });
  const actuals = { ...automationFields, ...recorded };
  expect(decodeCompletion(actuals, savedRef, release)).toMatchObject({
    id: run,
    plan,
    completion,
    recordedAt: recorded.recorded_at,
    output: '3',
    inputs: automationFields.inputs,
  });
  for (const mismatch of [
    { order_id: otherRun },
    { line_id: otherRun },
    { plan_id: otherRun },
    { sku: 'NM-1200' },
    { revision: 'B' },
  ]) {
    expect(() =>
      decodeRelease(
        { ...automationFields, ...released, ...mismatch },
        savedRef,
      ),
    ).toThrow('Unverified run evidence');
    expect(() =>
      decodeCompletion({ ...actuals, ...mismatch }, savedRef, release),
    ).toThrow('Unverified run evidence');
  }
  for (const mismatch of [
    { run_id: otherRun },
    { output_pieces: '2' },
    { inputs: [{ sku: 'NM2-AUT-00001', revision: 'A', pieces: '6' }] },
    { inputs: [{ sku: 'NM2-AUT-00001', revision: null, pieces: '5' }] },
  ]) {
    expect(() =>
      decodeCompletion({ ...actuals, ...mismatch }, ref, release),
    ).toThrow('Unverified completion');
  }
});

async function runFixture(
  page: Page,
  baseURL: string | undefined,
  selected = scope,
  runFields: typeof fields | typeof automationFields = fields,
) {
  if (!baseURL) throw new Error('The browser fixture needs a workspace server');
  // The execution origin opts in to browser fixtures like the default one,
  // keeping the signed-out views these links are checked against.
  await page.addInitScript(() =>
    localStorage.setItem('erp4us.browser-fixture-access', 'enabled'),
  );
  const reads: string[] = [];
  const unexpected: string[] = [];
  const runOwner = owner.replace(`/${sku}/`, `/${runFields.sku}/`);
  const fixture = {
    releaseStatus: 404,
    release: { ...runFields, ...released },
    completionStatus: 404,
    completion: { ...runFields, ...recorded },
    permissions,
  };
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
            { ...selected, permissions: fixture.permissions },
            { ...selected, organization_id: otherOrg, permissions },
          ],
        },
      });
    if (
      pathname === '/v1/sales/order-directory/combined' ||
      pathname === '/v1/sales/order-directory'
    )
      return route.fulfill({ status: 404 });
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
      expect(headers['x-erp4us-tenant']).toBe(selected.tenant_id);
      expect(headers['x-erp4us-organization']).toBe(selected.organization_id);
      if (pathname === `${runOwner}/release`)
        return route.fulfill(
          fixture.releaseStatus === 200
            ? { json: fixture.release }
            : { status: fixture.releaseStatus },
        );
      if (pathname === `${runOwner}/completion`)
        return route.fulfill(
          fixture.completionStatus === 200
            ? { json: fixture.completion }
            : { status: fixture.completionStatus },
        );
      return route.fulfill({ status: 404 });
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
    const result = fixtureAuthorizationRedirect(
      route.request().url(),
      new URL('/auth/callback', origin).href,
      'run-fixture',
    );
    // Start a new navigation so Playwright routes the callback at the virtual origin.
    return route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(result)})</script>`,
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
  return { fixture, reads, unexpected, signIn, runOwner };
}

test('saved Manufacturing run links reopen only verified owner evidence', async ({
  page,
  baseURL,
}) => {
  // Four signed-out returns and three denied bookmarks each sign in again.
  test.setTimeout(60_000);
  const { fixture, reads, unexpected, signIn } = await runFixture(
    page,
    baseURL,
  );
  const scopeSelect = page.getByLabel('Company and organization');
  const verified = page.getByRole('heading', {
    name: `Released instructions · ${sku}/A`,
  });
  const actuals = page.getByRole('heading', { name: 'Accepted actuals' });
  const refresh = page.getByRole('button', {
    name: 'Refresh run evidence',
    exact: true,
  });

  await holdWorkspaceAccessOnLoad(page);
  await page.goto(`${origin}/local-access`);
  await signIn();
  await expect(scopeSelect).toBeVisible();
  await setWorkspaceLanguage(page, 'de');
  const beforeLookup = reads.length;
  await enterWorkspaceGoal(
    page,
    `Zeige gespeicherten Fertigungslauf ${order} ${line} ${sku}/B`,
  );
  await expect(
    page.getByText(/Eine Fertigungslauf-ID allein reicht/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeLookup);

  fixture.releaseStatus = fixture.completionStatus = 200;
  await enterWorkspaceGoal(
    page,
    `Zeige gespeicherten Fertigungslauf ${order} ${line} ${sku}/A`,
  );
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
    await forgetWorkspaceSignIn(page);
    await navigate();
    await expect(
      page.getByText(
        /Sign in through Workspace access to review this saved run/,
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

  fixture.releaseStatus = fixture.completionStatus = 404;
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page.getByTestId('execution-details-open').click();
  const panel = page.getByTestId(`execution-${sku}-A`);
  const link = panel.getByRole('link', {
    name: `Open saved run review: ${sku}/A`,
  });
  await expect(panel.getByText('No saved release was found.')).toBeVisible();
  await expect(link).toHaveCount(0);
  fixture.releaseStatus = 200;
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

  fixture.completionStatus = 200;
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
    await forgetWorkspaceSignIn(page);
    await navigate();
    await expect(
      page.getByText(
        'Sign in through Workspace access to review this saved run.',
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
  fixture.completion.run_id = otherRun;
  await refresh.click();
  await expect(unavailable).toBeVisible();
  await expect(verified).toBeVisible();
  await expect(actuals).toHaveCount(0);
  fixture.completion.run_id = run;

  for (const mismatch of ['run', 'plan']) {
    fixture.release.run_id = mismatch === 'run' ? otherRun : run;
    fixture.release.plan_id = mismatch === 'plan' ? otherRun : plan;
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
    fixture.releaseStatus = status;
    await refresh.click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(actuals).toHaveCount(0);
  }

  for (const denied of [
    bookmark.replace(scope.tenant_id, otherTenant),
    bookmark.replace(scope.organization_id, otherTenant),
    bookmark,
  ]) {
    if (denied === bookmark) fixture.permissions = ['sales.order.read'];
    const beforeDenial = reads.length;
    await forgetWorkspaceSignIn(page);
    // The previous tab may still be finishing a provider sign-in.
    await page.goto(denied, { waitUntil: 'commit' });
    await openWorkspaceAccess(page, { returning: true });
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

test('Workspace reopens the Automation run with only scoped Manufacturing read access', async ({
  page,
  baseURL,
}) => {
  const { fixture, reads, unexpected, signIn, runOwner } = await runFixture(
    page,
    baseURL,
    automationScope,
    automationFields,
  );
  fixture.permissions = ['manufacturing.production-run.read'];
  fixture.releaseStatus = 200;
  const releasePath = `${runOwner}/release`;
  const completionPath = `${runOwner}/completion`;
  const scopeSelect = page.getByLabel('Company and organization');
  const instructions = page.getByRole('region', {
    name: `Released instructions · ${automationSku}/A`,
  });
  const actuals = page.getByRole('region', { name: 'Accepted actuals' });
  const unavailable = page.getByText(/Owner evidence could not be verified/);
  const refresh = page.getByRole('button', { name: 'Refresh run evidence' });

  await holdWorkspaceAccessOnLoad(page);
  await page.goto(`${origin}/local-access`);
  await signIn();
  await expect(scopeSelect).toBeVisible();
  await enterWorkspaceGoal(
    page,
    `Show saved production run ${order} ${line} ${automationSku}/A`,
  );
  await expect(page).toHaveURL(`${origin}${automationLookup}`);
  await expect(instructions.locator('dd')).toHaveText([
    run,
    order,
    line,
    plan,
    released.released_at,
    '3 EA',
  ]);
  await expect(instructions.getByText('NM2-AUT-00001: 6 EA')).toBeVisible();
  await expect(
    page.getByText(/Completed quantities are unknown/),
  ).toBeVisible();
  await expect(actuals).toHaveCount(0);
  expect(reads).toEqual([releasePath, completionPath]);

  const link = instructions.getByRole('link', {
    name: 'Open saved run review',
  });
  await expect(link).toHaveAttribute('href', automationBookmark);
  fixture.completionStatus = 200;
  await link.press('Enter');
  await expect(page).toHaveURL(`${origin}${automationBookmark}`);
  await expect(actuals).toContainText(`Completion recorded: ${completion}`);
  await expect(actuals).toContainText('Measured good output (EA): 3');
  await expect(actuals).toContainText('NM2-AUT-00001: 6 EA');
  await expect(actuals.locator('time')).toHaveAttribute(
    'datetime',
    recorded.recorded_at,
  );

  const beforeReload = reads.length;
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(
    page.getByText(/Sign in through Workspace access/),
  ).toBeVisible();
  expect(reads).toHaveLength(beforeReload);
  await openWorkspaceAccess(page);
  await signIn();
  await expect(page).toHaveURL(`${origin}${automationBookmark}`);
  await expect(actuals).toBeVisible();
  expect(reads.slice(beforeReload)).toEqual([releasePath, completionPath]);

  fixture.completion.run_id = otherRun;
  await refresh.press('Enter');
  await expect(unavailable).toBeVisible();
  await expect(instructions).toBeVisible();
  await expect(actuals).toHaveCount(0);
  fixture.completion.run_id = run;
  fixture.release.plan_id = otherRun;
  const beforeMismatch = reads.length;
  await refresh.press('Enter');
  await expect.poll(() => reads.length).toBe(beforeMismatch + 1);
  await expect(refresh).toBeEnabled();
  await expect(unavailable).toBeVisible();
  await expect(instructions).toHaveCount(0);
  expect(reads.slice(beforeMismatch)).toEqual([releasePath]);
  fixture.release.plan_id = plan;

  // The other organization has a read grant; it is outside this owner proof.
  const beforeScopeSwitch = reads.length;
  await scopeSelect.selectOption('1');
  await expect(
    page.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await enterWorkspaceGoal(
    page,
    `Show saved production run ${order} ${line} ${automationSku}/A`,
  );
  await expect(page).toHaveURL(
    `${origin}${automationLookup.replace(automationScope.organization_id, otherOrg)}`,
  );
  await expect(
    page.getByText(/where you have permission to open this record/),
  ).toBeVisible();
  await expect(actuals).toHaveCount(0);
  expect(reads).toHaveLength(beforeScopeSwitch);

  await scopeSelect.selectOption('0');
  await page.setViewportSize({ width: 390, height: 844 });
  await setWorkspaceLanguage(page, 'de');
  await enterWorkspaceGoal(
    page,
    `Zeige gespeicherten Fertigungslauf ${order} ${line} ${automationSku}/A`,
  );
  await expect(page).toHaveURL(`${origin}${automationLookup}`);
  await expect(
    page.getByRole('region', { name: 'Akzeptierte Istmengen' }),
  ).toContainText('Gemessene Gutmenge (EA): 3');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await setWorkspaceLanguage(page, 'en');
  fixture.permissions = ['sales.order.read'];
  const beforeRoleDenial = reads.length;
  await forgetWorkspaceSignIn(page);
  await page.goto(`${origin}${automationBookmark}`);
  await openWorkspaceAccess(page);
  await signIn();
  await expect(page).toHaveURL(`${origin}${automationBookmark}`);
  await expect(
    page.getByText(/where you have permission to open this record/),
  ).toBeVisible();
  await expect(actuals).toHaveCount(0);
  expect(reads).toHaveLength(beforeRoleDenial);
  expect(unexpected).toEqual([]);
});
