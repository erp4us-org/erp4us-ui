import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  openProductsPage,
  personalSettings,
} from './support/workspace-preferences';
import { stubWorkspaceSignIn } from './support/stock-threshold-signin';
import {
  closeWorkspaceSearch,
  openWorkspaceSearch,
  workspaceGoal,
  workspaceSearchTrigger,
} from './support/workspace-search';

test('keyboard navigation, focus, unsigned context and persistent preferences', async ({
  page,
}) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('banner')).toContainText('No company selected');
  await expect(page.getByLabel('Demo token')).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Master data' })
    .press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  // One sidebar: the active module unfolds its sub-areas below it.
  const rail = page.getByRole('navigation', { name: 'Modules' });
  const articles = rail.getByRole('link', { name: 'Articles', exact: true });
  await expect(articles).toHaveAttribute('aria-current', 'page');
  await expect(
    rail.getByRole('link', { name: 'Users', exact: true }),
  ).toHaveCount(0);
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
  await expect(crumbs).toHaveText(/Master data\s*›\s*Articles/);
  await expect(crumbs.getByRole('link', { name: 'Master data' })).toHaveCount(
    1,
  );
  await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Articles');
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const panelTitle = page.getByRole('heading', { name: 'Article guide' });
  await expect(panelTitle).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await rail
    .getByRole('button', { name: 'Collapse module labels' })
    .press('Enter');
  // The icon rail opens a module's sub-areas in a popover by keyboard,
  // click or touch; Escape closes it and returns to the module.
  const masterData = rail.getByRole('button', { name: 'Master data' });
  await expect(masterData).toHaveAttribute('title', 'Master data');
  await expect(articles).toBeHidden();
  await masterData.press('Enter');
  await expect(masterData).toHaveAttribute('aria-expanded', 'true');
  const flyout = rail.getByRole('group', { name: 'Master data' });
  await expect(flyout.getByRole('link', { name: 'Master data' })).toBeFocused();
  await expect(articles).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(articles).toBeHidden();
  await expect(masterData).toBeFocused();
  await masterData.click();
  await articles.click();
  await expect(articles).toBeHidden();
  await expect(page).toHaveURL(/\/products$/);
  const preferences = personalSettings(page);
  await preferences.press('Enter');
  await expect(
    page.getByRole('region', { name: 'Personal settings' }),
  ).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Language', { exact: true })).toBeFocused();
  await page.getByLabel('Language', { exact: true }).selectOption('de');
  await page.getByLabel('Farbschema').selectOption('dark');
  await page.getByLabel('Anzeigedichte').selectOption('compact');
  await page.keyboard.press('Escape');
  await expect(preferences).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Persönliche Einstellungen' }),
  ).toBeHidden();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Artikel', exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect(
    page.getByRole('navigation', { name: 'Module' }).getByRole('link', {
      name: 'Artikel',
      exact: true,
    }),
  ).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Modulbeschriftungen ausklappen' }),
  ).toBeVisible();
  await preferences.press('Enter');
  for (const label of ['Sprache', 'Farbschema', 'Anzeigedichte']) {
    await page.keyboard.press('Tab');
    await expect(page.getByLabel(label, { exact: true })).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(
    page
      .getByRole('banner')
      .getByRole('link', { name: 'Arbeitsbereich-Zugang' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === '/local-access' &&
      url.searchParams.get('returnTo') === '/products',
  );
  await expect(page.getByRole('main')).toBeFocused();
  await expect(
    page.getByRole('region', { name: 'Persönliche Einstellungen' }),
  ).toBeHidden();
});

test('cancelled navigation preserves unsubmitted edits', async ({ page }) => {
  await page.goto('/products/new');
  await page.getByLabel('Name', { exact: true }).fill('Unsubmitted name');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(
    'Unsubmitted name',
  );
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/products$/);
});

const designs = [
  {
    name: 'workspace-light',
    path: '/',
    color: 'light',
    width: 1280,
    height: 800,
  },
  {
    name: 'products-dark',
    path: '/products',
    color: 'dark',
    width: 1280,
    height: 800,
  },
  {
    name: 'products-mobile',
    path: '/products',
    color: 'light',
    width: 390,
    height: 844,
  },
] as const;

