import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { setWorkspaceLanguage } from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const foreignOrganization = '67d93148-98a5-4c6e-98ef-178aab0a6288';
const list = /\/v1\/partners\?/;

function customer(index: number) {
  const suffix = String(index).padStart(3, '0');
  return {
    id: `bf8e6e2b-62eb-41b8-8dc6-000000000${suffix}`,
    tenant_id: tenant,
    organization_id: organization,
    created_by: 'ba158d83-d69c-4cdd-95e3-0464e5e54684',
    schema_version: 1,
    revision: 1,
    code: `C-${suffix}`,
    name: `Synthetic Customer ${suffix}`,
    roles: ['customer'],
  };
}

const last = customer(26);
const ownerDetail = `/v1/partners/${last.id}`;
const scopedDetail = `/partners/${last.id}?tenant=${tenant}&organization=${organization}`;
const address = {
  street: 'Example Road 10',
  postal_code: '10115',
  city: 'Berlin',
  country: 'DE',
};

async function connect(page: Page) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [organization, otherOrganization].map((id) => ({
          tenant_id: tenant,
          organization_id: id,
          permissions: ['master-data.partner.read'],
        })),
      },
    }),
  );
  await page.goto('/local-access');
  await page.locator('#credential').fill('synthetic-partner-reader');
  await page.locator('#credential').press('Enter');
  await expect(page.getByLabel('Company and organization')).toBeVisible();
}

test('fixture: page by role, filter by name or code, and open the scoped profile by keyboard', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(list, (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    const { searchParams } = new URL(request.url());
    expect(
      [...searchParams.keys()].every((key) =>
        ['limit', 'role', 'after'].includes(key),
      ),
    ).toBe(true);
    expect(searchParams.get('limit')).toBe('25');
    const after = searchParams.get('after');
    requests.push(`${searchParams.get('role')}:${after}`);
    return route.fulfill({
      json: after
        ? { items: [last], next_after: null }
        : {
            items: Array.from({ length: 25 }, (_, index) =>
              customer(index + 1),
            ),
            next_after: customer(25).code,
          },
    });
  });
  await page.route(`**${ownerDetail}`, (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    return route.fulfill({
      json: {
        ...last,
        profile: {
          contact: 'Example Contact',
          address,
          delivery_address: { ...address, street: 'Delivery Road 20' },
          currency: 'EUR',
          language: 'de',
          payment_days: 0,
        },
      },
    });
  });
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/v1/workspace/goals')
      modelRequests.push(request.method());
  });
  await connect(page);
  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Browse customers');
  await goal.press('Enter');
  await expect(page).toHaveURL(/\/partners$/);
  await expect(page.getByLabel('Role', { exact: true })).toHaveValue(
    'customer',
  );
  await expect(page.getByRole('link', { name: 'C-001' })).toBeVisible();
  const filter = page.getByRole('searchbox', {
    name: 'Filter this page by code or name',
  });
  await filter.fill('synthetic customer 001');
  await expect(page.getByRole('link', { name: 'C-001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'C-002' })).toHaveCount(0);
  await filter.fill('c-026');
  await expect(
    page.getByText('No matching code or name on this page.'),
  ).toBeVisible();
  expect(requests).toEqual(['customer:null']);
  const next = page.getByRole('button', { name: 'Next page' });
  await next.press('Enter');
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  const link = page.getByRole('link', { name: 'C-026' });
  await expect(link).toHaveAttribute('href', scopedDetail);
  await page.getByRole('button', { name: 'Previous page' }).press('Enter');
  await expect(
    page.getByText('No matching code or name on this page.'),
  ).toBeVisible();
  await next.press('Enter');
  await link.press('Enter');
  await expect(page).toHaveURL(scopedDetail);
  await expect(page.getByRole('heading', { name: last.name })).toBeVisible();
  await expect(
    page.getByText('Example Road 10, 10115 Berlin, DE'),
  ).toBeVisible();
  await expect(
    page.getByText('Delivery Road 20, 10115 Berlin, DE'),
  ).toBeVisible();
  await expect(
    page
      .getByRole('main')
      .locator('dd', { hasText: 'The payment period recorded' }),
  ).toHaveText(/^\s*0\s*The payment period recorded/);
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', {
    name: 'Business partner guide',
  });
  await expect(
    guide.getByRole('heading', { name: 'Business partner guide' }),
  ).toBeFocused();
  await expect(guide).toContainText('A partner can have both roles.');
  await expect(guide).toContainText('a 30-day payment period');
  await expect(guide).toContainText('Revision 2');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  expect(requests).toEqual([
    'customer:null',
    'customer:C-025',
    'customer:null',
    'customer:C-025',
  ]);
  expect(modelRequests).toEqual([]);
});

