import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { captureDesignReference } from './support/design-reference';
import {
  fillKeycloakLogin,
  novaMotion,
  forgetWorkspaceSignIn,
} from './support/preview-browser';
import {
  holdWorkspaceAccessOnLoad,
  openWorkspaceAccess,
  personalSettings,
  selectCompanyScope,
  openProductsPage,
  selectNovaMotion,
} from './support/workspace-preferences';
import {
  administrationArea,
  openAdministrationArea,
} from './support/administration';
import {
  closeWorkspaceSearch,
  openWorkspaceSearch,
  searchPage,
  workspaceGoal,
  workspaceSearchDialog,
  workspaceSearchTrigger,
} from './support/workspace-search';

const workspace = process.env.ERP4US_HTTPS_WORKSPACE_ORIGIN ?? '';
const issuer = process.env.ERP4US_HTTPS_ISSUER ?? '';
const config = {
  workspaceOrigin: workspace,
  issuer,
  clientId: 'erp4us-workspace',
};
const accountsPath = '/probe/synthetic-accounts.json';
const partnerSearchEnabled = process.env.ERP4US_HTTPS_PARTNER_SEARCH === '1';
const assistantEnabled = process.env.ERP4US_HTTPS_WORKSPACE_ASSISTANT === '1';
const goalPath = '/v1/workspace/goals';
const modelPath = '/v1/admin/workspace-models';
const modelPolicyPath = `${modelPath}/policy`;
const modelsPage = '/administration/ai-models';
const auditorScope = {
  'x-erp4us-tenant': 'a260610d-ebcf-4bb7-b871-9d221ace30a8',
  'x-erp4us-organization': '2886c61e-85d8-4688-813a-b59c6641f9f8',
};

test.skip(
  !/^https:\/\/workspace\.(north|south)\.test:8443$/.test(workspace) ||
    issuer !==
      workspace.replace('workspace.', 'login.') + '/realms/erp4us-preview',
  'Run scripts/rehearsal/https-runtime.sh in the disposable HTTPS profile',
);
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function login(
  page: Page,
  user: 'production' | 'auditor' | 'model-operator' | 'model-reader',
  target = `${workspace}/`,
  beforeEntry?: () => Promise<void>,
) {
  const accounts: Record<typeof user, string> = JSON.parse(
    readFileSync(accountsPath, 'utf8'),
  );
  const sessionCall = page.waitForRequest(`${workspace}/v1/session`);
  const authorizationRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname ===
      '/realms/erp4us-preview/protocol/openid-connect/auth',
  );
  await fillKeycloakLogin(page, issuer, user, accounts[user], beforeEntry);
  const params = new URL((await authorizationRequest).url()).searchParams;
  expect(params.get('redirect_uri')).toBe(`${workspace}/auth/callback`);
  expect(params.get('code_challenge_method')).toBe('S256');
  await expect(page).toHaveURL(target);
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  return (await (await sessionCall).allHeaders()).authorization;
}

test('real HTTPS: sign-in returns to a scoped attribute authoring link and still denies a foreign scope', async ({
  page,
}) => {
  const query = new URLSearchParams({
    tenant: novaMotion['x-erp4us-tenant'],
    organization: novaMotion['x-erp4us-organization'],
  });
  const target = `${workspace}/products/classifications/attributes/new?${query}`;
  const ownerRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/v1/classification/'))
      ownerRequests.push(request.method());
  });
  await page.goto(target);
  const main = page.getByRole('main');
  await expect(main).toContainText('Sign in through Workspace access');
  await openWorkspaceAccess(page, { hosted: true });
  await login(page, 'auditor', target);
  await expect(
    main.getByRole('heading', { name: 'Create a reusable attribute' }),
  ).toBeVisible();
  await expect(main).toContainText(
    'where you have permission to open this record',
  );
  await expect(main.getByLabel('Canonical name')).toHaveCount(0);
  expect(ownerRequests).toEqual([]);
});