for (const design of designs) {
  test(`accessibility and layout: ${design.name}`, async ({ page }) => {
    await page.route('**/release.json', (route) =>
      route.fulfill({ json: { release: '2026.12.15.2' } }),
    );
    await page.setViewportSize({ width: design.width, height: design.height });
    await page.emulateMedia({
      colorScheme: design.color,
      reducedMotion: 'reduce',
    });
    await page.goto(design.path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('color-scheme', design.color);
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(scan.violations).toEqual([]);
    if (design.width < 400) {
      await page.setViewportSize({ width: 320, height: 720 });
      const modules = page.getByRole('navigation', { name: 'Modules' });
      const menu = modules.getByRole('button', { name: 'Menu' });
      const masterData = modules.getByRole('link', { name: 'Master data' });
      await expect(masterData).toBeHidden();
      // The Menu opens a modal drawer over the content: nothing below moves,
      // focus starts in the drawer and comes back to the Menu button.
      const content = page.locator('#content');
      const before = await content.boundingBox();
      await menu.press('Enter');
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      const menuDrawer = page.getByRole('dialog', { name: 'Menu' });
      await expect(
        menuDrawer.getByRole('button', { name: 'Close', exact: true }),
      ).toBeFocused();
      await expect(masterData).toBeVisible();
      expect(await content.boundingBox()).toEqual(before);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(menuDrawer).toBeHidden();
      await expect(masterData).toBeHidden();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
      // A click on the backdrop beside the drawer closes it as well.
      await menu.click();
      await expect(menuDrawer).toBeVisible();
      await page.mouse.click(310, 400);
      await expect(menuDrawer).toBeHidden();
      await expect(menu).toBeFocused();
      // The fixed breadcrumb names the module without another navigation row.
      await expect(page.locator('erp-breadcrumb-bar')).toContainText(
        'Master data',
      );
      expect(await page.locator('html').evaluate((el) => el.scrollWidth)).toBe(
        320,
      );
      const scroller = page.locator('.shell-scroll');
      expect(
        await scroller.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      // On short screens, reach the footer after the form.
      await page.setViewportSize({ width: 320, height: 480 });
      await page.goto('/products/new');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('contentinfo')).not.toBeInViewport({
        ratio: 1,
      });
      await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
      expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      const footer = page.getByRole('contentinfo');
      // Scroll offsets are rounded to whole CSS pixels.
      await expect(footer).toBeInViewport({ ratio: 0.99 });
      await page.setViewportSize({ width: 320, height: 720 });
      const details = footer.getByRole('button', { name: 'Status details' });
      const status = footer.locator('#workspace-status-details');
      await expect(status).toBeHidden();
      await details.press('Enter');
      await expect(details).toHaveAttribute('aria-expanded', 'true');
      await expect(status).toBeVisible();
      await expect(status).toContainText('Release 2026.12.15.2');
      await expect(status).not.toContainText(/Environment|Background activity/);
      const notifications = footer.getByRole('button', {
        name: 'Notifications',
      });
      await notifications.press('Enter');
      const drawer = page.getByRole('dialog', { name: 'Notifications' });
      const close = drawer.getByRole('button', { name: 'Close', exact: true });
      await expect(close).toBeFocused();
      await expect(drawer).toContainText('Notifications disabled');
      await page.locator('#content').evaluate((main) => main.focus());
      await expect(close).toBeFocused();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      await expect(notifications).toBeFocused();
      await notifications.press('Escape');
      await expect(status).toBeHidden();
      await expect(details).toHaveAttribute('aria-expanded', 'false');
      await expect(details).toBeFocused();
      // Following a link in the drawer closes it and opens the page.
      await menu.click();
      await menuDrawer
        .getByRole('link', { name: 'Workspace', exact: true })
        .click();
      await expect(page).toHaveURL(/\/$/);
      await expect(menuDrawer).toBeHidden();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
    }
  });
}

const actorId = 'c91e4897-7e64-4795-9d29-b2640f49c7a1';
const company =
  'NovaMotion International Drive Systems & Industrial Automation GmbH';
const workspaceGrants = [
  {
    tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
    organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
    permissions: ['master-data.article.read'],
  },
  {
    tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
    organization_id: 'a260610d-ebcf-4bb7-b871-9d221ace30a8',
    permissions: ['master-data.article.read'],
  },
];

async function openScopedWorkspace(page: Page) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: { actor_id: actorId, grants: workspaceGrants },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('shell-fixture');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  await page.getByRole('link', { name: 'erp4us' }).click();
}

