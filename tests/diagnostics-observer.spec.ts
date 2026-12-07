import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';

const administration = 'Administration';
const servicesName = 'Service administration';
const logsName = 'Diagnostic logs (preview)';

async function signIn(page: Page, subject: string) {
  const fixture = process.env['ERP4US_DIAGNOSTICS_FIXTURE_DIR'];
  if (!fixture) throw new Error('Missing pinned synthetic identity fixture');
  const token = execFileSync(
    'python3',
    [
      '-c',
      'from identity_fixture import token; import sys; print(token(subject=sys.argv[1]))',
      subject,
    ],
    { cwd: fixture, encoding: 'utf8' },
  ).trim();
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Local demo access' })
    .click();
  await page.getByLabel('Demo token').fill(token);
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
    const services = page.getByRole('region', { name: servicesName });
    await expect(services).toContainText('Runtime: platform access required');
    await expect(page.getByRole('region', { name: logsName })).toHaveCount(0);

    await signIn(page, 'synthetic-runtime');
    await page.getByRole('link', { name: administration }).click();
    await expect(
      services.getByRole('listitem').filter({
        has: page.getByRole('heading', { name: 'Manufacturing', exact: true }),
      }),
    ).toContainText('Present, running');
    await expect(page.getByRole('region', { name: logsName })).toHaveCount(0);

    await signIn(page, 'synthetic-logs');
    await page.getByRole('link', { name: administration }).click();
    const logs = page.getByRole('region', { name: logsName });
    await expect(services).toContainText('Runtime: platform access required');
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