test('real HTTPS: sign in, register and find an article, sign out, switch account and enforce scope', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  const configResponse = page.waitForResponse(`${workspace}/demo-oidc.json`);
  await page.goto(workspace);
  expect((await configResponse).headers()['cache-control']).toBe('no-store');
  const settings = personalSettings(page);
  await expect(settings).toHaveAccessibleName('Personal settings');
  await openWorkspaceAccess(page, { hosted: true });
  await expect(page.locator('#credential')).toHaveCount(0);
  await login(page, 'production', undefined, async () => {
    const sourceSha = process.env.ERP4US_HTTPS_UI_SHA;
    const setup =
      'Pinned Keycloak in the disposable HTTPS profile, before entering any account data';
    await expect(page.locator('#username')).toBeEmpty();
    await expect(page.locator('#password')).toBeEmpty();
    await page.setViewportSize({ width: 1440, height: 900 });
    await captureDesignReference(
      page,
      testInfo,
      'workspace-https-keycloak-desktop',
      setup,
      sourceSha,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await captureDesignReference(
      page,
      testInfo,
      'workspace-https-keycloak-mobile',
      setup,
      sourceSha,
    );
    await page.setViewportSize({ width: 1280, height: 720 });
  });
  await expect(settings).toHaveAccessibleName('Personal settings · Signed in');
  const selectedScope = page
    .getByLabel('Company and organization')
    .locator('option:checked');
  await expect(selectedScope).toHaveAttribute(
    'data-tenant',
    novaMotion['x-erp4us-tenant'],
  );
  await expect(selectedScope).toHaveAttribute(
    'data-organization',
    novaMotion['x-erp4us-organization'],
  );
  await page.getByRole('link', { name: 'Master data', exact: true }).click();
  await page.getByRole('link', { name: 'Register article' }).click();
  await page.getByLabel('Article no.', { exact: true }).fill('HTTPS-PROOF');
  await page
    .getByLabel('Name', { exact: true })
    .fill('Synthetic HTTPS Article');
  await page.getByRole('button', { name: 'Save article' }).click();
  await expect(page.locator('#article-status').getByRole('status')).toHaveText(
    'Article registered.',
  );

  const goal = workspaceGoal(page);
  let searchBookmark: string | undefined;
  if (!assistantEnabled) {
    await workspaceSearchTrigger(page).press('Enter');
    await openWorkspaceSearch(page);
    await goal.fill('Which parts mention DeskProof motor?');
    await expect(
      page.getByRole('option', { name: /^Ask the assistant/ }),
    ).toHaveCount(0);
    await closeWorkspaceSearch(page);
  }
  if (partnerSearchEnabled) {
    // Browsing reads the trait catalog when the owner offers it.
    const browseRead = page.waitForResponse((response) =>
      ['/v1/articles', '/v1/articles:catalog'].includes(
        new URL(response.url()).pathname,
      ),
    );
    await openProductsPage(page);
    expect((await browseRead).status()).toBe(200);
    await expect(
      page.getByRole('table', { name: 'Article catalog' }),
    ).toBeVisible();
    const searchRead = page.waitForResponse(
      (response) =>
        [
          '/v1/articles:catalog',
          '/v1/articles:search-page',
          '/v1/articles:search',
        ].includes(new URL(response.url()).pathname) &&
        response.request().method() === 'POST' &&
        response.status() === 200,
    );
    await openWorkspaceSearch(page);
    // Backspace in the empty field leaves the Products page scope.
    await goal.press('Backspace');
    await openWorkspaceSearch(page);
    await goal.fill('https');
    await goal.press('Enter');
    const searchScope = (await searchRead).request().headers();
    expect(searchScope['x-erp4us-tenant']).toBe(novaMotion['x-erp4us-tenant']);
    expect(searchScope['x-erp4us-organization']).toBe(
      novaMotion['x-erp4us-organization'],
    );
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { name: 'Extended Search' }),
    ).toBeVisible();
    const result = main
      .getByRole('table', { name: 'Articles', exact: true })
      .getByRole('link', { name: 'HTTPS-PROOF', exact: true });
    await expect(result).toBeVisible();
    await expect(main.getByRole('textbox')).toHaveCount(0);
    searchBookmark = page.url();
    expect(new URL(searchBookmark).searchParams.get('q')).toBe('https');
    await forgetWorkspaceSignIn(page);
    await page.reload();
    await expect(result).toHaveCount(0);
    await openWorkspaceAccess(page, { hosted: true });
    await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
    await expect(page).toHaveURL(searchBookmark);
    await expect(result).toBeVisible();
  }
  const ownerRead = page.waitForResponse(
    `${workspace}/v1/articles:find-by-sku?sku=HTTPS-PROOF`,
  );
  await openWorkspaceSearch(page);
  await goal.fill('Find article HTTPS-PROOF');
  await goal.press('Enter');
  expect((await ownerRead).status()).toBe(200);
  await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
  await page
    .getByRole('link', { name: 'HTTPS-PROOF — Synthetic HTTPS Article' })
    .click();
  const article = page.getByRole('heading', {
    name: 'Synthetic HTTPS Article',
  });
  await expect(article).toBeVisible();
  const detail = page.url();
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(article).toHaveCount(0);
  await expect(settings).toHaveAccessibleName('Personal settings');
  await openWorkspaceAccess(page, { hosted: true });
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(page).toHaveURL(detail);
  await expect(article).toBeVisible();
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const articleGuide = page.getByRole('complementary', {
    name: 'Article guide',
  });
  await expect(
    articleGuide.getByRole('heading', { name: 'Article guide' }),
  ).toBeFocused();
  await expect(
    articleGuide.getByText('Article no.', { exact: true }),
  ).toBeVisible();
  await expect(
    articleGuide.getByText('Your internal number for this article.', {
      exact: true,
    }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(article).toBeVisible();

  const [partnerPage] = await Promise.all([
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === workspace &&
        url.pathname === '/v1/partners' &&
        url.searchParams.get('role') === 'supplier' &&
        response.request().method() === 'GET'
      );
    }),
    openWorkspaceSearch(page)
      .then(() => goal.fill('Browse suppliers'))
      .then(() => goal.press('Enter')),
  ]);
  expect(partnerPage.status()).toBe(200);
  expect(partnerPage.request().headers()['x-erp4us-organization']).toBe(
    novaMotion['x-erp4us-organization'],
  );
  await expect(
    page.getByRole('heading', { name: 'Business partners', exact: true }),
  ).toBeVisible();
  const supplierFilter = page
    .getByRole('region', { name: 'Partner catalog' })
    .getByRole('button', {
      name: 'Remove filter: Role: Supplier',
      exact: true,
    });
  await expect(supplierFilter).toBeVisible();
  await help.press('Enter');
  const partnerGuide = page.getByRole('complementary', {
    name: 'Business partner guide',
  });
  await expect(
    partnerGuide.getByRole('heading', { name: 'Business partner guide' }),
  ).toBeFocused();
  await expect(partnerGuide).toContainText('a 30-day payment period');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(supplierFilter).toBeVisible();

  await settings.press('Enter');
  const logoutRequest = page.waitForRequest((request) =>
    request.url().startsWith(`${issuer}/protocol/openid-connect/logout?`),
  );
  await page
    .getByRole('banner')
    .getByRole('button', { name: 'Sign out', exact: true })
    .press('Enter');
  const logoutQuery = new URL((await logoutRequest).url()).searchParams;
  expect(logoutQuery.get('post_logout_redirect_uri')).toBe(
    `${workspace}/local-access`,
  );
  // With the ID token as hint Keycloak skips its confirmation page.
  expect(logoutQuery.get('id_token_hint')).toBeTruthy();
  // Signed out, the access page forwards straight to the provider's login
  // form (erp4us-ui 122dc4d).
  await expect(page).toHaveURL(
    new RegExp(`^${issuer}/protocol/openid-connect/auth\\?`),
  );
  await page.goto(detail);
  await expect(page.getByLabel('Company and organization')).toHaveCount(0);
  await expect(settings).toHaveAccessibleName('Personal settings');
  await openWorkspaceAccess(page, { hosted: true });
  const authorization = await login(page, 'auditor', detail);
  await expect(settings).toHaveAccessibleName('Personal settings · Signed in');
  await expect(page.getByRole('main')).toContainText(
    'This link does not identify a company and organization where you have permission to open this record.',
  );
  await expect(article).toHaveCount(0);
  await expect(selectedScope).toHaveAttribute(
    'data-tenant',
    auditorScope['x-erp4us-tenant'],
  );
  await expect(selectedScope).toHaveAttribute(
    'data-organization',
    auditorScope['x-erp4us-organization'],
  );
  await expect(
    page.getByRole('link', { name: 'Register article' }),
  ).toHaveCount(0);

  const statuses = await page.evaluate(
    async ({
      authorization,
      auditorScope,
      novaMotion,
      partnerSearchEnabled,
    }) => {
      const read = (scope: typeof novaMotion) =>
        fetch('/v1/articles:find-by-sku?sku=HTTPS-PROOF', {
          headers: { authorization, ...scope },
          redirect: 'error',
        });
      const foreign = await read(novaMotion);
      const wrongOrganization = await read({
        ...novaMotion,
        'x-erp4us-tenant': auditorScope['x-erp4us-tenant'],
      });
      const partnerListInWrongOrganization = await fetch(
        '/v1/partners?limit=1',
        {
          headers: {
            authorization,
            ...auditorScope,
            'x-erp4us-organization': novaMotion['x-erp4us-organization'],
          },
          redirect: 'error',
        },
      );
      const wrongTenant = await read({
        ...auditorScope,
        'x-erp4us-tenant': novaMotion['x-erp4us-tenant'],
      });
      const write = await fetch('/v1/articles:register', {
        method: 'POST',
        headers: {
          authorization,
          ...auditorScope,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ sku: 'DENIED', name: 'Denied registration' }),
        redirect: 'error',
      });
      const results = [
        foreign.status,
        wrongOrganization.status,
        partnerListInWrongOrganization.status,
        wrongTenant.status,
        write.status,
      ];
      if (partnerSearchEnabled) {
        for (const scope of [
          auditorScope,
          novaMotion,
          {
            ...auditorScope,
            'x-erp4us-organization': novaMotion['x-erp4us-organization'],
          },
        ]) {
          const denied = await fetch('/v1/partners:search', {
            method: 'POST',
            headers: {
              authorization,
              ...scope,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              query: 'HTTPS',
              role: 'customer',
              limit: 10,
            }),
            redirect: 'error',
          });
          results.push(denied.status);
        }
      }
      return results;
    },
    { authorization, auditorScope, novaMotion, partnerSearchEnabled },
  );
  expect(statuses).toEqual(
    partnerSearchEnabled
      ? [403, 403, 403, 403, 403, 403, 403, 403]
      : [403, 403, 403, 403, 403],
  );
  if (searchBookmark) {
    const searchRequests: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (
        pathname.startsWith('/v1/articles:search') ||
        pathname === '/v1/partners'
      )
        searchRequests.push(pathname);
    });
    await forgetWorkspaceSignIn(page);
    await page.goto(searchBookmark);
    await openWorkspaceAccess(page, { hosted: true });
    await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
    await expect(page).toHaveURL(searchBookmark);
    await expect(page.getByRole('main')).toContainText(
      'This link does not identify a company and organization where you have permission to open this record.',
    );
    await expect(
      page.getByRole('link', { name: 'HTTPS-PROOF', exact: true }),
    ).toHaveCount(0);
    expect(searchRequests).toEqual([]);
  }
});