test('ordinary OIDC sign-in renews on activity and never treats access expiry as idle timeout', async ({
  page,
}) => {
  const now = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: now });
  const accessToken = (seconds: number) =>
    `fixture.${Buffer.from(JSON.stringify({ exp: now.valueOf() / 1000 + seconds })).toString('base64url')}.unsigned`;
  const first = accessToken(120);
  const renewed = accessToken(240);
  const resumed = accessToken(480);
  await stubWorkspaceSignIn(page, first);
  const sessionReads: string[] = [];
  await page.route('**/v1/session', (route) => {
    const bearer = route.request().headers()['authorization'];
    sessionReads.push(
      bearer === `Bearer ${first}`
        ? 'initial'
        : bearer === `Bearer ${renewed}`
          ? 'renewed'
          : bearer === `Bearer ${resumed}`
            ? 'resumed'
            : 'unexpected',
    );
    return route.fulfill({
      json: {
        actor_id: actorId,
        display_name: 'Robin Example',
        grants: workspaceGrants,
      },
    });
  });
  let renewals = 0;
  await page.route('**/protocol/openid-connect/token', (route) => {
    const request = new URLSearchParams(route.request().postData() ?? '');
    const attempt =
      request.get('grant_type') === 'refresh_token' ? ++renewals : 0;
    const headers = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:4200' };
    if (attempt === 2) return route.fulfill({ status: 503, headers });
    if (attempt === 4)
      return route.fulfill({
        status: 400,
        headers,
        json: { error: 'invalid_grant' },
      });
    return route.fulfill({
      headers,
      json: {
        access_token: attempt === 0 ? first : attempt === 1 ? renewed : resumed,
        refresh_token: `fixture-refresh-${attempt}`,
        token_type: 'Bearer',
      },
    });
  });
  // Signed out, the access page goes straight to the provider's login form.
  await page.goto('/local-access');
  await expect(page).toHaveURL('/');
  await expect(personalSettings(page)).toHaveAccessibleName(
    'Personal settings · Robin Example',
  );
  const prompt = await openWorkspaceSearch(page);
  await prompt.fill('motor');
  const footer = page.getByRole('contentinfo');
  await page.clock.fastForward(70_000);
  await expect(
    footer.getByText('Sign-in access needs renewal soon.'),
  ).toBeVisible();
  expect(renewals).toBe(0);
  await prompt.press('ArrowLeft');
  await expect.poll(() => sessionReads).toEqual(['initial', 'renewed']);
  await expect(
    footer.getByText('Sign-in access needs renewal soon.'),
  ).toHaveCount(0);
  await expect(prompt).toHaveValue('motor');
  await page.clock.fastForward(180_000);
  const renew = footer.getByRole('button', { name: 'Renew sign-in access' });
  await expect(prompt).toHaveCount(0);
  await expect(
    footer.getByText('Renew sign-in access to continue.'),
  ).toBeVisible();
  expect(renewals).toBe(1);
  await renew.click();
  await expect.poll(() => renewals).toBe(2);
  await expect(renew).toBeVisible();
  await page.clock.fastForward(11_000);
  await renew.click();
  await expect
    .poll(() => sessionReads)
    .toEqual(['initial', 'renewed', 'resumed']);
  await expect(prompt).toBeVisible();
  // Once the provider refuses renewal the session has ended: straight to
  // its login form, no signed-out Workspace page in between.
  await page.unroute('**/protocol/openid-connect/auth?**');
  await page.route('**/protocol/openid-connect/auth?**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<title>Provider</title><h1>Provider sign-in</h1>',
    }),
  );
  const loginForm = page.waitForRequest('**/protocol/openid-connect/auth?**');
  await page.clock.fastForward(220_000);
  await renew.click();
  await expect.poll(() => renewals).toBe(4);
  expect(new URL((await loginForm).url()).searchParams.get('prompt')).toBe(
    null,
  );
  await expect(
    page.getByRole('heading', { name: 'Provider sign-in' }),
  ).toBeVisible();
});

