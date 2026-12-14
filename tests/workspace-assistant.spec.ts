import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { articleAnswer } from './fixtures/assistant-evidence.mjs';
import { captureDesignReference } from './support/design-reference';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  personalSettings,
  setWorkspaceLanguage,
  workspaceConversation,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const goal = '/v1/workspace/goals';
const token = 'synthetic-assistant-reader';
const motor = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'FIX-MOTOR',
  name: 'Synthetic motor',
};
const answer = articleAnswer('motor', [motor]);

async function open(page: Page) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '77ced91e-b988-4121-a4ed-f77055df87f5',
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: ['master-data.article.read'],
          },
          {
            tenant_id: other,
            organization_id: organization,
            tenant_name: 'Other company',
            organization_name: 'Service',
            permissions: ['master-data.article.read'],
          },
        ],
      },
    }),
  );
  await connectStockReader(page, token, undefined, {
    workspaceAssistant: true,
  });
  await workspaceConversation(page).press('Enter');
  const consent = page.getByRole('checkbox', {
    name: /Allow model assistance/,
  });
  return {
    prompt: page.getByLabel('What do you want to do?'),
    panel: page.locator('#workspace-goal-entry'),
    consent,
  };
}

async function intercept(page: Page, reply: (route: Route) => Promise<void>) {
  await page.route(`**${goal}`, (route) => {
    const request = route.request();
    const headers = request.headers();
    if (request.method() === 'HEAD') {
      expect(request.postData()).toBeNull();
      expect(headers['authorization']).toBeUndefined();
      expect(headers['x-erp4us-tenant']).toBeUndefined();
      expect(headers['x-erp4us-organization']).toBeUndefined();
      expect(headers['cookie']).toBeUndefined();
      return route.fulfill({
        status: 204,
        headers: { 'X-Erp4us-Workspace-Assistant-Contract': 'assistant-v1' },
      });
    }
    expect(request.method()).toBe('POST');
    expect(headers['authorization']).toBe(`Bearer ${token}`);
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    return reply(route);
  });
}

test('fixture: the shared prompt opens and restores scoped owner evidence by keyboard', async ({
  page,
}, testInfo) => {
  const methods: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === goal)
      methods.push(request.method());
  });
  const example = 'Which parts have motor in their description?';
  await intercept(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text: example,
      mode: 'assistant_v1',
      allow_model: true,
    });
    return route.fulfill({ json: answer });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const { prompt, panel, consent } = await open(page);
  await expect(
    panel.getByText('Scope name unavailable (1)', {
      exact: true,
    }),
  ).toBeVisible();
  await panel.getByRole('button', { name: example }).press('Enter');
  await expect(prompt).toBeFocused();
  await expect(prompt).toHaveValue(example);
  await prompt.press('Enter');
  expect(methods).toEqual([]);
  await consent.press('Space');
  await prompt.press('Enter');
  const evidence = panel.getByRole('link', {
    name: 'FIX-MOTOR — Synthetic motor',
  });
  const href = `/products/${motor.id}?tenant=${tenant}&organization=${organization}`;
  await expect(evidence).toHaveAttribute('href', href);
  await expect(evidence).toBeInViewport();
  await expect(panel.getByText(answer.answer, { exact: true })).toBeVisible();
  expect(methods).toEqual(['HEAD', 'POST']);
  await captureDesignReference(
    page,
    testInfo,
    'workspace-assistant-fixture-desktop',
  );
  const violations = await new AxeBuilder({ page })
    .include('#workspace-goal-entry')
    .analyze();
  expect(violations.violations).toEqual([]);

  await evidence.press('Escape');
  await expect(workspaceConversation(page)).toBeFocused();
  await expect(evidence).toBeHidden();
  await workspaceConversation(page).press('Enter');
  await expect(evidence).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Theme').selectOption('dark');
  await settings.click();
  await setWorkspaceLanguage(page, 'de');
  await evidence.focus();
  await expect(evidence).toBeInViewport();
  expect(
    await page.locator('body').evaluate((body) => body.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await captureDesignReference(
    page,
    testInfo,
    'workspace-assistant-fixture-mobile',
  );
  await panel
    .getByRole('button', { name: 'Konversation leeren' })
    .press('Enter');
  const germanPrompt = page.getByLabel('Was möchtest du tun?');
  await expect(germanPrompt).toBeFocused();
  await expect(germanPrompt).toHaveValue('');
  await expect(evidence).toHaveCount(0);
});

