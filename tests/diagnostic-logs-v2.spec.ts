import { expect, test, type Page, type Route } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const observed = 1800000000000;
const correlation = '4e80d550-66c3-46cf-a3af-befa04b7dc40';

const event = (offset: number, code: string, severity = 'info') => ({
  observed_at_unix_ms: observed + offset,
  replica: 1,
  severity,
  code,
  correlation_id: null,
});

const report = (
  page: unknown,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id: 'worker',
  state: 'available',
  expires_at_unix_ms: observed + 30000,
  gap: 'observer_started',
  started_at_unix_ms: observed - 6000,
  through_unix_ms: observed,
  page,
  ...overrides,
});

const newest = report({
  records: [
    event(-2000, 'job_ready'),
    { ...event(-1000, 'job_failed', 'error'), correlation_id: correlation },
  ],
  before_cursor: 'before_1',
  after_cursor: 'after_1',
  gap_before: false,
});

const earlier = report({
  records: [event(-5000, 'observer_ready', 'debug')],
  before_cursor: null,
  after_cursor: 'after_0',
  gap_before: true,
});

async function open(
  page: Page,
  permissions: string[],
  logs: (route: Route, query: URLSearchParams) => Promise<void>,
) {
  const queries: URLSearchParams[] = [];
  await page.clock.install({ time: observed + 1000 });
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route(
    (url) => url.pathname === '/v2/admin/diagnostic-logs',
    (route) => {
      const query = new URL(route.request().url()).searchParams;
      queries.push(query);
      expect(route.request().headers()['x-erp4us-tenant']).toBeUndefined();
      return logs(route, query);
    },
  );
  await page.route('**/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/v1/admin/services')
      return route.fulfill({
        json: {
          observed_at_unix_ms: observed + 1000,
          expires_at_unix_ms: observed + 3_600_000,
          services: ['worker', 'ghost', 'mongo'].map((id) => ({
            id,
            display_name: `Synthetic ${id}`,
            readiness: 'ready',
            version: null,
          })),
        },
      });
    if (path === '/v1/session')
      return route.fulfill({
        json: {
          actor_id: '6a0f5d3e-2a4b-4c1d-9e8f-7a6b5c4d3e2f',
          grants: [
            {
              tenant_id: tenant,
              organization_id: organization,
              permissions: [],
            },
          ],
          platform_permissions: permissions,
        },
      });
    return route.fulfill({ status: 403 });
  });
  await page.goto('/administration#logs');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-operator');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/administration\/system#logs$/);
  const panel = page.getByRole('region', { name: 'Service events' });
  return {
    panel,
    queries,
    read: async (service: string) => {
      await panel.getByLabel('Service').selectOption(service);
      await panel.getByRole('button', { name: 'Read newest events' }).click();
    },
  };
}

test('fixture: service events page through cursors, recover a lost cursor and expire', async ({
  page,
}) => {
  const { panel, queries, read } = await open(
    page,
    ['platform.logs.read', 'platform.services.read'],
    (route, query) => {
      const cursor = query.get('cursor');
      if (cursor === 'before_1') return route.fulfill({ json: earlier });
      if (cursor === 'after_0') return route.fulfill({ status: 410 });
      return route.fulfill({ json: newest });
    },
  );
  await read('worker');
  expect(queries[0]?.toString()).toBe('service=worker&limit=100');
  const table = panel.getByRole('table', {
    name: 'Service events on this page',
  });
  await expect(table.getByRole('row')).toHaveCount(3);
  const failed = table.getByRole('row', { name: /job_failed/ });
  await expect(failed).toContainText('Error');
  await expect(failed).toContainText(correlation);
  const errors = panel.getByRole('button', { name: /Error\s*1/ });
  await errors.press('Enter');
  await expect(errors).toHaveAttribute('aria-pressed', 'true');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(failed).toBeVisible();
  expect(queries).toHaveLength(1);
  await expect(panel).toContainText(
    'The observer started; earlier events are unknown.',
  );

  await panel.getByRole('button', { name: 'Earlier events' }).click();
  await expect(
    table.getByRole('row', { name: /observer_ready/ }),
  ).toBeVisible();
  await expect(panel.getByRole('button', { name: /Error\s*0/ })).toBeDisabled();
  await expect(panel).toContainText(
    'This page starts at the oldest retained event.',
  );
  await expect(
    panel.getByRole('button', { name: 'Earlier events' }),
  ).toHaveCount(0);

  // A cursor the owner cannot continue restarts at the newest page, with a gap notice.
  await panel.getByRole('button', { name: 'Newer events' }).click();
  await expect(panel).toContainText(
    'The earlier position is no longer available',
  );
  await expect(table.getByRole('row', { name: /job_failed/ })).toBeVisible();
  expect(queries.map((query) => query.get('cursor'))).toEqual([
    null,
    'before_1',
    'after_0',
    null,
  ]);

  // The owner's expiry discards the events.
  await page.clock.runFor(30000);
  await expect(panel).toContainText('The report expired');
  await expect(panel.getByRole('table')).toHaveCount(0);
});

test('fixture: invalid, unknown, unsupported and unverifiable service events stay distinct', async ({
  page,
}) => {
  const replies: Parameters<Route['fulfill']>[0][] = [
    { status: 404 },
    {
      json: report(null, {
        id: 'mongo',
        state: 'unsupported',
        gap: null,
        started_at_unix_ms: null,
        through_unix_ms: null,
      }),
    },
    // An available report must carry a page.
    { json: report(null) },
  ];
  const { panel, queries, read } = await open(
    page,
    ['platform.logs.read', 'platform.services.read'],
    (route) => route.fulfill(replies.shift() ?? { status: 500 }),
  );
  await panel.getByRole('button', { name: 'Read newest events' }).click();
  await expect(panel).toContainText('Choose a service.');
  expect(queries).toHaveLength(0);

  await read('ghost');
  await expect(panel).toContainText(
    'This service is not in the configured service catalog.',
  );
  await read('mongo');
  await expect(panel).toContainText('Events are not set up for this service.');
  await expect(panel.getByRole('button', { name: 'Refresh' })).toBeVisible();
  await read('worker');
  await expect(panel).toContainText(
    'The event report could not be verified and is not shown.',
  );
  await expect(panel.getByRole('table')).toHaveCount(0);
});

test('fixture: without the logs permission no service events are read', async ({
  page,
}) => {
  const { panel, queries } = await open(
    page,
    ['platform.services.read'],
    (route) => route.fulfill({ json: newest }),
  );
  await expect(panel).toHaveCount(0);
  expect(queries).toHaveLength(0);
});
