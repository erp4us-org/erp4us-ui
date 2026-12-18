import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { forgetWorkspaceSignIn } from './support/preview-browser';
import { recordReturnTarget } from '../src/record-links';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherTenant = '7ce39b13-bd32-46be-8cf5-e2f2341dd853';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const order = '242a290f-4bbc-438e-aefe-e3697a8bcd16';
const line = 'f77b278a-9b67-4c7e-b8ca-04ce05e84fb8';
const query = `tenant=${tenant}&organization=${organization}`;
const reservation = `/sales/orders/${order}/reservations/${line}?${query}`;
const allocation = `/sales/orders/${order}/warehouse-allocation/${line}`;
const ownerReservation = `/v1/inventory/reservations/${order}/${line}`;
const article = `/products/${order}`;
const draft = `/purchase-drafts/${order}`;
const quote = `/supplier-quote-drafts/${order}`;
const purchases = '/purchase-orders';
const numberedPurchase = `${purchases}/PO-00000001`;
const historicalPurchase = `${purchases}/${order}`;
const boms = '/manufacturing/boms';
const bomRevision = `${boms}/MACHINE-A/A`;
const planId = 'bab4121a-fff3-4f06-ba4a-0f38e73bbd51';
const planPath = `/material-plans/${order}/${line}/${planId}`;
const planBookmark = `${planPath}?${query}`;
const ownerPlan = `${ownerReservation}/material-plan`;
const checkpointPath = `/receipt-checkpoints/${order}/${line}/${planId}/${otherTenant}/${otherOrganization}`;
const checkpointBookmark = `${checkpointPath}?${query}`;
const classification = '/products/classifications';
const newAttribute = `${classification}/attributes/new`;
const newClass = `${classification}/new`;
const successor = `${classification}/${order}/revisions/1/new`;

