import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import {
  administrationArea,
  openAdministrationArea,
} from './support/administration';
import { capture, test } from './support/ui-audit';
import {
  openWorkspaceAccess,
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = 'f9503f4e-3031-4759-8386-468f5eb2ae57';
const actor = '6a0f5d3e-2a4b-4c1d-9e8f-7a6b5c4d3e2f';
const session = {
  actor_id: actor,
  display_name: 'Ada Operator',
  grants: [
    {
      tenant_id: tenant,
      organization_id: organization,
      tenant_name: 'NovaMotion GmbH',
      organization_name: 'Plant North',
      permissions: ['registry.workspace-model.admin', 'sales.order.read'],
    },
    {
      tenant_id: tenant,
      organization_id: otherOrganization,
      permissions: ['sales.order.read'],
    },
  ],
  platform_permissions: ['platform.health.read', 'platform.synthetic.fixture'],
};
const areas = [
  'Overview',
  'Users & roles',
  'Companies & organizations',
  'Services & containers',
  'AI & Models',
  'MongoDB',
  'NATS & JetStream',
  'Interfaces',
  'Diagnostics & logs',
  'Updates & maintenance',
];

async function useCredential(page: Page) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-administrator');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
}

function requirement(page: Page, issue: string) {
  return page.getByRole('main').getByRole('link', { name: issue });
}

