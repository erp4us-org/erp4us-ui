import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route } from '@playwright/test';
import { openAdministrationArea } from './support/administration';
import { capture, test } from './support/ui-audit';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const runtime = 'platform.runtime.read';
const logs = 'platform.logs.read';
const health = 'platform.health.read';
const tenantGrant = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
  permissions: ['tenant.admin', health, runtime, logs], // Tenant claims must never open platform panels.
};
const sessions = {
  tenant: { grants: [tenantGrant], platform_permissions: [] },
  buyer: businessSession('procurement.manual-draft.read'),
  sales: businessSession('sales.order.read'),
  planner: businessSession('inventory.material-plan.read'),
  warehouse: businessSession('inventory.purchase-receipt.read'),
  monitor: { grants: [], platform_permissions: [health] },
  runtime: { grants: [], platform_permissions: [runtime] },
  logs: { grants: [], platform_permissions: [logs] },
  operator: {
    grants: [
      tenantGrant,
      {
        ...tenantGrant,
        organization_id: 'f9503f4e-3031-4759-8386-468f5eb2ae57',
      },
    ],
    platform_permissions: [runtime, logs],
  },
};
function businessSession(permission: string) {
  return {
    grants: [{ ...tenantGrant, permissions: [permission] }],
    platform_permissions: [],
  };
}
const unknownRuntime = {
  state: 'unavailable',
  observed_at_unix_ms: null,
  expires_at_unix_ms: null,
  services: null,
};
const logWindow = (
  records: unknown[],
  after: string,
  before: string | null = null,
  gap = false,
) => ({
  state: 'available',
  page: {
    records,
    after_cursor: after,
    before_cursor: before,
    gap_before: gap,
  },
});
const relay = {
  observed_at_unix_ms: Date.UTC(2026, 0, 1),
  service: 'article-relay',
  severity: 'info',
  code: 'relay_connected',
};
const plan = {
  ...relay,
  service: 'manufacturing',
  severity: 'error',
  code: 'plan_read_unavailable',
};
const canary = '<img alt="diagnostic-fixture-secret" src=x>';
function gate() {
  let release: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, resolve: () => release?.() };
}

declare global {
  interface Window {
    fixtureDiagnosticAborts: string[];
  }
}

async function useCredential(page: Page, principal: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(principal);
  const verified = page.waitForResponse((response) =>
    response.url().endsWith('/v1/session'),
  );
  await page.getByRole('button', { name: 'Use for this session' }).click();
  expect((await verified).ok()).toBe(true);
}