test('sign-in return targets accept only supported routes and validated record scope', () => {
  for (const target of [
    '/products',
    '/partners',
    '/search',
    `/search/results?${query}&q=motor&type=articles&lifecycle=active&preferred=no&articleSort=name`,
    '/sales/orders',
    purchases,
    ...[purchases, numberedPurchase, historicalPurchase].map(
      (path) => `${path}?${query}`,
    ),
    boms,
    `${boms}?${query}&q=machine`,
    `${boms}?${query}&sku=MACHINE-A`,
    ...[
      bomRevision,
      `${bomRevision}/structure`,
      `${boms}/article/MACHINE-A`,
      `${boms}/where-used/DRIVE/A`,
    ].map((path) => `${path}?${query}`),
    article,
    draft,
    `${draft}?${query}`,
    `${quote}?${query}`,
    `/partners/${order}?${query}`,
    `/partners/${order}?${query}&role=supplier`,
    `/partners?${query}&role=customer`,
    reservation,
    `${allocation}?${query}`,
    planBookmark,
    checkpointBookmark,
    newAttribute,
    newClass,
    ...[newAttribute, newClass, successor].map((path) => `${path}?${query}`),
  ]) {
    expect(recordReturnTarget(target)).toBe(target);
  }
  for (const target of [
    `//example.test${article}`,
    `/products;id=${order}`,
    `/auth/callback`,
    ...[
      'q=private+search',
      'q=ghp_fixture_example_only',
      'q=motor%0A',
      'q=motor&q=gearbox',
      'q=motor&prompt=example',
      'q=motor&type=unknown',
      'q=motor&preferred=false',
      'q=motor&organization=extra',
      'q=motor#fragment',
    ].map((options) => `/search/results?${query}&${options}`),
    `${draft};preview=true?${query}`,
    `${draft}?tenant=${tenant}`,
    `${draft}?${query}&role=supplier`,
    `${draft}?${query}&organization=${organization}`,
    `${draft}?${query}&token=example`,
    quote,
    `${quote}?tenant=${tenant}`,
    `${quote}?${query}&review_token=example`,
    `${quote}?${query}&tenant=${otherTenant}`,
    `${quote}?${query}#history`,
    `/supplier-quote-drafts/not-a-uuid?${query}`,
    `/purchase-drafts/00000000-0000-0000-0000-000000000000?${query}`,
    `/purchase-drafts/${order.toUpperCase()}?${query}`,
    numberedPurchase,
    historicalPurchase,
    `${numberedPurchase}?tenant=${tenant}`,
    `${historicalPurchase}?${query}&organization=${otherOrganization}`,
    `${numberedPurchase}?${query}&sku=FILTER`,
    `${numberedPurchase};edit=true?${query}`,
    `${purchases}/PO-0000001?${query}`,
    `${boms}?q=machine`,
    `${boms}?${query}&q=machine&sku=MACHINE-A`,
    `${bomRevision}?tenant=${tenant}`,
    `${bomRevision}?${query}&q=machine`,
    `${bomRevision}/release?${query}`,
    `/v1/procurement/manual-drafts/${order}?${query}`,
    `${article}?token=example`,
    `${article}?${query}&q=private+search`,
    `/partners/${order}?${query}&q=private+search`,
    `/partners?${query}&role=customer&q=private+search`,
    `/partners?${query}&role=customer&role=supplier`,
    `/partners?${query}&role=unknown`,
    `/partners?role=customer`,
    `${article}?${query}&role=customer`,
    `/partners/not-a-uuid?${query}`,
    `${article}?${query}&organization=${organization}`,
    `${article}?tenant=${tenant}`,
    `${reservation}#section`,
    allocation,
    `${allocation}?${query}&warehouse=${order}`,
    `${allocation}?${query}#review`,
    planPath,
    `${planPath}?tenant=${tenant}`,
    `${planBookmark}&token=example`,
    `${planBookmark}#section`,
    planBookmark.replace(planId, 'invalid'),
    planBookmark.replace(planId, `${planId};edit=true`),
    checkpointPath,
    `${checkpointBookmark}&receipt=${order}`,
    `${checkpointBookmark}#lot`,
    `${checkpointPath}?tenant=${tenant}`,
    `${checkpointBookmark}&tenant=${otherTenant}`,
    checkpointBookmark.replace(planId, `${planId};post=true`),
    checkpointBookmark.replace(otherOrganization, 'not-a-line-id'),
    successor,
    successor.replace('/1/new', '/2147483647/new') + `?${query}`,
    successor.replace('/1/new', '/01/new') + `?${query}`,
    successor.replace(order, 'not-a-class-id') + `?${query}`,
    `${classification}/attributes/new/extra?${query}`,
    ...[newAttribute, newClass, successor].flatMap((path) => [
      `https://example.test${path}?${query}`,
      `${path};draft=example?${query}`,
      `${path}?tenant=${tenant}`,
      `${path}?${query}&tenant=${otherTenant}`,
      `${path}?${query}&draft=example`,
      `${path}?${query}&view=canonical`,
      `${path}?${query}#section`,
    ]),
  ]) {
    expect(recordReturnTarget(target)).toBeNull();
  }
});

const savedPlan = {
  id: planId,
  order_id: order,
  line_id: line,
  warehouse_id: '90909090-9090-4090-8090-909090909090',
  source_event_id: '6ed2ef3a-ebe6-4748-81d1-ca06399fd826',
  sku: 'LINK-RECORD',
  product_revision: 'A',
  created_at: '2026-12-05T13:00:00Z',
  pieces: '4',
  unit: 'EA',
  production: [
    {
      sku: 'LINK-RECORD',
      revision: 'A',
      requested: '4',
      reserved: '0',
      uncovered: '4',
    },
  ],
  materials: [
    {
      sku: 'LINK-PART',
      revision: null,
      requested: '20',
      reserved: '8',
      uncovered: '12',
    },
  ],
};

