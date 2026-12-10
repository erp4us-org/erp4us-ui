import { expect, type Page, type Route } from '@playwright/test';

const fixtureMarker = 'synthetic-walkthrough';
export const scope = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
};

export async function openFixtureWorkspace(
  page: Page,
  origin: string | undefined,
  permissions: string[],
  respond: (route: Route, url: URL) => Promise<void> | undefined,
  otherGrants: ({ permissions: string[] } & typeof scope)[] = [],
) {
  if (!origin) throw new Error('The walkthrough requires its loopback server.');
  const unexpected: string[] = [];
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (url.origin === origin) {
      if (url.pathname === '/demo-oidc.json' && method === 'GET') {
        return route.fulfill({ status: 404 });
      }
      if (!url.pathname.startsWith('/v1/') && method === 'GET') {
        return route.continue();
      }

      const headers = request.headers();
      if (headers.authorization === `Bearer ${fixtureMarker}`) {
        if (method === 'GET' && url.pathname === '/v1/session') {
          return route.fulfill({
            json: { grants: [{ ...scope, permissions }, ...otherGrants] },
          });
        }
        if (
          headers['x-erp4us-tenant'] === scope.tenant_id &&
          headers['x-erp4us-organization'] === scope.organization_id
        ) {
          const response = respond(route, url);
          if (response) return response;
        }
      }
    }

    unexpected.push(`${method} ${url.pathname}`);
    return route.abort();
  });

  // Enter the inert fixture marker off-camera. No identity service is involved.
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(fixtureMarker);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await expect(page).toHaveURL('/');
  return unexpected;
}