test('real HTTPS: sign-in returns to a purchase draft link and denies the foreign scope', async ({
  page,
}) => {
  const query = new URLSearchParams({
    tenant: novaMotion['x-erp4us-tenant'],
    organization: novaMotion['x-erp4us-organization'],
  });
  const target = `${workspace}/purchase-drafts/a0405c65-051a-41f0-8049-d63d3d9addbf?${query}`;
  const procurementCalls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/v1/procurement/'))
      procurementCalls.push(request.method());
  });
  await page.goto(target);
  const main = page.getByRole('main');
  await expect(main).toContainText('Sign in to open this purchase draft.');
  await openWorkspaceAccess(page, { hosted: true });
  await login(page, 'auditor', target);
  await expect(main).toContainText(
    'where you have permission to open this record',
  );
  expect(procurementCalls).toEqual([]);
});

// The partner catalog reads its filtered page with the found text.
function partnerLookup(page: Page, role: string) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/v1/partners' &&
      url.searchParams.get('role') === role &&
      url.searchParams.has('query')
    );
  });
}

test('real HTTPS: find a customer beyond the first page and open the scoped profile', async ({
  page,
}) => {
  test.skip(!partnerSearchEnabled, 'Requires the pinned partner search owner');
  test.setTimeout(60_000);
  await page.goto(workspace);
  await openWorkspaceAccess(page, { hosted: true });
  const authorization = await login(page, 'production');
  const seeded = await page.evaluate(
    async ({ authorization, novaMotion }) => {
      for (let index = 1; index <= 26; index++) {
        const suffix = String(index).padStart(3, '0');
        const response = await fetch('/v1/partners:register', {
          method: 'POST',
          headers: {
            authorization,
            ...novaMotion,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            code: `HTTPS-C-${suffix}`,
            name: `Synthetic HTTPS Partner ${suffix}`,
            roles: index === 26 ? ['customer', 'supplier'] : ['customer'],
          }),
          redirect: 'error',
        });
        if (response.status !== 201) return { index, status: response.status };
      }
      return { index: 26, status: 201 };
    },
    { authorization, novaMotion },
  );
  expect(seeded).toEqual({ index: 26, status: 201 });

  const goal = await openWorkspaceSearch(page);
  await goal.fill('Browse customers');
  await goal.press('Enter');
  await expect(page.getByRole('link', { name: 'HTTPS-C-025' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'HTTPS-C-026' })).toHaveCount(0);
  // The partner catalog searches through the central search.
  const status = page.getByRole('main').getByRole('status');
  await searchPage(page, 'HTTPS-C');
  await expect(status).toHaveText('Matching partners are shown below.');

  const response = partnerLookup(page, 'customer');
  await openWorkspaceSearch(page);
  await goal.fill('Find customer https-c-026');
  await goal.press('Enter');
  const lookup = await response;
  expect(lookup.status()).toBe(200);
  expect(new URL(lookup.url()).searchParams.get('query')?.toLowerCase()).toBe(
    'https-c-026',
  );
  const catalog = `${workspace}/partners?tenant=${novaMotion['x-erp4us-tenant']}&organization=${novaMotion['x-erp4us-organization']}&role=customer`;
  // The catalog keeps the found text in its link.
  const catalogWithQuery = new RegExp(
    `^${catalog.replace(/[.?]/g, '\\$&')}(&q=[^&]*)?$`,
  );
  await expect(page).toHaveURL(catalogWithQuery);
  await expect(status).toHaveText('Matching partners are shown below.');
  const link = page.getByRole('link', { name: 'HTTPS-C-026' });
  await link.press('Enter');
  await expect(page).toHaveURL(
    /\/partners\/[0-9a-f-]+\?tenant=[^&]+&organization=[^&]+&role=customer$/,
  );
  await expect(
    page.getByRole('heading', { name: 'Synthetic HTTPS Partner 026' }),
  ).toBeVisible();
  const detail = page.url();
  await page.goBack();
  await expect(page).toHaveURL(catalogWithQuery);
  await expect(page.getByRole('link', { name: 'HTTPS-C-025' })).toBeVisible();
  await expect(link).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(detail);
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await openWorkspaceAccess(page, { hosted: true });
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(page).toHaveURL(detail);
  await expect(
    page.getByRole('heading', { name: 'Synthetic HTTPS Partner 026' }),
  ).toBeVisible();

  await openWorkspaceSearch(page);
  await goal.fill('Find supplier HTTPS-C-025');
  const [supplierLookup] = await Promise.all([
    partnerLookup(page, 'supplier'),
    goal.press('Enter'),
  ]);
  expect(supplierLookup.status()).toBe(200);
  expect(
    new URL(supplierLookup.url()).searchParams.get('query')?.toLowerCase(),
  ).toBe('https-c-025');
  await expect(status).toHaveText(
    'No matching partners for this filter in the selected organization.',
  );
  await searchPage(page, 'HTTPS-C-026');
  await expect(link).toBeVisible();
});

