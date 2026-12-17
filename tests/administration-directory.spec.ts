import { expect, test, type Page, type Route } from '@playwright/test';
import {
  administrationArea,
  navigateInApp,
  openAdministrationArea,
} from './support/administration';
import { openWorkspaceAccess } from './support/workspace-preferences';
import { searchPage } from './support/workspace-search';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = 'f9503f4e-3031-4759-8386-468f5eb2ae57';
const actor = '6a0f5d3e-2a4b-4c1d-9e8f-7a6b5c4d3e2f';
const robin = '242a290f-4bbc-438e-aefe-e3697a8bcd16';
const manage = 'registry.users.manage';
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
  organizations: (route: Route, query: URLSearchParams) => Promise<void>;
  access?: (route: Route, method: string, path: string) => Promise<void>;
}

async function serve(
  page: Page,
  permissions: string[],
  directory: Directory,
  path = '/administration/companies',
) {
  const requested: string[] = [];
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/v1/session')
      return route.fulfill({ json: session(permissions) });
    if (/^\/v1\/admin\/(users|roles|permissions)/.test(url.pathname)) {
      requested.push(`${request.method()} ${url.pathname}`);
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      if (directory.access)
        return directory.access(route, request.method(), url.pathname);
    }
    if (url.pathname === '/v1/admin/identity/organizations') {
      requested.push(`${url.pathname}?${url.searchParams}`);
      expect(request.method()).toBe('GET');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      return directory.organizations(route, url.searchParams);
    }
    return route.fulfill({ status: 403 });
  });
  await page.goto(path);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-administrator');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(path);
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

test('fixture: the organization directory follows the central search', async ({
  page,
}) => {
  const requested = await serve(page, [directoryGrant], { organizations });
  // Directory administrators reach Administration without platform grants.
  await expect(
    page
      .getByRole('navigation', { name: 'Modules' })
      .getByRole('link', { name: 'Administration', exact: true }),
  ).toBeVisible();
  const listed = page.getByRole('table', { name: 'Organization directory' });
  await expect(
    listed.getByRole('row', { name: /NovaMotion GmbH \/ Plant North/ }),
  ).toContainText('Selected');
  // Organizations show their name only, never a raw ID.
  await expect(
    listed.getByRole('row', { name: /Unnamed organization/ }),
  ).not.toContainText(otherOrganization);
  await searchPage(page, ' plant ');
  expect(requested).toEqual([
    '/v1/admin/identity/organizations?limit=20',
    '/v1/admin/identity/organizations?limit=20&q=plant',
  ]);
});

