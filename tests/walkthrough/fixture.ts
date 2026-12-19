import { expect, type Page, type Route } from '@playwright/test';
import { holdWorkspaceAccessOnLoad } from '../support/workspace-preferences';

const fixtureMarker = 'synthetic-walkthrough';
export const scope = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
};

export const automationScope = {
  ...scope,
  organization_id: 'feb9ba8d-4caa-458d-9f07-fa3aa38e2ea1',
};

interface FixtureProfile {
  selectedScope?: typeof scope;
  settings: {
    workspaceArticleSearch?: true;
    workspaceAssistant?: true;
    automationPurchaseReceiptStatus?: true;
    purchaseSupplyEvidence?: true;
    executionPreview?: true;
    workspacePreferences?: true;
  };
}

export async function openFixtureWorkspace(
  page: Page,
  origin: string | undefined,
  permissions: string[],
  respond: (route: Route, url: URL) => Promise<void> | undefined,
  otherGrants: ({ permissions: string[] } & typeof scope)[] = [],
  profile?: FixtureProfile,
) {
  if (!origin) throw new Error('The walkthrough requires its loopback server.');
  const selectedScope = profile?.selectedScope ?? scope;
  const issuer = profile?.settings.executionPreview
    ? 'https://127.0.0.1:19443/realms/erp4us-execution'
    : 'https://127.0.0.1:9443/realms/erp4us-preview';
  const unexpected: string[] = [];
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (url.origin === origin) {
      if (url.pathname === '/demo-oidc.json' && method === 'GET') {
        return route.fulfill(
          profile
            ? {
                json: {
                  ...profile.settings,
                  issuer,
                  clientId: 'erp4us-workspace',
                },
              }
            : { status: 404 },
        );
      }
      if (!/^\/v\d+\//.test(url.pathname) && method === 'GET') {
        return route.continue();
      }

      const headers = request.headers();
      if (headers.authorization === `Bearer ${fixtureMarker}`) {
        if (method === 'GET' && url.pathname === '/v1/session') {
          return route.fulfill({
            json: {
              actor_id: 'b068aac8-d2e9-4eba-bd35-d0fbadc70d34',
              grants: [{ ...selectedScope, permissions }, ...otherGrants],
            },
          });
        }
        if (
          headers['x-erp4us-tenant'] === selectedScope.tenant_id &&
          headers['x-erp4us-organization'] === selectedScope.organization_id
        ) {
          // Walkthrough owners predate the trait catalog; browsing falls back.
          if (method === 'POST' && url.pathname === '/v1/articles:catalog')
            return route.fulfill({ status: 404 });
          const response = respond(route, url);
          if (response) return response;
          // Existing Sales fixtures represent the older UUID-only owner.
          if (
            method === 'GET' &&
            [
              '/v1/sales/order-directory',
              '/v1/sales/order-directory/combined',
            ].includes(url.pathname)
          )
            return route.fulfill({ status: 404 });
        }
      }
    }
    if (
      profile &&
      request.url().startsWith(`${issuer}/protocol/openid-connect/`)
    ) {
      if (url.pathname.endsWith('/auth') && method === 'GET') {
        const callback = new URL('/auth/callback', origin);
        callback.searchParams.set('state', url.searchParams.get('state') ?? '');
        callback.searchParams.set('code', 'synthetic-walkthrough-code');
        return route.fulfill({
          contentType: 'text/html',
          body: `<script>location.replace(${JSON.stringify(callback.href)})</script>`,
        });
      }
      if (url.pathname.endsWith('/token') && method === 'POST') {
        return route.fulfill({
          headers: { 'Access-Control-Allow-Origin': origin },
          json: { access_token: fixtureMarker, token_type: 'Bearer' },
        });
      }
    }

    unexpected.push(`${method} ${url.pathname}`);
    return route.abort();
  });

  // Enter the inert fixture marker off-camera. No identity service is involved.
  await holdWorkspaceAccessOnLoad(page);
  await page.goto('/local-access');
  if (profile) {
    await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  } else {
    await page.getByLabel('Demo token').fill(fixtureMarker);
    await page.getByRole('button', { name: 'Use for this session' }).click();
  }
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await expect(page).toHaveURL('/');
  return unexpected;
}