test('real HTTPS: browse classification catalogs and deny a foreign organization', async ({
  page,
}) => {
  test.skip(
    !partnerSearchEnabled,
    'Requires the pinned south Master Data owner',
  );
  await page.goto(workspace);
  await openWorkspaceAccess(page, { hosted: true });
  const authorization = await login(page, 'production');

  const goal = await openWorkspaceSearch(page);
  await goal.fill('Browse article classes');
  const main = page.getByRole('main');
  // Without a search term the page lists the canonical names.
  const [classes] = await Promise.all([
    page.waitForResponse(`${workspace}/v1/classification/classes?limit=25`),
    goal.press('Enter'),
  ]);
  expect(classes.status()).toBe(200);
  expect(await classes.json()).toEqual({ items: [] });
  const empty = main.getByText('No entries match this page and filter.');
  await expect(empty).toBeVisible();

  const [attributes] = await Promise.all([
    page.waitForResponse(`${workspace}/v1/classification/attributes?limit=25`),
    main.getByRole('link', { name: 'Reusable attribute definitions' }).click(),
  ]);
  await expect(
    main.getByRole('heading', { name: 'Reusable attribute definitions' }),
  ).toBeVisible();
  expect(attributes.status()).toBe(200);
  expect(await attributes.json()).toEqual({ items: [] });
  await expect(empty).toBeVisible();

  const denied = await page.evaluate(
    async ({ authorization, novaMotion }) => {
      const response = await fetch('/v1/classification/classes?limit=25', {
        headers: {
          authorization,
          ...novaMotion,
          'x-erp4us-organization': '2886c61e-85d8-4688-813a-b59c6641f9f8',
        },
        redirect: 'error',
      });
      return response.status;
    },
    { authorization, novaMotion },
  );
  expect(denied).toBe(403);
});

