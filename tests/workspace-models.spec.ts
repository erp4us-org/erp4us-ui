import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const foreignTenant = 'a260610d-ebcf-4bb7-b871-9d221ace30a8';
const foreignOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const permission = 'registry.workspace-model.admin';
const statusPath = '/v1/admin/workspace-models';
const entry = '/administration/ai-models';
const token = 'synthetic-model-operator';
const unrouted = {
  profile_id: null,
  configured: false,
  usable: false,
  reason: 'unrouted',
  capability: null,
  provider: null,
  embedding_dimensions: null,
  connection_test_available: false,
};
const effective = {
  endpoint_policy: 'loopback_no_upstream',
  profiles: [
    { ...unrouted, role: 'fast' },
    {
      ...unrouted,
      role: 'assistant',
      profile_id: 'workspace-mock',
      configured: true,
      usable: true,
      reason: null,
      capability: 'text',
      provider: {
        protocol: 'openai_compatible',
        model: 'synthetic-model',
        max_input_tokens: 1024,
        json_mode: true,
        secret_reference: null,
      },
      connection_test_available: true,
    },
    { ...unrouted, role: 'reasoning' },
    { ...unrouted, role: 'embedding' },
  ],
  budget: {
    currency: 'EUR',
    state: 'known',
    month: '2026-12',
    limit: '20.000000',
    demo_ceiling: '20.000000',
    spent: '16.000000',
    reserved: '0.000001',
    available: '3.999999',
    warning: true,
  },
};
const snapshot = {
  configuration_management: 'operator_file_restart',
  configuration_file: 'restart_required',
  effective,
};

async function signIn(page: Page) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '77ced91e-b988-4121-a4ed-f77055df87f5',
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: [permission],
          },
          {
            tenant_id: foreignTenant,
            organization_id: organization,
            tenant_name: 'Other company',
            permissions: [permission],
          },
          {
            tenant_id: tenant,
            organization_id: foreignOrganization,
            organization_name: 'Reader',
            permissions: ['master-data.article.read'],
          },
        ],
      },
    }),
  );
  await connectStockReader(page, token);
}

test('fixture: a model operator reviews exact budgets and explicitly tests an eligible mock', async ({
  page,
}, testInfo) => {
  let probes = 0;
  await page.route(`**${statusPath}`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()).toMatchObject({
      authorization: `Bearer ${token}`,
      'x-erp4us-tenant': tenant,
      'x-erp4us-organization': organization,
    });
    return route.fulfill({ json: snapshot });
  });
  await page.route(`**${statusPath}/assistant/connection-test`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('POST');
    expect(request.postData()).toBeNull();
    expect(request.headers()).toMatchObject({
      authorization: `Bearer ${token}`,
      'x-erp4us-tenant': tenant,
      'x-erp4us-organization': organization,
    });
    probes++;
    return route.fulfill(
      probes === 1 ? { json: { observation: 'responded' } } : { status: 429 },
    );
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const main = page.getByRole('main');
  await page
    .getByRole('link', { name: 'Administration', exact: true })
    .press('Enter');
  await main.getByRole('link', { name: 'AI & Models' }).press('Enter');
  await expect(page).toHaveURL(entry);
  for (const value of ['€16.000000', '€0.000001', '€3.999999', '2026-12'])
    await expect(main.getByText(value, { exact: true })).toBeVisible();
  await expect(main.getByText('File changed · restart required')).toBeVisible();
  await expect(
    main.getByText(/at least 80% of the monthly limit/),
  ).toBeVisible();
  await expect(main.getByRole('article')).toHaveCount(4);
  await expect(
    main.getByRole('button', { name: /save|reset|edit/i }),
  ).toHaveCount(0);
  const action = main.getByRole('button', { name: 'Test mock connection' });
  await expect(action).toHaveCount(1);
  expect(probes).toBe(0);
  await action.press('Enter');
  await expect(action).toBeFocused();
  await expect(main.getByRole('status')).toHaveText(
    'The loopback mock responded.',
  );
  await captureDesignReference(page, testInfo, 'ai-models-fixture-desktop');
  expect(
    (await new AxeBuilder({ page }).include('#content').analyze()).violations,
  ).toEqual([]);
  await action.press('Enter');
  await expect(main.getByRole('status')).toHaveText(/cooling down/);
  expect(probes).toBe(2);

  await page.setViewportSize({ width: 360, height: 800 });
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Theme').selectOption('dark');
  await settings.click();
  await setWorkspaceLanguage(page, 'de');
  await expect(
    main.getByRole('heading', { name: 'KI & Modelle' }),
  ).toBeVisible();
  const remaining = main.getByText(/3,999999\s+€/);
  await expect(remaining).toBeVisible();
  expect(
    await remaining.evaluate((value) => {
      const range = document.createRange();
      range.selectNodeContents(value);
      return range.getClientRects().length;
    }),
  ).toBe(1);
  expect(
    await page.locator('body').evaluate((body) => body.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await main
    .getByRole('heading', { name: 'Gemeinsames Monatsbudget' })
    .scrollIntoViewIfNeeded();
  await captureDesignReference(page, testInfo, 'ai-models-fixture-mobile');
});

test('fixture: scope changes discard a pending read and distinguish denial and unavailable evidence', async ({
  page,
}) => {
  let reads = 0;
  let releaseOldRead = () => {};
  const hold = new Promise<void>((resolve) => {
    releaseOldRead = resolve;
  });
  const started = page.waitForRequest(`**${statusPath}`);
  await page.route(`**${statusPath}`, async (route) => {
    reads++;
    if (reads === 1) {
      expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
      await hold;
      await route.fulfill({ json: snapshot }).catch(() => undefined);
      return;
    }
    expect(route.request().headers()['x-erp4us-tenant']).toBe(foreignTenant);
    if (reads === 2) await route.fulfill({ status: 503 });
    else if (reads === 3) await route.fulfill({ status: 403 });
    else if (reads === 4)
      await route.fulfill({
        json: {
          ...snapshot,
          effective: { ...effective, endpoint_policy: 'trusted_https' },
        },
      });
    else
      await route.fulfill({
        json: {
          ...snapshot,
          effective: {
            ...effective,
            profiles: effective.profiles.map((profile) => ({
              ...profile,
              connection_test_available: false,
            })),
            budget: {
              currency: 'EUR',
              limit: '20.000000',
              demo_ceiling: null,
              state: 'unknown',
              reason: 'ledger_unsettled',
            },
          },
        },
      });
  });
  await signIn(page);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'AI & Models' }).click();
  await started;
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(
    main.getByText(/Model status is currently unavailable/),
  ).toBeVisible();
  releaseOldRead();
  const refresh = main.getByRole('button', { name: 'Check model status' });
  await refresh.click();
  await expect(main.getByText('Access denied to model status.')).toBeVisible();
  await expect(main.getByRole('article')).toHaveCount(0);
  await refresh.click();
  await expect(
    main.getByText(/Model status is currently unavailable/),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Test mock connection' }),
  ).toHaveCount(0);
  await refresh.click();
  await expect(main.getByText(/Budget balances are unknown/)).toBeVisible();
  await expect(main.getByText('Consumed', { exact: true })).toHaveCount(0);
  await scope.selectOption({ index: 2 });
  await expect(main.getByText('Access denied to model status.')).toBeVisible();
  await expect(main.getByRole('article')).toHaveCount(0);
  await expect(refresh).toHaveCount(0);
  expect(reads).toBe(5);
});