test('fixture: German mobile catalog and detail support keyboard and axe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route(list, (route) =>
    route.fulfill({
      json: { items: [{ ...last, roles: ['supplier'] }], next_after: null },
    }),
  );
  await page.route(`**${ownerDetail}`, (route) =>
    route.fulfill({
      json: {
        ...last,
        roles: ['supplier'],
        addresses: { billing: address, delivery: address },
      },
    }),
  );
  await connect(page);
  await setWorkspaceLanguage(page, 'de');
  const goal = page.getByRole('textbox', { name: 'Was möchtest du tun?' });
  await goal.fill('Lieferanten durchsuchen');
  await goal.press('Enter');
  const role = page.getByLabel('Rolle', { exact: true });
  await expect(role).toHaveValue('supplier');
  await expect(role).toHaveAccessibleDescription(
    /Ein Geschäftspartner kann beide Rollen haben/,
  );
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', {
    name: 'Geschäftspartnerhilfe',
  });
  await expect(
    guide.getByRole('heading', { name: 'Geschäftspartnerhilfe' }),
  ).toBeFocused();
  await expect(guide).toContainText(
    'Der Filter nach Code oder Name gilt für die aktuelle Seite.',
  );
  await expect(guide).toContainText('Zahlungsfrist von 30 Tagen');
  expect(
    (await new AxeBuilder({ page }).include('#context-panel').analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(role).toHaveValue('supplier');
  const filter = page.getByRole('searchbox', {
    name: 'Diese Seite nach Nummer oder Name filtern',
  });
  await filter.fill(last.code);
  const link = page.getByRole('link', { name: last.code });
  await expect(link).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
  await filter.press('Tab');
  const scrollport = page.locator('erp-table-scroll').getByRole('region');
  if (await scrollport.count()) {
    await expect(scrollport).toBeFocused();
    await page.keyboard.press('Tab');
  }
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: last.name })).toBeVisible();
  await expect(page.getByText('Rechnungsanschrift')).toBeVisible();
  await expect(
    page.getByText('Es sind keine weiteren Profilangaben hinterlegt.'),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test('fixture: empty, unavailable and denied list states; scope change cancels a held detail read', async ({
  page,
}) => {
  let listStatus = 503;
  await page.route(list, (route) =>
    route.fulfill({
      status: listStatus,
      json: { items: [], next_after: null },
    }),
  );
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let detailReads = 0;
  await page.route(`**${ownerDetail}`, async (route) => {
    ++detailReads;
    await held;
    await route.fulfill({ json: last }).catch(() => {});
  });
  await connect(page);
  await page.getByRole('link', { name: 'Master data', exact: true }).click();
  await page
    .getByRole('link', { name: 'Business partners', exact: true })
    .click();
  const status = page.getByRole('main').getByRole('status');
  await expect(status).toHaveText(
    'Master Data could not provide business partners. Try again later.',
  );
  listStatus = 200;
  await page.getByRole('button', { name: 'Retry partner list' }).click();
  await expect(status).toHaveText('No partners match this filter.');
  listStatus = 403;
  await page.getByLabel('Role', { exact: true }).selectOption('supplier');
  await expect(status).toHaveText(
    'This organization does not grant access to business partners.',
  );
  const read = page.waitForRequest(`**${ownerDetail}`);
  const aborted = page.waitForEvent(
    'requestfailed',
    (request) => new URL(request.url()).pathname === ownerDetail,
  );
  try {
    await page.getByRole('main').evaluate((_main, target) => {
      // Same-document routing through a normal click is exercised above; this
      // fixture starts the direct route without replacing the verified session.
      history.pushState({}, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, scopedDetail);
    await read;
    await page
      .getByLabel('Company and organization')
      .selectOption({ index: 1 });
    await expect(status).toHaveText(
      /Select the company and organization from the link/,
    );
    await aborted;
    await expect(page.getByRole('heading', { name: last.name })).toHaveCount(0);
    expect(detailReads).toBe(1);
    await page.getByRole('main').evaluate(
      (_main, target) => {
        history.pushState({}, '', target);
        window.dispatchEvent(new PopStateEvent('popstate'));
      },
      scopedDetail.replace(organization, foreignOrganization),
    );
    await expect(status).toHaveText(
      /does not identify a company and organization where you have permission/,
    );
    expect(detailReads).toBe(1);
  } finally {
    release();
  }
});