// Phone cards add column labels to the accessible row name.
function reasoningCells(page: Page) {
  return page
    .getByRole('table', { name: 'Saved and active assistant routes' })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: 'Reasoning' }) })
    .getByRole('cell');
}

test('real HTTPS: opted-in assistant and AI & Models use scoped, mock-only Registry', async ({
  page,
  browser,
}, testInfo) => {
  test.skip(
    !assistantEnabled,
    'Requires the isolated HTTPS Registry and loopback mock',
  );
  test.setTimeout(90_000);
  const sourceSha = process.env.ERP4US_HTTPS_UI_SHA ?? '';
  expect(sourceSha).toMatch(/^[a-f0-9]{40}$/);
  const setup =
    'Real HTTPS, Keycloak OIDC, Master Data and Registry #586 at 2f374404ce21b405cd0099e9145c2f76b3d0694e; synthetic data and a credential-free loopback model.';
  await page.setViewportSize({ width: 1440, height: 900 });
  const metadata = page.waitForResponse(`${workspace}/demo-oidc.json`);
  await page.goto(workspace);
  expect(await (await metadata).json()).toEqual({
    ...config,
    workspaceAssistant: true,
  });
  await openWorkspaceAccess(page, { hosted: true });
  const operatorBearer = await login(page, 'model-operator');
  const company = page.getByLabel('Company and organization');
  await selectNovaMotion(company);
  await page.getByRole('link', { name: 'Master data', exact: true }).click();
  await page.getByRole('link', { name: 'Register article' }).click();
  await page
    .getByLabel('Article no.', { exact: true })
    .fill('HTTPS-MODEL-MOTOR');
  await page.getByLabel('Name', { exact: true }).fill('DeskProof motor');
  await page.getByRole('button', { name: 'Save article' }).click();
  await expect(page.locator('#article-status').getByRole('status')).toHaveText(
    'Article registered.',
  );

  const goal = workspaceGoal(page);
  const methods: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === goalPath)
      methods.push(request.method());
  });
  await openWorkspaceSearch(page);
  await goal.fill('Find article HTTPS-MODEL-MOTOR');
  await goal.press('Enter');
  await expect(
    page.getByRole('link', { name: 'HTTPS-MODEL-MOTOR — DeskProof motor' }),
  ).toBeVisible();
  expect(methods).toEqual([]);
  const main = page.getByRole('main');
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  const initialPolicy = page.waitForResponse(workspace + modelPolicyPath);
  await openAdministrationArea(page, 'AI & models');
  const initialReply = await initialPolicy;
  expect(initialReply.status()).toBe(200);
  expect(initialReply.headers()['cache-control']).toBe('no-store');
  const initial = await initialReply.json();
  expect(initial).toMatchObject({ saved: null, active: {}, state: 'disabled' });
  const enabled = main.getByRole('checkbox', {
    name: 'Enable assistant routing',
  });
  const standard = main.getByRole('combobox', { name: 'Workspace assistant' });
  const deep = main.getByRole('combobox', { name: 'Reasoning' });
  const save = main.getByRole('button', { name: 'Save routing' });
  const edit = main.getByRole('button', { name: 'Change routing' });
  const refresh = main.getByRole('button', { name: 'Refresh', exact: true });
  await edit.press('Enter');
  await enabled.check();
  await standard.selectOption('mock');
  await deep.selectOption('mock-deep');

  // Another edit commits against the same revision while the browser draft is open.
  const winner = await page.evaluate(
    async ({ path, authorization, scope, revision }) => {
      const response = await fetch(path, {
        method: 'PUT',
        headers: {
          authorization,
          ...scope,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          expected_revision: revision,
          enabled: false,
          routes: { reasoning: 'mock-deep' },
        }),
      });
      return { status: response.status, policy: await response.json() };
    },
    {
      path: modelPolicyPath,
      authorization: operatorBearer,
      scope: novaMotion,
      revision: initial.revision,
    },
  );
  expect(winner.status).toBe(200);
  expect(winner.policy.saved).toEqual({
    enabled: false,
    routes: { reasoning: 'mock-deep' },
  });
  const policyWrites: string[] = [];
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname === modelPolicyPath &&
      request.method() === 'PUT'
    )
      policyWrites.push(request.postDataJSON().expected_revision);
  });
  const stale = page.waitForResponse(
    (response) =>
      response.url() === workspace + modelPolicyPath &&
      response.request().method() === 'PUT',
  );
  await save.press('Enter');
  expect((await stale).status()).toBe(409);
  await expect(
    main.getByText(/Someone changed the settings meanwhile/),
  ).toBeVisible();
  await expect(save).toHaveCount(0);
  // The conflict starts a status read. Enter is ignored until Refresh is enabled.
  await expect(refresh).toBeEnabled();
  const [reread] = await Promise.all([
    page.waitForResponse(workspace + modelPolicyPath),
    refresh.press('Enter'),
  ]);
  expect(reread.status()).toBe(200);
  expect(await reread.json()).toMatchObject({
    revision: winner.policy.revision,
    saved: winner.policy.saved,
  });
  await expect(edit).toBeVisible();
  await edit.press('Enter');
  await expect(enabled).not.toBeChecked();
  await expect(deep).toHaveValue('mock-deep');
  await expect(standard).toHaveValue('');
  expect(policyWrites).toEqual([initial.revision]);

  await enabled.check();
  await standard.selectOption('mock');
  await save.press('Enter');
  await expect(main.getByText('Assistant routing saved.')).toBeVisible();
  const reasoningProfiles = reasoningCells(page);
  await expect(reasoningProfiles).toHaveText(['mock-deep', 'mock-deep']);
  expect(policyWrites).toEqual([initial.revision, winner.policy.revision]);
  await captureDesignReference(
    page,
    testInfo,
    'workspace-https-routing',
    setup,
    sourceSha,
  );

  await openWorkspaceSearch(page);
  const panel = workspaceSearchDialog(page).getByRole('region', {
    name: 'Workspace conversation',
  });
  // A question (ending in "?") goes to the assistant on Enter.
  await openWorkspaceSearch(page);
  await goal.fill('Which parts mention DeskProof motor?');
  const probeReply = page.waitForResponse(
    (response) =>
      response.url() === workspace + goalPath &&
      response.request().method() === 'HEAD',
  );
  const modelReply = page.waitForResponse(
    (response) =>
      response.url() === workspace + goalPath &&
      response.request().method() === 'POST',
  );
  await goal.press('Enter');
  const probe = await probeReply;
  expect(probe.status()).toBe(204);
  expect(probe.headers()['x-erp4us-workspace-assistant-contract']).toBe(
    'assistant-v1',
  );
  const probeHeaders = await probe.request().allHeaders();
  for (const header of [
    'authorization',
    'cookie',
    'referer',
    ...Object.keys(novaMotion),
  ])
    expect(probeHeaders[header], header).toBeUndefined();
  expect(probe.request().postData()).toBeNull();
  const model = await modelReply;
  expect(model.status()).toBe(200);
  expect(await model.json()).toMatchObject({
    kind: 'assistant_answer',
    grounding: 'verified',
  });
  for (const [header, value] of Object.entries(novaMotion))
    expect(model.request().headers()[header], header).toBe(value);
  await expect(
    panel.getByText('HTTPS-MODEL-MOTOR is DeskProof motor.'),
  ).toBeVisible();
  const evidence = panel.getByRole('link', {
    name: 'HTTPS-MODEL-MOTOR — DeskProof motor',
  });
  const record = new URL(
    (await evidence.getAttribute('href')) ?? '',
    workspace,
  );
  expect(record.pathname).toMatch(/^\/products\/[a-f0-9-]{36}$/);
  expect(Object.fromEntries(record.searchParams)).toEqual({
    tenant: novaMotion['x-erp4us-tenant'],
    organization: novaMotion['x-erp4us-organization'],
  });
  await captureDesignReference(
    page,
    testInfo,
    'workspace-https-assistant',
    setup,
    sourceSha,
  );
  await evidence.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'DeskProof motor' }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  const modelStatus = page.waitForResponse(workspace + modelPath);
  await openAdministrationArea(page, 'AI & models');
  await expect(page).toHaveURL(workspace + modelsPage);
  const statusReply = await modelStatus;
  expect(statusReply.status()).toBe(200);
  const before = await statusReply.json();
  const assistant = main.getByRole('article', { name: 'Workspace assistant' });
  await expect(assistant).toContainText('https-workspace-mock');
  await expect(main.getByText('EUR 0.00', { exact: true })).toHaveCount(2);
  const connection = page.waitForResponse(
    `${workspace}${modelPath}/assistant/connection-test`,
  );
  await assistant
    .getByRole('button', { name: 'Test the connection' })
    .press('Enter');
  const connectionReply = await connection;
  expect(connectionReply.status()).toBe(200);
  expect(connectionReply.request().postData()).toBeNull();
  for (const [header, value] of Object.entries(novaMotion))
    expect(connectionReply.request().headers()[header], header).toBe(value);
  await expect(assistant.getByRole('status')).toHaveText(
    'The connection works.',
  );
  await captureDesignReference(
    page,
    testInfo,
    'workspace-https-ai-models',
    setup,
    sourceSha,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await assistant.getByRole('button', { name: 'Test the connection' }).focus();
  await captureDesignReference(
    page,
    testInfo,
    'workspace-https-ai-models-mobile',
    setup,
    sourceSha,
  );

  await expect(refresh).toBeEnabled();
  const [refreshedStatus] = await Promise.all([
    page.waitForResponse(workspace + modelPath),
    refresh.press('Enter'),
  ]);
  expect(refreshedStatus.status()).toBe(200);
  expect(await refreshedStatus.json()).toEqual(before);
  await expect(reasoningProfiles).toHaveText(['mock-deep', 'mock-deep']);
  await edit.press('Enter');
  await enabled.uncheck();
  await save.press('Enter');
  await expect(reasoningProfiles).toHaveText(['mock-deep', 'No route']);
  await expect(
    assistant.getByRole('button', { name: 'Test the connection' }),
  ).toHaveCount(0);
  await openWorkspaceSearch(page);
  await goal.fill('Find article HTTPS-MODEL-MOTOR');
  await goal.press('Enter');
  await expect(
    page.getByRole('link', { name: 'HTTPS-MODEL-MOTOR — DeskProof motor' }),
  ).toBeVisible();
  await closeWorkspaceSearch(page);
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  await page
    .getByRole('dialog', { name: 'Menu' })
    .getByRole('link', { name: 'Administration', exact: true })
    .click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await openAdministrationArea(page, 'AI & models');
  await expect(page).toHaveURL(workspace + modelsPage);
  await expect(reasoningProfiles).toHaveText(['mock-deep', 'No route']);

  const foreignStatus = page.waitForResponse(`${workspace}${modelPath}`);
  const foreignPolicy = page.waitForResponse(`${workspace}${modelPolicyPath}`);
  await selectCompanyScope(
    company,
    auditorScope['x-erp4us-tenant'],
    auditorScope['x-erp4us-organization'],
  );
  expect((await foreignStatus).status()).toBe(403);
  expect((await foreignPolicy).status()).toBe(403);
  await expect(main.getByText('Access denied to model status.')).toBeVisible();
  await expect(assistant).toHaveCount(0);
  await openWorkspaceSearch(page);
  await expect(evidence).toHaveCount(0);
  await expect(goal).toHaveValue('');
  await openWorkspaceSearch(page);
  await goal.fill('Which parts mention DeskProof motor?');
  await goal.press('Enter');
  await expect(panel.getByRole('status')).toHaveText(
    'Model assistance is disabled in this scope.',
  );

  const businessUser = await browser.newContext();
  try {
    const reader = await businessUser.newPage();
    await reader.goto(workspace + modelsPage);
    await openWorkspaceAccess(reader, { hosted: true });
    const readerBearer = await login(
      reader,
      'production',
      workspace + modelsPage,
    );
    await expect(
      reader.getByRole('main').getByText('Access denied to model status.'),
    ).toBeVisible();
    // The production fixture can read the company letterhead, not models.
    await expect(administrationArea(reader, 'Letterhead')).toBeVisible();
    await expect(administrationArea(reader, 'AI & models')).toHaveCount(0);
    await expect(
      reader.getByRole('button', { name: 'Test the connection' }),
    ).toHaveCount(0);
    await expect(
      reader.getByRole('button', { name: 'Change routing' }),
    ).toHaveCount(0);
    const statuses = await reader.evaluate(
      async ({ path, authorization, scope }) => {
        const headers = { authorization, ...scope };
        return Promise.all([
          fetch(path, { headers }).then((response) => response.status),
          fetch(`${path}/assistant/connection-test`, {
            method: 'POST',
            headers,
          }).then((response) => response.status),
        ]);
      },
      { path: modelPath, authorization: readerBearer, scope: novaMotion },
    );
    expect(statuses).toEqual([403, 403]);
  } finally {
    await businessUser.close();
  }
  const readOnly = await browser.newContext();
  try {
    const reader = await readOnly.newPage();
    await reader.goto(workspace + modelsPage);
    await openWorkspaceAccess(reader, { hosted: true });
    const authorization = await login(
      reader,
      'model-reader',
      workspace + modelsPage,
    );
    await expect(
      reader.getByText(/Read only: you can inspect routing/),
    ).toBeVisible();
    await expect(
      reader.getByRole('button', { name: 'Save routing' }),
    ).toHaveCount(0);
    await expect(reasoningCells(reader)).toHaveText(['mock-deep', 'No route']);
    const denied = await reader.evaluate(
      async ({ path, authorization, scope }) => {
        const headers = { authorization, ...scope };
        const current = await fetch(path, { headers });
        if (!current.ok) return current.status;
        const { revision } = await current.json();
        const response = await fetch(path, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expected_revision: revision,
            enabled: true,
            routes: { assistant: 'mock' },
          }),
        });
        return response.status;
      },
      { path: modelPolicyPath, authorization, scope: novaMotion },
    );
    expect(denied).toBe(403);
  } finally {
    await readOnly.close();
  }
  expect(methods).toEqual(['HEAD', 'POST', 'HEAD', 'POST']);
});

