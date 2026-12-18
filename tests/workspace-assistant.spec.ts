import { createHash } from 'node:crypto';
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

async function open(page: Page, extra: string[] = []) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '77ced91e-b988-4121-a4ed-f77055df87f5',
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: ['master-data.article.read', ...extra],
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

test('fixture: receipt guidance cites only the installed handbook without sending the question', async ({
  page,
}) => {
  const version = '2026.12.16.36';
  const site = 'https://erp4us-org.github.io';
  const path = `/docs/${version}/goods-receipt/#open-quantity`;
  const heading = 'Check an outstanding delivery';
  await page.route('**/release.json', (route) =>
    route.fulfill({ json: { release: version } }),
  );
  let requests = 0;
  await page.route(`${site}/**`, (route) => {
    const request = route.request();
    expect(request.url()).toBe(`${site}/docs/help/${version}/en.json`);
    expect(request.postData()).toBeNull();
    for (const header of [
      'authorization',
      'referer',
      'cookie',
      'x-erp4us-tenant',
      'x-erp4us-organization',
    ])
      expect(request.headers()[header]).toBeUndefined();
    requests++;
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: {
        version: requests === 1 ? version : '2026.12.16.35',
        locale: 'en',
        sections: {
          'inventory.goods-receipt.open': {
            heading,
            path,
            text: 'Read Open on the line.',
            audience: 'user',
          },
        },
      },
    });
  });
  const { prompt, panel } = await open(page, [
    'procurement.purchase-order.read',
    'inventory.reservation.read',
  ]);
  await ask(prompt, 'How do I check the open quantity on a goods receipt?');
  await expect(
    panel.getByRole('link', { name: `${heading} · ${version}` }),
  ).toHaveAttribute('href', site + path);
  await ask(prompt, 'How do I see the remaining quantity on a goods receipt?');
  await expect(
    panel.getByRole('link', { name: 'Choose a handbook release' }),
  ).toHaveAttribute('href', site + '/docs/');
  await expect(panel.getByText('Read Open on the line.')).toHaveCount(1);
});

