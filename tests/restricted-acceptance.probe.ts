import { openWorkspaceAccess } from './support/workspace-preferences';
import {
  chromium,
  expect,
  test,
  type Page,
  type Response,
} from '@playwright/test';
import { randomUUID } from 'node:crypto';
import {
  checkApplicationReadiness,
  checkAuditorOwnerDenials,
  checkNovaMotionCalculation,
  fillKeycloakLogin,
  novaMotion,
} from './support/preview-browser';
import {
  type DemoRole,
  issuer,
  readDemoPasswords,
  verifyTargetInputs,
  workspaceOrigin,
} from './support/restricted-target';
import {
  articleRegistration,
  articleSearch,
  foreignScope,
  restrictBrowserTraffic,
} from './support/restricted-traffic';
import { openWorkspaceSearch } from './support/workspace-search';

const access = '/local-access';
const scope = 'Company and organization';
const admin = 'Administration';
// Default synthetic actor bindings from the pinned Backend preview policy.
const actors: Record<DemoRole, string> = {
  production: '142a290f-4bbc-438e-aefe-e3697a8bcd16',
  auditor: '154474cf-c105-473e-9843-38dd023d8a39',
  'platform-monitor': '163494cf-c105-473e-9843-38dd023d8a39',
};

function ownerResponse(page: Page, path: string, method = 'GET') {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.origin === workspaceOrigin &&
      url.pathname === path &&
      response.request().method() === method
    );
  });
}

function assertScope(response: Response, expected: typeof novaMotion) {
  const headers = response.request().headers();
  for (const [field, value] of Object.entries(expected))
    expect(headers[field]).toBe(value);
}