test('proposed platform diagnostics are independent, bounded and cleared with the view', async ({
  page,
}) => {
  const requests: { principal: string; path: string; cursor: string | null }[] =
    [];
  let runtimeBody: () => Promise<unknown> = async () => unknownRuntime;
  let logResponse = (route: Route, _cursor: string | null) =>
    route.fulfill({ json: { state: 'unavailable', page: null } });
  await page.clock.install();
  await page.addInitScript(() => {
    // Chromium can defer requestfailed for intercepted requests until the fixture route releases.
    // Observe the actual fetch signal without replacing its behavior or forcing cancellation.
    window.fixtureDiagnosticAborts = [];
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (
        typeof input === 'string' &&
        input.endsWith('cursor=scope_tail') &&
        init?.signal
      ) {
        const signal = init.signal;
        signal.addEventListener(
          'abort',
          () => window.fixtureDiagnosticAborts.push(signal.reason.name),
          { once: true },
        );
      }
      return fetch(input, init);
    };
  });
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const { pathname: path, searchParams } = new URL(request.url());
    const headers = request.headers();
    const principal = headers['authorization']?.replace(
      /^Bearer /,
      '',
    ) as keyof typeof sessions;
    if (path === '/v1/session')
      return route.fulfill({ json: sessions[principal] });
    const cursor = searchParams.get('cursor');
    requests.push({ principal, path, cursor });
    expect(request.method()).toBe('GET');
    expect(headers['x-erp4us-tenant']).toBeUndefined();
    expect(headers['x-erp4us-organization']).toBeUndefined();
    if (path === '/v1/admin/application-health' && principal === 'monitor') {
      return route.fulfill({
        json: {
          observed_at_unix_ms: await page.evaluate(() => Date.now()),
          application_checks: [
            { service: 'manufacturing', readiness: 'unreachable' },
          ],
          jetstream: { stream: null, consumer: null },
          article_relay_heartbeat: {
            state: 'disabled',
            interval_seconds: 0,
            instance_id: null,
            age_seconds: null,
          },
        },
      });
    }
    if (
      path === '/v1/admin/runtime' &&
      (principal === 'runtime' || principal === 'operator')
    ) {
      expect([...searchParams]).toEqual([]);
      return route.fulfill({ json: await runtimeBody() });
    }
    if (
      path === '/v1/admin/diagnostic-logs' &&
      (principal === 'logs' || principal === 'operator')
    ) {
      expect([...searchParams]).toEqual(
        cursor === null
          ? [['limit', '100']]
          : [
              ['limit', '100'],
              ['cursor', cursor],
            ],
      );
      return logResponse(route, cursor);
    }
    // Nothing from this test reaches a real ERP service, including erroneous requests.
    return route.fulfill({ status: 403 });
  });
  const admin = page.getByRole('link', { name: 'Administration', exact: true });
  const diagnosticLogs = page.getByRole('region', {
    name: /Diagnostic logs \(preview\)|Diagnoseprotokoll \(Vorschau\)/,
  });
  const services = page.getByRole('region', {
    name: 'Service administration',
  });
  const service = (name: string) =>
    services
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name, exact: true }) });
  const open = () =>
    diagnosticLogs
      .getByRole('button', { name: 'Show diagnostic logs' })
      .press('Enter');
  const refresh = () =>
    diagnosticLogs.getByRole('button', { name: 'Refresh logs' }).click();
  const tick = () => page.clock.fastForward(6100);

  await test.step('only platform grants reveal and request their own panels', async () => {
    for (const role of ['tenant', 'buyer', 'sales', 'planner', 'warehouse']) {
      await page.goto('/administration');
      await useCredential(page, role);
      await expect(page.getByLabel('Company and organization')).toBeVisible();
      await page.goBack();
      await expect(
        page.getByText('A platform diagnostics permission is required.'),
      ).toBeVisible();
      await expect(admin).toHaveCount(0);
      await expect(services.or(diagnosticLogs)).toHaveCount(0);
    }
    await capture(page, 'diagnostics-business-denied');
    await tick();
    expect(requests).toEqual([]);

    await useCredential(page, 'monitor');
    await admin.click();
    await expect(
      page.getByRole('cell', { name: 'Not responding' }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'System state' }),
    ).toContainText('Heartbeats disabled');
    await capture(page, 'diagnostics-health');
    await openAdministrationArea(page, 'NATS & JetStream');
    const messaging = page.getByRole('region', { name: 'JetStream counters' });
    await expect(messaging).toContainText('Heartbeats disabled');
    await expect(messaging).toContainText('No current observation');
    await openAdministrationArea(page, 'Services & containers');
    await expect(services).toContainText('Runtime: platform access required');
    await openAdministrationArea(page, 'Diagnostics & logs');
    await expect(page.getByRole('main')).toContainText(
      'Logs: platform access required',
    );
    await expect(diagnosticLogs).toHaveCount(0);
    await tick();
    expect(
      requests.filter((r) => r.principal === 'monitor').map((r) => r.path),
    ).not.toContain('/v1/admin/runtime');
    expect(
      requests.every((r) => r.path === '/v1/admin/application-health'),
    ).toBe(true);
  });

  await test.step('runtime distinguishes current observations, expiry and no usable scan', async () => {
    await useCredential(page, 'runtime');
    await admin.click();
    await openAdministrationArea(page, 'Services & containers');
    await expect(services).toContainText('Runtime unknown — no usable scan');
    await expect(diagnosticLogs).toHaveCount(0);
    const fresh = async () => {
      const now = await page.evaluate(() => Date.now());
      return {
        state: 'fresh',
        observed_at_unix_ms: now,
        expires_at_unix_ms: now + 4000,
        services: {
          'master-data': 'present_running',
          manufacturing: 'present_exited',
          'article-relay': 'absent',
        },
      };
    };
    runtimeBody = fresh;
    await tick();
    await expect(service('Master data')).toContainText('Present, running');
    await capture(page, 'diagnostics-runtime');
    await expect(service('Manufacturing')).toContainText('Present, exited');
    await expect(service('Article Relay')).toContainText(
      'Absent from the observed project',
    );
    await page.clock.fastForward(4100);
    await expect(services).toContainText('Runtime observation is stale');
    await expect(services).toContainText('Runtime scan observed at');
    await expect(services).not.toContainText('Runtime scan expires at');
    await expect(services).not.toContainText(/Present,|Absent from/);
    runtimeBody = async () => ({
      ...(await fresh()),
      services: { manufacturing: 'absent' },
    });
    await tick();
    await expect(services).toContainText('Runtime observation unavailable');
    await expect(services).not.toContainText(/Present,|Absent from/);
    expect(
      requests
        .filter((r) => r.principal === 'runtime')
        .every((r) => r.path === '/v1/admin/runtime'),
    ).toBe(true);
  });

  await test.step('logs distinguish null from empty, sanitize rows, page history and recover from a cursor gap', async () => {
    await useCredential(page, 'logs');
    await admin.click();
    await openAdministrationArea(page, 'Services & containers');
    await expect(services).toContainText('Runtime: platform access required');
    await tick();
    expect(requests.filter((r) => r.principal === 'logs')).toHaveLength(0);
    await openAdministrationArea(page, 'Diagnostics & logs');
    await open();
    await expect(diagnosticLogs).toContainText(
      'Diagnostic logs unknown — no usable source',
    );
    logResponse = (route) => route.fulfill({ json: logWindow([], 'empty') });
    await refresh();
    await expect(diagnosticLogs).toContainText(
      'No diagnostic events in this window',
    );

    logResponse = (route, cursor) => {
      expect(cursor).toBe('empty');
      return route.fulfill({
        json: logWindow(
          [
            { ...relay, id: canary, payload: canary, message: canary },
            { ...plan, code: canary },
            { ...plan, severity: canary },
            { ...plan, service: canary },
            { ...relay, service: 'manufacturing' },
            { ...relay, severity: '__proto__' },
          ],
          'tail_one',
        ),
      });
    };
    const logTable = diagnosticLogs.getByRole('table');
    await tick(); // Poll automatically only after it was opened.
    await expect(logTable.getByRole('row')).toHaveCount(2);
    await expect(logTable).toContainText('Relay connected');
    await expect(logTable).not.toContainText('diagnostic-fixture-secret');
    await expect(logTable.locator('img')).toHaveCount(0);
    await setWorkspaceLanguage(page, 'de');
    await expect(
      logTable.getByRole('cell', { name: 'Relay verbunden' }),
    ).toBeVisible();
    await setWorkspaceLanguage(page, 'en');

    logResponse = (route, cursor) => {
      expect(cursor).toBe('tail_one');
      return route.fulfill({
        json: logWindow(
          Array.from({ length: 100 }, () => plan),
          'tail_two',
        ),
      });
    };
    await refresh();
    await expect(logTable.getByRole('row')).toHaveCount(101);
    await expect(logTable).not.toContainText('Relay connected');

    logResponse = (route, cursor) => {
      if (cursor === 'tail_two') return route.fulfill({ status: 410 });
      if (cursor === 'back_one')
        return route.fulfill({ json: logWindow([plan], 'older_tail') });
      expect(cursor).toBeNull();
      return route.fulfill({
        json: logWindow([relay], 'tail_three', 'back_one'),
      });
    };
    await refresh();
    await expect(diagnosticLogs).toContainText(
      'Log continuity could not be confirmed.',
    );
    await expect(logTable.getByRole('row')).toHaveCount(2);
    await expect(logTable).not.toContainText('Planning read unavailable');
    await diagnosticLogs
      .getByRole('button', { name: 'Browse history' })
      .click();
    await diagnosticLogs
      .getByRole('button', { name: 'Load earlier records' })
      .click();
    await expect(logTable).toContainText('Planning read unavailable');
    await expect(
      diagnosticLogs.getByRole('button', { name: 'Load earlier records' }),
    ).toBeDisabled();
    const count = requests.length;
    await tick();
    expect(requests).toHaveLength(count);
    expect(
      requests
        .filter((r) => r.principal === 'logs')
        .every((r) => r.path === '/v1/admin/diagnostic-logs'),
    ).toBe(true);

    await diagnosticLogs
      .getByRole('button', { name: 'Return to live logs' })
      .click();
    await expect(logTable).toContainText('Relay connected');
    logResponse = (route) =>
      route.fulfill({
        json: {
          ...logWindow([plan], 'huge_body'),
          raw_field: 'X'.repeat(65536),
        },
      });
    await refresh();
    await expect(diagnosticLogs).toContainText('Diagnostic logs unavailable');
    await expect(logTable).toHaveCount(0);
    logResponse = (route) =>
      route.fulfill({ json: logWindow([relay], 'bounded_body') });
    await refresh();
    await expect(logTable).toContainText('Relay connected');
    logResponse = (route) =>
      route.fulfill({
        json: logWindow(
          Array.from({ length: 101 }, () => plan),
          'oversize',
        ),
      });
    await refresh();
    await expect(diagnosticLogs).toContainText('Diagnostic logs unavailable');
    await expect(logTable).toHaveCount(0);
    await diagnosticLogs
      .getByRole('button', { name: 'Hide diagnostic logs' })
      .press('Enter');
    await expect(
      diagnosticLogs.getByRole('button', { name: 'Refresh logs' }),
    ).toHaveCount(0);
    const closedCount = requests.length;
    await tick();
    expect(requests).toHaveLength(closedCount);
  });

  await test.step('scope change aborts a pending read and closes logs; credential clearing prevents any restart', async () => {
    runtimeBody = async () => unknownRuntime;
    logResponse = (route) =>
      route.fulfill({ json: logWindow([relay], 'scope_tail') });
    await useCredential(page, 'operator');
    await admin.click();
    await openAdministrationArea(page, 'Diagnostics & logs');
    await open();
    await expect(diagnosticLogs).toContainText('Relay connected');
    await page.clock.fastForward(4500);
    let release: (() => void) | undefined;
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    logResponse = async (route) => {
      await hold;
      await route
        .fulfill({ json: logWindow([plan], 'late_response') })
        .catch(() => {});
    };
    try {
      const active = page.waitForRequest((req) =>
        req.url().endsWith('cursor=scope_tail'),
      );
      await refresh();
      await active;
      await expect(
        diagnosticLogs.getByRole('button', { name: 'Refresh logs' }),
      ).toBeDisabled();
      const count = requests.filter(
        (r) => r.principal === 'operator' && r.cursor === 'scope_tail',
      ).length;
      // Cross the old poll deadline while the manual request is still before its timeout.
      await page.clock.fastForward(2500);
      expect(
        requests.filter(
          (r) => r.principal === 'operator' && r.cursor === 'scope_tail',
        ),
      ).toHaveLength(count);
      await page.getByLabel('Company and organization').selectOption('1');
      await expect
        .poll(() => page.evaluate(() => window.fixtureDiagnosticAborts))
        .toEqual(['AbortError']);
      await expect(
        diagnosticLogs.getByRole('button', { name: 'Show diagnostic logs' }),
      ).toBeVisible();
      await expect(diagnosticLogs).not.toContainText('Relay connected');
    } finally {
      release?.();
    }
    const logCount = requests.filter(
      (r) => r.path === '/v1/admin/diagnostic-logs',
    ).length;
    await tick();
    expect(
      requests.filter((r) => r.path === '/v1/admin/diagnostic-logs'),
    ).toHaveLength(logCount);

    await openWorkspaceAccess(page);
    await page
      .getByRole('button', { name: 'Clear session credential' })
      .click();
    await expect(admin).toHaveCount(0);
    await page.goBack();
    await expect(services.or(diagnosticLogs)).toHaveCount(0);
    const count = requests.length;
    await tick();
    expect(requests).toHaveLength(count);
  });
});