test('fixture: a saved material plan link restores scoped evidence with history and sign-in return', async ({
  page,
}) => {
  const permissions = [
    'inventory.material-plan.read',
    'inventory.reservation.read',
  ];
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions },
        ],
      },
    }),
  );
  const requests: string[] = [];
  await page.route('**/v1/inventory/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(`${request.method()} ${path}`);
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (path === ownerPlan) return route.fulfill({ json: savedPlan });
    if (path === ownerReservation)
      return route.fulfill({
        json: { ...savedPlan, requested: '4', reserved: '0', outstanding: '4' },
      });
    return route.fulfill({ status: 404 });
  });
  await connectStockReader(page, 'synthetic-plan-reader');
  await page.evaluate((path) => {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, reservation);
  const link = page.getByRole('link', { name: 'Open saved material plan' });
  await expect(link).toHaveAttribute('href', planBookmark);
  await link.press('Enter');
  await expect(page).toHaveURL(planBookmark);
  const main = page.getByRole('main');
  const material = main.getByRole('row', { name: /^LINK-PART/ });
  await expect(material.getByRole('cell')).toHaveText([
    '20 EA',
    '8 EA',
    '12 EA',
  ]);
  await expect(main).toContainText(planId);
  await page.goBack();
  await expect(link).toBeVisible();
  await page.goForward();
  await expect(material).toBeVisible();
  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(main).toContainText('Sign in through Workspace access');
  await expect(material).toHaveCount(0);
  await signInFromRecord(page);
  await expect(page).toHaveURL(planBookmark);
  await expect(material).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Plan and reserve materials' }),
  ).toHaveCount(0);
  expect(requests).toEqual([
    `GET ${ownerReservation}`,
    `GET ${ownerPlan}`,
    `GET ${ownerPlan}/procurement-handoff`,
    `GET ${ownerPlan}`,
    `GET ${ownerReservation}`,
    `GET ${ownerPlan}`,
    `GET ${ownerPlan}/procurement-handoff`,
    `GET ${ownerPlan}`,
    `GET ${ownerPlan}`,
  ]);
  await page.setViewportSize({ width: 360, height: 800 });
  const helpEn = page.getByRole('button', { name: 'View help' });
  await helpEn.press('Enter');
  const guideEn = page.getByRole('complementary', {
    name: 'Help with saved material plans',
  });
  await expect(guideEn).toContainText(
    'Physical stock includes reserved pieces.',
  );
  await expect(guideEn).toContainText('The shortage is the uncovered quantity');
  await expect(guideEn).toContainText(
    'To make and To buy are recommendations.',
  );
  await expect(main).toContainText(
    'Current availability and build readiness are unknown',
  );
  await page.keyboard.press('Escape');
  await expect(helpEn).toBeFocused();
  await setWorkspaceLanguage(page, 'de');
  await expect(
    main.getByRole('heading', { name: 'Gespeicherter Materialplan' }),
  ).toBeVisible();
  await expect(
    main.getByRole('table', { name: 'Materialbedarf' }),
  ).toBeVisible();
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', {
    name: 'Hilfe zu gespeicherten Materialplänen',
  });
  await expect(
    guide.getByRole('heading', {
      name: 'Hilfe zu gespeicherten Materialplänen',
    }),
  ).toBeFocused();
  await expect(guide).toContainText('Die ungedeckte Menge ist die Fehlmenge');
  await expect(guide).toContainText(
    'Der freie Bestand ist der nicht reservierte Teil.',
  );
  await expect(guide).toContainText(
    'Wie viel aktuell frei ist, bleibt unbekannt.',
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
});