async function signOut(page: Page) {
  await openWorkspaceAccess(page);
  const logout = page.waitForRequest((request) =>
    request.url().startsWith(`${issuer}/protocol/openid-connect/logout?`),
  );
  const returned = ownerResponse(page, access);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await logout;
  const confirmation = page.locator('#kc-logout');
  await Promise.race([returned, confirmation.waitFor()]);
  if (await confirmation.isVisible()) await confirmation.click();
  expect((await returned).status()).toBe(200);
  await expect(page).toHaveURL(`${workspaceOrigin}${access}`);
  await expect(
    page.getByRole('button', { name: 'Sign out', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel(scope)).toHaveCount(0);
  await expect(page.getByRole('banner')).not.toContainText(
    'Platform operations',
  );
  await expect(
    page.getByRole('link', { name: admin, exact: true }),
  ).toHaveCount(0);
}

async function directRoute(page: Page, path: string) {
  await page.evaluate((destination) => {
    history.pushState(null, '', destination);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await expect(page).toHaveURL(`${workspaceOrigin}${path}`);
}

async function checkAdminDenied(page: Page) {
  await expect(
    page.getByRole('link', { name: admin, exact: true }),
  ).toHaveCount(0);
  await directRoute(page, '/administration');
  await expect(
    page.getByText('A platform diagnostics permission is required.'),
  ).toBeVisible();
}

test('restricted published-pair acceptance', async () => {
  const { tlsPin } =
    await test.step('verify opt-in, manifest and loopback certificate', () =>
      verifyTargetInputs(process.env));
  const browser = await test.step('launch isolated Chromium', () =>
    chromium.launch({
      args: [
        '--no-proxy-server',
        `--ignore-certificate-errors-spki-list=${tlsPin}`,
      ],
    }));
  try {
    const context = await browser.newContext({
      baseURL: workspaceOrigin,
      locale: 'en-US',
      serviceWorkers: 'block',
    });
    context.setDefaultTimeout(15_000);
    const sku = `DEMO-${randomUUID().replaceAll('-', '').slice(0, 27).toUpperCase()}`;
    const name = 'Restricted acceptance article';
    const traffic = await restrictBrowserTraffic(context, sku, name);
    try {
      const page = await context.newPage();
      const passwords =
        await test.step('confirm AI-off public configuration and read operator input', async () => {
          await page.goto(access);
          const config: unknown = await page.evaluate(async () => {
            const response = await fetch('/demo-oidc.json', {
              redirect: 'error',
              signal: AbortSignal.timeout(5000),
            });
            return response.ok ? response.json() : null;
          });
          expect(config).toEqual({
            issuer,
            clientId: 'erp4us-workspace',
          });
          return readDemoPasswords(process.env.ERP4US_RESTRICTED_CREDENTIALS);
        });

      async function signIn(role: DemoRole) {
        const password = passwords.get(role);
        if (!password) throw new Error('Missing local Preview password.');
        const session = ownerResponse(page, '/v1/session');
        const callback = ownerResponse(page, '/auth/callback');
        const token = page.waitForResponse(
          (response) =>
            response.url() === `${issuer}/protocol/openid-connect/token` &&
            response.request().method() === 'POST',
        );
        await fillKeycloakLogin(page, issuer, role, password);
        expect((await callback).status()).toBe(200);
        expect((await token).status()).toBe(200);
        const verified = await session;
        expect(verified.status()).toBe(200);
        expect(await verified.json()).toMatchObject({ actor_id: actors[role] });
        await expect(page).toHaveURL(`${workspaceOrigin}/`);
        return verified;
      }

      const search = async () => {
        const input = page.getByLabel('What do you want to do?', {
          exact: true,
        });
        await input.fill(`Find article ${sku}`);
        const [response] = await Promise.all([
          ownerResponse(page, articleSearch),
          input.press('Enter'),
        ]);
        return response;
      };
      const result = page.getByRole('link', {
        name: `${sku} — ${name}`,
        exact: true,
      });
      let detail = '';
      const selectedScope = page.getByLabel(scope).locator('option:checked');
      await test.step('production: verified NovaMotion OIDC session', async () => {
        await signIn('production');
        await expect(selectedScope).toHaveAttribute(
          'data-organization',
          novaMotion['x-erp4us-organization'],
        );
      });

      await test.step('production: register one synthetic article', async () => {
        await page
          .getByRole('link', { name: 'Master data', exact: true })
          .click();
        await page.getByRole('link', { name: 'Register article' }).click();
        await page.getByLabel('Article no.', { exact: true }).fill(sku);
        await page.getByLabel('Name', { exact: true }).fill(name);
        expect(traffic.rejected).toBe(0);
        traffic.armRegistration();
        const [registered] = await Promise.all([
          ownerResponse(page, articleRegistration, 'POST'),
          page.getByRole('button', { name: 'Save article' }).click(),
        ]);
        expect(registered.status()).toBe(201);
        await expect(page.locator('#article-status')).toHaveText(
          'Article registered.',
        );
        detail = new URL(page.url()).pathname;
        expect(detail).toMatch(/^\/products\/[a-f0-9-]{36}$/i);
      });

      await test.step('production: classic goal, authorized detail and direct SKU search', async () => {
        const goal = await openWorkspaceSearch(page);
        await goal.fill(`Find article ${sku}`);
        await expect(
          page.getByRole('button', {
            name: 'Send this question for assistance',
          }),
        ).toHaveCount(0);
        const [response] = await Promise.all([
          ownerResponse(page, articleSearch),
          goal.press('Enter'),
        ]);
        expect(response.status()).toBe(200);
        assertScope(response, novaMotion);
        await expect(
          page.getByRole('definition').filter({ hasText: sku }),
        ).toBeVisible();
        await expect(
          page.getByRole('definition').filter({
            hasText: (await selectedScope.textContent())?.trim(),
          }),
        ).toBeVisible();
        await expect(result).toHaveAttribute('href', detail);
        const [article] = await Promise.all([
          ownerResponse(page, detail.replace('/products/', '/v1/articles/')),
          result.click(),
        ]);
        expect(article.status()).toBe(200);
        assertScope(article, novaMotion);
        await expect(page.locator('#article-status')).toHaveText(
          'Article retrieved.',
        );
        await expect(page.getByRole('heading', { name })).toBeVisible();
        await expect(
          page.getByRole('definition').filter({ hasText: sku }),
        ).toBeVisible();
        const direct = await search();
        expect(direct.status()).toBe(200);
        assertScope(direct, novaMotion);
        await expect(result).toHaveAttribute('href', detail);
      });

      await test.step('production: calculate 20 EA and deny Administration', async () => {
        await checkNovaMotionCalculation(page);
        await checkAdminDenied(page);
      });

      await test.step('production: complete Keycloak sign-out', () =>
        signOut(page));
      const auditorSession =
        await test.step('auditor: verify foreign OIDC scope', async () => {
          const verified = await signIn('auditor');
          await expect(selectedScope).toHaveAttribute(
            'data-organization',
            foreignScope['x-erp4us-organization'],
          );
          return verified;
        });

      await test.step('auditor: foreign article undisclosed; Manufacturing and health denied', async () => {
        const response = await search();
        expect(response.status()).toBe(404);
        assertScope(response, foreignScope);
        await expect(page.getByRole('status')).toContainText(
          'No matching articles in this organization.',
        );
        await expect(result).toHaveCount(0);
        const [article] = await Promise.all([
          ownerResponse(page, detail.replace('/products/', '/v1/articles/')),
          directRoute(page, detail),
        ]);
        expect(article.status()).toBe(404);
        assertScope(article, foreignScope);
        await expect(page.locator('#article-status')).toHaveText(
          'No article found with this ID.',
        );
        await expect(page.getByRole('heading', { name })).toHaveCount(0);
        await expect(
          page.getByRole('link', { name: 'Manufacturing' }),
        ).toHaveCount(0);
        await expect(
          page.getByRole('link', { name: 'Sales', exact: true }),
        ).toHaveCount(0);
        await directRoute(page, '/manufacturing');
        await expect(
          page.getByText(
            'Sign in with permission to view manufacturing plans in this organization.',
          ),
        ).toBeVisible();
        await expect(page.getByLabel('Article and revision')).toHaveCount(0);
        await checkAdminDenied(page);
        const authorization = (await auditorSession.request().allHeaders())
          .authorization;
        if (!authorization) throw new Error('Missing verified auditor bearer.');
        await checkAuditorOwnerDenials(page, authorization);
      });

      await test.step('platform monitor: sign out auditor and verify health-only OIDC grants', async () => {
        await signOut(page);
        const verified = await signIn('platform-monitor');
        expect(await verified.json()).toMatchObject({
          grants: [],
          platform_permissions: ['platform.health.read'],
        });
        await expect(page.getByRole('banner')).toContainText(
          'Platform operations',
        );
        await expect(page.getByLabel(scope)).toHaveCount(0);
      });

      await test.step('platform monitor: live readiness; runtime, logs and lifecycle unavailable', async () => {
        await checkApplicationReadiness(page);
        const services = page.getByRole('region', {
          name: 'Service administration',
        });
        await expect(services).toContainText(
          'Runtime details: ask an administrator for access',
        );
        await expect(services).toContainText(
          'Logs: ask an administrator for access',
        );
        await expect(services.getByRole('button')).toHaveCount(0);
        const lifecycle = services.getByRole('region', {
          name: 'Deployment and lifecycle',
        });
        for (const action of [
          'Restart service',
          'Selective update',
          'Reset demonstrator',
        ]) {
          await expect(
            lifecycle
              .getByText(action, { exact: true })
              .locator('xpath=following-sibling::dd[1]'),
          ).toContainText('Unavailable');
        }
        await signOut(page);
      });
    } finally {
      if (traffic.rejected) {
        await test.info().attach('restricted-traffic', {
          body: JSON.stringify(traffic.diagnostics),
          contentType: 'application/json',
        });
      }
      await test.step('no unexpected network, AI, management or business dispatch', () => {
        expect(traffic.rejected).toBe(0);
      });
    }
  } finally {
    await browser.close();
  }
});
