import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fillKeycloakLogin, novaMotion } from './support/preview-browser';

const workspace = process.env.ERP4US_HTTPS_WORKSPACE_ORIGIN ?? '';
const issuer = process.env.ERP4US_HTTPS_ISSUER ?? '';
const config = {
  workspaceOrigin: workspace,
  issuer,
  clientId: 'erp4us-workspace',
};
const accountsPath = '/probe/synthetic-accounts.json';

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

test('real HTTPS: sign in, register and find an Article, sign out, switch account and enforce scope', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const configResponse = page.waitForResponse(`${workspace}/demo-oidc.json`);
  await page.goto(workspace);
  expect((await configResponse).headers()['cache-control']).toBe('no-store');
  await page.getByRole('link', { name: 'Workspace access' }).click();
  await expect(page.locator('#credential')).toHaveCount(0);
  await login(page, 'production');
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
  await expect(page.getByRole('status')).toHaveText('Article registered.');

  const ownerRead = page.waitForResponse(
    `${workspace}/v1/articles:find-by-sku?sku=HTTPS-PROOF`,
  );
  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('HTTPS-PROOF');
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
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Workspace access' })
    .click();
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
  await expect(articleGuide).toContainText('internal Article identifier');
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

  await page.getByRole('link', { name: 'Workspace access' }).click();
  const logoutRequest = page.waitForRequest((request) =>
    request.url().startsWith(`${issuer}/protocol/openid-connect/logout?`),
  );
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  expect(
    new URL((await logoutRequest).url()).searchParams.get(
      'post_logout_redirect_uri',
    ),
  ).toBe(`${workspace}/local-access`);
  await page.locator('#kc-logout').click();
  await expect(page).toHaveURL(`${workspace}/local-access`);
  await expect(page.getByLabel('Company and organization')).toHaveCount(0);
  await page.goto(detail);
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Workspace access' })
    .click();
  const authorization = await login(page, 'auditor', detail);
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
    async ({ authorization, novaMotion }) => {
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
      return [
        foreign.status,
        wrongOrganization.status,
        partnerListInWrongOrganization.status,
        wrongTenant.status,
        write.status,
      ];
    },
    { authorization, novaMotion },
  );
  expect(statuses).toEqual([403, 403, 403, 403, 403]);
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
