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
const oidcPath = `${identityPath}/protocol/openid-connect`;
const logoutConfirmation = `${oidcPath}/logout/logout-confirm`;
const manufacturingPreview = '/v1/manufacturing/requirements:preview';
const diagnosticLimit = 8;
const diagnosticMethods = [
  'CONNECT',
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
  'TRACE',
];
const identityDiagnosticPaths = [
  `${oidcPath}/auth`,
  `${oidcPath}/logout`,
  logoutConfirmation,
  `${oidcPath}/token`,
  `${identityPath}/login-actions/authenticate`,
  `${identityPath}/login-actions/logout-confirm`,
];
const workspaceDiagnosticPaths = [
  ...publicUiPaths,
  ...ownerReads,
  articleRegistration,
  articleSearch,
  manufacturingPreview,
  '/v1/workspace/goals',
  '/v1/admin/runtime',
  '/brand/favicon.svg',
];

function describeRejected(
  kind: 'route' | 'redirect' | 'websocket',
  method: string,
  url: URL,
) {
  const origin =
    url.origin === workspaceOrigin || url.origin === 'ws://127.0.0.1:4200'
      ? 'workspace'
      : url.origin === keycloakOrigin || url.origin === 'wss://127.0.0.1:9443'
        ? 'identity'
        : 'other';
  const paths =
    origin === 'workspace'
      ? workspaceDiagnosticPaths
      : origin === 'identity'
        ? identityDiagnosticPaths
        : [];
  // Only print fixed route names. Even a pathname can contain credentials.
  return {
    kind,
    method: diagnosticMethods.find((value) => value === method) ?? 'other',
    origin,
    path: paths.find((path) => path === url.pathname) ?? '[redacted]',
  };
}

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
      : url.pathname === manufacturingPreview &&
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
  const samples: ReturnType<typeof describeRejected>[] = [];
  const reject = (
    kind: 'route' | 'redirect' | 'websocket',
    method: string,
    url: string,
  ) => {
    rejected++;
    if (samples.length < diagnosticLimit)
      samples.push(describeRejected(kind, method, new URL(url)));
  };
  const allowed = (request: Request) => {
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (url.origin === keycloakOrigin) {
      if (method === 'GET')
        return (
          path === `${oidcPath}/auth` ||
          path === `${oidcPath}/logout` ||
          path.startsWith(`${identityPath}/login-actions/`) ||
          (path.startsWith('/resources/') &&
            (path.endsWith('/favicon.ico') ||
              staticTypes.includes(request.resourceType())))
        );
      return (
        method === 'POST' &&
        [
          `${identityPath}/login-actions/authenticate`,
          logoutConfirmation,
          `${oidcPath}/token`,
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
      reject('route', request.method(), request.url());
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
    if (request.redirectedFrom() && !allowed(request))
      reject('redirect', request.method(), request.url());
  });
  await context.routeWebSocket('**/*', (socket) => {
    reject('websocket', 'GET', socket.url());
    void socket.close();
  });
  return {
    armRegistration: () => {
      registrationArmed = true;
    },
    get rejected() {
      return rejected;
    },
    get diagnostics() {
      return { rejected, samples: [...samples] };
    },
  };
}