test('real HTTPS: invalid, missing and redirected runtime config cannot enable sign-in', async ({
  page,
}) => {
  const invalid = [
    { ...config, workspaceOrigin: workspace.replace('workspace.', 'other.') },
    { ...config, workspaceOrigin: workspace + '/' },
    { ...config, issuer: issuer.replace('https:', 'http:') },
    { ...config, issuer: issuer.replace('://', '://user@') },
    { ...config, issuer: issuer + '?redirect=other' },
    { ...config, issuer: issuer + '#fragment' },
    { ...config, issuer: issuer + '/' },
    { ...config, issuer: issuer.replace('/realms/', '/redirect/../realms/') },
    { ...config, issuer: 'https://127.0.0.1:9443/realms/erp4us-preview' },
    { ...config, clientId: 'another-client' },
    { ...config, redirectUri: '*' },
    { ...config, executionPreview: true },
    {
      ...config,
      workspaceAssistant: true,
      workspaceOrigin: workspace.replace('workspace.', 'other.'),
    },
    { ...config, workspaceAssistant: 'true' },
    { ...config, workspaceAssistant: 1 },
    { ...config, workspaceAssistant: null },
    { ...config, workspaceAssistant: true, workspaceIntentFixture: false },
    { ...config, workspaceAssistant: true, workspaceIntentGateway: true },
    {
      ...config,
      workspaceAssistant: true,
      providerUrl: 'https://model.invalid',
    },
    { issuer: config.issuer, clientId: config.clientId },
  ];
  for (const json of invalid) {
    await page.route('**/demo-oidc.json', (route) => route.fulfill({ json }));
    await holdWorkspaceAccessOnLoad(page);
    await page.goto(`${workspace}/local-access`);
    await expect(page.getByText('Sign-in is unavailable.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Sign in with Keycloak' }),
    ).toHaveCount(0);
    await expect(page.locator('#credential')).toHaveCount(0);
    await page.unroute('**/demo-oidc.json');
  }
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ json: { ...config, workspaceAssistant: false } }),
  );
  await holdWorkspaceAccessOnLoad(page);
  await page.goto(`${workspace}/local-access`);
  await expect(
    page.getByRole('button', { name: 'Sign in with Keycloak' }),
  ).toBeVisible();
  await page.unroute('**/demo-oidc.json');
  await page.route('**/public-alternative.json', (route) =>
    route.fulfill({ json: config }),
  );
  for (const status of [404, 302]) {
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({
        status,
        headers: { Location: `${workspace}/public-alternative.json` },
      }),
    );
    await holdWorkspaceAccessOnLoad(page);
    await page.goto(`${workspace}/local-access`);
    await expect(page.getByText('Sign-in is unavailable.')).toBeVisible();
    await page.unroute('**/demo-oidc.json');
  }
});

