import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { articleAnswer } from './fixtures/assistant-evidence.mjs';
import { captureDesignReference } from './support/design-reference';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import {
  openWorkspaceSearch,
  workspaceSearchDialog,
} from './support/workspace-search';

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
  return { prompt: await openWorkspaceSearch(page), panel: conversation(page) };
}

function conversation(page: Page) {
  return workspaceSearchDialog(page).getByRole('region', {
    name: /^(Workspace conversation|Arbeitsbereich-Konversation)$/,
  });
}

// A question (ending in "?") goes to the assistant on Enter.
async function ask(prompt: Locator, text: string) {
  await prompt.fill(text);
  await prompt.press('Enter');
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

test('fixture: a question in the central search opens scoped owner evidence by keyboard', async ({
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
  const { prompt, panel } = await open(page);
  await prompt.fill(example);
  await expect(
    page.getByRole('option', { name: `Ask the assistant: “${example}”` }),
  ).toBeVisible();
  expect(methods).toEqual([]);
  await prompt.press('Enter');
  const evidence = panel.getByRole('link', {
    name: 'FIX-MOTOR — Synthetic motor',
  });
  const href = `/products/${motor.id}?tenant=${tenant}&organization=${organization}`;
  await expect(evidence).toHaveAttribute('href', href);
  await expect(evidence).toBeInViewport();
  await expect(panel.getByText(answer.answer, { exact: true })).toBeVisible();
  await expect(prompt).toHaveValue('');
  expect(methods).toEqual(['HEAD', 'POST']);
  await captureDesignReference(
    page,
    testInfo,
    'workspace-assistant-fixture-desktop',
  );
  const violations = await new AxeBuilder({ page })
    .include('dialog.search-center')
    .analyze();
  expect(violations.violations).toEqual([]);

  // Back leaves the conversation first, then closes the search.
  await prompt.press('Escape');
  await expect(panel).toBeHidden();
  await expect(prompt).toBeFocused();
  await prompt.press('Escape');
  await expect(workspaceSearchDialog(page)).toBeHidden();

  await page.setViewportSize({ width: 360, height: 800 });
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Theme').selectOption('dark');
  await settings.click();
  await setWorkspaceLanguage(page, 'de');
  const germanPrompt = await openWorkspaceSearch(page);
  await ask(germanPrompt, example);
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
  await expect(germanPrompt).toBeFocused();
  await expect(germanPrompt).toHaveValue('');
  await expect(evidence).toHaveCount(0);
});

test('fixture: missing wiring, denial, disabled, unavailable, budget and invalid evidence remain distinct', async ({
  page,
}) => {
  let posts = 0;
  const question = 'Which motor is recorded?';
  const { prompt, panel } = await open(page);
  await page.route(`**${goal}`, (route) => {
    expect(route.request().method()).toBe('HEAD');
    return route.fulfill({
      status: 204,
      headers: { 'X-Erp4us-Workspace-Intent-Contract': 'read-v1' },
    });
  });
  await ask(prompt, question);
  const status = panel.getByRole('status');
  await expect(status).toHaveText(
    'The workspace gateway route is unavailable.',
  );
  const turns = panel.getByRole('heading', { name: question, exact: true });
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
    // Consecutive identical notices must not let the next request start early.
    const answered = page.waitForResponse(
      (response) =>
        response.url().endsWith(goal) && response.request().method() === 'POST',
    );
    await ask(prompt, question);
    await answered;
    // Both invalid replies have the same announcement. Wait for this turn,
    // rather than allowing the previous turn's message to satisfy the check.
    await expect(turns).toHaveCount(index + 2);
    await expect(status).toHaveText(text);
    await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toHaveCount(0);
  }
  await ask(prompt, question);
  await expect(panel.getByText(/answer was withheld/)).toBeVisible();
  await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toBeVisible();
  await expect(panel.getByText(answer.answer, { exact: true })).toHaveCount(0);
  expect(posts).toBe(7);
});

test('fixture: cancel keeps the question retryable and a company switch starts empty', async ({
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
  const { prompt, panel } = await open(page);
  const status = panel.getByRole('status');
  const sent = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === goal && request.method() === 'POST',
  );
  await ask(prompt, 'Which parts have motor in their description?');
  await sent;
  await expect(status).toHaveText(/Checking for an answer/);
  await panel.getByRole('button', { name: 'Cancel question' }).press('Enter');
  await expect(status).toHaveText('Question cancelled.');
  await expect(prompt).toBeFocused();
  release();
  await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toHaveCount(0);

  await prompt.press('Escape');
  await prompt.press('Escape');
  await expect(workspaceSearchDialog(page)).toBeHidden();
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'Other company / Service' });
  await openWorkspaceSearch(page);
  await expect(prompt).toHaveValue('');
  await expect(panel).toBeHidden();
  await expect(panel.getByRole('link', { name: /FIX-MOTOR/ })).toHaveCount(0);
});

test('fixture: a process answer shows its sources and the missing permissions', async ({
  page,
}) => {
  const order = '5c2f3a8e-4b7d-4e21-9a6f-0d1c2b3a4e5f';
  await intercept(page, (route) =>
    route.fulfill({
      json: {
        kind: 'assistant_answer',
        source: 'deterministic',
        answer: 'Order SO-00000042 is confirmed. Still waiting for stock.',
        grounding: 'verified',
        steps: [
          {
            step: 1,
            tool: 'sales_order_by_number',
            arguments: { order_number: 'SO-00000042' },
            evidence:
              '/v1/sales/order-directory/combined?order_number=SO-00000042',
            outcome: 'found',
            data: { id: order },
            data_truncated: false,
            sources: [],
          },
          {
            step: 2,
            tool: 'order_purchase_orders',
            arguments: {},
            evidence: `/v1/procurement/sales-orders/${order}/purchase-orders`,
            outcome: 'forbidden',
            data: null,
            data_truncated: false,
            sources: [],
          },
        ],
        sources: [
          {
            service: 'sales',
            resource: 'sales_order',
            id: order,
            label: 'SO-00000042',
            api: `/v1/sales/orders/${order}`,
            ui: `/sales/orders/${order}`,
          },
          {
            service: 'inventory',
            resource: 'article_stock',
            id: 'NM-1000',
            api: '/v1/inventory/article-stock/revisions?sku=NM-1000',
          },
          {
            service: 'sales',
            resource: 'sales_order',
            id: order,
            label: 'Elsewhere',
            api: `/v1/sales/orders/${order}`,
            ui: 'https://example.invalid/sales/orders',
          },
        ],
        missing_permissions: ['procurement.purchase-order.read'],
        usage: { model_calls: 0 },
      },
    }),
  );
  const { prompt, panel } = await open(page);
  await ask(prompt, 'What is missing for order 42?');
  await expect(
    panel.getByText('Order SO-00000042 is confirmed. Still waiting for stock.'),
  ).toBeVisible();
  await expect(
    panel.getByRole('link', { name: 'SO-00000042' }),
  ).toHaveAttribute(
    'href',
    `/sales/orders/${order}?tenant=${tenant}&organization=${organization}`,
  );
  await expect(panel.getByText('Article stock: NM-1000')).toBeVisible();
  await expect(panel.getByText('Elsewhere')).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Elsewhere' })).toHaveCount(0);
  await expect(
    panel.getByText(
      'Part of this answer needs more permissions: procurement.purchase-order.read',
    ),
  ).toBeVisible();
  await expect(panel.getByText('Owner evidence')).toHaveCount(0);
});