test('personal settings show only a current owner-verified session', async ({
  page,
}) => {
  const now = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: now });
  const claims = Buffer.from(
    JSON.stringify({
      exp: now.valueOf() / 1000 + 60,
      preferred_username: 'Unverified name',
    }),
  ).toString('base64url');
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  let releasePrevious = () => {};
  const previous = new Promise<void>((resolve) => {
    releasePrevious = resolve;
  });
  const invalidNames = [
    { name: 'Invalid object' },
    null,
    '   ',
    'Invalid\u0000name',
    'Invalid\u202ename',
    '😀'.repeat(121),
    actorId,
  ];
  await page.route('**/v1/session', async (route) => {
    const bearer = route.request().headers()['authorization'];
    if (bearer === 'Bearer denied-fixture') {
      await route.fulfill({ status: 403 });
      return;
    }
    if (bearer === 'Bearer pending-fixture') await previous;
    const invalid = /^Bearer invalid-name-(\d+)$/.exec(bearer);
    const displayName = invalid
      ? invalidNames[Number(invalid[1])]
      : {
          'Bearer verified-fixture': 'Robin Example',
          [`Bearer named.${claims}.unsigned`]: 'Robin Example',
          'Bearer pending-fixture': 'Previous Account',
          'Bearer replacement-fixture': 'Alex Example',
          'Bearer malformed-fixture': 'Unverified owner label',
        }[bearer];
    await route.fulfill({
      json: {
        actor_id:
          bearer === 'Bearer malformed-fixture'
            ? 'unknown'
            : bearer === 'Bearer replacement-fixture'
              ? '6d8b012e-4956-4bdb-b7ce-fe46f1b1b8c0'
              : actorId,
        grants: workspaceGrants,
        display_name: displayName,
      },
    });
  });
  await page.goto('/local-access');
  const header = page.getByRole('banner');
  const settings = personalSettings(page);
  const signedIn = 'Personal settings · Signed in';
  const named = 'Personal settings · Robin Example';
  const signedOut = 'Personal settings';
  const submit = async (value: string) => {
    const request = page.waitForRequest('**/v1/session');
    await page.getByLabel('Demo token').fill(value);
    await page.getByRole('button', { name: 'Use for this session' }).click();
    await request;
  };
  await expect(settings).toHaveAccessibleName(signedOut);
  await submit(`fixture.${claims}.unsigned`);
  await expect(settings).toHaveAccessibleName(signedIn);
  await expect(header).not.toContainText(/Unverified name/);
  await submit(`named.${claims}.unsigned`);
  await expect(settings).toHaveAccessibleName(named);
  await page.clock.fastForward(60_000);
  await expect(settings).toHaveAccessibleName(signedOut);

  await submit('verified-fixture');
  await expect(settings).toHaveAccessibleName(named);
  await page.getByRole('button', { name: 'Clear session credential' }).click();
  await expect(header.getByLabel('Company and organization')).toBeHidden();
  await expect(settings).toHaveAccessibleName(signedOut);

  await submit('verified-fixture');
  await expect(settings).toHaveAccessibleName(named);
  try {
    await submit('pending-fixture');
    await expect(settings).toHaveAccessibleName(signedOut);
    const cancelled = page.waitForEvent(
      'requestfailed',
      (request) =>
        request.headers()['authorization'] === 'Bearer pending-fixture',
    );
    await submit('replacement-fixture');
    await cancelled;
    await expect(header.getByLabel('Company and organization')).toBeVisible();
  } finally {
    releasePrevious();
  }
  await expect(settings).toHaveAccessibleName(
    'Personal settings · Alex Example',
  );

  const denial = page.waitForResponse('**/v1/session');
  await submit('denied-fixture');
  expect((await denial).status()).toBe(403);
  await expect(settings).toHaveAccessibleName(signedOut);
  await submit('malformed-fixture');
  await expect(header.getByLabel('Company and organization')).toBeVisible();
  await expect(settings).toHaveAccessibleName(signedOut);
  for (const index of invalidNames.keys()) {
    await submit(`invalid-name-${index}`);
    await expect(settings).toHaveAccessibleName(signedIn);
    await page
      .getByRole('button', { name: 'Clear session credential' })
      .click();
    await expect(settings).toHaveAccessibleName(signedOut);
  }
});

