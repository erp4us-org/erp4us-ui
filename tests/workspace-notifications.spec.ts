import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { forgetWorkspaceSignIn } from './support/preview-browser';
import { captureDesignReference } from './support/design-reference';
import {
  connectStockReader,
  stubWorkspaceSignIn,
} from './support/stock-threshold-signin';
import {
  holdWorkspaceAccessOnLoad,
  openWorkspaceAccess,
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const actor = '77ced91e-b988-4121-a4ed-f77055df87f5';
const alternateActor = 'f27a430b-02c0-45c5-a0c7-d11fa333a3c8';
const token = 'synthetic-notification-planner';
const alternateToken = 'synthetic-second-notification-planner';
const permissions = ['inventory.material-plan.read', 'manufacturing.plan.read'];
const inbox = '/v1/workspace/notifications';
const notificationRoutes = /\/v1\/workspace\/notifications(?:[/?]|$)/;
const order = '2e6ac071-5ea3-4013-b22d-f7bd0f886ee2';
const line = '690384c2-60fe-4580-b5c5-fe2cda477076';
const plan = 'a0b27e25-aa17-423c-b2b6-d412b1e60356';
const materialPlanPath = `/v1/inventory/reservations/${order}/${line}/material-plan`;
const evidencePath = `${materialPlanPath}/${plan}/shortages`;
const evidenceLink = `/material-shortages/${order}/${line}/${plan}?tenant=${tenant}&organization=${organization}`;
const notification = {
  id: '90bb7e26-c3e8-49e9-969f-f64af9f08f5f',
  code: 'inventory.material-shortage',
  category: 'business-alert',
  severity: 'warning',
  occurredAt: '2026-12-11T10:00:00.123Z',
  correlationId: '4d0c03e9-cc27-41a3-a6a2-9605cdfcd1fc',
  parameters: { uncoveredMaterials: 1 },
  evidence: {
    kind: 'frozen-material-shortages',
    orderId: order,
    lineId: line,
    planId: plan,
    path: evidencePath,
  },
};

async function session(page: Page) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id:
          route.request().headers()['authorization'] ===
          `Bearer ${alternateToken}`
            ? alternateActor
            : actor,
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions },
          {
            tenant_id: other,
            organization_id: organization,
            tenant_name: 'Other company',
            permissions,
          },
          {
            tenant_id: tenant,
            organization_id: other,
            organization_name: 'Restricted team',
            permissions: ['inventory.material-plan.read'],
          },
        ],
      },
    }),
  );
}

const badge = (page: Page) => page.locator('#workspace-notification-count');
const toggle = (page: Page) =>
  page.getByRole('contentinfo').getByRole('button', {
    name: /^(Notifications|Benachrichtigungen)(?: [\d.,]+\+?)?$/,
  });
const drawer = (page: Page) =>
  page.getByRole('dialog', { name: /^(Notifications|Benachrichtigungen)$/ });
const entry = (page: Page, title = /^(Material shortage|Materialengpass)/) =>
  drawer(page).getByRole('link', { name: title });

