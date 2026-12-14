import { expect, test, type Page, type Route } from '@playwright/test';
import { openAdministrationArea } from './support/administration';
import { openWorkspaceAccess } from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = 'f9503f4e-3031-4759-8386-468f5eb2ae57';
const actor = '6a0f5d3e-2a4b-4c1d-9e8f-7a6b5c4d3e2f';
const robin = '242a290f-4bbc-438e-aefe-e3697a8bcd16';
const unnamed = '5b1e9c7d-0000-4000-8000-000000000001';
const later = 'c0ffee00-0000-4000-8000-000000000002';
const directoryGrant = 'master-data.identity-directory.read';

function session(permissions: string[]) {
  return {
    actor_id: actor,
    display_name: 'Ada Operator',
    grants: [
      {
        tenant_id: tenant,
        organization_id: organization,
        tenant_name: 'NovaMotion GmbH',
        organization_name: 'Plant North',
        permissions,
      },
    ],
    platform_permissions: [],
  };
}

interface Directory {
  users: (route: Route, query: URLSearchParams) => Promise<void>;
  organizations: (route: Route, query: URLSearchParams) => Promise<void>;
}

async function serve(page: Page, permissions: string[], directory: Directory) {
  const requested: string[] = [];
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/v1/session')
      return route.fulfill({ json: session(permissions) });
    if (url.pathname.startsWith('/v1/admin/identity/')) {
      requested.push(`${url.pathname}?${url.searchParams}`);
      expect(request.method()).toBe('GET');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      if (url.pathname === '/v1/admin/identity/users')
        return directory.users(route, url.searchParams);
      if (url.pathname === '/v1/admin/identity/organizations')
        return directory.organizations(route, url.searchParams);
    }
    return route.fulfill({ status: 403 });
  });
  await page.goto('/administration#users');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-administrator');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/administration#users$/);
  return requested;
}

const organizations: Directory['organizations'] = (route) =>
  route.fulfill({
    json: {
      items: [
        {
          tenant_id: tenant,
          organization_id: organization,
          tenant_name: 'NovaMotion GmbH',
          organization_name: 'Plant North',
        },
        { tenant_id: tenant, organization_id: otherOrganization },
      ],
      next_after: null,
    },
  });

test('fixture: the identity directory lists members and organizations read-only with search and paging', async ({
  page,
}) => {
  const requested = await serve(page, [directoryGrant], {
    users: (route, query) => {
      if (query.get('q') === 'nobody')
        return route.fulfill({ json: { items: [], next_after: null } });
      if (query.get('after') === unnamed)
        return route.fulfill({
          json: {
            items: [
              {
                actor_id: later,
                display_name: 'Kim Disabled',
                account_status: 'disabled',
                permissions: [],
              },
            ],
            next_after: null,
          },
        });
      return route.fulfill({
        json: {
          items: [
            {
              actor_id: robin,
              display_name: 'Robin Example',
              account_status: 'enabled',
              permissions: ['sales.order.read', 'master-data.article.read'],
            },
            {
              actor_id: unnamed,
              account_status: 'not_found',
              permissions: ['master-data.article.read'],
            },
          ],
          next_after: unnamed,
        },
      });
    },
    organizations,
  });
  // Directory administrators reach Administration without platform grants.
  await expect(
    page
      .getByRole('navigation', { name: 'Modules' })
      .getByRole('link', { name: 'Administration', exact: true }),
  ).toBeVisible();
  const users = page.getByRole('table', { name: 'User directory' });
  const row = (name: RegExp) => users.getByRole('row', { name });
  await expect(row(/Robin Example/)).toContainText('Enabled');
  await expect(row(/Robin Example/)).toContainText('2 permissions');
  await expect(row(/Name not provided/)).toContainText('Not found');
  await row(/Robin Example/)
    .getByText('2 permissions')
    .click();
  // Permissions are shown sorted, exactly as configured.
  await expect(row(/Robin Example/).locator('li')).toHaveText([
    'master-data.article.read',
    'sales.order.read',
  ]);
  await expect(
    page.getByText('More entries may follow on the next page.'),
  ).toBeVisible();

  const directory = page.getByRole('region', { name: 'User directory' });
  await directory.getByRole('button', { name: 'Next page' }).click();
  await expect(row(/Kim Disabled/)).toContainText('Disabled');
  await expect(row(/Robin Example/)).toHaveCount(0);
  await directory.getByRole('button', { name: 'First page' }).click();
  await expect(row(/Robin Example/)).toBeVisible();

  await directory.getByLabel('Name or user reference').fill(' nobody ');
  await directory.getByRole('button', { name: 'Search directory' }).click();
  await expect(directory.getByText('No entries match.')).toBeVisible();
  expect(requested.filter((path) => path.includes('/users'))).toEqual([
    '/v1/admin/identity/users?limit=20',
    `/v1/admin/identity/users?limit=20&after=${unnamed}`,
    '/v1/admin/identity/users?limit=20',
    '/v1/admin/identity/users?limit=20&q=nobody',
  ]);

  await openAdministrationArea(page, 'Companies & organizations');
  const listed = page.getByRole('table', { name: 'Organization directory' });
  await expect(
    listed.getByRole('row', { name: /NovaMotion GmbH \/ Plant North/ }),
  ).toContainText('Selected');
  await expect(
    listed.getByRole('row', { name: /Unnamed organization/ }),
  ).toContainText(otherOrganization);
});

test('fixture: disabled adapter, unreachable owner, malformed pages and a missing grant stay distinct', async ({
  page,
}) => {
  let usersStatus = 404;
  const requested = await serve(page, [directoryGrant], {
    users: (route) => route.fulfill({ status: usersStatus }),
    organizations: (route) =>
      route.fulfill({
        json: {
          // Another tenant's organization is never evidence for this scope.
          items: [
            {
              tenant_id: '67d93148-98a5-4c6e-98ef-178aab0a6288',
              organization_id: otherOrganization,
            },
          ],
          next_after: null,
        },
      }),
  });
  const directory = page.getByRole('region', { name: 'User directory' });
  await expect(
    directory.getByText(
      'The identity provider directory is not enabled for this installation.',
    ),
  ).toBeVisible();
  usersStatus = 503;
  await directory.getByRole('button', { name: 'Search directory' }).click();
  await expect(
    directory.getByText(
      'The account owner could not be reached or could not verify the page. Nothing partial is shown.',
    ),
  ).toBeVisible();
  await expect(directory.getByRole('table')).toHaveCount(0);

  await openAdministrationArea(page, 'Companies & organizations');
  await expect(
    page
      .getByRole('region', { name: 'Organization directory' })
      .getByText('The identity directory could not be read.'),
  ).toBeVisible();
  expect(requested).toHaveLength(3);
});

test('fixture: without the directory grant no directory request is sent', async ({
  page,
}) => {
  const requested = await serve(page, ['registry.workspace-model.admin'], {
    users: (route) => route.fulfill({ status: 500 }),
    organizations,
  });
  await expect(
    page
      .getByRole('region', { name: 'User directory' })
      .getByText(
        'Your verified session has no identity directory permission in this organization.',
      ),
  ).toBeVisible();
  await openAdministrationArea(page, 'Companies & organizations');
  await expect(
    page.getByRole('region', { name: 'Organization directory' }),
  ).toContainText('no identity directory permission');
  expect(requested).toEqual([]);
});
