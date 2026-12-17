import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route } from '@playwright/test';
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
  const admin = page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Administration', exact: true });
  const diagnosticLogs = page.getByRole('region', {
    name: /Diagnostic logs \(preview\)|Diagnoseprotokoll \(Vorschau\)/,
  });
  const services = page.getByRole('region', {
    name: 'Service administration',
  });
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
        page.getByText('Your account does not include the system view.'),
      ).toBeVisible();
      await expect(admin).toHaveCount(0);
      await expect(services.or(diagnosticLogs)).toHaveCount(0);
    }
    await capture(page, 'diagnostics-business-denied');
    await tick();
    expect(requests).toEqual([]);

    await useCredential(page, 'monitor');
    await admin.click();
    await page.getByText('Technical details', { exact: true }).click();
    await expect(
      page
        .getByRole('table', { name: 'Application health' })
        .getByRole('cell', { name: 'Not responding' }),
    ).toBeVisible();
    await capture(page, 'diagnostics-health');
    const messaging = page.getByRole('region', { name: 'JetStream counters' });
    await expect(messaging).toContainText('Reports switched off');
    await expect(messaging).toContainText('No current observation');
    await expect(diagnosticLogs).toHaveCount(0);
    await tick();
    expect(
      requests.filter((r) => r.principal === 'monitor').map((r) => r.path),
    ).not.toContain('/v1/admin/runtime');
    expect(
      requests.every((r) => r.path === '/v1/admin/application-health'),
    ).toBe(true);
  });

  await test.step('logs distinguish null from empty, sanitize rows, page history and recover from a cursor gap', async () => {
    await useCredential(page, 'logs');
    await admin.click();
    await page.getByText('Technical details', { exact: true }).click();
    await tick();
    expect(requests.filter((r) => r.principal === 'logs')).toHaveLength(0);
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
    await page.getByText('Technical details', { exact: true }).click();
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

test('a service update shows the change, asks for confirmation and reports the outcome', async ({
  page,
}) => {
  const now = new Date('2026-01-01T12:00:00Z');
  const exp = now.getTime() / 1000 + 600;
  const operatorToken = `fixture.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.fixture`;
  const deployment = '0b6f3c1e-5a2d-4e8f-9c71-3d2a6b8e4f10';
  const preview = '6f1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8';
  const image = (tag: string) => `registry.example.test/erp4us/sales:${tag}`;
  const executed: unknown[] = [];
  let agent = true;

  await page.clock.install({ time: now });
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [],
        platform_permissions: [
          'platform.service.restart',
          'platform.service.update',
          'platform.services.read',
        ],
      },
    }),
  );
  await page.route('**/v1/admin/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/v1/admin/service-releases')
      return agent
        ? route.fulfill({
            json: {
              deployment_id: deployment,
              services: [
                {
                  service_id: 'sales',
                  installed: image('7c3d5e2'),
                  available: image('8e41f07'),
                  previous: null,
                  update_available: true,
                },
              ],
              history: [],
            },
          })
        : route.fulfill({
            status: 503,
            json: { state: 'not_started', reason: 'host_unavailable' },
          });
    if (pathname === '/v1/admin/service-updates:preview') {
      expect(route.request().postDataJSON()).toEqual({
        deployment_id: deployment,
        service_id: 'sales',
        operation: 'update',
      });
      return route.fulfill({
        json: {
          preview_id: preview,
          target: {
            deployment_id: deployment,
            service_id: 'sales',
            operation: 'update',
          },
          snapshot: {
            revision: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
            state: 'running',
            change: { from: image('7c3d5e2'), to: image('8e41f07') },
          },
          expires_at_unix_ms: now.getTime() + 60_000,
        },
      });
    }
    if (pathname === '/v1/admin/service-updates:execute') {
      executed.push(route.request().postDataJSON());
      return route.fulfill({
        status: 503,
        json: { state: 'rolled_back', reason: 'rolled_back' },
      });
    }
    return route.fulfill({ status: 403 });
  });

  await page.goto('/administration/services/sales');
  await useCredential(page, operatorToken);
  await page.goBack();
  const lifecycle = page.getByRole('region', { name: 'Update and restart' });
  await expect(
    lifecycle.getByRole('button', { name: 'Roll back' }),
  ).toHaveCount(0);
  await lifecycle.getByRole('button', { name: 'Update' }).click();
  await expect(lifecycle).toContainText(/From\s*7c3d5e2\s*To\s*8e41f07/);
  await expect(
    page.getByRole('navigation', { name: 'Update steps' }),
  ).toContainText('Confirm');
  await lifecycle.getByRole('button', { name: 'Confirm' }).click();
  await expect(lifecycle).toContainText(
    'The new version did not start; the previous one runs again.',
  );
  expect(executed).toEqual([
    {
      preview_id: preview,
      target: {
        deployment_id: deployment,
        service_id: 'sales',
        operation: 'update',
      },
      confirm_update: true,
    },
  ]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  agent = false;
  await page.clock.fastForward(31_000);
  await expect(lifecycle).toContainText(
    'Updates and restarts from this page need the host agent on the server.',
  );
  await expect(lifecycle.getByRole('button')).toHaveCount(0);
});