test('restart availability requires a verified platform grant and never calls Diagnostics', async ({
  page,
}) => {
  const restart = 'platform.service.restart';
  const now = new Date('2026-01-01T12:00:00Z');
  const exp = now.getTime() / 1000 + 120;
  const operatorToken = `fixture.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.fixture`;
  const calls: string[] = [];

  await page.clock.install({ time: now });
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json:
        route.request().headers()['authorization'] === `Bearer ${operatorToken}`
          ? { grants: [], platform_permissions: [restart] }
          : businessSession(restart),
    }),
  );
  await page.route('**/v1/admin/**', (route) => {
    calls.push(
      `${route.request().method()} ${new URL(route.request().url()).pathname}`,
    );
    return route.fulfill({ status: 403 });
  });

  const admin = page.getByRole('link', { name: 'Administration', exact: true });
  const denied = page.getByText(
    'A platform diagnostics permission is required.',
  );
  const lifecycle = page.getByRole('region', {
    name: 'Deployment and lifecycle',
  });

  await page.goto('/administration');
  await useCredential(page, 'business-with-organization-restart-grant');
  await page.goBack();
  await expect(denied).toBeVisible();
  await expect(admin).toHaveCount(0);
  await expect(lifecycle).toHaveCount(0);

  await useCredential(page, operatorToken);
  await admin.press('Enter');
  await openAdministrationArea(page, 'Updates & maintenance');
  await expect(lifecycle).toContainText('Manufacturing restart preview');
  await expect(lifecycle.getByRole('status')).toContainText(
    'Unavailable — this workspace has no verified restart preview',
  );
  await expect(lifecycle).toContainText('Restart execution is disabled.');
  await expect(lifecycle.getByRole('button')).toHaveCount(0);
  await expect(lifecycle.getByRole('textbox')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Application health' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Diagnostic logs (preview)' }),
  ).toHaveCount(0);

  await lifecycle
    .getByRole('link', { name: /Shared lifecycle controls/ })
    .focus();
  await page.keyboard.press('Tab');
  const proof = lifecycle.getByRole('link', {
    name: 'Restart qualification (erp4us #324)',
  });
  await expect(proof).toBeFocused();
  await expect(proof).toHaveAttribute(
    'href',
    'https://github.com/erp4us-org/erp4us/issues/324',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.clock.fastForward(121_000);
  await expect(denied).toBeVisible();
  await expect(lifecycle).toHaveCount(0);
  await expect(admin).toHaveCount(0);
  expect(calls).toEqual([]);
});