test('fixture: an unreadable directory and a missing grant stay distinct', async ({
  page,
}) => {
  const requested = await serve(page, [directoryGrant], {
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
  await expect(
    page
      .getByRole('region', { name: 'Organization directory' })
      .getByText('The identity directory could not be read.'),
  ).toBeVisible();
  expect(requested).toHaveLength(1);
});

test('fixture: without the directory grant no directory request is sent', async ({
  page,
}) => {
  const requested = await serve(page, ['registry.workspace-model.admin'], {
    organizations,
  });
  await expect(
    page.getByRole('region', { name: 'Organization directory' }),
  ).toContainText('You may not view the people and organizations');
  // Users and roles stay out of the navigation without the manage grant.
  await expect(administrationArea(page, 'Users')).toHaveCount(0);
  await navigateInApp(page, '/administration/users');
  await expect(page.getByRole('main')).toContainText(
    'Your session may not manage users and roles in this company.',
  );
  expect(requested).toEqual([]);
});

const lockout = {
  type: 'https://erp4us.org/problems/access',
  title: 'Lockout',
  status: 409,
  detail: 'Nobody else could manage users and roles afterwards.',
};
const accessRoles = [
  {
    id: 'administrator',
    name: 'Administrator',
    predefined: true,
    modified: false,
    permissions: ['registry.users.manage', 'sales.order.read'],
    new_permissions: [],
  },
  {
    id: 'sales',
    name: 'Sales',
    predefined: true,
    modified: false,
    permissions: ['sales.order.read'],
    new_permissions: ['sales.order.cancel'],
  },
  {
    id: 'night-shift',
    name: 'Night shift',
    predefined: false,
    modified: false,
    permissions: [],
    new_permissions: [],
  },
];
const accessUsers = [
  {
    id: actor,
    username: 'ada@example.com',
    first_name: 'Ada',
    last_name: 'Operator',
    email: 'ada@example.com',
    enabled: true,
    roles: ['administrator'],
    last_sign_in: '2026-12-01T08:00:00Z',
  },
  {
    id: robin,
    username: 'robin@example.com',
    first_name: 'Robin',
    last_name: 'Example',
    email: 'robin@example.com',
    enabled: true,
    roles: ['sales'],
    last_sign_in: null,
  },
];
const areas = [
  {
    id: 'sales',
    label: 'Sales',
    permissions: [
      { id: 'sales.order.read', label: 'View sales orders' },
      { id: 'sales.order.cancel', label: 'Cancel sales orders' },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    permissions: [
      { id: 'registry.users.manage', label: 'Manage users and roles' },
    ],
  },
];

test('fixture: users get roles, a one-time first password and plain conflicts', async ({
  page,
}) => {
  const bodies: unknown[] = [];
  const requested = await serve(
    page,
    [manage],
    {
      organizations,
      access: async (route, method, path) => {
        const body = route.request().postDataJSON() as unknown;
        if (body) bodies.push(body);
        if (method === 'GET' && path === '/v1/admin/users')
          return route.fulfill({
            json: { users: accessUsers, takes_effect_within_seconds: 30 },
          });
        if (method === 'GET' && path === '/v1/admin/roles')
          return route.fulfill({ json: { roles: accessRoles } });
        if (method === 'POST' && path === '/v1/admin/users') {
          if ((body as { email: string }).email === 'robin@example.com')
            return route.fulfill({ status: 409, json: { status: 409 } });
          return route.fulfill({
            status: 201,
            json: {
              user: {
                ...accessUsers[1],
                id: '0d1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6',
                first_name: 'Kim',
                last_name: 'New',
                email: 'kim@example.com',
                roles: ['sales'],
              },
              first_password: 'Synthetic-First-42',
              takes_effect_within_seconds: 30,
            },
          });
        }
        if (method === 'POST' && path.endsWith('/disable'))
          return route.fulfill({
            status: 409,
            contentType: 'application/problem+json',
            body: JSON.stringify(lockout),
          });
        if (method === 'PUT' && path === `/v1/admin/users/${robin}/roles`)
          return route.fulfill({
            json: { ...accessUsers[1], roles: ['sales', 'night-shift'] },
          });
        return route.fulfill({ status: 500 });
      },
    },
    '/administration/users',
  );
  const people = page.getByRole('table', { name: 'People' });
  await expect(
    people.getByRole('row', { name: /Robin Example/ }),
  ).toContainText(/Sales\s*Enabled\s*Never/);

  await test.step('roles are saved with the time until they apply', async () => {
    await people.getByRole('button', { name: 'Manage Robin Example' }).click();
    const editor = page.getByRole('group', { name: 'Robin Example' });
    await editor.getByLabel('Night shift').check();
    await editor.getByRole('button', { name: 'Save roles' }).click();
    await expect(editor).toContainText(
      'Saved. Takes effect within 30 seconds.',
    );
    await expect(
      people.getByRole('row', { name: /Robin Example/ }).first(),
    ).toContainText('Sales, Night shift');
  });

  await test.step('a lockout shows the owner explanation inline', async () => {
    await people.getByRole('button', { name: 'Manage Ada Operator' }).click();
    const editor = page.getByRole('group', { name: 'Ada Operator' });
    await editor.getByRole('button', { name: 'Disable' }).click();
    await expect(editor).toContainText('signed out at once');
    await editor.getByRole('button', { name: 'Disable' }).click();
    await expect(editor).toContainText(lockout.detail);
  });

  await test.step('a new person gets the first password once', async () => {
    const form = page.getByRole('region', { name: 'Add a person' });
    await form.getByLabel('First name').fill('Kim');
    await form.getByLabel('Last name').fill('New');
    await form.getByLabel('E-mail').fill('robin@example.com');
    await form.getByLabel('Sales').check();
    await form.getByRole('button', { name: 'Add person' }).click();
    await expect(form).toContainText(
      'Someone with this e-mail address already exists.',
    );
    await form.getByLabel('E-mail').fill('kim@example.com');
    await form.getByRole('button', { name: 'Add person' }).click();
    const secret = form.getByRole('group', {
      name: 'First password for Kim New',
    });
    await expect(secret).toContainText('Synthetic-First-42');
    await expect(form).toContainText('Added. Takes effect within 30 seconds.');
    await expect(people.getByRole('row', { name: /Kim New/ })).toBeVisible();
  });

  // The central search narrows the people on the page without a request.
  await searchPage(page, 'kim');
  await expect(people.getByRole('row', { name: /Robin Example/ })).toHaveCount(
    0,
  );
  expect(bodies).toEqual([
    { roles: ['sales', 'night-shift'] },
    {
      first_name: 'Kim',
      last_name: 'New',
      email: 'robin@example.com',
      roles: ['sales'],
    },
    {
      first_name: 'Kim',
      last_name: 'New',
      email: 'kim@example.com',
      roles: ['sales'],
    },
  ]);
  expect(requested.filter((entry) => entry.startsWith('GET'))).toEqual([
    'GET /v1/admin/users',
    'GET /v1/admin/roles',
  ]);
});

test('fixture: the roles matrix saves ticked permissions and keeps roles in use', async ({
  page,
}) => {
  const bodies: unknown[] = [];
  await serve(
    page,
    [manage],
    {
      organizations,
      access: async (route, method, path) => {
        const body = route.request().postDataJSON() as unknown;
        if (method === 'GET' && path === '/v1/admin/permissions')
          return route.fulfill({
            json: { areas, takes_effect_within_seconds: 30 },
          });
        if (method === 'GET' && path === '/v1/admin/roles')
          return route.fulfill({ json: { roles: accessRoles } });
        if (method === 'PUT' && path === '/v1/admin/roles/sales') {
          bodies.push(body);
          return route.fulfill({
            json: {
              ...accessRoles[1],
              modified: true,
              new_permissions: [],
              ...(body as object),
            },
          });
        }
        if (method === 'DELETE' && path === '/v1/admin/roles/night-shift')
          return route.fulfill({ status: 409, json: { status: 409 } });
        return route.fulfill({ status: 500 });
      },
    },
    '/administration/roles',
  );
  const matrix = page.getByRole('table', { name: 'Permissions by role' });
  const cancel = matrix.getByRole('checkbox', {
    name: 'Cancel sales orders – Sales',
  });
  await expect(cancel).not.toBeChecked();
  const warning = page
    .getByRole('group', { name: 'Permissions by role' })
    .getByText(/no longer receives automatic permission updates/);
  await expect(warning).toBeHidden();
  await expect(
    matrix.getByRole('row', { name: /Cancel sales orders/ }),
  ).toContainText('New');
  await cancel.check();
  await expect(page.getByText('Unsaved changes: Sales')).toBeVisible();
  await expect(warning).toBeVisible();
  await matrix
    .getByRole('button', { name: 'Sales', exact: true })
    .press('Enter');
  await expect(cancel).toBeChecked();
  expect(bodies).toHaveLength(0);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('main')).toContainText(
    'Saved. Takes effect within 30 seconds.',
  );
  await expect(warning).toBeHidden();
  await expect(
    page.getByRole('row', { name: /^Sales/ }).getByText('Predefined, changed'),
  ).toBeVisible();
  expect(bodies).toEqual([
    { name: 'Sales', permissions: ['sales.order.read', 'sales.order.cancel'] },
  ]);

  await page.getByRole('button', { name: 'Delete Night shift' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('main')).toContainText(
    'People still have this role. Take it away from them first.',
  );
});