test('administration areas show owner-backed evidence and name every missing owner interface', async ({
  page,
}) => {
  const requested = new Set<string>();
  await page.clock.install();
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    requested.add(`${request.method()} ${pathname}`);
    if (pathname === '/v1/session') return route.fulfill({ json: session });
    if (pathname === '/v1/admin/application-health')
      return route.fulfill({
        json: {
          observed_at_unix_ms: await page.evaluate(() => Date.now()),
          application_checks: [
            { service: 'master-data', readiness: 'ready' },
            { service: 'manufacturing', readiness: 'unready' },
            { service: 'jetstream', readiness: 'ready' },
          ],
          jetstream: {
            stream: { messages: 10079, bytes: 13916312 },
            consumer: { pending: 0, ack_pending: 0, redelivered: 0 },
            pipeline_consumers: {
              inventory_sales: {
                pending: 1234,
                ack_pending: 2,
                redelivered: 0,
              },
              procurement_material_plans: null,
            },
          },
          article_relay_heartbeat: {
            state: 'fresh',
            interval_seconds: 15,
            instance_id: 'relay-fixture',
            age_seconds: 3,
          },
        },
      });
    return route.fulfill({ status: 403 });
  });

  await test.step('a direct area link opens and focuses that area after sign-in', async () => {
    await page.goto('/administration#messaging');
    await useCredential(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/administration#messaging$/);
    await expect(
      page.getByRole('navigation', { name: 'Administration areas' }),
    ).toContainText(areas.join(''));
    await expect(administrationArea(page, 'NATS & JetStream')).toHaveAttribute(
      'aria-current',
      'location',
    );
    await expect(page.locator('#messaging')).toBeFocused();
    const messaging = page.getByRole('region', { name: 'JetStream counters' });
    await expect(messaging).toContainText('10,079');
    await expect(messaging).toContainText('13.9 MB (13,916,312 bytes)');
    await expect(
      messaging.getByRole('row', { name: /Sales orders to Inventory/ }),
    ).toContainText('1,234');
    await expect(
      messaging.getByRole('row', { name: /Material plans to Procurement/ }),
    ).toContainText('No current observation');
    await expect(messaging).toContainText('Heartbeat received recently');
    await expect(requirement(page, 'erp4us #392')).toHaveAttribute(
      'href',
      'https://github.com/erp4us-org/erp4us/issues/392',
    );
    await capture(page, 'administration-messaging');
  });

  await test.step('the overview summarizes each owner observation separately', async () => {
    await openAdministrationArea(page, 'Overview');
    const state = page.getByRole('region', { name: 'System state' });
    const tile = (name: string) =>
      state
        .getByRole('listitem')
        .filter({ has: page.getByRole('heading', { name, exact: true }) });
    await expect(tile('Application checks')).toContainText(
      'Application checks: warning',
    );
    await expect(tile('Application checks')).toContainText(/Unready\s*1/);
    await expect(tile('Container runtime')).toContainText(
      'Runtime: platform access required',
    );
    await expect(tile('Diagnostics & logs')).toContainText(
      'Logs: platform access required',
    );
    await expect(tile('AI & Models')).toContainText(
      'Model administration available',
    );
    for (const name of ['Master data', 'Manufacturing', 'NATS JetStream'])
      await expect(
        page.getByRole('rowheader', { name, exact: true }),
      ).toBeVisible();
    await capture(page, 'administration-overview');
  });

  await test.step('users and roles show only the verified session and its permissions', async () => {
    await openAdministrationArea(page, 'Users & roles');
    const account = page.getByRole('region', { name: 'Signed-in account' });
    await expect(account).toContainText('Ada Operator');
    await expect(account).toContainText(actor);
    const permissions = page.getByRole('table', {
      name: 'Administrative permissions',
    });
    const row = (name: string) =>
      permissions.getByRole('row').filter({
        has: page.getByRole('rowheader', { name, exact: true }),
      });
    await expect(row('Read application checks')).toContainText('Granted');
    await expect(row('Read container runtime')).toContainText('Not granted');
    await expect(row('Administer AI models')).toContainText(
      /Selected company and organization\s*Granted/,
    );
    await expect(row('Other platform permission')).toContainText(
      'platform.synthetic.fixture',
    );
    await expect(requirement(page, 'erp4us #389').first()).toHaveAttribute(
      'href',
      'https://github.com/erp4us-org/erp4us/issues/389',
    );
    await expect(requirement(page, 'erp4us #390')).toBeVisible();
  });

  await test.step('companies follow the header scope without moving focus', async () => {
    await openAdministrationArea(page, 'Companies & organizations');
    const scopes = page.getByRole('table', {
      name: 'Verified companies and organizations',
    });
    const named = scopes.getByRole('row', {
      name: /NovaMotion GmbH \/ Plant North/,
    });
    const unnamed = scopes.getByRole('row', {
      name: /Scope name unavailable \(2\)/,
    });
    await expect(named).toContainText('Selected');
    await expect(unnamed).not.toContainText('Selected');
    const picker = page.getByLabel('Company and organization');
    await picker.focus();
    await picker.selectOption('1');
    await expect(unnamed).toContainText('Selected');
    await expect(named).not.toContainText('Selected');
    await expect(picker).toBeFocused();
    await page.getByText('Technical scope IDs').click();
    await expect(page.getByRole('main')).toContainText(
      `${tenant} / ${otherOrganization}`,
    );
    await picker.selectOption('0');
  });

  await test.step('database, interfaces and maintenance name their owner gaps', async () => {
    await openAdministrationArea(page, 'MongoDB');
    await expect(
      page.getByRole('region', { name: 'Database evidence' }),
    ).toContainText('Reachable (Master Data ready)');
    await expect(requirement(page, 'erp4us #391')).toBeVisible();
    await openAdministrationArea(page, 'Interfaces');
    await expect(
      page.getByRole('heading', { name: 'Registry observer registrations' }),
    ).toBeVisible();
    await expect(requirement(page, 'erp4us #390')).toBeVisible();
    await openAdministrationArea(page, 'Updates & maintenance');
    await expect(page.getByRole('region', { name: 'Versions' })).toContainText(
      'Unavailable — no owner interface reports deployed service versions.',
    );
    await expect(
      page.getByRole('region', { name: 'Deployment and lifecycle' }),
    ).toContainText('Access denied — a dedicated platform restart grant');
    await expect(requirement(page, 'erp4us #154').first()).toBeVisible();
  });

  await test.step('service rows open the matching service detail', async () => {
    await openAdministrationArea(page, 'Services & containers');
    await page
      .getByRole('rowheader', { name: 'NATS JetStream', exact: true })
      .getByRole('link', { name: 'NATS JetStream' })
      .press('Enter');
    await expect(page).toHaveURL('/administration/services/jetstream');
    await expect(
      page.getByRole('heading', { level: 1, name: 'NATS JetStream' }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Lifecycle and updates' }),
    ).toContainText('Not permitted');
    await page.goBack();
    await expect(
      administrationArea(page, 'Services & containers'),
    ).toHaveAttribute('aria-current', 'location');
  });

  await test.step('German, dark and narrow layouts stay readable and accessible', async () => {
    await setWorkspaceLanguage(page, 'de');
    await openAdministrationArea(page, 'NATS & JetStream');
    const messaging = page.getByRole('region', { name: 'JetStream-Zähler' });
    await expect(messaging).toContainText('10.079');
    await expect(messaging).toContainText(/13,9\sMB \(13\.916\.312 Byte\)/);
    await personalSettings(page).click();
    await page.getByLabel('Farbschema').selectOption('dark');
    await personalSettings(page).click();
    await page.setViewportSize({ width: 360, height: 800 });
    for (const name of [
      'Übersicht',
      'Benutzer & Rollen',
      'Mandanten & Organisationen',
      'NATS & JetStream',
      'Updates & Wartung',
    ]) {
      await openAdministrationArea(page, name);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(360);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
    await capture(page, 'administration-narrow-dark-de');
  });

  expect([...requested].sort()).toEqual([
    'GET /v1/admin/application-health',
    'GET /v1/session',
  ]);
  // The footer keeps polling health; let a request still in flight end quietly.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