test('fixture: opens frozen evidence and changes only the signed-in actor’s notification state', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const states = new Map<string, 'unread' | 'read' | 'acknowledged'>();
  const writes: unknown[] = [];
  async function ownerFixture(view: Page) {
    await session(view);
    await view.route(notificationRoutes, (route) => {
      const request = route.request();
      const headers = request.headers();
      const bearer = headers['authorization'];
      expect([`Bearer ${token}`, `Bearer ${alternateToken}`]).toContain(bearer);
      if (headers['x-erp4us-tenant'] === other)
        return route.fulfill({ status: 403 });
      expect(headers['x-erp4us-tenant']).toBe(tenant);
      expect(headers['x-erp4us-organization']).toBe(organization);
      expect(headers['cookie']).toBeUndefined();
      const { pathname, searchParams } = new URL(request.url());
      const state = states.get(bearer) ?? 'unread';
      if (pathname === `${inbox}/count`)
        return route.fulfill({
          json: {
            unread: Number(state === 'unread'),
            total: 1,
            truncated: false,
          },
        });
      if (pathname === inbox) {
        expect(request.method()).toBe('GET');
        expect(searchParams.get('limit')).toBe('25');
        expect(searchParams.get('include')).toBe('all');
        return route.fulfill({
          json: { items: [{ ...notification, state }], nextCursor: null },
        });
      }
      expect(pathname).toBe(`${inbox}/${notification.id}/state`);
      expect(request.method()).toBe('PUT');
      const body: unknown = request.postDataJSON();
      writes.push(body);
      states.set(bearer, writes.length === 1 ? 'read' : 'acknowledged');
      return route.fulfill({ status: 204 });
    });
  }
  await ownerFixture(page);
  let evidenceReads = 0;
  await page.route(`**${evidencePath}`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    evidenceReads++;
    return route.fulfill({
      json: {
        basis: 'frozen_net_plan',
        order_id: order,
        line_id: line,
        plan_id: plan,
        material_plan_path: materialPlanPath,
        current_allocation: 'not_evaluated',
        expected_open_purchase_supply: 'not_evaluated',
        unit: 'EA',
        sku: 'FIX-MOTOR',
        product_revision: 'A',
        created_at: notification.occurredAt,
        source_event_id: notification.correlationId,
        shortages: [
          {
            sku: 'FIX-PLATE',
            requested: '20',
            reserved: '8',
            uncovered: '12',
            parent_paths: null,
          },
        ],
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectStockReader(page, token, undefined, {
    workspaceNotifications: true,
  });
  await expect(badge(page)).toHaveText('1 unread');
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  // Centred like the search; the first entry takes focus and opens its record.
  const evidence = entry(page);
  await expect(evidence).toBeFocused();
  await expect(evidence).toHaveAttribute('href', evidenceLink);
  await expect(evidence).toHaveAccessibleName(
    /^Material shortage 1 uncovered material in the saved plan\. .* · Unread$/,
  );
  await expect(
    drawer(page).getByRole('region', { name: 'To do · 1' }),
  ).toContainText('Material shortage');
  const box = await drawer(page).boundingBox();
  expect(box && Math.round(box.x + box.width / 2)).toBe(720);
  await captureDesignReference(page, testInfo, 'shortage-inbox-desktop');
  await page.keyboard.press('Escape');
  await expect(toggle(page)).toBeFocused();
  await expect(badge(page)).toHaveText('1 unread');
  await toggle(page).press('Enter');
  await evidence.press('Enter');
  await expect(page).toHaveURL(evidenceLink);
  await expect(drawer(page)).toBeHidden();
  await expect(page.getByText('FIX-PLATE', { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
  await expect(badge(page)).toHaveText('1 unread');
  await captureDesignReference(page, testInfo, 'shortage-frozen-evidence');

  await toggle(page).press('Enter');
  await drawer(page)
    .getByRole('button', { name: 'Mark as read' })
    .press('Enter');
  await expect(evidence).toHaveAccessibleName(/ · Read$/);
  await expect(drawer(page)).toContainText('Marked as read for you.');
  await expect(badge(page)).toHaveText('0 unread');
  await drawer(page)
    .getByRole('button', { name: 'Mark as done', exact: true })
    .press('Enter');
  const done = drawer(page).getByRole('region', { name: 'Done · 1' });
  await expect(done.getByRole('link', { name: / · Done$/ })).toBeFocused();
  await expect(
    drawer(page).getByRole('region', { name: /^To do/ }),
  ).toHaveCount(0);
  await expect(done.getByRole('button', { name: 'Mark as done' })).toHaveCount(
    0,
  );
  expect(writes).toEqual([{ state: 'read' }, { state: 'acknowledged' }]);
  expect(evidenceReads).toBe(1);

  const second = await browser.newContext({ baseURL });
  try {
    const secondPage = await second.newPage();
    await ownerFixture(secondPage);
    await connectStockReader(secondPage, alternateToken, undefined, {
      workspaceNotifications: true,
    });
    await expect(badge(secondPage)).toHaveText('1 unread');
    await toggle(secondPage).press('Enter');
    await expect(entry(secondPage)).toHaveAccessibleName(/ · Unread$/);
  } finally {
    await second.close();
  }

  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await openWorkspaceAccess(page);
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(page).toHaveURL(evidenceLink);
  await expect(page.getByText('FIX-PLATE', { exact: true })).toBeVisible();
  await page.getByLabel('Company and organization').selectOption('1');
  await expect(page.getByText('FIX-PLATE', { exact: true })).toHaveCount(0);
  expect(evidenceReads).toBe(2);
});

test('fixture: loads more by the owner cursor and keeps the mobile German popup keyboard accessible', async ({
  page,
}, testInfo) => {
  await session(page);
  await page.route(notificationRoutes, (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith('/count'))
      return route.fulfill({
        json: { total: 1000, unread: 1000, truncated: true },
      });
    expect(pathname).toBe(inbox);
    const cursor = searchParams.get('cursor');
    if (cursor === null)
      return route.fulfill({
        json: {
          items: [{ ...notification, state: 'unread' }],
          nextCursor: 'opaque+/?=',
        },
      });
    expect(cursor).toBe('opaque+/?=');
    return route.fulfill({
      json: {
        items: [
          {
            ...notification,
            id: '39a058bb-9db1-461a-916c-d5dc5712f8bd',
            state: 'read',
            parameters: { uncoveredMaterials: 2 },
          },
        ],
        nextCursor: null,
      },
    });
  });
  await page.setViewportSize({ width: 360, height: 780 });
  await connectStockReader(page, token, undefined, {
    workspaceNotifications: true,
  });
  await setWorkspaceLanguage(page, 'de');
  await personalSettings(page).click();
  await page.getByLabel('Farbschema').selectOption('dark');
  await personalSettings(page).click();
  await expect(badge(page)).toHaveText('1.000 ungelesen (letzte 1.000)');
  await expect(toggle(page)).toHaveAccessibleName('Benachrichtigungen 1.000+');
  await expect(toggle(page)).toHaveAccessibleDescription(
    '1.000 ungelesen (letzte 1.000)',
  );
  await toggle(page).scrollIntoViewIfNeeded();
  await expect(
    toggle(page).getByText('1.000+', { exact: true }),
  ).toBeInViewport();
  expect(
    await page
      .getByRole('contentinfo')
      .evaluate((footer) => footer.getBoundingClientRect().height),
  ).toBeLessThanOrEqual(64);
  await captureDesignReference(page, testInfo, 'shortage-footer-mobile-de');
  await toggle(page).press('Enter');
  await expect(
    drawer(page).getByText(
      '1 Material im gespeicherten Plan ist nicht gedeckt.',
    ),
  ).toBeVisible();
  // Phones get a full-height sheet.
  expect(await drawer(page).boundingBox()).toMatchObject({
    y: 0,
    height: 780,
  });
  const more = drawer(page).getByRole('button', { name: 'Weitere anzeigen' });
  await more.press('Enter');
  await expect(
    drawer(page).getByText(
      '2 Materialien im gespeicherten Plan sind nicht gedeckt.',
    ),
  ).toBeVisible();
  await expect(
    drawer(page).getByText(
      '1 Material im gespeicherten Plan ist nicht gedeckt.',
    ),
  ).toBeVisible();
  await expect(more).toHaveCount(0);
  // Arrow keys move between entries as in the search.
  await entry(page).first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(entry(page).nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(entry(page).first()).toBeFocused();
  expect(
    await drawer(page).evaluate((panel) => panel.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await captureDesignReference(page, testInfo, 'shortage-inbox-mobile-de');
  await page.keyboard.press('Escape');
  await expect(toggle(page)).toBeFocused();
});

test('fixture: distinguishes unknown, disabled, denied, unavailable and empty and cancels stale reads', async ({
  page,
}) => {
  await session(page);
  let countRequests = 0;
  let outage = false;
  const heldReads: string[] = [];
  let hold: Promise<void> | undefined;
  let release: (() => void) | undefined;
  await page.route(notificationRoutes, async (route) => {
    const headers = route.request().headers();
    const { pathname, search } = new URL(route.request().url());
    // Every member may ask; the owner denies scopes outside its company.
    if (
      headers['x-erp4us-tenant'] === other ||
      headers['x-erp4us-organization'] === other
    )
      return route.fulfill({ status: 403 });
    expect(headers['x-erp4us-organization']).toBe(organization);
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    if (pathname.endsWith('/count')) countRequests++;
    if (hold) {
      heldReads.push(pathname + search);
      await hold;
    }
    if (outage) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: pathname.endsWith('/count')
        ? { total: 0, unread: 0, truncated: false }
        : { items: [], nextCursor: null },
    });
  });
  await connectStockReader(page, token);
  await expect(badge(page)).toHaveText('Notifications disabled');
  await toggle(page).press('Enter');
  await expect(drawer(page).getByText('Notifications disabled')).toBeVisible();
  expect(countRequests).toBe(0);
  await page.keyboard.press('Escape');

  await stubWorkspaceSignIn(page, token, undefined, {
    workspaceNotifications: true,
  });
  await holdWorkspaceAccessOnLoad(page);
  await page.goto('/local-access');
  await expect(badge(page)).toHaveText('Sign in to check notifications');
  await toggle(page).press('Enter');
  await expect(
    drawer(page).getByText('Sign in to check notifications'),
  ).toBeVisible();
  expect(countRequests).toBe(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(badge(page)).toHaveText('0 unread');
  await toggle(page).press('Enter');
  await expect(
    drawer(page).getByText('No retained notifications in this scope.'),
  ).toBeVisible();
  outage = true;
  const refresh = drawer(page).getByRole('button', {
    name: 'Refresh notifications',
  });
  await refresh.click();
  await expect(
    drawer(page).getByText('Notifications unavailable'),
  ).toBeVisible();
  await expect(badge(page)).toHaveText('Notifications unavailable');

  const listPath = `${inbox}?limit=25&include=all`;
  const countPath = `${inbox}/count?include=all`;
  // A held Playwright route can delay requestfailed. Fetch signals expose
  // cancellation immediately and distinguish it from the request timeout.
  const signals = await page.evaluateHandle(
    ({ listPath, countPath, tenant }) => {
      const observed = new Map<string, AbortSignal>();
      const fetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const signal = init?.signal;
        if (
          signal &&
          (input === listPath || input === countPath) &&
          new Headers(init?.headers).get('x-erp4us-tenant') === tenant
        )
          observed.set(input, signal);
        return fetch(input, init);
      };
      return observed;
    },
    { listPath, countPath, tenant },
  );
  outage = false;
  hold = new Promise((resolve) => {
    release = resolve;
  });
  const abortReason = (path: string) =>
    signals.evaluate(
      (observed, path) => observed.get(path)?.reason?.name,
      path,
    );
  try {
    await refresh.click();
    await expect
      .poll(() => [...heldReads].sort())
      .toEqual([countPath, listPath]);
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toBeHidden();
    await expect.poll(() => abortReason(listPath)).toBe('AbortError');
    expect(await abortReason(countPath)).toBeUndefined();
    await page.getByLabel('Company and organization').selectOption('1');
    await expect.poll(() => abortReason(countPath)).toBe('AbortError');
  } finally {
    release?.();
    await signals.dispose();
  }
  await expect(badge(page)).toHaveText('Notifications access denied');
  await toggle(page).press('Enter');
  await expect(
    drawer(page).getByText('Notifications access denied'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  const before = countRequests;
  await page.getByLabel('Company and organization').selectOption('2');
  await expect(badge(page)).toHaveText('Notifications access denied');
  expect(countRequests).toBe(before);
});

test('fixture: shows derived record notifications in German with their links and falls back for unknown codes', async ({
  page,
}) => {
  await session(page);
  const salesOrder = 'a3a9ad5c-2a4f-4c55-9f7d-0c1f6b7d3e11';
  const mail = 'b6c1d0e4-77e2-4d0b-8a3f-2e9c4f1a5d22';
  const exportRun = 'c9d2e1f0-1b3a-4c5d-9e8f-7a6b5c4d3e33';
  const derived = (
    id: string,
    code: string,
    severity: string,
    occurredAt: string,
    title: object,
    record: object,
    detail?: object,
  ) => ({
    id,
    code,
    category: 'task',
    severity,
    occurredAt,
    title,
    ...(detail ? { detail } : {}),
    record,
    state: 'unread',
  });
  await page.route(notificationRoutes, (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    expect(searchParams.get('include')).toBe('all');
    if (pathname.endsWith('/count'))
      return route.fulfill({ json: { total: 5, unread: 5, truncated: false } });
    return route.fulfill({
      json: {
        items: [
          derived(
            'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e501',
            'sales-order.blocked',
            'warning',
            '2026-12-11T12:00:00Z',
            {
              key: 'notification.sales-order.blocked',
              params: { order: 'SO-00000042', customer: 'Synthetic Machines' },
              text: 'Order SO-00000042 of Synthetic Machines is blocked',
            },
            { kind: 'sales-order', id: salesOrder, number: 'SO-00000042' },
            {
              key: 'sales-order.reason.late',
              params: { due_date: '2026-12-10' },
              text: 'The delivery date 2026-12-10 has passed.',
            },
          ),
          derived(
            'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e502',
            'mail.high-priority',
            'warning',
            '2026-12-11T11:00:00Z',
            {
              key: 'notification.mail.high-priority',
              params: { from: 'buyer@example.com', subject: 'Urgent change' },
              text: 'High-priority mail from buyer@example.com: Urgent change',
            },
            { kind: 'mail', id: mail },
          ),
          derived(
            'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e503',
            'task.taken-over',
            'info',
            '2026-12-11T10:00:00Z',
            {
              key: 'notification.task.taken-over',
              params: { person: 'Kim Example' },
              text: 'Kim Example took over a task of your area',
            },
            { kind: 'sales-order', id: salesOrder },
            {
              key: 'task.sales-order-confirm',
              params: { customer: 'Synthetic Machines' },
              text: 'Confirm the order of Synthetic Machines',
            },
          ),
          derived(
            'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e504',
            'export.finished',
            'info',
            '2026-12-11T09:00:00Z',
            {
              key: 'notification.export.finished',
              params: { from: '2026-11-01', to: '2026-11-30', invoices: '1' },
              text: 'The export of 1 invoices from 2026-11-01 to 2026-11-30 is ready',
            },
            { kind: 'sales-invoice-export', id: exportRun },
          ),
          derived(
            'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e505',
            'future.kind',
            'notice',
            '2026-12-11T08:00:00Z',
            {
              key: 'notification.future.kind',
              params: {},
              text: 'Something new',
            },
            { kind: 'future-record', id: exportRun },
          ),
        ],
        nextCursor: null,
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectStockReader(page, token, undefined, {
    workspaceNotifications: true,
  });
  await setWorkspaceLanguage(page, 'de');
  await expect(badge(page)).toHaveText('5 ungelesen');
  await toggle(page).press('Enter');
  const scope = `tenant=${tenant}&organization=${organization}`;
  const todo = drawer(page).getByRole('region', { name: 'Zu erledigen · 2' });
  await expect(
    todo.getByRole('link', {
      name: /^Auftrag SO-00000042 von Synthetic Machines ist blockiert Der Liefertermin 10\.12\. ist überschritten\./,
    }),
  ).toHaveAttribute('href', `/sales/orders/${salesOrder}/file?${scope}`);
  await expect(
    todo.getByRole('link', { name: /^Dringende Mail von buyer@example\.com/ }),
  ).toHaveAttribute('href', `/documents/mail/${mail}?${scope}`);
  const info = drawer(page).getByRole('region', { name: 'Info · 3' });
  await expect(
    info.getByRole('link', {
      name: /^Kim Example hat eine Aufgabe Ihres Bereichs übernommen Auftrag von Synthetic Machines bestätigen/,
    }),
  ).toBeVisible();
  await expect(
    info.getByRole('link', {
      name: /^Der Export von 1 Rechnung vom 01\.11\. bis 30\.11\. ist fertig/,
    }),
  ).toHaveAttribute('href', `/finance/tax-advisor-export?${scope}`);
  // A code this UI does not know shows the owner's text, without a link.
  await expect(info).toContainText('Something new');
  await expect(info.getByRole('link', { name: /^Something new/ })).toHaveCount(
    0,
  );
});
