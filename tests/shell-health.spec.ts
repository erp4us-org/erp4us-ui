import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('footer shares authorized diagnostics and keeps failed or stale evidence distinct', async ({
  page,
}) => {
  const healthPath = '/v1/admin/application-health';
  const tenantGrant = {
    tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
    organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
    permissions: ['platform.health.read'],
  };
  await page.clock.install();
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [tenantGrant],
        platform_permissions:
          route.request().headers()['authorization'] === 'Bearer shell-monitor'
            ? ['platform.health.read']
            : [],
      },
    }),
  );

  let requests = 0;
  let status = 200;
  let age = 0;
  let readiness = 'unready';
  let relay = 'stale';
  await page.route(`**${healthPath}`, async (route) => {
    requests++;
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['authorization']).toBe('Bearer shell-monitor');
    expect(request.headers()['x-erp4us-tenant']).toBeUndefined();
    expect(request.headers()['x-erp4us-organization']).toBeUndefined();
    if (status !== 200) return route.fulfill({ status });
    const now = await page.evaluate(() => Date.now());
    return route.fulfill({
      json: {
        observed_at_unix_ms: now - age,
        application_checks: [{ service: 'master-data', readiness }],
        jetstream: { stream: null, consumer: null },
        article_relay_heartbeat: {
          state: relay,
          interval_seconds: 1,
          instance_id: null,
          age_seconds: null,
        },
      },
    });
  });

  await page.goto('/local-access');
  const signIn = async (principal: string) => {
    await page.getByLabel('Demo token').fill(principal);
    await page.getByRole('button', { name: 'Use for this session' }).click();
    await expect(page.getByLabel('Company and organization')).toBeVisible();
  };
  const footer = page.getByRole('contentinfo');
  const tick = () => page.clock.fastForward(6100);
  await signIn('shell-tenant');
  await tick();
  expect(requests).toBe(0);
  await expect(footer).not.toContainText(/Health|Application checks/);
  await expect(
    page.getByRole('link', { name: 'Administration', exact: true }),
  ).toHaveCount(0);

  await signIn('shell-monitor');
  await page.setViewportSize({ width: 320, height: 720 });
  const details = footer.getByRole('button', { name: 'Status details' });
  await expect(details).toHaveAttribute('aria-expanded', 'false');
  await expect(
    footer.getByText('Article changes are reaching other areas late'),
  ).toBeInViewport();
  const healthLink = footer.getByRole('link', {
    name: 'Application checks: warning',
  });
  await expect(healthLink).toBeInViewport();
  await healthLink.press('Enter');
  await expect(
    page
      .getByRole('table', { name: 'Application health' })
      .getByRole('cell', { name: 'Unready' }),
  ).toBeVisible();
  expect(requests).toBe(1);

  age = 60_000;
  await tick();
  await expect(footer).toContainText('Application checks: stale');
  await expect(footer).not.toContainText(
    'Article changes are reaching other areas late',
  );

  age = 0;
  readiness = 'invalid';
  await tick();
  await expect(footer).toContainText('Application checks: unavailable');
  status = 503;
  await tick();
  await expect.poll(() => requests).toBe(4);
  await expect(footer).toContainText('Application checks: unavailable');

  status = 200;
  readiness = 'ready';
  relay = 'fresh';
  await tick();
  await expect(footer).toContainText('Application checks: ready');

  status = 403;
  await tick();
  await expect(footer).toContainText('Application checks: access denied');
  const afterDenial = requests;
  await tick();
  expect(requests).toBe(afterDenial);

  await openWorkspaceAccess(page);
  await page.getByRole('button', { name: 'Clear session credential' }).click();
  await expect(footer).not.toContainText(/Health|Application checks/);
  await expect(footer.getByRole('link')).toHaveCount(0);
});