test('a release update shows what changes, runs after confirmation and reports a rollback', async ({
  page,
}) => {
  const now = new Date('2026-01-01T12:00:00Z');
  const exp = now.getTime() / 1000 + 600;
  const operatorToken = `fixture.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.fixture`;
  const deployment = '0b6f3c1e-5a2d-4e8f-9c71-3d2a6b8e4f10';
  const preview = '6f1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8';
  const posts: unknown[] = [];
  let finish: () => void = () => undefined;
  const finished = new Promise<void>((resolve) => (finish = resolve));

  await page.clock.install({ time: now });
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [],
        platform_permissions: [
          'platform.service.update',
          'platform.services.read',
        ],
      },
    }),
  );
  let releaseReads = 0;
  let hold: { on: boolean; reason?: string; revision?: string } = { on: false };
  await page.route('**/maintenance.json', (route) =>
    route.fulfill({ json: hold }),
  );
  await page.route('**/v1/admin/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/v1/admin/maintenance') {
      const body = route.request().postDataJSON();
      posts.push(body);
      hold = body.on
        ? { on: true, reason: body.reason, revision: preview }
        : { on: false };
      return route.fulfill({ json: { on: hold.on } });
    }
    if (pathname === '/v1/admin/service-releases' && ++releaseReads)
      return route.fulfill({
        json: {
          deployment_id: deployment,
          services: [],
          history: [],
          release: '2026.12.15.2',
          available_release: '2026.12.16.1',
          whats_new: [
            {
              release: '2026.12.16.1',
              changes: [{ group: 'ui', text: 'Lists remember their sort.' }],
            },
            { release: '2026.12.15.2', changes: [] },
          ],
          components: [],
          builds: [
            { service: 'diagnostics', commit: null, built_at: null },
            {
              service: 'sales',
              commit: '7'.repeat(40),
              built_at: '2026-12-15T08:12:00Z',
            },
          ],
        },
      });
    if (pathname === '/v1/admin/release-updates:preview') {
      posts.push(route.request().postDataJSON());
      return route.fulfill({
        json: {
          preview_id: preview,
          deployment_id: deployment,
          release: '2026.12.16.1',
          expires_at_unix_ms: now.getTime() + 60_000,
          plan: {
            from: '2026.12.15.2',
            to: '2026.12.16.1',
            images: ['sales', 'ui'],
            configuration_changed: true,
            erpctl_changed: false,
          },
        },
      });
    }
    if (pathname === '/v1/admin/release-updates:execute') {
      posts.push(route.request().postDataJSON());
      await finished;
      return route.fulfill({
        status: 503,
        json: { state: 'rolled_back', reason: 'rolled_back' },
      });
    }
    return route.fulfill({ status: 403 });
  });

  await page.goto('/administration/system');
  await useCredential(page, operatorToken);
  await page.goBack();
  const card = page.getByRole('region', { name: 'Release update' });
  await expect(card).toContainText(
    'Release 2026.12.16.1 is available. This installation runs 2026.12.15.2.',
  );
  // No service has a newer image, but the summary still names the release.
  await expect(
    page.getByRole('region', { name: 'System state' }),
  ).toContainText('Update available: 2026.12.16.1');
  // The footer's version panel shows the builds of the same observation.
  const reads = releaseReads;
  await page.locator('.desktop-status .version-trigger').click();
  const panel = page.getByRole('dialog');
  await expect(
    panel.getByRole('rowheader', { name: 'Diagnostics' }),
  ).toBeVisible();
  await expect(panel.getByRole('rowheader', { name: 'Sales' })).toBeVisible();
  await expect(panel).toContainText('Update available: 2026.12.16.1');
  await expect(panel).not.toContainText('host agent');
  expect(releaseReads).toBe(reads);
  await page.keyboard.press('Escape');
  await expect(card).toContainText('Lists remember their sort.');
  await card
    .getByRole('button', { name: 'Update to release 2026.12.16.1' })
    .click();
  await expect(card).toContainText('Services with a new version: sales, ui');
  await expect(card).toContainText('The installation settings');
  await card.getByRole('button', { name: 'Confirm update' }).click();
  await expect(
    page.getByText(
      'The installation is being updated to release 2026.12.16.1.',
    ),
  ).toBeVisible();
  finish();
  await expect(card).toContainText(
    'The update did not work, so the host agent returned the installation',
  );
  expect(posts).toEqual([
    { deployment_id: deployment, release: '2026.12.16.1' },
    {
      preview_id: preview,
      deployment_id: deployment,
      release: '2026.12.16.1',
      confirm_update: true,
    },
  ]);
  // Only an independent manual action needs a reason. Ending it names
  // the specific notice the administrator saw, even after a release rollback.
  const reason = page.getByLabel('Reason shown to everyone');
  await reason.fill('Restore');
  await reason.press('Enter');
  await expect(page.locator('erp-system-banner')).toContainText('Restore');
  await page.getByRole('button', { name: 'End maintenance' }).click();
  await expect(reason).toHaveValue('');
  expect(posts.slice(2)).toEqual([
    { deployment_id: deployment, on: true, reason: 'Restore' },
    { deployment_id: deployment, on: false, revision: preview },
  ]);
});