test('a single unnamed company shows a neutral name without a number', async ({
  page,
}) => {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', (route) =>
    route.fulfill({
      json: { actor_id: actorId, grants: [workspaceGrants[0]] },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('unnamed-company-fixture');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const scope = page.getByRole('banner').getByLabel('Company and organization');
  await expect(scope.locator('option')).toHaveText(['Company']);
});

test('a long verified display name stays plain text and usable in the mobile settings', async ({
  page,
}) => {
  const width = 320;
  await page.setViewportSize({ width, height: 720 });
  const name = `<i>${'Ä'.repeat(111)}</i> 😀`;
  const ownerRequests: string[] = [];
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    ownerRequests.push(`${request.method()} ${path}`);
    if (path === '/v1/articles:catalog')
      return route.fulfill({
        json: {
          items: [
            {
              id: 'c0120000-0000-4000-8000-000000000001',
              sku: 'NM-BEARING',
              name: 'Ball bearing 6204',
              revision: 1,
              management: { lifecycle: 'active', preferred: false },
            },
          ],
          next_after: null,
          truncated: false,
        },
      });
    return route.fulfill({
      json: {
        actor_id: actorId,
        grants: [
          {
            ...workspaceGrants[0],
            tenant_name: company,
            organization_name: 'Assembly and Distribution',
          },
          workspaceGrants[1],
        ],
        display_name: name,
      },
    });
  });
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('long-name-fixture');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const header = page.getByRole('banner');
  const preferences = personalSettings(page);
  const scope = header.getByLabel('Company and organization');
  await expect(preferences).toHaveAccessibleName(`Personal settings · ${name}`);
  await expect(preferences.getByText(name, { exact: true })).toBeVisible();
  await expect(scope.locator('option').first()).toHaveText(
    `${company} / Assembly and Distribution`,
  );
  await expect(scope.locator('option').last()).toHaveText('Company (2)');
  // The start page has its own search field; other pages use the header's.
  await openProductsPage(page);
  const search = header.locator('erp-workspace-goal .search-trigger');
  await expect(search).toHaveCount(1);
  for (const viewport of [320, 390, 901, 1440]) {
    await page.setViewportSize({ width: viewport, height: 844 });
    // Wait for the breakpoint observer to move the shared navigation.
    await expect(
      page
        .locator(viewport > 760 ? '.shell-body' : 'header')
        .getByRole('navigation', { name: 'Modules' }),
    ).toBeVisible();
    const searchBox = await search.boundingBox();
    const scopeBox = await scope.boundingBox();
    const accountBox = await preferences.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(scopeBox).not.toBeNull();
    expect(accountBox).not.toBeNull();
    if (!searchBox || !scopeBox || !accountBox) continue;
    expect(searchBox.x + searchBox.width / 2).toBeCloseTo(viewport / 2, 0);
    expect(accountBox.x + accountBox.width).toBeGreaterThan(viewport - 24);
    if (viewport > 900) {
      expect(scopeBox.x + scopeBox.width).toBeLessThan(searchBox.x);
      expect(searchBox.x + searchBox.width).toBeLessThan(accountBox.x);
      expect(accountBox.y).toBeGreaterThanOrEqual(searchBox.y);
    } else {
      expect(accountBox.y + accountBox.height).toBeLessThan(searchBox.y);
      expect(scopeBox.x + scopeBox.width).toBeLessThan(accountBox.x);
      const menu = header.getByRole('button', { name: 'Menu', exact: true });
      await expect(menu).toBeInViewport({ ratio: 1 });
      const menuBox = await menu.boundingBox();
      const toolsBox = await header.locator('#page-tools').boundingBox();
      if (!menuBox || !toolsBox) throw new Error('Missing phone controls');
      expect(menuBox.y).toBeCloseTo(searchBox.y, 0);
      expect(menuBox.x + menuBox.width).toBeLessThan(searchBox.x);
      expect(searchBox.x + searchBox.width).toBeLessThan(toolsBox.x);
      if (viewport === 390) {
        const article = page.getByRole('link', { name: 'NM-BEARING' });
        await expect(article).toBeInViewport({ ratio: 1 });
        // Measure the visible number inside the taller touch target.
        const numberTop = await article.evaluate((el) => {
          const text = document.createRange();
          text.selectNodeContents(el);
          return text.getBoundingClientRect().top;
        });
        expect(numberTop).toBeGreaterThan(0);
        expect(numberTop).toBeLessThan(200);
      }
      await search.press('Enter');
      await expect(workspaceGoal(page)).toBeFocused();
      await closeWorkspaceSearch(page);
      await expect(search).toBeFocused();
    }
  }
  await page.setViewportSize({ width, height: 720 });
  await scope.selectOption('1');
  await expect(preferences).toHaveAccessibleName(`Personal settings · ${name}`);
  await expect(preferences).toBeInViewport({ ratio: 1 });
  await expect(scope).toBeInViewport({ ratio: 1 });
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);

  await preferences.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Language', { exact: true })).toBeFocused();
  await page.getByLabel('Language', { exact: true }).selectOption('de');
  const settings = header.getByRole('region', {
    name: 'Persönliche Einstellungen',
  });
  await expect(settings).toBeVisible();
  await expect(preferences).toHaveAccessibleName(
    `Persönliche Einstellungen · ${name}`,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(preferences).toBeFocused();
  // Besides the session, only the Products page read its catalog.
  expect(
    ownerRequests.filter(
      (request) => !/^(GET|POST) \/v1\/articles(:catalog)?$/.test(request),
    ),
  ).toEqual(['GET /v1/session']);
});

