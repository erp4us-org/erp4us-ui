import { expect, test, type Page, type Route } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const observed = 1800000000000;
const digest = `sha256:${'0123456789abcdef'.repeat(4)}`;
const manifest = 'a'.repeat(64);
const both = ['platform.services.read', 'platform.runtime.read'];

const replica = {
  replica: 1,
  state: 'running',
  observed_at_unix_ms: observed + 100,
  started_at_unix_ms: observed - 3_720_000,
  uptime_ms: 3_720_000,
  restart_count: { state: 'available', value: 2 },
  configured_image: 'example.invalid/worker:0.1.0',
  configured_image_tag: '0.1.0',
  image_config_digest: digest,
  metrics_at_unix_ms: observed + 1100,
  cpu_percent: { state: 'available', value: 12.5 },
  memory_bytes: { state: 'available', value: 10485760 },
  memory_limit_bytes: { state: 'available', value: 268435456 },
  writable_layer_bytes: { state: 'unsupported', value: null },
  volume_mount_count: 1,
  volume_used_bytes: { state: 'unsupported', value: null },
};

const fresh = {
  state: 'fresh',
  observed_at_unix_ms: observed,
  expires_at_unix_ms: observed + 30000,
  services: [
    { id: 'mongo', state: 'unsupported', instances: [] },
    {
      id: 'worker',
      state: 'present',
      instances: [
        replica,
        {
          ...replica,
          replica: 2,
          state: 'exited',
          uptime_ms: null,
          cpu_percent: { state: 'exited', value: null },
        },
      ],
    },
  ],
  versions: {
    state: 'available',
    observed_at_unix_ms: observed - 60000,
    installed: { platform_version: '1.2.0', manifest_sha256: manifest },
    candidate: {
      state: 'verified',
      platform_version: '1.3.0',
      manifest_sha256: 'b'.repeat(64),
      relation: 'newer',
    },
  },
};

async function open(
  page: Page,
  permissions: string[],
  runtime: (route: Route) => Promise<void>,
) {
  let reads = 0;
  await page.clock.install({ time: observed + 5000 });
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v2/admin/runtime', (route) => {
    reads++;
    expect(route.request().headers()['x-erp4us-tenant']).toBeUndefined();
    return runtime(route);
  });
  await page.route('**/v1/**', (route) =>
    new URL(route.request().url()).pathname === '/v1/session'
      ? route.fulfill({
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
        })
      : route.fulfill({ status: 403 }),
  );
  await page.goto('/administration#services');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-operator');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/administration\/system#services$/);
  return {
    panel: page.getByRole('region', { name: 'Service containers' }),
    reads: () => reads,
  };
}

test('fixture: configured runtime shows replicas and the release record only until expiry', async ({
  page,
}) => {
  const { panel } = await open(page, both, (route) =>
    route.fulfill({ json: fresh }),
  );
  await expect(panel.getByRole('status')).toHaveText('Current observation.');
  const table = panel.getByRole('table', { name: 'Service replicas' });
  await expect(table.getByRole('row', { name: /^mongo/ })).toContainText(
    'Not observed',
  );
  const running = table.getByRole('row', { name: /^worker 1 Running/ });
  await expect(running).toContainText('1h 2m');
  await expect(running).toContainText('12.5 %');
  await expect(running).toContainText(
    '10.5 MB (10,485,760 bytes) / 268.4 MB (268,435,456 bytes)',
  );
  await expect(running.getByText('0.1.0')).toHaveAttribute('title', digest);
  const exited = table.getByRole('row', { name: /^worker 2 Exited/ });
  await expect(exited).toContainText('Not measured');
  await expect(panel.getByText('1.3.0')).toBeVisible();
  await expect(panel).toContainText('newer than installed');

  // The owner's expiry discards the values instead of showing old numbers.
  await page.clock.runFor(30000);
  await expect(panel.getByRole('status')).toHaveText(
    'The observation expired; its values are no longer shown.',
  );
  await expect(panel.getByRole('table')).toHaveCount(0);
  await expect(panel.getByText('1.3.0')).toHaveCount(0);
});

test('fixture: unsupported, missing, denied and malformed runtime reports stay distinct', async ({
  page,
}) => {
  const replies = [
    {
      json: {
        state: 'unsupported',
        observed_at_unix_ms: null,
        expires_at_unix_ms: null,
        services: null,
        versions: { state: 'not_configured' },
      },
    },
    {
      json: {
        // A non-fresh report must not carry services.
        state: 'unavailable',
        observed_at_unix_ms: null,
        expires_at_unix_ms: null,
        services: [],
        versions: { state: 'unavailable' },
      },
    },
    { status: 404 },
  ];
  const { panel, reads } = await open(page, both, (route) =>
    route.fulfill(replies.shift() ?? { status: 500 }),
  );
  const status = panel.getByRole('status');
  await expect(status).toHaveText(
    'Service containers are not observed in this installation.',
  );
  await page.clock.runFor(6000);
  await expect(status).toHaveText(
    'The runtime report could not be verified and is not shown.',
  );
  await page.clock.runFor(6000);
  await expect(status).toHaveText(
    'This installation does not report its service containers.',
  );
  // A missing route is not polled again.
  await page.clock.runFor(18000);
  expect(reads()).toBe(3);
});

test('fixture: without both platform permissions the runtime is not read', async ({
  page,
}) => {
  const { panel, reads } = await open(
    page,
    ['platform.runtime.read'],
    (route) => route.fulfill({ json: fresh }),
  );
  await expect(panel).toContainText(
    'Viewing the service containers needs the permissions to view services and their runtime details. Ask an administrator for access.',
  );
  expect(reads()).toBe(0);
});