test('fixture: missing wiring, denial, disabled, unavailable, budget and invalid evidence remain distinct', async ({
  page,
}) => {
  let posts = 0;
  const { prompt, panel, consent } = await open(page);
  await consent.check();
  await prompt.fill('Which motor is recorded?');
  await page.route(`**${goal}`, (route) => {
    expect(route.request().method()).toBe('HEAD');
    return route.fulfill({
      status: 204,
      headers: { 'X-Erp4us-Workspace-Intent-Contract': 'read-v1' },
    });
  });
  await prompt.press('Enter');
  const status = panel.getByRole('status');
  await expect(status).toHaveText(
    'The workspace gateway route is unavailable.',
  );
  const transcript = panel.getByRole('list').filter({
    has: panel.getByRole('heading', { name: 'Which motor is recorded?' }),
  });
  const turns = transcript.locator(':scope > li');
  await expect(turns).toHaveCount(1);
  await intercept(page, (route) => {
    const response = [
      { status: 403 },
      { json: { kind: 'clarification', reason: 'model_disabled' } },
      { json: { kind: 'clarification', reason: 'model_unavailable' } },
      { json: { kind: 'clarification', reason: 'model_budget' } },
      {
        json: {
          ...answer,
          steps: [{ ...answer.steps[0], evidence: 'https://example.invalid' }],
        },
      },
      {
        json: {
          ...answer,
          steps: [
            {
              ...answer.steps[0],
              data: { matches: [{ ...motor, tenant_id: other }] },
            },
          ],
        },
      },
      { json: { ...answer, answer: null, grounding: 'withheld' } },
    ][posts++];
    return route.fulfill(response);
  });
  const notices = [
    /denied/i,
    'Model assistance is disabled in this scope.',
    'Model assistance is unavailable.',
    'The assistant reached a budget or usage limit.',
    'The assistant did not return usable owner evidence.',
    'The assistant did not return usable owner evidence.',
  ];
  for (const [index, text] of notices.entries()) {
    await prompt.press('Enter');
    // Both invalid replies have the same announcement. Wait for this turn,
    // rather than allowing the previous turn's message to satisfy the check.
    await expect(turns).toHaveCount(index + 2);
    await expect(status).toHaveText(text);
    await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toHaveCount(0);
  }
  await prompt.press('Enter');
  await expect(panel.getByText(/answer was withheld/)).toBeVisible();
  await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toBeVisible();
  await expect(panel.getByText(answer.answer, { exact: true })).toHaveCount(0);
  await expect(
    panel.getByRole('link', { name: 'Browse Articles without AI' }),
  ).toHaveAttribute('href', '/products');
  expect(posts).toBe(7);
});

test('fixture: cancel and company switch discard pending work, and the next scope starts empty', async ({
  page,
}) => {
  let release = () => {};
  await intercept(page, async (route) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    // The browser may have already aborted the request.
    await route.fulfill({ json: answer }).catch(() => undefined);
  });
  const { prompt, panel, consent } = await open(page);
  await consent.check();
  const status = panel.getByRole('status');
  await prompt.fill('Which parts have motor in their description?');
  for (const action of ['cancel', 'scope'] as const) {
    const sent = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === goal && request.method() === 'POST',
    );
    await prompt.press('Enter');
    await sent;
    await expect(status).toHaveText(/Checking for an answer/);
    if (action === 'cancel') {
      await panel
        .getByRole('button', { name: 'Cancel question' })
        .press('Enter');
      await expect(status).toHaveText('Question cancelled.');
      await expect(prompt).toBeFocused();
    } else {
      await page
        .getByLabel('Company and organization')
        .selectOption({ label: 'Other company / Service' });
      await expect(panel).toBeHidden();
    }
    release();
  }
  await workspaceConversation(page).press('Enter');
  await expect(prompt).toHaveValue('');
  await expect(
    panel.getByText('Other company / Service', { exact: true }),
  ).toBeVisible();
  await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toHaveCount(0);
});