test('service evidence stays separate and old reads cannot survive a scope change or denial', async ({
  page,
}) => {
  const paths = {
    health: '/v1/admin/application-health',
    runtime: '/v1/admin/runtime',
    logs: '/v1/admin/diagnostic-logs',
  };
  await page.clock.install();
  await page.addInitScript(({ runtime, logs }) => {
    window.fixtureDiagnosticAborts = [];
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const signal = init?.signal;
      if (
        signal &&
        typeof input === 'string' &&
        (input === runtime || input.startsWith(logs))
      ) {
        const record = () => {
          if (signal.reason?.name === 'AbortError')
            window.fixtureDiagnosticAborts.push(input);
        };
        signal.addEventListener('abort', record, { once: true });
        return fetch(input, init).finally(() =>
          signal.removeEventListener('abort', record),
        );
      }
      return fetch(input, init);
    };
  }, paths);
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        ...sessions.operator,
        platform_permissions: [health, runtime, logs],
      },
    }),
  );
  await page.route(`**${paths.health}`, async (route) =>
    route.fulfill({
      json: {
        observed_at_unix_ms: await page.evaluate(() => Date.now()),
        application_checks: [
          { service: 'manufacturing', readiness: 'unready' },
        ],
        jetstream: { stream: null, consumer: null },
      },
    }),
  );
  let ownerStatus = 200;
  let delayRuntime = false;
  let delayLogs = false;
  let runtimeReads = 0;
  let logReads = 0;
  const held = gate();
  const heldReads = new Set<string>();
  const runtimeReleased = gate();
  const logsReleased = gate();
  await page.route(`**${paths.runtime}`, async (route) => {
    runtimeReads++;
    if (ownerStatus !== 200) return route.fulfill({ status: ownerStatus });
    const delayed = delayRuntime;
    const now = await page.evaluate(() => Date.now());
    if (delayed) {
      heldReads.add(paths.runtime);
      await held.promise;
    }
    try {
      await route.fulfill({
        json: {
          state: 'fresh',
          observed_at_unix_ms: now,
          expires_at_unix_ms: now + 30_000,
          services: {
            'master-data': 'absent',
            manufacturing: delayed ? 'present_exited' : 'present_running',
            'article-relay': 'present_running',
          },
        },
      });
    } catch (error) {
      if (!delayed) throw error;
    } finally {
      if (delayed) runtimeReleased.resolve();
    }
  });
  await page.route(`**${paths.logs}?*`, async (route) => {
    logReads++;
    if (ownerStatus !== 200)
      return route.fulfill({ status: ownerStatus === 403 ? 401 : ownerStatus });
    const delayed = delayLogs;
    if (delayed) {
      expect(new URL(route.request().url()).searchParams.get('cursor')).toBe(
        'diagnostics_tail',
      );
      heldReads.add(paths.logs);
      await held.promise;
    }
    try {
      await route.fulfill({
        json: logWindow(
          delayed
            ? [{ ...plan, code: 'manufacturing_listening' }]
            : [relay, plan],
          'diagnostics_tail',
        ),
      });
    } catch (error) {
      if (!delayed) throw error;
    } finally {
      if (delayed) logsReleased.resolve();
    }
  });

  await page.goto('/administration');
  const expiry = await page.evaluate(() => Math.floor(Date.now() / 1000) + 120);
  const payload = Buffer.from(JSON.stringify({ exp: expiry })).toString(
    'base64url',
  );
  await useCredential(page, `fixture.${payload}.fixture`);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await openAdministrationArea(page, 'Services & containers');
  const services = page.getByRole('region', { name: 'Service administration' });
  const logsPanel = page.getByRole('region', {
    name: 'Diagnostic logs (preview)',
  });
  const manufacturing = services.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: 'Manufacturing', exact: true }),
  });
  await expect(manufacturing).toContainText('Unready');
  await expect(manufacturing).toContainText('Present, running');
  await expect(services.locator('time[datetime]')).toHaveCount(3);
  await expect(services).toContainText('Runtime scan expires at');
  await openAdministrationArea(page, 'Updates & maintenance');
  const lifecycle = page.getByRole('region', {
    name: 'Deployment and lifecycle',
  });
  await expect(lifecycle).toContainText(
    'Image, version and deployment details',
  );
  await expect(lifecycle).toContainText('no image, version');
  await expect(lifecycle).toContainText('Manufacturing restart preview');
  await expect(lifecycle.getByRole('status')).toHaveText(
    'Access denied — a dedicated platform restart grant is required.',
  );
  await expect(
    lifecycle.getByRole('link', { name: /Restart qualification/ }),
  ).toHaveCount(0);
  await expect(lifecycle).toContainText('Selective update');
  await expect(lifecycle).toContainText('Reset demonstrator');
  await expect(
    lifecycle.getByText(/Unavailable — no authorized erpctl/),
  ).toHaveCount(2);
  await expect(lifecycle.getByRole('button')).toHaveCount(0);
  await expect(
    lifecycle.getByRole('link', { name: /Platform #74/ }),
  ).toHaveAttribute(
    'href',
    'https://github.com/erp4us-org/erp4us-platform/issues/74',
  );
  await openAdministrationArea(page, 'Services & containers');
  const probe = manufacturing.getByRole('link', {
    name: 'View diagnostics: Manufacturing',
  });
  await probe.press('Enter');
  await expect(page).toHaveURL(/\/administration#probe-0$/);
  await expect(
    page.getByRole('rowheader', { name: 'Manufacturing', exact: true }),
  ).toBeFocused();
  await expect(page.getByRole('contentinfo')).toContainText(
    'Application checks: warning',
  );

  await page.goBack();
  await expect(manufacturing).toContainText('Present, running');
  await manufacturing
    .getByRole('button', { name: 'View diagnostic logs: Manufacturing' })
    .press('Enter');
  await expect(page).toHaveURL(/\/administration#logs$/);
  await expect(logsPanel.getByRole('heading')).toBeFocused();
  await expect(logsPanel).toContainText('Planning read unavailable');
  await expect(logsPanel).not.toContainText('Relay connected');
  await logsPanel.getByRole('button', { name: 'Show all log sources' }).click();
  await expect(logsPanel).toContainText('Relay connected');
  await capture(page, 'diagnostics-operator');

  const servicesArea = () =>
    openAdministrationArea(page, 'Services & containers');
  const logsArea = () => openAdministrationArea(page, 'Diagnostics & logs');
  await servicesArea();
  await page.setViewportSize({ width: 360, height: 800 });
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByRole('heading', { name: 'Dienstverwaltung' }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await setWorkspaceLanguage(page, 'en');
  await page.setViewportSize({ width: 1280, height: 720 });
  await logsArea();

  const refresh = logsPanel.getByRole('button', { name: 'Refresh logs' });
  try {
    delayRuntime = true;
    await page.clock.fastForward(6100);
    // A previous poll may still be settling. Wait for the next held response.
    await expect
      .poll(() => heldReads.has(paths.runtime), { timeout: 8000 })
      .toBe(true);
    await expect(refresh).toBeEnabled();
    delayLogs = true;
    await refresh.click();
    await expect.poll(() => heldReads.has(paths.logs)).toBe(true);
    ownerStatus = 403;
    await page.getByLabel('Company and organization').selectOption('1');
    await expect
      .poll(() =>
        page.evaluate(() => [...window.fixtureDiagnosticAborts].sort()),
      )
      .toEqual([
        `${paths.logs}?limit=100&cursor=diagnostics_tail`,
        paths.runtime,
      ]);
    await expect(logsPanel).not.toContainText('Relay connected');
    await servicesArea();
    await expect(services).toContainText('Runtime observation: access denied');
    await expect(services).not.toContainText(/Present,|Absent from/);
  } finally {
    held.resolve();
  }
  await Promise.all([runtimeReleased.promise, logsReleased.promise]);
  await logsArea();
  const newWindow = page.waitForRequest((request) =>
    request.url().endsWith('diagnostic-logs?limit=100'),
  );
  await logsPanel.getByRole('button', { name: 'Show diagnostic logs' }).click();
  await newWindow;
  await expect(logsPanel).toContainText('Diagnostic logs: access denied');
  await expect(logsPanel).not.toContainText(
    /Manufacturing listening|Log continuity/,
  );
  const counts = [runtimeReads, logReads];
  await page.clock.fastForward(12_100);
  expect([runtimeReads, logReads]).toEqual(counts);

  ownerStatus = 200;
  delayRuntime = false;
  delayLogs = false;
  await page.getByLabel('Company and organization').selectOption('0');
  await logsPanel.getByRole('button', { name: 'Show diagnostic logs' }).click();
  await expect(logsPanel).toContainText('Relay connected');
  await servicesArea();
  await expect(manufacturing).toContainText('Present, running');
  ownerStatus = 503;
  await page.clock.fastForward(6100);
  await expect(manufacturing).toContainText('Runtime observation unavailable');
  await logsArea();
  await expect(logsPanel).toContainText('Diagnostic logs unavailable');
  ownerStatus = 200;
  await page.clock.fastForward(6100);
  await expect(logsPanel).toContainText('Relay connected');
  await servicesArea();
  await expect(manufacturing).toContainText('Present, running');

  ownerStatus = 403;
  await page.clock.fastForward(6100);
  await expect(manufacturing).toContainText(
    'Runtime observation: access denied',
  );
  await expect(manufacturing).not.toContainText('Present, running');
  await logsArea();
  await expect(logsPanel).toContainText('Diagnostic logs: access denied');
  await expect(logsPanel).not.toContainText('Relay connected');

  ownerStatus = 200;
  await page.getByLabel('Company and organization').selectOption('1');
  await logsPanel.getByRole('button', { name: 'Show diagnostic logs' }).click();
  await expect(logsPanel).toContainText('Relay connected');
  await servicesArea();
  await expect(manufacturing).toContainText('Present, running');
  await page.clock.fastForward(
    Math.max(0, expiry * 1000 - (await page.evaluate(() => Date.now()))) + 10,
  );
  await expect(services.or(logsPanel)).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).toContainText(
    'Health: platform access required',
  );
  const expiredCounts = [runtimeReads, logReads];
  await page.clock.fastForward(6100);
  expect([runtimeReads, logReads]).toEqual(expiredCounts);
});
