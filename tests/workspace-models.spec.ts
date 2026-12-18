import { forgetWorkspaceSignIn } from './support/preview-browser';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceAccess,
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { openAdministrationArea } from './support/administration';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const foreignTenant = 'a260610d-ebcf-4bb7-b871-9d221ace30a8';
const foreignOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const permission = 'registry.workspace-model.admin';
const writePermission = 'registry.workspace-model.policy.write';
const statusPath = '/v1/admin/workspace-models';
const policyPath = `${statusPath}/policy`;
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

async function signIn(page: Page, editor = false) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '77ced91e-b988-4121-a4ed-f77055df87f5',
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: editor ? [permission, writePermission] : [permission],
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

test.beforeEach(async ({ page }) => {
  await page.route(`**${policyPath}`, (route) =>
    route.fulfill({ status: 409 }),
  );
});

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
  await openAdministrationArea(page, 'AI & models');
  await expect(page).toHaveURL(entry);
  for (const value of ['EUR 16.00', 'EUR 0.000001', 'EUR 3.999999', '2026-12'])
    await expect(main.getByText(value, { exact: true })).toBeVisible();
  await expect(main.getByText('File changed · restart required')).toBeVisible();
  await expect(
    main.getByText(/at least 80% of the monthly limit/),
  ).toBeVisible();
  await expect(main.getByRole('article')).toHaveCount(4);
  await expect(
    main.getByRole('button', { name: /save|reset|edit/i }),
  ).toHaveCount(0);
  const action = main.getByRole('button', { name: 'Test the connection' });
  await expect(action).toHaveCount(1);
  expect(probes).toBe(0);
  await action.press('Enter');
  await expect(action).toBeFocused();
  const observation = main
    .getByRole('article', { name: 'Workspace assistant' })
    .getByRole('status');
  await expect(observation).toHaveText('The connection works.');
  await captureDesignReference(page, testInfo, 'ai-models-fixture-desktop');
  expect(
    (await new AxeBuilder({ page }).include('#content').analyze()).violations,
  ).toEqual([]);
  await action.press('Enter');
  await expect(observation).toHaveText(/Try again shortly/);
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
  const remaining = main.getByText(/3,999999/);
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
  await openAdministrationArea(page, 'AI & models');
  const main = page.getByRole('main');
  await started;
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(
    main.getByText(/Model status is currently unavailable/),
  ).toBeVisible();
  releaseOldRead();
  const refresh = main.getByRole('button', { name: 'Refresh', exact: true });
  await refresh.click();
  await expect(main.getByText('Access denied to model status.')).toBeVisible();
  await expect(main.getByRole('article')).toHaveCount(0);
  await refresh.click();
  await expect(
    main.getByText(/Model status is currently unavailable/),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Test the connection' }),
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

const exampleRevision =
  '64ed6e5bb8424850b6d160a3d8b6760db9e2f798e7c543adbc6ea60c3c0be162';
const exampleRoutes = {
  assistant: 'local-assistant',
  reasoning: 'local-reasoning',
};
const profiles = [
  ...Object.values(exampleRoutes).map((profile_id) => ({
    profile_id,
    capability: 'text',
    eligible_roles: ['assistant', 'reasoning'],
  })),
  { profile_id: 'embedding-only', capability: 'embedding', eligible_roles: [] },
];

test('fixture: eligible routes are saved explicitly, reopened and disabled without dropping selections', async ({
  page,
}, testInfo) => {
  const writes: unknown[] = [];
  let saved: { enabled: boolean; routes: Record<string, string> } | null = null;
  let revision = exampleRevision;
  await page.route(`**${statusPath}`, (route) =>
    route.fulfill({ json: snapshot }),
  );
  await page.route(`**${policyPath}`, (route) => {
    const request = route.request();
    expect(request.headers()).toMatchObject({
      'x-erp4us-tenant': tenant,
      'x-erp4us-organization': organization,
      authorization: `Bearer ${token}`,
    });
    if (request.method() === 'PUT') {
      expect(request.headers()['content-type']).toBe('application/json');
      const { expected_revision, enabled, routes } = request.postDataJSON();
      expect(expected_revision).toBe(revision);
      writes.push(request.postDataJSON());
      saved = { enabled, routes };
      revision = String(writes.length).repeat(64);
    } else {
      expect(request.method()).toBe('GET');
    }
    return route.fulfill({
      json: {
        revision,
        saved,
        active: saved?.enabled ? saved.routes : {},
        state: saved?.enabled ? 'active' : 'disabled',
        available_profiles: profiles,
      },
    });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, true);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await openAdministrationArea(page, 'AI & models');
  await expect(page).toHaveURL(entry);
  const save = page.getByRole('button', { name: 'Save routing' });
  const toggle = page.getByRole('checkbox', {
    name: 'Enable assistant routing',
  });
  const standard = page.getByRole('combobox', { name: 'Workspace assistant' });
  const deep = page.getByRole('combobox', { name: 'Reasoning' });
  await expect(page.getByText('Routing disabled')).toBeVisible();
  const edit = page.getByRole('button', { name: 'Change routing' });
  await expect(toggle).toHaveCount(0);
  await edit.press('Enter');
  await expect(toggle).toBeFocused();
  await standard.selectOption(exampleRoutes.assistant);
  await expect(
    page.getByRole('button', { name: 'Refresh', exact: true }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Cancel', exact: true })
    .press('Enter');
  await expect(edit).toBeFocused();
  await edit.press('Enter');
  await expect(standard).toHaveValue('');
  await toggle.press('Space');
  await expect(
    page.getByText(/Choose a Workspace assistant profile/),
  ).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(standard.locator('option')).toHaveText([
    'No route',
    'local-assistant',
    'local-reasoning',
  ]);
  await standard.selectOption(exampleRoutes.assistant);
  await deep.selectOption(exampleRoutes.reasoning);
  expect(writes).toEqual([]);
  await save.press('Enter');
  await expect(edit).toBeFocused();
  await expect(page.getByText('Assistant routing saved.')).toBeVisible();
  expect(writes).toEqual([
    {
      expected_revision: exampleRevision,
      enabled: true,
      routes: exampleRoutes,
    },
  ]);
  const table = page.getByRole('table', {
    name: 'Saved and active assistant routes',
  });
  await expect(
    table.getByRole('row', {
      name: 'Reasoning local-reasoning local-reasoning',
    }),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('#content').analyze()).violations,
  ).toEqual([]);
  await captureDesignReference(page, testInfo, 'ai-model-routing-en');

  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(
    page.getByText(/Sign in through Workspace access to review AI/),
  ).toBeVisible();
  await openWorkspaceAccess(page);
  await page.getByRole('button', { name: 'Sign in with Keycloak' }).click();
  await expect(page).toHaveURL(entry);
  await edit.press('Enter');
  await expect(toggle).toBeChecked();
  await expect(deep).toHaveValue(exampleRoutes.reasoning);
  await toggle.press('Space');
  await save.press('Enter');
  await expect(
    table.getByRole('row', { name: 'Reasoning local-reasoning No route' }),
  ).toBeVisible();
  expect(writes.at(-1)).toEqual({
    expected_revision: '1'.repeat(64),
    enabled: false,
    routes: exampleRoutes,
  });
  expect(writes).toHaveLength(2);
});

test('fixture: conflict and uncertain writes require an explicit reread before another edit', async ({
  page,
}, testInfo) => {
  let reads = 0;
  let writes = 0;
  await page.route(`**${statusPath}`, (route) =>
    route.fulfill({ json: snapshot }),
  );
  await page.route(`**${policyPath}`, (route) => {
    if (route.request().method() === 'PUT') {
      writes++;
      return route.fulfill({ status: writes === 1 ? 409 : 503 });
    }
    reads++;
    const saved =
      reads === 1
        ? null
        : {
            enabled: reads === 2,
            routes: {
              assistant: reads === 2 ? 'retired-profile' : 'local-assistant',
            },
          };
    return route.fulfill({
      json: {
        revision: String(reads).repeat(64),
        state: reads === 2 ? 'review_required' : 'disabled',
        saved,
        active: {},
        available_profiles: profiles,
      },
    });
  });
  await signIn(page, true);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await openAdministrationArea(page, 'AI & models');
  const save = page.getByRole('button', { name: 'Save routing' });
  const reload = page.getByRole('button', { name: 'Refresh' });
  const standard = page.getByRole('combobox', { name: 'Workspace assistant' });
  const edit = page.getByRole('button', { name: 'Change routing' });
  await edit.click();
  await standard.selectOption('local-assistant');
  await save.click();
  await expect(
    page.getByText(/Someone changed the settings meanwhile/),
  ).toBeVisible();
  await expect(reload).toBeFocused();
  await expect(save).toHaveCount(0);
  expect(reads).toBe(1);
  await reload.press('Enter');
  await expect(
    page.getByText('Review required', { exact: true }),
  ).toBeVisible();
  await edit.click();
  await expect(standard).toHaveValue('retired-profile');
  await expect(
    standard.getByRole('option', { name: /retired-profile/ }),
  ).toBeDisabled();
  await expect(save).toBeDisabled();

  await page.setViewportSize({ width: 360, height: 844 });
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Theme').selectOption('dark');
  await settings.click();
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByText('Überprüfung erforderlich', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Routen speichern' }),
  ).toBeDisabled();
  expect(
    await page.locator('body').evaluate((body) => body.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect(
    (await new AxeBuilder({ page }).include('#content').analyze()).violations,
  ).toEqual([]);
  await captureDesignReference(page, testInfo, 'ai-model-routing-de-review');
  await setWorkspaceLanguage(page, 'en');

  await standard.selectOption('local-assistant');
  await page
    .getByRole('checkbox', { name: 'Enable assistant routing' })
    .uncheck();
  await save.click();
  await expect(page.getByText(/The save was not confirmed/)).toBeVisible();
  await expect(save).toHaveCount(0);
  expect(writes).toBe(2);
  expect(reads).toBe(2);
  await reload.click();
  await page.getByText('Policy revision', { exact: true }).click();
  await expect(page.getByText('Saved setting: disabled.')).toBeVisible();
  await edit.click();
  await expect(standard).toHaveValue('local-assistant');
  expect(writes).toBe(2);
});

test('fixture: switching scope discards a pending edit and keeps the new policy read-only', async ({
  page,
}) => {
  let readCount = 0;
  let finishWrite = () => {};
  const slow = new Promise<void>((resolve) => {
    finishWrite = resolve;
  });
  const initial = {
    revision: exampleRevision,
    state: 'disabled',
    saved: null,
    active: {},
    available_profiles: profiles,
  };
  await page.route(`**${statusPath}`, (route) =>
    route.fulfill({ json: snapshot }),
  );
  await page.route(`**${policyPath}`, async (route) => {
    const request = route.request();
    if (request.method() === 'PUT') {
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      await slow;
      await route.fulfill({ status: 503 }).catch(() => undefined);
      return;
    }
    readCount++;
    if (request.headers()['x-erp4us-tenant'] === foreignTenant) {
      if (readCount === 2) await route.fulfill({ status: 403 });
      else if (readCount === 3) await route.fulfill({ status: 503 });
      else if (readCount === 4)
        await route.fulfill({ json: { ...initial, active: { fast: 'bad' } } });
      else await route.fulfill({ json: initial });
    } else await route.fulfill({ json: initial });
  });
  await signIn(page, true);
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await openAdministrationArea(page, 'AI & models');
  const standard = page.getByRole('combobox', { name: 'Workspace assistant' });
  await page.getByRole('button', { name: 'Change routing' }).click();
  await standard.selectOption('local-assistant');
  const started = page.waitForRequest(
    (request) =>
      request.url().endsWith(policyPath) && request.method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Save routing' }).press('Enter');
  await started;
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(
    page.getByText('Access denied to assistant routing.'),
  ).toBeVisible();
  finishWrite();
  const reload = page.getByRole('button', { name: 'Refresh' });
  await reload.click();
  await expect(
    page.getByText('Assistant routing is unavailable.'),
  ).toBeVisible();
  await reload.click();
  await expect(
    page.getByText('Assistant routing is unavailable.'),
  ).toBeVisible();
  await reload.click();
  await expect(
    page.getByText(/Read only: you can inspect routing/),
  ).toBeVisible();
  await expect(standard).toHaveCount(0);
  await expect(page.getByText(/The save was not confirmed/)).toHaveCount(0);
  await scope.selectOption({ index: 0 });
  await expect(standard).toHaveCount(0);
  await page.getByRole('button', { name: 'Change routing' }).click();
  await expect(standard).toHaveValue('');
});
