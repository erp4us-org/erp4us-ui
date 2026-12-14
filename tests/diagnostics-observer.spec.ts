import { execFileSync } from 'node:child_process';
import { openAdministrationArea } from './support/administration';
import { openWorkspaceAccess } from './support/workspace-preferences';
import { expect, test, type Page } from '@playwright/test';

const administration = 'Administration';
const servicesName = 'Service administration';
const logsName = 'Diagnostic logs (preview)';

function fixtureToken(subject: string): string {
  const fixture = process.env['ERP4US_DIAGNOSTICS_FIXTURE_DIR'];
  if (!fixture) throw new Error('Missing pinned synthetic identity fixture');
  return execFileSync(
    'python3',
    [
      '-c',
      'from identity_fixture import token; import sys; print(token(subject=sys.argv[1]))',
      subject,
    ],
    { cwd: fixture, encoding: 'utf8' },
  ).trim();
}

async function signIn(page: Page, subject: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(fixtureToken(subject));
  const verified = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/v1/session'),
  );
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  expect((await verified).ok()).toBe(true);
}

test.describe('live local diagnostics observer', () => {
  test.skip(process.env['ERP4US_RUNTIME_DIAGNOSTICS_E2E'] !== '1');

  test('the Diagnostics owner enforces independent platform grants through the UI origin', async ({
    request,
  }) => {
    const paths = [
      '/v1/admin/application-health',
      '/v1/admin/runtime',
      '/v1/admin/diagnostic-logs?limit=100',
    ];
    const roles = [
      ['synthetic-tenant-admin', [403, 403, 403]],
      ['synthetic-manual-buyer', [403, 403, 403]],
      ['synthetic-sales-observer', [403, 403, 403]],
      ['synthetic-planning-reader', [403, 403, 403]],
      ['synthetic-platform', [200, 403, 403]],
      ['synthetic-runtime', [403, 200, 403]],
      ['synthetic-logs', [403, 403, 200]],
    ] as const;
    for (const [subject, expected] of roles) {
      const headers = { Authorization: `Bearer ${fixtureToken(subject)}` };
      const statuses = await Promise.all(
        paths.map(async (path) => {
          const response = await request.get(path, {
            headers,
            maxRedirects: 0,
          });
          const status = response.status();
          await response.dispose();
          return status;
        }),
      );
      expect(statuses, subject).toEqual(expected);
    }
  });

  test('the workspace keeps runtime, history and health grants independent', async ({
    page,
  }) => {
    await page.goto('/administration');
    await signIn(page, 'synthetic-tenant-admin');
    await page.goBack();
    await expect(
      page.getByText('A platform diagnostics permission is required.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: administration })).toHaveCount(
      0,
    );

    await signIn(page, 'synthetic-platform');
    await page.getByRole('link', { name: administration }).click();
    await expect(
      page.getByRole('heading', { name: 'Application health' }),
    ).toBeVisible();
    await expect(
      page.getByRole('row', { name: /manufacturing Ready/i }),
    ).toBeVisible();
    await openAdministrationArea(page, 'Services & containers');
    const services = page.getByRole('region', { name: servicesName });
    await expect(services).toContainText('Runtime: platform access required');
    await expect(page.getByRole('region', { name: logsName })).toHaveCount(0);

    await signIn(page, 'synthetic-runtime');
    await page.getByRole('link', { name: administration }).click();
    await openAdministrationArea(page, 'Services & containers');
    await expect(
      services.getByRole('listitem').filter({
        has: page.getByRole('heading', { name: 'Manufacturing', exact: true }),
      }),
    ).toContainText('Present, running');
    await expect(services).toContainText('Runtime scan observed at');
    await expect(services).toContainText('Runtime scan expires at');
    await openAdministrationArea(page, 'Updates & maintenance');
    await expect(
      page.getByRole('region', { name: 'Deployment and lifecycle' }),
    ).toContainText('no image, version');
    await expect(page.getByRole('region', { name: logsName })).toHaveCount(0);

    await signIn(page, 'synthetic-logs');
    await page.getByRole('link', { name: administration }).click();
    const logs = page.getByRole('region', { name: logsName });
    await openAdministrationArea(page, 'Services & containers');
    await expect(services).toContainText('Runtime: platform access required');
    await openAdministrationArea(page, 'Diagnostics & logs');
    const logPage = page.waitForResponse((response) =>
      response.url().includes('/v1/admin/diagnostic-logs?'),
    );
    await logs
      .getByRole('button', { name: 'Show diagnostic logs' })
      .press('Enter');
    const response = await logPage;
    expect(response.ok()).toBe(true);
    expect(await response.text()).not.toMatch(
      /synthetic-fixture-|unknown_code|0{100}/,
    );
    await expect(
      logs.getByRole('cell', { name: 'Manufacturing listening' }).first(),
    ).toBeVisible();
    await expect(logs).not.toContainText(
      /synthetic-fixture-|unknown_code|0{100}/,
    );
  });
});