test('real HTTPS: a missing, wrong or changed callback issuer stops before code exchange', async ({
  page,
}) => {
  const tokenRequests: string[] = [];
  await page.route('**/protocol/openid-connect/token', (route) => {
    tokenRequests.push(new URL(route.request().url()).origin);
    return route.abort();
  });
  // Capture a genuine UI-initiated PKCE transaction without submitting a login.
  await page.route('**/protocol/openid-connect/auth?**', (route) =>
    route.fulfill({ contentType: 'text/plain', body: 'Authorization fixture' }),
  );
  const changedIssuer = issuer.replace('/erp4us-preview', '/another-realm');
  for (const callbackIssuer of [null, changedIssuer, issuer]) {
    await holdWorkspaceAccessOnLoad(page);
    await page.goto(`${workspace}/local-access`);
    const [request] = await Promise.all([
      page.waitForRequest('**/protocol/openid-connect/auth?**'),
      page.getByRole('button', { name: 'Sign in with Keycloak' }).click(),
    ]);
    await expect(page.getByText('Authorization fixture')).toBeVisible();
    const state = new URL(request.url()).searchParams.get('state') ?? '';
    expect(state).toMatch(/^[\w-]{43}$/);
    const callback = new URL(`${workspace}/auth/callback`);
    callback.searchParams.set('state', state);
    callback.searchParams.set('code', 'unused-test-code');
    if (callbackIssuer) callback.searchParams.set('iss', callbackIssuer);
    if (callbackIssuer === issuer) {
      await page.route('**/demo-oidc.json', (route) =>
        route.fulfill({ json: { ...config, issuer: changedIssuer } }),
      );
      callback.searchParams.set('iss', changedIssuer);
    }
    await page.goto(callback.href);
    await expect(page.getByText('Sign-in failed.')).toBeVisible();
    await expect(page).toHaveURL(`${workspace}/auth/callback`);
  }
  expect(tokenRequests).toEqual([]);
});