test('fixture: Ctrl+Enter in the central search asks the assistant directly', async ({
  page,
}) => {
  const asked: string[] = [];
  await intercept(page, (route) => {
    asked.push((route.request().postDataJSON() as { text: string }).text);
    return route.fulfill({ json: answer });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const { prompt, panel } = await open(page);
  await prompt.fill('motor');
  await prompt.press('Control+Enter');
  await expect(panel.getByText(answer.answer, { exact: true })).toBeVisible();
  expect(asked).toEqual(['motor']);
});

test('fixture: a question in the central search opens scoped owner evidence by keyboard', async ({
  page,
}, testInfo) => {
  const methods: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === goal)
      methods.push(request.method());
  });
  const example = 'Which articles have motor in their description?';
  await intercept(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text: example,
      mode: 'assistant_v1',
      allow_model: true,
      session_id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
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
  // The conversation may still hold the first answer; check the new one.
  await expect(evidence.last()).toBeInViewport();
  expect(
    await page.locator('body').evaluate((body) => body.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await captureDesignReference(
    page,
    testInfo,
    'workspace-assistant-fixture-mobile',
  );
  await workspaceSearchDialog(page)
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
    'The assistant did not return a usable answer.',
    'The assistant did not return a usable answer.',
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
  await expect(panel.getByText(/No answer could be confirmed/)).toBeVisible();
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
  await ask(prompt, 'Which articles have motor in their description?');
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

test('fixture: streamed steps show while it works and a result table follows', async ({
  page,
}) => {
  const bodies: Record<string, unknown>[] = [];
  // Created up front: the panel can show progress before the handler runs.
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await intercept(page, async (route) => {
    const request = route.request();
    expect(request.headers()['accept']).toContain('text/event-stream');
    bodies.push(request.postDataJSON() as Record<string, unknown>);
    const event = (name: string, value: unknown) =>
      `event: ${name}\ndata: ${JSON.stringify(value)}\n\n`;
    const steps = [
      event('step', { id: '1', kind: 'search_articles', state: 'running' }),
      event('step', {
        id: '1',
        kind: 'search_articles',
        count: 1,
        state: 'done',
      }),
      event('step', { id: '2', kind: 'read_stock', state: 'running' }),
      event('step', { id: '2', kind: 'read_stock', state: 'done' }),
      event('step', { id: '3', kind: 'read_orders', state: 'running' }),
    ];
    if (bodies.length === 1) await released;
    await route.fulfill({
      headers: { 'Content-Type': 'text/event-stream' },
      body:
        steps.join('') +
        event('result', {
          ...answer,
          answer: 'FIX-MOTOR has 4 available.',
          result: {
            kind: 'article_stock',
            columns: [
              { key: 'sku', label: 'Article number', type: 'id' },
              { key: 'available', label: 'Available', type: 'quantity' },
              { key: 'price', label: 'Price', type: 'money' },
            ],
            rows: [
              {
                sku: 'FIX-MOTOR',
                available: { value: '4', unit: 'EA' },
                price: { amount: '12.5', currency: 'EUR' },
              },
              { sku: 'FIX-OTHER' },
            ],
            total: 7,
            query: { tool: 'article_stock', arguments: {} },
          },
        }),
    });
  });
  const { prompt, panel } = await open(page);
  await ask(prompt, 'How much motor stock do we have?');
  await expect(panel.getByText('Working on your question')).toBeVisible();
  release();
  const table = panel.getByRole('table', { name: 'Result with 2 rows' });
  await expect(table.getByRole('columnheader')).toHaveText(
    ['Article number', 'Available', 'Price'],
    { useInnerText: true },
  );
  const rows = table.locator('tbody tr');
  await expect(rows.first().getByRole('cell')).toHaveText([
    'FIX-MOTOR',
    '4\u00a0EA',
    'EUR\u00a012.50',
  ]);
  await expect(rows.last().getByRole('cell')).toHaveText(['FIX-OTHER', '', '']);
  const article = table.getByRole('button', { name: 'Article number' });
  await article.press('Enter');
  await article.press('Enter');
  await expect(rows.first()).toContainText('FIX-OTHER');
  await table.getByRole('button', { name: 'Price' }).press('Enter');
  await expect(rows.last()).toContainText('FIX-OTHER');
  await expect(panel.getByText('Showing 2 of 7.')).toBeVisible();
  await expect(panel.getByText('Working on your question')).toHaveCount(0);
  const taken = panel.getByRole('button', { name: 'Steps taken (2)' });
  await expect(taken).toHaveAttribute('aria-expanded', 'false');
  await taken.press('Enter');
  await expect(taken).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByText('Articles searched: 1 found')).toBeVisible();
  await expect(panel.getByText('Stock checked')).toBeVisible();

  await prompt.fill('And which');
  await prompt.press('Shift+Enter');
  await expect(prompt).toHaveValue('And which\n');
  expect(bodies).toHaveLength(1);
  await prompt.pressSequentially('of them is cheapest?');
  await workspaceSearchDialog(page)
    .getByRole('button', { name: 'Send', exact: true })
    .click();
  await expect(panel.getByRole('table')).toHaveCount(2);
  await expect(prompt).toBeFocused();
  await page.setViewportSize({ width: 360, height: 800 });
  const sort = panel.getByRole('combobox', { name: /Result with 2 rows/ });
  await expect(sort).toHaveCount(2);
  await sort.last().selectOption({ label: 'Article number · Descending' });
  await expect(rows.first()).toContainText('FIX-MOTOR');
  await expect(
    panel.getByRole('table').last().locator('tbody tr').first(),
  ).toContainText('FIX-OTHER');
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(bodies[1]['text']).toBe('And which of them is cheapest?');
  expect(bodies[0]['session_id']).toMatch(/^[0-9a-f-]{36}$/);
  expect(bodies[1]['session_id']).toBe(bodies[0]['session_id']);
});

test('fixture: an empty search says so once, in the language the app sends', async ({
  page,
}) => {
  const languages: (string | undefined)[] = [];
  await intercept(page, (route) => {
    const language = route.request().headers()['accept-language'];
    languages.push(language);
    const german = language === 'de';
    return route.fulfill({
      json: {
        kind: 'assistant_answer',
        source: 'deterministic',
        grounding: 'verified',
        answer: german
          ? 'Keine Artikel zu „antriebe“ gefunden. Gesucht wurde in Artikelnummern und Bezeichnungen.'
          : 'No articles found for “antriebe”. Article numbers and names were searched.',
        steps: [
          {
            step: 1,
            tool: 'article_search',
            arguments: { query: 'antriebe' },
            evidence: '/v1/articles:search',
            outcome: 'no_match',
            data: null,
            data_truncated: false,
          },
        ],
      },
    });
  });
  const { prompt, panel } = await open(page);
  await ask(prompt, 'antriebe?');
  await expect(
    panel.getByText(/No articles found for “antriebe”/),
  ).toBeVisible();
  await expect(panel.getByText('No matching entries found.')).toHaveCount(0);

  await prompt.press('Escape');
  await prompt.press('Escape');
  await setWorkspaceLanguage(page, 'de');
  const germanPrompt = await openWorkspaceSearch(page);
  await ask(germanPrompt, 'antriebe?');
  await expect(panel.getByText(/Keine Artikel zu „antriebe“/)).toBeVisible();
  await expect(
    panel.getByText('Keine passenden Einträge gefunden.'),
  ).toHaveCount(0);
  expect(languages).toEqual(['en', 'de']);
});

test('fixture: a model answer from the typed article search is shown', async ({
  page,
}) => {
  // The step shape of erp4us tests/integration/workspace_intent.py (#819).
  await intercept(page, (route) =>
    route.fulfill({
      json: {
        kind: 'assistant_answer',
        source: 'model',
        grounding: 'verified',
        answer: 'NM-1000 is Synthetic motor.',
        steps: [
          {
            step: 1,
            tool: 'article_search',
            arguments: { text: 'Synthetic motor' },
            evidence: 'master-data article_search',
            outcome: 'found',
            data_truncated: false,
            data: {
              kind: 'article',
              columns: [{ key: 'sku', label: 'SKU', type: 'text' }],
              rows: [{ sku: 'NM-1000' }],
              total: 1,
              query: {
                service: 'master-data',
                tool: 'article_search',
                arguments: { text: 'Synthetic motor' },
              },
            },
          },
        ],
      },
    }),
  );
  const { prompt, panel } = await open(page);
  await ask(prompt, 'Which parts correspond to Synthetic motor?');
  await expect(
    panel.getByText('NM-1000 is Synthetic motor.', { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText('The assistant did not return a usable answer.'),
  ).toHaveCount(0);
});

test('fixture: a result with more rows links to its full list', async ({
  page,
}) => {
  const rows = Array.from({ length: 3 }, (_, index) => ({
    quotation_number: `SQ-0000003${7 - index}`,
    customer: 'Synthetic customer',
    total: { amount: '1250.00', currency: 'EUR' },
  }));
  const result = (kind: string, total: number) => ({
    kind,
    columns: [
      { key: 'quotation_number', label: 'Quotation', type: 'text' },
      { key: 'customer', label: 'Customer', type: 'text' },
      { key: 'total', label: 'Net total', type: 'money' },
    ],
    rows,
    total,
    query: { service: 'sales', tool: 'open_quotations', arguments: {} },
  });
  const replies = [
    // The answer names more than the table leaves out.
    {
      answer: 'Open sales quotations: 3. Newest: SQ-00000037; and 2 more.',
      result: result('quotation', 3),
    },
    { answer: 'Open sales quotations: 37.', result: result('quotation', 37) },
    // A kind without a list gets no link.
    { answer: 'Open sales quotations: 37.', result: result('offer', 37) },
  ];
  await intercept(page, (route) =>
    route.fulfill({
      json: {
        kind: 'assistant_answer',
        source: 'deterministic',
        grounding: 'verified',
        steps: [
          {
            step: 1,
            tool: 'open_quotations',
            arguments: {},
            evidence: 'sales open_quotations',
            outcome: 'found',
            data_truncated: false,
            data: null,
          },
        ],
        ...replies.shift(),
      },
    }),
  );
  const { prompt, panel } = await open(page, ['sales.quotation.read']);
  const href = `/sales/quotations?tenant=${tenant}&organization=${organization}`;
  await ask(prompt, 'Are there open quotations?');
  await expect(
    panel.getByRole('link', { name: 'Show 2 more' }),
  ).toHaveAttribute('href', href);
  await ask(prompt, 'Are there open quotations?');
  await expect(
    panel.getByRole('link', { name: 'Show 34 more' }),
  ).toHaveAttribute('href', href);
  await ask(prompt, 'Are there open quotations?');
  await expect(panel.getByRole('table')).toHaveCount(3);
  await expect(
    panel.getByRole('link', { name: /^Show \d+ more$/ }),
  ).toHaveCount(2);
});

test('fixture: a slow answer keeps working, says so after 10 s and stops after 75 s', async ({
  page,
}) => {
  await page.clock.install();
  await intercept(page, () => new Promise<void>(() => undefined));
  const { prompt, panel } = await open(page);
  await ask(prompt, 'Which articles have motor in their description?');
  await expect(panel.getByText('Working on your question')).toBeVisible();
  await expect(panel.getByText('Taking a little longer …')).toHaveCount(0);
  await page.clock.fastForward(11_000);
  await expect(panel.getByText('Taking a little longer …')).toBeVisible();
  // Registry's own deadline is 60 s; the page waits longer.
  await page.clock.fastForward(60_000);
  await expect(panel.getByText('Working on your question')).toBeVisible();
  await page.clock.fastForward(5_000);
  await expect(panel.getByRole('status')).toHaveText(
    'The workspace pilot request timed out.',
  );
  await expect(panel.getByText('Taking a little longer …')).toHaveCount(0);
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
  await expect(panel.getByText('NM-1000', { exact: true })).toHaveAttribute(
    'title',
    'Article stock',
  );
  await expect(panel.getByText('Elsewhere', { exact: true })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Elsewhere' })).toHaveCount(0);
  await expect(
    panel.getByText(
      'Part of this answer needs more permissions: procurement.purchase-order.read',
    ),
  ).toBeVisible();
  await expect(panel.getByText('Owner evidence')).toHaveCount(0);
});

const proposalId = '0b7d3c2a-6f1e-4a5b-9c8d-7e6f5a4b3c21';
const quotationId = '3f2e1d0c-9b8a-4765-8432-10fedcba9876';
const customerId = '9a8b7c6d-5e4f-4321-8fed-cba987654321';
const confirmation = `/v1/workspace/proposals/${proposalId}/confirmation`;

function quotationProposal(status = 'pending') {
  return {
    id: proposalId,
    command: 'sales_quotation',
    status,
    summary:
      "Create a draft quotation for Synthetic Handling (CUS-SYN): 2 EA FIX-DRIVE A Synthetic drive at EUR 1200.00 = EUR 2400.00. Total EUR 2400.00 at today's catalog prices; Sales prices the draft when it saves it.",
    details: {
      customer: { id: customerId, code: 'CUS-SYN', name: 'Synthetic Handling' },
      lines: [
        {
          sku: 'FIX-DRIVE',
          product_revision: 'A',
          name: 'Synthetic drive',
          quantity: { value: '2', unit: 'EA' },
          unit_price: { amount: '1200.00', currency: 'EUR' },
          net: { amount: '2400.00', currency: 'EUR' },
        },
      ],
      total: { amount: '2400.00', currency: 'EUR' },
    },
    request: {
      service: 'sales',
      method: 'POST',
      path: '/v1/sales/quotations',
      body: { id: quotationId, offer: {} },
    },
    permission: 'sales.quotation.draft.write',
    expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    confirm: confirmation,
  };
}

function proposalAnswer(extra: Record<string, unknown>) {
  return {
    kind: 'assistant_answer',
    source: 'deterministic',
    answer: quotationProposal().summary,
    grounding: 'verified',
    steps: [
      {
        step: 1,
        tool: 'sales_products',
        arguments: {},
        evidence: '/v1/sales/products',
        outcome: 'found',
        data: { items: [] },
        data_truncated: false,
        sources: [],
      },
    ],
    sources: [],
    usage: { model_calls: 0 },
    ...extra,
  };
}

async function routeProposal(
  page: Page,
  confirm: (route: Route, attempt: number) => Promise<void>,
) {
  const calls: string[] = [];
  await page.route('**/v1/workspace/proposals/**', (route) => {
    const request = route.request();
    const headers = request.headers();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    expect(headers['authorization']).toBe(`Bearer ${token}`);
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    expect(request.postData()).toBeNull();
    if (request.method() === 'DELETE') return route.fulfill({ status: 204 });
    expect(request.method()).toBe('POST');
    expect(path).toBe(confirmation);
    return confirm(route, calls.length);
  });
  return calls;
}

test('fixture: a reader cannot act on a user proposal returned without the management grant', async ({
  page,
}) => {
  const proposal = {
    ...quotationProposal(),
    command: 'set_user_roles',
    summary:
      'Set the complete list of roles for pat@example.test to: Purchasing.',
    details: { person: 'pat@example.test', roles: ['purchasing'] },
    permission: 'registry.users.manage',
    request: {
      method: 'PUT',
      service: 'registry',
      path: `/v1/admin/users/${customerId}/roles`,
      body: { roles: ['purchasing'] },
    },
  };
  await intercept(page, (route) =>
    route.fulfill({
      json: proposalAnswer({ answer: proposal.summary, proposal }),
    }),
  );
  const { prompt, panel } = await open(page);
  await ask(prompt, 'Grant buyer to pat@example.test');
  await expect(panel).toContainText(
    'The assistant did not return a usable answer.',
  );
  await expect(panel.locator('erp-workspace-proposal')).toHaveCount(0);
});

test('fixture: account confirmation shows the first password only on the original answer', async ({
  page,
}) => {
  const proposal = {
    ...quotationProposal(),
    command: 'add_user',
    summary: 'Add Pat Test (pat@example.test) with these roles: Purchasing.',
    details: {},
    permission: 'registry.users.manage',
    request: {
      method: 'POST',
      service: 'registry',
      path: '/v1/admin/users',
      body: { roles: ['purchasing'] },
    },
  };
  await intercept(page, (route) =>
    route.fulfill({
      json: proposalAnswer({ answer: proposal.summary, proposal }),
    }),
  );
  const calls = await routeProposal(page, (route, attempt) =>
    route.fulfill({
      json: {
        proposal: { ...proposal, status: 'confirmed' },
        replayed: attempt > 1,
        result: {
          service: 'registry',
          status: 201,
          body: { first_password: 'synthetic-once' },
        },
      },
    }),
  );
  const { prompt, panel } = await open(page, ['registry.users.manage']);
  const question = 'Add Pat Test (pat@example.test) as buyer';
  await ask(prompt, question);
  const confirm = panel.getByRole('button', { name: 'Confirm', exact: true });
  await expect(panel).toContainText('Purchasing');
  await expect(panel.locator('erp-first-password')).toHaveCount(0);
  expect(calls).toHaveLength(0);
  await confirm.click();
  await expect(panel.locator('erp-first-password')).toContainText(
    'synthetic-once',
  );
  await ask(prompt, question);
  await confirm.click();
  await expect(
    panel.getByText('Already confirmed', { exact: false }),
  ).toBeVisible();
  await expect(panel.locator('erp-first-password')).toHaveCount(1);
});

test('fixture: compare a supplier confirmation before accepting the changes', async ({
  page,
}) => {
  const terms = (delivery_date: string, value: string, price: string) => ({
    delivery_date,
    quantity: { value, unit: 'EA' },
    unit_price: {
      amount: price,
      currency: 'EUR',
      per: { value: '100', unit: 'EA' },
    },
  });
  const proposal = {
    ...quotationProposal(),
    command: 'supplier_confirmation',
    summary: 'The quantity and price will change.',
    details: {
      supplier: { code: 'SYN', name: 'Synthetic Works' },
      purchase_order: { purchase_order_number: 'PO-00000042' },
      lines: [
        {
          line_id: customerId,
          supplier_article_number: 'SUP-A',
          ordered: terms('2027-01-03', '2', '125'),
          confirmed: terms('2027-01-05', '3', '130'),
        },
        {
          line_id: motor.id,
          supplier_article_number: 'SUP-B',
          ordered: terms('2027-01-03', '1500', '10.1'),
          confirmed: terms('2027-01-02', '1500', '10.099999'),
        },
      ],
    },
    permission: 'procurement.purchase-order.confirmation.write',
    request: {
      method: 'POST',
      service: 'procurement',
      path: `/v1/procurement/order-purchase-orders/${quotationId}/supplier-confirmation`,
      body: {
        command_id: proposalId,
        expected_revision: 2,
        delivery_date: '2027-01-05',
        lines: [
          { line_id: customerId, delivery_date: '2027-01-05' },
          { line_id: motor.id, delivery_date: '2027-01-02' },
        ],
        amendments: [
          {
            line_id: customerId,
            quantity: { value: '3', unit: 'EA' },
            unit_price: terms('2027-01-05', '3', '130').unit_price,
          },
          {
            line_id: motor.id,
            quantity: { value: '1500', unit: 'EA' },
            unit_price: terms('2027-01-02', '1500', '10.099999').unit_price,
          },
        ],
      },
    },
  };
  await intercept(page, (route) =>
    route.fulfill({
      json: proposalAnswer({ answer: proposal.summary, proposal }),
    }),
  );
  const calls = await routeProposal(page, (route) =>
    route.fulfill({
      json: {
        proposal: { ...proposal, status: 'confirmed' },
        replayed: false,
        result: { service: 'procurement', status: 200, body: {} },
      },
    }),
  );
  const { prompt, panel } = await open(page, [
    'documents.mail.read',
    'procurement.purchase-order.read',
    proposal.permission,
    'procurement.purchase-order.issue',
  ]);
  await ask(prompt, 'Check supplier confirmation for PO-00000042');
  const review = panel.getByRole('region', {
    name: 'Review supplier confirmation',
  });
  const first = review.getByRole('table', { name: 'Supplier item: SUP-A' });
  await expect(first.getByRole('columnheader')).toHaveText([
    'SUP-A',
    'Ordered',
    'Confirmed',
    'Difference',
  ]);
  await expect(first.getByRole('rowheader')).toHaveText([
    'Delivery date',
    'Quantity',
    'Price per 100 pieces',
  ]);
  await expect(first.getByRole('cell')).toHaveText([
    'Jan 3, 2027',
    'Jan 5, 2027',
    '2 days later',
    '2 pieces',
    '3 pieces',
    '+1 piece',
    '€125.00',
    '€130.00',
    '+€5.00',
  ]);
  const second = review.getByRole('table', { name: 'Supplier item: SUP-B' });
  await expect(second.getByRole('cell')).toHaveText([
    'Jan 3, 2027',
    'Jan 2, 2027',
    '1 day earlier',
    '1,500 pieces',
    '1,500 pieces',
    'Unchanged',
    '€10.10',
    '€10.099999',
    '−€0.000001',
  ]);
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(second.getByRole('cell', { name: '−€0.000001' })).toBeVisible();
  for (const table of [first, second])
    expect(await table.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  expect(calls).toHaveLength(0);
  await review.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(review).toContainText('Confirmed and saved.');
  expect(calls).toHaveLength(1);
  // An amount without its price basis cannot be compared to EUR 125 / 100 EA.
  await intercept(page, (route) =>
    route.fulfill({
      json: proposalAnswer({
        answer: proposal.summary,
        proposal: {
          ...proposal,
          details: {
            ...proposal.details,
            lines: proposal.details.lines.map((line) => ({
              ...line,
              confirmed: {
                ...line.confirmed,
                unit_price: { currency: 'EUR', amount: '130' },
              },
            })),
          },
        },
      }),
    }),
  );
  await ask(prompt, 'Check supplier confirmation for PO-00000042');
  await expect(panel).toContainText(
    'The assistant did not return a usable answer.',
  );
  await expect(
    panel.getByRole('button', { name: 'Confirm', exact: true }),
  ).toHaveCount(0);
  expect(calls).toHaveLength(1);
});

test('fixture: a prepared quotation is saved only after Confirm and links the new draft', async ({
  page,
}, testInfo) => {
  await intercept(page, (route) =>
    route.fulfill({ json: proposalAnswer({ proposal: quotationProposal() }) }),
  );
  const calls = await routeProposal(page, (route, attempt) =>
    attempt === 1
      ? route.fulfill({
          status: 503,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            type: 'about:blank',
            title: 'Outcome unknown',
            status: 503,
          }),
        })
      : route.fulfill({
          status: 201,
          json: {
            proposal: quotationProposal('confirmed'),
            replayed: false,
            result: {
              service: 'sales',
              status: 201,
              body: { id: quotationId, status: 'draft', revision: 1 },
            },
          },
        }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  const { prompt, panel } = await open(page);
  await ask(prompt, 'Create a quotation for 2 drives for customer Synthetic?');
  const proposal = panel.getByRole('region', {
    name: 'Prepared: draft quotation',
  });
  await expect(proposal).toContainText('Synthetic Handling (CUS-SYN)');
  await expect(proposal).toContainText(
    'Article no.: FIX-DRIVE · Article: Synthetic drive · Quantity: 2 EA · Unit price: EUR 1,200.00 · Net: EUR 2,400.00',
  );
  await expect(proposal).toContainText('Total: EUR 2,400.00');
  await expect(proposal).toContainText('Nothing is saved until you confirm.');
  expect(calls).toEqual([]);
  expect(
    (await new AxeBuilder({ page }).include('dialog.search-center').analyze())
      .violations,
  ).toEqual([]);
  await captureDesignReference(page, testInfo, 'workspace-assistant-proposal');

  const confirm = proposal.getByRole('button', { name: 'Confirm' });
  await confirm.click();
  await expect(proposal.getByRole('alert')).toHaveText(
    'The outcome is unknown. Confirm again; it is applied at most once.',
  );
  await confirm.click();
  await expect(proposal.getByRole('status')).toHaveText('Confirmed and saved.');
  await expect(
    proposal.getByRole('link', { name: 'Open the quotation' }),
  ).toHaveAttribute(
    'href',
    `/sales/quotations/${quotationId}?tenant=${tenant}&organization=${organization}`,
  );
  await expect(proposal.getByRole('button')).toHaveCount(0);
  expect(calls).toEqual([`POST ${confirmation}`, `POST ${confirmation}`]);
});

test('fixture: a spreadsheet attached to the assistant is checked first and imported on Confirm', async ({
  page,
}) => {
  const importId = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';
  const summary =
    'Import customers and suppliers from the file: 2 new, 1 changed, 4 unchanged. Master Data checks every row again when you confirm.';
  const proposal = (status = 'pending') => ({
    ...quotationProposal(status),
    command: 'master_data_import',
    summary,
    details: {
      import: { id: importId, kind: 'partners' },
      counts: { new: 2, changed: 1, unchanged: 4, error: 0 },
      error_rows: [],
    },
    request: {
      service: 'master-data',
      method: 'POST',
      path: `/v1/imports/${importId}/apply`,
      body: {},
    },
    permission: 'master-data.import.apply',
  });
  const uploads: string[] = [];
  await page.route('**/v1/imports', async (route) => {
    uploads.push(route.request().postData() ?? '');
    return route.fulfill({
      status: 201,
      json: {
        id: importId,
        kind: 'partners',
        status: 'checked',
        created_at: '2026-12-15T09:00:00Z',
        created_by: '77ced91e-b988-4121-a4ed-f77055df87f5',
        ignored_columns: [],
        check: {
          counts: {
            new: 2,
            changed: 1,
            unchanged: 4,
            error: 0,
            created: 0,
            updated: 0,
          },
          rows: [],
        },
        result: null,
      },
    });
  });
  await intercept(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text: 'Import this file',
      mode: 'assistant_v1',
      allow_model: false,
      import_id: importId,
    });
    return route.fulfill({
      json: proposalAnswer({ answer: summary, proposal: proposal() }),
    });
  });
  const calls = await routeProposal(page, (route) =>
    route.fulfill({
      status: 201,
      json: {
        proposal: proposal('confirmed'),
        replayed: false,
        result: {
          service: 'master-data',
          status: 200,
          body: { id: importId, status: 'applied' },
        },
      },
    }),
  );
  const { panel } = await open(page, ['master-data.import.check']);
  await workspaceSearchDialog(page)
    .locator('input[type=file]')
    .setInputFiles({
      name: 'customers.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('code,name,roles\nCUS-A,Alpha,customer\n'),
    });
  await expect(
    panel.getByRole('heading', { name: 'Import this file: customers.csv' }),
  ).toBeVisible();
  expect(uploads).toEqual(['code,name,roles\nCUS-A,Alpha,customer\n']);
  const card = panel.getByRole('region', { name: 'Prepared: import' });
  await expect(panel.getByText(summary)).toBeVisible();
  expect(calls).toEqual([]);
  expect(
    (await new AxeBuilder({ page }).include('dialog.search-center').analyze())
      .violations,
  ).toEqual([]);
  await card.getByRole('button', { name: 'Confirm' }).click();
  await expect(card.getByRole('status')).toHaveText('Confirmed and saved.');
  await expect(
    card.getByRole('link', { name: 'Open the import' }),
  ).toHaveAttribute(
    'href',
    `/master-data/import/${importId}?tenant=${tenant}&organization=${organization}`,
  );
  await card.getByRole('link', { name: 'Open the import' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/master-data/import\\?import=${importId}$`),
  );
});

test('fixture: a refused or discarded proposal saves nothing, and several matches let the person choose', async ({
  page,
}) => {
  let answers = 0;
  await intercept(page, (route) => {
    answers += 1;
    if (answers === 3)
      return route.fulfill({
        json: proposalAnswer({
          answer:
            'Several customers match "Atlas": CUS-ATL1 (Atlas Lifting), CUS-ATL2 (Atlas Robotics). Ask again with the exact one.',
          candidates: [
            {
              resource: 'partner',
              id: '11111111-2222-4333-8444-555555555555',
              label: 'CUS-ATL1',
              name: 'Atlas Lifting',
            },
            {
              resource: 'partner',
              id: '66666666-7777-4888-9999-aaaaaaaaaaaa',
              label: 'CUS-ATL2',
              name: 'Atlas Robotics',
            },
          ],
        }),
      });
    return route.fulfill({
      json: proposalAnswer({ proposal: quotationProposal() }),
    });
  });
  const calls = await routeProposal(page, (route) =>
    route.fulfill({
      status: 403,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'about:blank',
        title: 'Forbidden',
        status: 403,
        detail: 'sales.quotation.draft.write is required',
      }),
    }),
  );
  const { prompt, panel } = await open(page);
  await ask(prompt, 'Create a quotation for 2 drives for customer Synthetic?');
  const first = panel.getByRole('region', {
    name: 'Prepared: draft quotation',
  });
  await first.getByRole('button', { name: 'Confirm' }).click();
  await expect(first.getByRole('alert')).toContainText(
    'Not saved. Reason for the refusal:',
  );
  await expect(first.getByRole('alert')).toContainText(
    'sales.quotation.draft.write is required',
  );
  await expect(first.getByRole('button')).toHaveCount(0);

  await ask(prompt, 'Create a quotation for 2 drives for customer Synthetic?');
  const second = panel
    .getByRole('region', { name: 'Prepared: draft quotation' })
    .nth(1);
  await second.getByRole('button', { name: 'Discard' }).click();
  await expect(second.getByRole('status')).toHaveText(
    'Discarded. Nothing was saved.',
  );
  expect(calls).toEqual([
    `POST ${confirmation}`,
    `DELETE /v1/workspace/proposals/${proposalId}`,
  ]);

  await ask(prompt, 'Create a quotation for 2 drives for customer Atlas?');
  await expect(panel.getByText('Several records match.')).toBeVisible();
  await panel
    .getByRole('button', { name: 'Partner: CUS-ATL2 — Atlas Robotics' })
    .click();
  await expect(prompt).toHaveValue(
    'Create a quotation for 2 drives for customer CUS-ATL2?',
  );
  await expect(prompt).toBeFocused();
});

const documentId = '00000000-0000-4000-8000-0000000000e1';
const pdfBytes = Buffer.from('%PDF-1.4\n% synthetic data sheet\n%%EOF\n');
const pdfSha = createHash('sha256').update(pdfBytes).digest('hex');
function passage(version: number, page: number | null, snippet: string) {
  return {
    document_id: documentId,
    version,
    page,
    title: 'SM-48 data sheet',
    file_name: 'sm-48.pdf',
    media_type: 'application/pdf',
    snippet,
    score: 0.9,
    download_grant_path: `/v1/documents/${documentId}/versions/${version}/download-grants`,
  };
}
function documentSource(version: number, page: number) {
  return {
    service: 'documents',
    resource: 'document',
    id: documentId,
    label: 'SM-48 data sheet',
    version,
    page,
    basis: 'document',
    api: `/v1/documents/${documentId}/versions/${version}`,
  };
}
function documentAnswer(
  extra: Record<string, unknown>,
  incomplete = false,
): Record<string, unknown> {
  return {
    kind: 'assistant_answer',
    source: 'model',
    steps: [
      {
        step: 1,
        tool: 'search_documents',
        arguments: { query: 'max torque SM-48' },
        evidence: '/v1/documents/search',
        outcome: 'found',
        data: {
          passages: [
            passage(3, 2, 'Max. torque: 12 Nm <b>Rated</b> speed: 3000 rpm'),
            passage(2, 1, 'Synthetic motor SM-48 Data sheet'),
          ],
          ranking: 'keyword',
          incomplete,
        },
        data_truncated: false,
        sources: [documentSource(3, 2), documentSource(2, 1)],
      },
    ],
    usage: { model_calls: 2 },
    ...extra,
  };
}

test('fixture: a document answer cites title and page, shows the passage and opens the PDF at that page', async ({
  page,
}) => {
  const requests: string[] = [];
  await intercept(page, (route) =>
    route.fulfill({
      json: documentAnswer(
        {
          answer: 'SM-48 has a max. torque of 12 Nm (data sheet, page 2).',
          grounding: 'verified',
          sources: [documentSource(3, 2), documentSource(2, 1)],
        },
        true,
      ),
    }),
  );
  await page.route('**/v1/documents/**', (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(`${request.method()} ${path}`);
    expect(request.headers()['authorization']).toBe(`Bearer ${token}`);
    if (path === `/v1/documents/${documentId}/versions/3`)
      return route.fulfill({
        json: {
          document_id: documentId,
          version: 3,
          file_name: 'sm-48.pdf',
          media_type: 'application/pdf',
          size_bytes: pdfBytes.length,
          sha256: pdfSha,
          released_at: '2026-12-01T09:00:00Z',
        },
      });
    if (path === `/v1/documents/${documentId}/versions/3/download-grants`)
      return route.fulfill({
        status: 201,
        json: {
          grant: 'a'.repeat(64),
          redeem_path: `/v1/documents/downloads/${'1d5e3c4b-2a19-4f08-9e7d-6c5b4a392817'}`,
          expires_at: '2026-12-15T12:00:00Z',
        },
      });
    if (path.startsWith('/v1/documents/downloads/')) {
      expect(request.postDataJSON()).toEqual({ grant: 'a'.repeat(64) });
      return route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'X-Document-Sha256': pdfSha,
        },
        body: pdfBytes,
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  const { prompt, panel } = await open(page, [
    'documents.document.read',
    'documents.version.read',
  ]);
  await ask(prompt, 'What is the max. torque of motor SM-48?');
  await expect(
    panel.getByText('SM-48 has a max. torque of 12 Nm (data sheet, page 2).'),
  ).toBeVisible();
  const current = panel.getByRole('button', {
    name: 'SM-48 data sheet · p. 2',
    exact: true,
  });
  // The older version cited alongside names its version.
  const older = panel.getByRole('button', {
    name: 'SM-48 data sheet · p. 1 · v2',
    exact: true,
  });
  await expect(current).toHaveAttribute('aria-expanded', 'false');
  await expect(older).toBeVisible();
  await expect(
    panel.getByText(
      'Some documents could not be checked and are not included.',
    ),
  ).toBeVisible();
  await current.click();
  await expect(current).toHaveAttribute('aria-expanded', 'true');
  // File text stays plain text.
  await expect(
    panel.getByText('Max. torque: 12 Nm <b>Rated</b> speed: 3000 rpm'),
  ).toBeVisible();
  await expect(
    panel.getByRole('link', { name: 'Document details' }),
  ).toHaveAttribute(
    'href',
    `/documents/${documentId}?tenant=${tenant}&organization=${organization}`,
  );
  expect(
    (await new AxeBuilder({ page }).include('dialog.search-center').analyze())
      .violations,
  ).toEqual([]);
  // Record the link the browser would open instead of opening a viewer.
  await page.evaluate(() => {
    const opened: string[] = [];
    Object.assign(window, { opened });
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      opened.push(`${this.target} ${this.rel} ${this.href}`);
    };
  });
  await panel.getByRole('button', { name: 'Open file' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { opened: string[] }).opened),
    )
    .toEqual([expect.stringMatching(/^_blank noopener blob:\S+#page=2$/)]);
  expect(requests).toEqual([
    `GET /v1/documents/${documentId}/versions/3`,
    `POST /v1/documents/${documentId}/versions/3/download-grants`,
    `POST /v1/documents/downloads/1d5e3c4b-2a19-4f08-9e7d-6c5b4a392817`,
  ]);
  await older.click();
  await expect(current).toHaveAttribute('aria-expanded', 'false');
  await expect(
    panel.getByText('Synthetic motor SM-48 Data sheet'),
  ).toBeVisible();
});

test('fixture: a withheld answer still lists the passages it read', async ({
  page,
}) => {
  await intercept(page, (route) =>
    route.fulfill({
      json: documentAnswer({ answer: null, grounding: 'withheld' }),
    }),
  );
  const { prompt, panel } = await open(page, ['documents.document.read']);
  await ask(prompt, 'What is the max. torque of motor SM-48?');
  const chip = panel.getByRole('button', { name: 'SM-48 data sheet · p. 2' });
  await expect(chip).toBeVisible();
  await expect(
    panel.getByRole('button', { name: 'SM-48 data sheet · p. 1 · v2' }),
  ).toBeVisible();
  await chip.click();
  await expect(
    panel.getByText('Max. torque: 12 Nm <b>Rated</b> speed: 3000 rpm'),
  ).toBeVisible();
  // Without documents.version.read there is no file to open.
  await expect(panel.getByRole('button', { name: 'Open file' })).toHaveCount(0);
  await expect(
    panel.getByText('Some documents could not be checked'),
  ).toHaveCount(0);
});

test('fixture: the rest of an order is cancelled from the assistant only after Cancel the rest', async ({
  page,
}) => {
  const orderId = '5c4b3a29-1807-4f6e-9d5c-4b3a29180765';
  const summary =
    'Cancel the open rest of order SO-00000043: 1 EA NM-1000 Linear module. Every line keeps what has shipped.';
  const remainder = (status = 'pending') => ({
    ...quotationProposal(status),
    command: 'order_remainder_cancellation',
    summary,
    details: {
      sales_order: { id: orderId, order_number: 'SO-00000043', revision: 4 },
      lines: [
        {
          line_id: '5c4b3a29-1807-4f6e-9d5c-4b3a29180766',
          ordered: { value: '3', unit: 'EA' },
          shipped: { value: '2', unit: 'EA' },
          open: { value: '1', unit: 'EA' },
        },
      ],
    },
    permission: 'sales.order.cancel',
  });
  await intercept(page, (route) =>
    route.fulfill({
      json: proposalAnswer({ answer: summary, proposal: remainder() }),
    }),
  );
  const calls = await routeProposal(page, (route) =>
    route.fulfill({
      status: 200,
      json: {
        proposal: remainder('confirmed'),
        replayed: false,
        result: {
          service: 'sales',
          status: 200,
          body: { id: orderId, status: 'confirmed', revision: 5 },
        },
      },
    }),
  );
  const { prompt, panel } = await open(page);
  await ask(
    prompt,
    'The customer no longer wants the rest of order SO-00000043',
  );
  const proposal = panel.getByRole('region', {
    name: 'Prepared: cancel the rest of the order',
  });
  await expect(proposal).toContainText('SO-00000043');
  await expect(proposal).toContainText(
    'Quantity: 3 EA · New quantity: 2 EA · Open: 1 EA',
  );
  await expect(proposal.getByRole('button', { name: 'Keep' })).toBeVisible();
  expect(calls).toEqual([]);
  await proposal.getByRole('button', { name: 'Cancel the rest' }).click();
  await expect(proposal.getByRole('status')).toHaveText('Confirmed and saved.');
  await expect(
    proposal.getByRole('link', { name: 'Open the Sales order' }),
  ).toHaveAttribute(
    'href',
    `/sales/orders/${orderId}?tenant=${tenant}&organization=${organization}`,
  );
  expect(calls).toEqual([`POST ${confirmation}`]);
});

test('fixture: a proposed order delivery date shows its lines and is decided with Set delivery date or Keep', async ({
  page,
}) => {
  const summary =
    'Set the delivery date of order SO-00000043 to 2027-01-12 (now: none).';
  await intercept(page, (route) =>
    route.fulfill({
      json: proposalAnswer({
        answer: summary,
        proposal: {
          ...quotationProposal(),
          command: 'order_delivery_date',
          summary,
          details: {
            sales_order: {
              id: '5c4b3a29-1807-4f6e-9d5c-4b3a29180765',
              order_number: 'SO-00000043',
              revision: 2,
            },
            delivery_date: '2027-01-12',
            previous_delivery_date: null,
            lines: [
              {
                sku: 'NM-1000',
                name: 'Linear module',
                quantity: { value: '3', unit: 'EA' },
                delivery_date: '2027-01-12',
              },
            ],
          },
          permission: 'sales.order.change',
        },
      }),
    }),
  );
  const calls = await routeProposal(page, (route) =>
    route.fulfill({ status: 204 }),
  );
  const { prompt, panel } = await open(page);
  await ask(prompt, 'Propose a delivery date for order SO-00000043');
  const proposal = panel.getByRole('region', {
    name: 'Prepared: delivery date',
  });
  await expect(proposal).toContainText('expected 2027-01-12');
  await expect(proposal).toContainText(
    'Article no.: NM-1000 · Article: Linear module · Quantity: 3 EA · Delivery date: 2027-01-12',
  );
  await expect(
    proposal.getByRole('button', { name: 'Set delivery date' }),
  ).toBeVisible();
  await proposal.getByRole('button', { name: 'Keep' }).click();
  await expect(proposal.getByRole('status')).toBeVisible();
  expect(calls).toEqual([`DELETE /v1/workspace/proposals/${proposalId}`]);
});