test('the verified workspace goal is separate from header preferences', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScopedWorkspace(page);
  const header = page.getByRole('banner');
  const goal = workspaceSearchTrigger(page);
  await expect(goal).toBeInViewport();
  const preferences = personalSettings(page);
  await expect(preferences).toHaveAccessibleName(
    'Personal settings · Signed in',
  );
  await expect(header).not.toContainText(actorId);
  const scope = header.getByLabel('Company and organization');
  await scope.selectOption('1');
  await expect(preferences).toHaveAccessibleName(
    'Personal settings · Signed in',
  );
  await scope.selectOption('0');
  await preferences.click();
  await expect(header.getByLabel('Language')).toBeVisible();
  await expect(
    header
      .getByRole('region', { name: 'Personal settings' })
      .getByRole('link', { name: 'Workspace access' }),
  ).toBeVisible();
  await expect(goal).toBeVisible();
  await expect(
    page
      .getByRole('contentinfo')
      .getByText('Notifications disabled', { exact: true }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('mobile Workspace keeps verified scope, search and content usable in EN and DE', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openScopedWorkspace(page);
  const scroller = page.locator('.shell-scroll');
  const footer = page.getByRole('contentinfo');
  const details = footer.getByRole('button', {
    name: /^(Status details|Statusdetails)$/,
  });
  const preferences = personalSettings(page);
  const goal = workspaceSearchTrigger(page);
  const scope = page.getByRole('combobox', {
    name: /^(Company and organization|Mandant und Organisation)$/,
  });
  for (const locale of ['en', 'de']) {
    await page.setViewportSize({ width: 320, height: 720 });
    await preferences.press('Enter');
    await page.getByLabel(/^(Language|Sprache)$/).selectOption(locale);
    await page.getByLabel(/^(Density|Anzeigedichte)$/).selectOption('compact');
    const settings = page.getByRole('region', {
      name: locale === 'en' ? 'Personal settings' : 'Persönliche Einstellungen',
    });
    await expect(settings).toBeInViewport({ ratio: 1 });
    await expect(
      settings.getByRole('link', {
        name: locale === 'en' ? 'Workspace access' : 'Arbeitsbereich-Zugang',
      }),
    ).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(preferences).toBeFocused();
    await expect(preferences).toHaveAccessibleName(
      locale === 'en'
        ? 'Personal settings · Signed in'
        : 'Persönliche Einstellungen · Angemeldet',
    );
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await scroller.evaluate((el) => (el.scrollTop = 0));

    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(preferences).toBeInViewport({ ratio: 1 });
      await expect(scope).toBeInViewport({ ratio: 1 });
      await expect(scope).toHaveValue('0');
      await expect(goal).toBeInViewport({ ratio: 1 });
      await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
      expect(
        await scroller.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await expect(footer).toBeInViewport({ ratio: 1 });
      expect(
        await footer.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeLessThanOrEqual(64);
      for (const control of [scope, preferences, goal, details]) {
        expect(
          await control.evaluate((el) => el.getBoundingClientRect().height),
        ).toBeGreaterThanOrEqual(44);
      }

      await details.press('Enter');
      await expect(details).toHaveAttribute('aria-expanded', 'true');
      await expect(
        footer.locator('#workspace-status-details'),
      ).toBeInViewport();
      const footerTop = await footer.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      const main = page.getByRole('main');
      // The integer scroll offset can leave a fraction of a CSS pixel.
      expect(
        await main.evaluate((el) => el.getBoundingClientRect().bottom),
      ).toBeLessThanOrEqual(footerTop + 1);
      await details.press('Escape');
      await scroller.evaluate((el) => (el.scrollTop = 0));
    }

    const input = await openWorkspaceSearch(page);
    await input.fill('NM-1000');
    await expect(input).toHaveValue('NM-1000');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await closeWorkspaceSearch(page);
    await expect(goal).toBeFocused();
  }
});
