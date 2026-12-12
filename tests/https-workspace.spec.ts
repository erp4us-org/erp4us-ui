import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fillKeycloakLogin, novaMotion } from './support/preview-browser';
import {
  openWorkspaceAccess,
  personalSettings,
} from './support/workspace-preferences';

const workspace = process.env.ERP4US_HTTPS_WORKSPACE_ORIGIN ?? '';
const issuer = process.env.ERP4US_HTTPS_ISSUER ?? '';
const config = {
  workspaceOrigin: workspace,
  issuer,
  clientId: 'erp4us-workspace',
};
const accountsPath = '/probe/synthetic-accounts.json';
const partnerSearchEnabled = process.env.ERP4US_HTTPS_PARTNER_SEARCH === '1';

test.skip(
  !/^https:\/\/workspace\.(north|south)\.test:8443$/.test(workspace) ||
    issuer !==
      workspace.replace('workspace.', 'login.') + '/realms/erp4us-preview',
  'Run scripts/rehearsal/https-runtime.sh in the disposable HTTPS profile',
);
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function login(
  page: Page,
  user: 'production' | 'auditor',
  target = `${workspace}/`,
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
  await fillKeycloakLogin(page, issuer, user, accounts[user]);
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

test('real HTTPS: sign in, register and find an Article, sign out, switch account and enforce scope', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const configResponse = page.waitForResponse(`${workspace}/demo-oidc.json`);
  await page.goto(workspace);
  expect((await configResponse).headers()['cache-control']).toBe('no-store');
  const settings = personalSettings(page);
  await expect(settings).toHaveAccessibleName('Personal settings');
  await openWorkspaceAccess(page, { hosted: true });
  await expect(page.locator('#credential')).toHaveCount(0);
  await login(page, 'production');
  await expect(settings).toHaveAccessibleName('Personal settings · Signed in');
  await expect(page.getByLabel('Company and organization')).toContainText(
    'NovaMotion',
  );
  await page.getByRole('link', { name: 'Master data', exact: true }).click();
  await page.getByRole('link', { name: 'Register product' }).click();
  await page.getByLabel('SKU', { exact: true }).fill('HTTPS-PROOF');
  await page
    .getByLabel('Name', { exact: true })
    .fill('Synthetic HTTPS Article');
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.locator('#article-status').getByRole('status')).toHaveText(
    'Article registered.',
  );

  const goal = page.getByLabel('What do you want to do?');
  if (partnerSearchEnabled) {
    const browseRead = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/v1/articles',
    );
    await page
      .getByRole('main')
      .getByRole('link', { name: 'Products', exact: true })
      .click();
    expect((await browseRead).status()).toBe(200);
    await expect(
      page.getByRole('table', { name: 'Article catalog' }),
    ).toBeVisible();
    const searchRead = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/v1/articles:search' &&
        response.request().method() === 'POST',
    );
    await goal.fill('Synthetic HTTPS Article');
    await goal.press('Enter');
    expect((await searchRead).status()).toBe(200);
    await expect(
      page
        .getByRole('table', { name: 'Article catalog' })
        .getByRole('link', { name: 'HTTPS-PROOF', exact: true }),
    ).toBeVisible();
  }
  const ownerRead = page.waitForResponse(
    `${workspace}/v1/articles:find-by-sku?sku=HTTPS-PROOF`,
  );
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
    name: 'Product guide',
  });
  await expect(
    articleGuide.getByRole('heading', { name: 'Product guide' }),
  ).toBeFocused();
  await expect(articleGuide).toContainText(
    /Stock Keeping Unit.*internal article number/,
  );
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
    goal.fill('Browse suppliers').then(() => goal.press('Enter')),
  ]);
  expect(partnerPage.status()).toBe(200);
  expect(partnerPage.request().headers()['x-erp4us-organization']).toBe(
    novaMotion['x-erp4us-organization'],
  );
  await expect(
    page.getByRole('heading', { name: 'Business partners', exact: true }),
  ).toBeVisible();
  const role = page.getByLabel('Role', { exact: true });
  await expect(role).toHaveValue('supplier');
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
  await expect(role).toHaveValue('supplier');

  await settings.press('Enter');
  const logoutRequest = page.waitForRequest((request) =>
    request.url().startsWith(`${issuer}/protocol/openid-connect/logout?`),
  );
  await page
    .getByRole('banner')
    .getByRole('button', { name: 'Sign out', exact: true })
    .press('Enter');
  expect(
    new URL((await logoutRequest).url()).searchParams.get(
      'post_logout_redirect_uri',
    ),
  ).toBe(`${workspace}/local-access`);
  await page.locator('#kc-logout').click();
  await expect(page).toHaveURL(`${workspace}/local-access`);
  await expect(page.getByLabel('Company and organization')).toHaveCount(0);
  await expect(settings).toHaveAccessibleName('Personal settings');
  await page.goto(detail);
  await openWorkspaceAccess(page, { hosted: true });
  const authorization = await login(page, 'auditor', detail);
  await expect(settings).toHaveAccessibleName('Personal settings · Signed in');
  await expect(page.getByRole('main')).toContainText(
    'This link does not identify a company and organization where you have permission to open this record.',
  );
  await expect(article).toHaveCount(0);
  await expect(page.getByLabel('Company and organization')).not.toContainText(
    'NovaMotion',
  );
  await expect(
    page.getByRole('link', { name: 'Register product' }),
  ).toHaveCount(0);

  const statuses = await page.evaluate(
    async ({ authorization, novaMotion, partnerSearchEnabled }) => {
      const auditorScope = {
        'x-erp4us-tenant': 'a260610d-ebcf-4bb7-b871-9d221ace30a8',
        'x-erp4us-organization': '2886c61e-85d8-4688-813a-b59c6641f9f8',
      };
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
    { authorization, novaMotion, partnerSearchEnabled },
  );
  expect(statuses).toEqual(
    partnerSearchEnabled
      ? [403, 403, 403, 403, 403, 403, 403, 403]
      : [403, 403, 403, 403, 403],
  );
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

  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Browse customers');
  await goal.press('Enter');
  await expect(page.getByRole('link', { name: 'HTTPS-C-025' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'HTTPS-C-026' })).toHaveCount(0);
  const field = page.getByRole('searchbox', { name: 'Partner code or name' });
  const status = page.getByRole('main').getByRole('status');
  await field.fill('HTTPS-C');
  await field.press('Enter');
  await expect(status).toHaveText(/Results are incomplete/);

  const response = page.waitForResponse(`${workspace}/v1/partners:search`);
  await goal.fill('Find customer https-c-026');
  await goal.press('Enter');
  const lookup = await response;
  expect(lookup.status()).toBe(200);
  expect(lookup.request().postDataJSON()).toEqual({
    query: 'https-c-026',
    role: 'customer',
    limit: 10,
  });
  const catalog = `${workspace}/partners?tenant=${novaMotion['x-erp4us-tenant']}&organization=${novaMotion['x-erp4us-organization']}&role=customer`;
  await expect(page).toHaveURL(catalog);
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
  await expect(page).toHaveURL(catalog);
  await expect(field).toHaveValue('');
  await expect(page.getByRole('link', { name: 'HTTPS-C-025' })).toBeVisible();
  await expect(link).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(detail);
  await page.reload();
  await openWorkspaceAccess(page, { hosted: true });
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(page).toHaveURL(detail);
  await expect(
    page.getByRole('heading', { name: 'Synthetic HTTPS Partner 026' }),
  ).toBeVisible();

  await goal.fill('Find supplier HTTPS-C-025');
  const [supplierLookup] = await Promise.all([
    page.waitForResponse(`${workspace}/v1/partners:search`),
    goal.press('Enter'),
  ]);
  expect(supplierLookup.status()).toBe(200);
  expect(supplierLookup.request().postDataJSON()).toEqual({
    query: 'HTTPS-C-025',
    role: 'supplier',
    limit: 10,
  });
  await expect(status).toHaveText(
    'No matching partners for this filter in the selected organization.',
  );
  await field.fill('HTTPS-C-026');
  await field.press('Enter');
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

  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Browse Article classes');
  await goal.press('Enter');
  const main = page.getByRole('main');
  const browse = main.getByRole('button', { name: 'Browse canonical names' });
  const [classes] = await Promise.all([
    page.waitForResponse(`${workspace}/v1/classification/classes?limit=25`),
    browse.press('Enter'),
  ]);
  expect(classes.status()).toBe(200);
  expect(await classes.json()).toEqual({ items: [] });
  const empty = main.getByText('No entries match this page and filter.');
  await expect(empty).toBeVisible();

  await main
    .getByRole('link', { name: 'Reusable attribute definitions' })
    .click();
  await expect(
    main.getByRole('heading', { name: 'Reusable attribute definitions' }),
  ).toBeVisible();
  const [attributes] = await Promise.all([
    page.waitForResponse(`${workspace}/v1/classification/attributes?limit=25`),
    browse.press('Enter'),
  ]);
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
    { issuer: config.issuer, clientId: config.clientId },
  ];
  for (const json of invalid) {
    await page.route('**/demo-oidc.json', (route) => route.fulfill({ json }));
    await page.goto(`${workspace}/local-access`);
    await expect(page.getByText('Sign-in is unavailable.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Sign in with Keycloak' }),
    ).toHaveCount(0);
    await expect(page.locator('#credential')).toHaveCount(0);
    await page.unroute('**/demo-oidc.json');
  }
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
