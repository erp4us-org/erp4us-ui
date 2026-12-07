import type { BrowserContext, Request } from '@playwright/test';
import { health, novaMotion } from './preview-browser';
import { issuer, keycloakOrigin, workspaceOrigin } from './restricted-target';

export const foreignScope = {
  'x-erp4us-tenant': 'a260610d-ebcf-4bb7-b871-9d221ace30a8',
  'x-erp4us-organization': '2886c61e-85d8-4688-813a-b59c6641f9f8',
};
export const articleRegistration = '/v1/articles:register';
export const articleSearch = '/v1/articles:find-by-sku';

const publicUiPaths = [
  '/',
  '/local-access',
  '/auth/callback',
  '/demo-oidc.json',
];
const ownerReads = ['/v1/session', '/v1/manufacturing/products', health];
const staticTypes = ['script', 'stylesheet', 'font', 'image'];
const identityPath = new URL(issuer).pathname;

function matchesWrite(
  request: Request,
  sku: string,
  name: string,
  registrationArmed: boolean,
) {
  const url = new URL(request.url());
  if (url.search) return false;
  const headers = request.headers();
  if (
    Object.entries(novaMotion).some(
      ([field, value]) => headers[field] !== value,
    )
  )
    return false;
  try {
    const body = request.postDataJSON();
    return url.pathname === articleRegistration
      ? registrationArmed &&
          body?.sku === sku &&
          body?.name === name &&
          Object.keys(body).length === 2
      : url.pathname === '/v1/manufacturing/requirements:preview' &&
          body?.sku === 'NM-1000' &&
          body?.revision === 'A' &&
          body?.pieces === '10' &&
          Object.keys(body).length === 3;
  } catch {
    return false;
  }
}

export async function restrictBrowserTraffic(
  context: BrowserContext,
  sku: string,
  name: string,
) {
  let registrationArmed = false;
  let rejected = 0;
  const allowed = (request: Request) => {
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (url.origin === keycloakOrigin) {
      if (method === 'GET')
        return (
          ['/auth', '/logout'].some(
            (endpoint) =>
              path === `${identityPath}/protocol/openid-connect${endpoint}`,
          ) ||
          path.startsWith(`${identityPath}/login-actions/`) ||
          (path.startsWith('/resources/') &&
            (path.endsWith('/favicon.ico') ||
              staticTypes.includes(request.resourceType())))
        );
      return (
        method === 'POST' &&
        [
          `${identityPath}/login-actions/authenticate`,
          `${identityPath}/login-actions/logout-confirm`,
          `${identityPath}/protocol/openid-connect/token`,
        ].includes(path)
      );
    }
    if (url.origin !== workspaceOrigin) return false;
    if (path === articleSearch)
      return (
        (method === 'HEAD' && !url.search) ||
        (method === 'GET' && url.searchParams.toString() === `sku=${sku}`)
      );
    if (method === 'POST')
      return matchesWrite(request, sku, name, registrationArmed);
    return (
      method === 'GET' &&
      (publicUiPaths.includes(path) ||
        path === '/brand/favicon.svg' ||
        ownerReads.includes(path) ||
        /^\/v1\/articles\/[a-f0-9-]{36}$/i.test(path) ||
        (!/^\/v\d/.test(path) && staticTypes.includes(request.resourceType())))
    );
  };
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (!allowed(request)) {
      rejected++;
      await route.abort();
      return;
    }
    if (new URL(request.url()).pathname === articleRegistration)
      registrationArmed = false;
    await route.fallback();
  });
  // Playwright routing sees the initial request; observe redirect destinations
  // too. The disposable probe's network isolation still applies.
  context.on('request', (request) => {
    if (request.redirectedFrom() && !allowed(request)) rejected++;
  });
  await context.routeWebSocket('**/*', (socket) => {
    rejected++;
    void socket.close();
  });
  return {
    armRegistration: () => {
      registrationArmed = true;
    },
    get rejected() {
      return rejected;
    },
  };
}
