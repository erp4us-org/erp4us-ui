import { expect, type Page } from '@playwright/test';
import { fixtureAuthorizationRedirect } from './fixture-provider';
import { holdWorkspaceAccessOnLoad } from './workspace-preferences';

const origin = 'http://127.0.0.1:4200';
const issuer = 'https://127.0.0.1:9443/realms/erp4us-preview';
const authorize = `${issuer}/protocol/openid-connect/auth?**`;
const exchange = `${issuer}/protocol/openid-connect/token`;

export async function stubWorkspaceSignIn(
  page: Page,
  token: string,
  warehouse?: {
    tenant_id: string;
    organization_id: string;
    warehouse_id: string;
  },
  {
    workspaceArticleSearch = false,
    workspaceArticleEvidence = false,
    workspaceIntentFixture = false,
    workspaceIntentGateway = false,
    workspaceAssistant = false,
    workspaceNotifications = false,
    supplierPricePreview = false,
    costForecastFixture = false,
    capacityFixture = false,
    quantityPriceFixture = false,
    supplierQuoteDrafts = false,
    supplierQuoteReviewedSave = false,
    supplierQuoteConfiguredUnits = false,
    supplierQuoteModelAssistance = false,
    plannedQuoteSelection = false,
    providerSession = false,
  } = {},
) {
  await page.unroute('**/demo-oidc.json');
  await page.unroute(authorize);
  await page.unroute(exchange);
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({
      json: {
        issuer,
        clientId: 'erp4us-workspace',
        ...(warehouse ? { stockThresholdWarehouse: warehouse } : {}),
        ...(workspaceArticleSearch ? { workspaceArticleSearch } : {}),
        ...(workspaceArticleEvidence ? { workspaceArticleEvidence } : {}),
        ...(workspaceIntentFixture ? { workspaceIntentFixture } : {}),
        ...(workspaceIntentGateway ? { workspaceIntentGateway } : {}),
        ...(workspaceAssistant ? { workspaceAssistant } : {}),
        ...(workspaceNotifications ? { workspaceNotifications } : {}),
        ...(supplierPricePreview ? { supplierPricePreview } : {}),
        ...(costForecastFixture ? { costForecastFixture } : {}),
        ...(capacityFixture ? { capacityFixture } : {}),
        ...(quantityPriceFixture ? { quantityPriceFixture } : {}),
        ...(supplierQuoteDrafts ? { supplierQuoteDrafts } : {}),
        ...(supplierQuoteReviewedSave ? { supplierQuoteReviewedSave } : {}),
        ...(supplierQuoteConfiguredUnits
          ? { supplierQuoteConfiguredUnits }
          : {}),
        ...(supplierQuoteModelAssistance
          ? { supplierQuoteModelAssistance }
          : {}),
        ...(plannedQuoteSelection ? { plannedQuoteSelection } : {}),
      },
    }),
  );
  // Use the workspace's normal PKCE callback with a synthetic provider.
  await page.route(authorize, (route) => {
    const request = new URL(route.request().url());
    const location = fixtureAuthorizationRedirect(
      request.href,
      new URL(
        '/auth/callback',
        request.searchParams.get('redirect_uri') ?? origin,
      ).href,
      'synthetic-stock-code',
      { providerSession },
    );
    return route.fulfill({ status: 302, headers: { location } });
  });
  await page.route(exchange, (route) =>
    route.fulfill({
      headers: {
        'Access-Control-Allow-Origin':
          route.request().headers()['origin'] ?? origin,
      },
      json: {
        access_token: token,
        token_type: 'Bearer',
        id_token: 'synthetic-id-token',
      },
    }),
  );
}

export async function connectStockReader(
  ...args: Parameters<typeof stubWorkspaceSignIn>
) {
  const [page] = args;
  await stubWorkspaceSignIn(...args);
  await holdWorkspaceAccessOnLoad(page);
  await page.goto('/local-access');
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
}