test('fixture: material plan reads require the exact verified scope and discard obsolete evidence', async ({
  page,
}) => {
  const permissions = ['inventory.material-plan.read'];
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions },
          {
            tenant_id: otherTenant,
            organization_id: otherOrganization,
            permissions,
          },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: [],
          },
        ],
      },
    }),
  );
  const requests: string[] = [];
  let respond = (route: Route) => route.fulfill({ json: savedPlan });
  await page.route(`**${ownerPlan}`, (route) => {
    const request = route.request();
    requests.push(request.method());
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    return respond(route);
  });
  await connectStockReader(page, 'synthetic-plan-only-reader');
  const main = page.getByRole('main');
  const picker = page.getByLabel('Company and organization');
  const navigate = (path: string) =>
    page.evaluate((target) => {
      history.pushState(null, '', target);
      dispatchEvent(new PopStateEvent('popstate'));
    }, path);
  for (const invalid of [
    planBookmark.replace(tenant, otherTenant),
    planBookmark.replace(organization, otherOrganization),
    `${planBookmark}&organization=${organization}`,
    `${planBookmark}&extra=1`,
    planPath,
    planBookmark.replace(line, 'invalid'),
    planBookmark.replace(planId, `${planId};edit=true`),
  ]) {
    await navigate(invalid);
    await expect(main).toContainText(
      'where you have permission to open this record',
    );
  }
  await picker.selectOption('1');
  await navigate(planBookmark);
  await expect(main).toContainText(
    'Select the company and organization from the link',
  );
  expect(requests).toEqual([]);

  for (const [status, message] of [
    [403, 'Inventory denied access'],
    [404, 'Inventory has no saved material plan'],
    [503, 'Inventory could not supply verified material plan data'],
  ] as const) {
    respond = (route) => route.fulfill({ status });
    await picker.selectOption('0');
    await expect(main).toContainText(message);
    await picker.selectOption('1');
  }
  respond = (route) =>
    route.fulfill({ json: { ...savedPlan, id: otherOrganization } });
  await picker.selectOption('0');
  await expect(main).toContainText('Inventory returned a different plan');
  await expect(main.getByRole('table')).toHaveCount(0);
  await picker.selectOption('1');
  respond = (route) =>
    route.fulfill({ json: { ...savedPlan, line_id: otherOrganization } });
  await picker.selectOption('0');
  const retry = main.getByRole('button', { name: 'Retry reading the plan' });
  await expect(retry).toBeVisible();
  respond = (route) => route.fulfill({ json: savedPlan });
  await retry.press('Enter');
  await expect(main.getByRole('row', { name: /^LINK-PART/ })).toBeVisible();
  await expect(
    main.getByRole('link', { name: 'Check reservation' }),
  ).toHaveCount(0);
  await picker.selectOption('1');
  await expect(main.getByRole('table')).toHaveCount(0);

  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  respond = async (route) => {
    await delayed;
    await route.fulfill({ json: savedPlan }).catch(() => {});
  };
  const requested = page.waitForRequest(`**${ownerPlan}`);
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => new URL(request.url()).pathname === ownerPlan,
  });
  try {
    await picker.selectOption('0');
    await requested;
    await picker.selectOption('1');
    await aborted;
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
    await expect(main.getByRole('table')).toHaveCount(0);
  } finally {
    release();
  }
  expect(requests).toEqual(Array<string>(7).fill('GET'));
});

async function signInFromRecord(page: Page) {
  await openWorkspaceAccess(page);
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
}

test('a direct reservation link waits for its verified company and organization and only reads', async ({
  page,
}) => {
  const permissions = [
    'inventory.reservation.read',
    'inventory.material-plan.read',
    'inventory.material-plan.create',
    'manufacturing.plan.read',
  ];
  let permitted = true;
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: otherTenant,
            organization_id: otherOrganization,
            permissions,
          },
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: permitted ? permissions : [],
          },
        ],
      },
    }),
  );
  const reads: string[] = [];
  await page.route(
    new RegExp(`${ownerReservation}(?:/material-plan)?$`),
    (route) => {
      const request = route.request();
      expect(request.method()).toBe('GET');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      const path = new URL(request.url()).pathname;
      reads.push(path);
      return path === ownerReservation
        ? route.fulfill({
            json: {
              order_id: order,
              line_id: line,
              warehouse_id: '90909090-9090-4090-8090-909090909090',
              source_event_id: '6ed2ef3a-ebe6-4748-81d1-ca06399fd826',
              sku: 'LINK-RECORD',
              product_revision: 'A',
              requested: '4',
              reserved: '1',
              outstanding: '3',
              unit: 'EA',
            },
          })
        : route.fulfill({ status: 404 });
    },
  );
  await connectStockReader(page, 'synthetic-reservation-reader');
  // Opening a link in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.goto(reservation);
  const heading = page.getByRole('heading', { name: 'LINK-RECORD · A' });
  await expect(page.getByRole('main')).toContainText(
    'You do not have permission to read reservations',
  );
  expect(reads).toEqual([]);
  await signInFromRecord(page);
  await expect(page).toHaveURL(reservation);
  await expect(page.getByRole('main')).toContainText(
    'Select the company and organization from the link',
  );
  expect(reads).toEqual([]);
  const scope = page.getByLabel('Company and organization');
  await expect(scope).toHaveValue('0');
  await scope.selectOption('1');
  await expect(heading).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Plan and reserve materials' }),
  ).toBeVisible();
  await expect
    .poll(() => reads)
    .toEqual([ownerReservation, `${ownerReservation}/material-plan`]);

  await scope.selectOption('0');
  await expect(heading).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Plan and reserve materials' }),
  ).toHaveCount(0);
  permitted = false;
  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await signInFromRecord(page);
  await expect(page).toHaveURL(reservation);
  await expect(page.getByRole('main')).toContainText(
    'where you have permission to open this record',
  );
  await scope.selectOption('1');
  await expect(heading).toHaveCount(0);
  expect(reads).toHaveLength(2);
});
