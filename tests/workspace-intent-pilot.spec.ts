import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceConversation,
  setWorkspaceLanguage,
  workspaceConversation,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const foreign = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const warehouse = '90909090-9090-4090-8090-909090909090';
const token = 'synthetic-intent-reader';
const goalPath = '/v1/workspace/goals';
const articlePath = '/v1/articles:find-by-sku?sku=NM-1000';
const stockPath = `/v1/inventory/warehouses/${warehouse}/stock-threshold?unit=EA&threshold=10`;
const article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  tenant_id: tenant,
  organization_id: organization,
  sku: 'NM-1000',
  name: 'Eingangsbuchsen',
  revision: 1,
  created_by: '77ced91e-b988-4121-a4ed-f77055df87f5',
  created_at: '2026-12-01T10:00:00Z',
  schema_version: 1,
};
const articleAnswer = {
  kind: 'answer',
  source: 'model',
  evidence: articlePath,
  data: article,
};
const articleDetail = `/products/${article.id}?tenant=${tenant}&organization=${organization}`;
const english = 'Could you pull up SKU NM-1000 for me?';
const german = 'Bitte zeig den Lagerbestand unter 10 Stück.';
const germanExact = 'Welche Artikel haben weniger als 10 Stück auf Lager?';

async function openWorkspace(
  page: Page,
  mode: 'fixture' | 'gateway' | 'both' | 'off' = 'fixture',
  accessToken = token,
) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: [
              'master-data.article.read',
              'inventory.stock-threshold.read',
            ],
          },
          {
            tenant_id: tenant,
            organization_id: foreign,
            permissions: ['inventory.stock-threshold.read'],
          },
        ],
      },
    }),
  );
  await connectStockReader(
    page,
    accessToken,
    {
      tenant_id: tenant,
      organization_id: organization,
      warehouse_id: warehouse,
    },
    {
      workspaceIntentFixture: mode === 'fixture' || mode === 'both',
      workspaceIntentGateway: mode === 'gateway' || mode === 'both',
    },
  );
  await workspaceConversation(page).click();
}

async function interceptPilot(
  page: Page,
  reply: (route: Route) => Promise<void>,
  mode: 'fixture' | 'gateway' = 'fixture',
  accessToken = token,
) {
  await page.route(`**${goalPath}`, (route) => {
    const request = route.request();
    const headers = request.headers();
    expect(new URL(request.url()).search).toBe('');
    if (request.method() === 'HEAD') {
      expect(request.postData()).toBeNull();
      expect(headers['authorization']).toBeUndefined();
      expect(headers['x-erp4us-tenant']).toBeUndefined();
      expect(headers['x-erp4us-organization']).toBeUndefined();
      expect(headers['cookie']).toBeUndefined();
      expect(headers['referer']).toBeUndefined();
      return route.fulfill({
        status: 204,
        headers:
          mode === 'fixture'
            ? { 'X-Erp4us-Workspace-Intent-Fixture': '1' }
            : { 'X-Erp4us-Workspace-Intent-Contract': 'read-v1' },
      });
    }
    expect(request.method()).toBe('POST');
    expect(headers['authorization']).toBe(`Bearer ${accessToken}`);
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    return reply(route);
  });
}

for (const mode of ['off', 'both'] as const) {
  test(`fixture: ${mode === 'off' ? 'missing opt-in' : 'conflicting opt-ins'} leaves classic Article search available`, async ({
    page,
  }) => {
    const methods: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === goalPath)
        methods.push(request.method());
    });
    await page.route('**/v1/articles:find-by-sku**', (route) =>
      route.request().method() === 'HEAD'
        ? route.fulfill({ status: 204 })
        : route.fulfill({ json: article }),
    );
    await openWorkspace(page, mode);
    const question = page.getByLabel('What do you want to do?');
    await expect(
      page.getByRole('heading', { name: /optional model assistance/i }),
    ).toHaveCount(0);
    await expect(
      page.getByText('AI assistance is unavailable in this scope.', {
        exact: false,
      }),
    ).toHaveCount(0);
    await workspaceConversation(page).press('Escape');
    await question.fill(english);
    await question.press('Enter');
    await expect(page.locator('#workspace-goal-notice')).toContainText(
      'did not match',
    );
    await page.getByRole('button', { name: 'Find article NM-1000' }).click();
    await question.press('Enter');
    await expect(page).toHaveURL(/\/search$/);
    await expect(
      page.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' }),
    ).toBeVisible();
    expect(methods).toEqual([]);
  });
}

test('fixture: only the separate English send action transmits a complete question', async ({
  page,
}) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/v1/') && path !== '/v1/session')
      apiRequests.push(`${request.method()} ${path}`);
  });
  await interceptPilot(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text: english,
      allow_model: true,
    });
    return route.fulfill({ json: articleAnswer });
  });
  await openWorkspace(page);
  const question = page.getByLabel('What do you want to do?');
  const send = page.getByRole('button', {
    name: 'Send this question for assistance',
  });
  await workspaceConversation(page).press('Escape');
  await question.focus();
  await page.getByRole('button', { name: 'Find article NM-1000' }).click();
  await expect(question).toBeFocused();
  await expect(question).toHaveValue('Find article NM-1000');
  await openWorkspaceConversation(page);
  await expect(send).toBeEnabled();
  for (const text of [
    'Find article with SKU',
    'Find article SKU',
    'Could you pull up SKU for me?',
    'Could you pull up SKU please?',
    'Which items have fewer than pieces in stock?',
    'Reorder stock below 10 pieces',
    `Find article named "${'€'.repeat(110)}"`,
  ]) {
    await question.fill(text);
    await expect(send).toBeDisabled();
  }
  await question.fill(english);
  await question.press('Enter');
  await expect(page.locator('#workspace-goal-notice')).toContainText(
    'did not match',
  );
  expect(apiRequests).toEqual([]);
  await expect(send).toHaveAccessibleDescription(/synthetic text only/i);
  await send.press('Enter');
  const pilot = page.getByRole('region', { name: /browser fixture only/ });
  await expect(pilot.getByText('Interpretation: model-assisted')).toBeVisible();
  await expect(pilot.getByText(articlePath, { exact: true })).toBeVisible();
  await expect(
    pilot.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' }),
  ).toHaveAttribute('href', articleDetail);
  await expect(
    pilot.getByText('Scope name unavailable (1)', {
      exact: true,
    }),
  ).toBeVisible();
  expect(apiRequests).toEqual([`HEAD ${goalPath}`, `POST ${goalPath}`]);
});

test('fixture: a missing route marker prevents any POST even after opt-in', async ({
  page,
}) => {
  const methods: string[] = [];
  await page.route(`**${goalPath}`, (route) => {
    methods.push(route.request().method());
    return route.fulfill({ status: 204 });
  });
  await openWorkspace(page);
  await page.getByLabel('What do you want to do?').fill(english);
  await page
    .getByRole('button', { name: 'Send this question for assistance' })
    .click();
  await expect(
    page.getByText('The workspace fixture route is unavailable.'),
  ).toHaveCount(1);
  await expect(
    page.getByRole('status').filter({
      hasText: 'The workspace fixture route is unavailable.',
    }),
  ).toBeVisible();
  await page.getByText('Recent searches and goals', { exact: true }).click();
  await expect(
    page.getByText('Assistance did not return a result.', {
      exact: false,
    }),
  ).toBeVisible();
  expect(methods).toEqual(['HEAD']);
});

test('gateway profile: only the versioned marker qualifies the exact same-origin route', async ({
  page,
}) => {
  const methods: string[] = [];
  const foreignRequests: string[] = [];
  const foreignUrl = `http://127.0.0.1:4201${goalPath}`;
  await page.route(foreignUrl, (route) => {
    foreignRequests.push(route.request().method());
    return route.abort();
  });
  let probes = 0;
  await page.route(`http://127.0.0.1:4200${goalPath}`, (route) => {
    const request = route.request();
    methods.push(request.method());
    if (request.method() === 'POST') {
      expect(request.postDataJSON()).toEqual({
        text: english,
        allow_model: true,
      });
      return route.fulfill({ status: 307, headers: { location: foreignUrl } });
    }
    expect(request.postData()).toBeNull();
    expect(request.headers()['authorization']).toBeUndefined();
    expect(request.headers()['x-erp4us-tenant']).toBeUndefined();
    expect(request.headers()['x-erp4us-organization']).toBeUndefined();
    probes++;
    if (probes === 1)
      return route.fulfill({
        status: 204,
        headers: { 'X-Erp4us-Workspace-Intent-Fixture': '1' },
      });
    if (probes === 2)
      return route.fulfill({
        status: 204,
        headers: { 'X-Erp4us-Workspace-Intent-Contract': 'read-v2' },
      });
    if (probes === 3)
      return route.fulfill({ status: 307, headers: { location: foreignUrl } });
    return route.fulfill({
      status: 204,
      headers: { 'X-Erp4us-Workspace-Intent-Contract': 'read-v1' },
    });
  });
  await openWorkspace(page, 'gateway');
  await page.getByLabel('What do you want to do?').fill(english);
  const pilot = page.getByRole('region', { name: /isolated pilot/ });
  const send = pilot.getByRole('button', {
    name: 'Send this question for assistance',
  });
  expect(methods).toEqual([]);
  for (const status of [
    'The workspace gateway route is unavailable.',
    'The workspace gateway route is unavailable.',
    'The workspace gateway route is unavailable.',
    'The workspace pilot or its owner evidence is unavailable.',
  ]) {
    await send.click();
    await expect(pilot.getByRole('status')).toHaveText(status);
  }
  expect(methods).toEqual(['HEAD', 'HEAD', 'HEAD', 'HEAD', 'POST']);
  expect(foreignRequests).toEqual([]);
});

test('gateway profile: exact English and paraphrased German SKU reads use distinct consent and evidence sources', async ({
  page,
}) => {
  const exact = 'Find article with SKU nm-1000';
  const paraphrase = 'Welcher Artikel gehört zur SKU NM-1000?';
  let posts = 0;
  await interceptPilot(
    page,
    (route) => {
      const allowModel = posts++ === 1;
      expect(route.request().postDataJSON()).toEqual({
        text: allowModel ? paraphrase : exact,
        allow_model: allowModel,
      });
      return route.fulfill({
        json: {
          ...articleAnswer,
          source: allowModel ? 'model' : 'deterministic',
        },
      });
    },
    'gateway',
  );
  await openWorkspace(page, 'gateway');
  const question = page.getByLabel('What do you want to do?');
  const pilot = page.getByRole('region', { name: /isolated pilot/ });
  const send = pilot.getByRole('button', {
    name: 'Send this question for assistance',
  });
  await question.fill(exact);
  await send.click();
  await expect(pilot.getByText('Interpretation: deterministic')).toBeVisible();
  await question.fill(paraphrase);
  await send.click();
  await expect(pilot.getByText('Interpretation: model-assisted')).toBeVisible();
  await expect(
    pilot.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' }),
  ).toBeVisible();
  await page.route(`**/v1/articles/${article.id}`, (route) =>
    route.fulfill({ json: article }),
  );
  await pilot
    .getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' })
    .press('Enter');
  await expect(page).toHaveURL(articleDetail);
  expect(posts).toBe(2);
});

test('fixture: an exact German Article name works without a warehouse', async ({
  page,
}) => {
  const name = 'Gehäuse & Platte';
  const text = `Finde Artikel mit Bezeichnung "${name}"`;
  const evidence = '/v1/articles:find-by-name?name=Geh%C3%A4use+%26+Platte';
  await interceptPilot(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text,
      allow_model: false,
    });
    return route.fulfill({
      json: {
        kind: 'answer',
        source: 'deterministic',
        evidence,
        data: {
          matches: [{ id: article.id, sku: article.sku, name, revision: 1 }],
          hasMore: false,
        },
      },
    });
  });
  await openWorkspace(page);
  await setWorkspaceLanguage(page, 'de');
  await page.getByLabel('Was möchtest du tun?').fill(text);
  const pilot = page.getByRole('region', { name: /Browser-Testdaten/ });
  await expect(pilot.getByLabel('Lager', { exact: true })).toHaveCount(0);
  await pilot
    .getByRole('button', { name: 'Diese Frage für Modellassistenz senden' })
    .click();
  await expect(pilot.getByText(evidence, { exact: true })).toBeVisible();
  await expect(
    pilot.getByText('Interpretation: deterministisch'),
  ).toBeVisible();
  await expect(
    pilot.getByRole('link', { name: `NM-1000 — ${name}` }),
  ).toBeVisible();
});

test('fixture: German stock requires an explicit scoped warehouse and separates empty from missing evidence', async ({
  page,
}) => {
  let posts = 0;
  await interceptPilot(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text: posts === 0 ? german : germanExact,
      allow_model: posts === 0,
      warehouse_id: warehouse,
    });
    posts += 1;
    if (posts === 1)
      return route.fulfill({
        json: {
          kind: 'no_stock_evidence',
          source: 'model',
          evidence: stockPath,
        },
      });
    return route.fulfill({
      json: {
        kind: 'answer',
        source: 'deterministic',
        evidence: stockPath,
        data: {
          warehouse_id: posts === 2 ? warehouse : foreign,
          unit: 'EA',
          threshold: '10',
          observed_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
          rows: [],
        },
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 760 });
  await openWorkspace(page);
  await setWorkspaceLanguage(page, 'de');
  const question = page.getByLabel('Was möchtest du tun?');
  const selector = page.getByLabel('Lager', { exact: true });
  const send = page.getByRole('button', {
    name: 'Diese Frage für Modellassistenz senden',
  });
  await question.fill(german);
  await expect(selector).toHaveValue('');
  await expect(selector.getByRole('option')).toHaveCount(2);
  await expect(send).toBeDisabled();
  await selector.selectOption(warehouse);
  await expect(send).toBeEnabled();
  expect(posts).toBe(0);
  await send.click();
  const pilot = page.getByRole('region', { name: /Browser-Testdaten/ });
  await expect(pilot.getByRole('status')).toContainText('keine erfassten');
  await expect(pilot.getByText(stockPath, { exact: true })).toBeVisible();
  await question.fill(germanExact);
  await expect(selector).toHaveValue('');
  await selector.selectOption(warehouse);
  await send.click();
  await expect(
    pilot.getByText('Interpretation: deterministisch'),
  ).toBeVisible();
  await expect(pilot.getByRole('status')).toContainText('Keiner');
  await expect(pilot.locator('time')).toBeVisible();
  await expect
    .poll(() => page.locator('html').evaluate((el) => el.scrollWidth))
    .toBe(320);
  const scan = await new AxeBuilder({ page })
    .include('.workspace-entry')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  await send.click();
  await expect(pilot.getByRole('status')).toContainText(
    'unpassende Quelldaten',
  );
  await expect(pilot.locator('time')).toHaveCount(0);
  await page.getByLabel('Mandant und Organisation').selectOption('1');
  await expect(question).toHaveValue('');
  await expect(pilot).toHaveCount(0);
  await question.fill(german);
  await expect(selector).toHaveCount(0);
  expect(posts).toBe(3);
});

test('fixture: malformed, foreign, denied and unavailable responses never render owner links', async ({
  page,
}) => {
  const replies: { json?: unknown; status?: number; body?: string }[] = [
    {
      json: {
        ...articleAnswer,
        evidence: 'https://foreign.invalid/v1/articles',
      },
    },
    { json: { ...articleAnswer, data: { ...article, tenant_id: foreign } } },
    {
      json: {
        ...articleAnswer,
        data: { ...article, organization_id: foreign },
      },
    },
    { json: { ...articleAnswer, data: { ...article, sku: 'NM-2000' } } },
    { json: { ...articleAnswer, source: 'unverified' } },
    { json: { ...articleAnswer, source: 'deterministic' } },
    { json: { ...articleAnswer, data: { ...article, revision: '1' } } },
    { body: 'invalid JSON' },
    { status: 403 },
    { status: 503 },
    { json: { kind: 'clarification', reason: 'article_filter' } },
    { json: { kind: 'clarification', reason: 'model_budget' } },
    { json: { kind: 'clarification', reason: 'model_timed_out' } },
    { json: { kind: 'no_match', source: 'model', evidence: articlePath } },
  ];
  await interceptPilot(page, (route) => route.fulfill(replies.shift()));
  await openWorkspace(page);
  await page.getByLabel('What do you want to do?').fill(english);
  const pilot = page.getByRole('region', { name: /browser fixture only/ });
  for (const message of [
    ...Array<string>(8).fill('invalid or mismatched evidence'),
    'denied access',
    'owner evidence is unavailable',
    'Specify an exact Article SKU',
    'budget is exhausted',
    'Model assistance timed out',
    'No matching Articles',
  ]) {
    const response = page.waitForResponse(
      (response) =>
        response.url().endsWith(goalPath) &&
        response.request().method() === 'POST',
    );
    await pilot
      .getByRole('button', { name: 'Send this question for assistance' })
      .click();
    await response;
    await expect(pilot.getByRole('status')).toContainText(message);
    await expect(
      pilot.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' }),
    ).toHaveCount(0);
  }
  expect(replies).toEqual([]);
});

test('fixture: changing organization or closing the conversation clears assistance and cancels pending requests', async ({
  page,
}) => {
  let posts = 0;
  await interceptPilot(page, async (route) => {
    posts += 1;
    if (posts === 1) await route.fulfill({ json: articleAnswer });
    // Keep later requests pending until the client changes scope or closes assistance.
  });
  await openWorkspace(page);
  const question = page.getByLabel('What do you want to do?');
  const scope = page.getByLabel('Company and organization');
  const send = page.getByRole('button', {
    name: 'Send this question for assistance',
  });
  const link = page.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' });
  await question.fill(english);
  await send.click();
  await expect(link).toBeVisible();
  await scope.evaluate((element) => {
    const previousLink = document.querySelector<HTMLAnchorElement>(
      'erp-workspace-intent-pilot a[href^="/products/"]',
    );
    if (!(element instanceof HTMLSelectElement) || !previousLink)
      throw new Error('Expected selected scope and evidence link');
    element.value = '1';
    element.dispatchEvent(new Event('change', { bubbles: true }));
    previousLink.click();
  });
  await expect(link).toHaveCount(0);
  await expect(page).not.toHaveURL(/\/products\//);
  await expect(question).toHaveValue('');
  await scope.selectOption('0');
  await expect(workspaceConversation(page)).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await openWorkspaceConversation(page);
  await question.fill(english);
  await send.click();
  await expect.poll(() => posts).toBe(2);
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) =>
      request.url().endsWith(goalPath) && request.method() === 'POST',
  });
  await scope.selectOption('1');
  expect((await aborted).failure()?.errorText).toBe('net::ERR_ABORTED');
  await expect(question).toHaveValue('');
  await scope.selectOption('0');
  await openWorkspaceConversation(page);
  await expect(link).toHaveCount(0);
  await expect(send).toBeDisabled();
  expect(posts).toBe(2);

  await question.fill(english);
  await send.click();
  await expect.poll(() => posts).toBe(3);
  const canceledOnClose = page.waitForEvent('requestfailed', {
    predicate: (request) =>
      request.url().endsWith(goalPath) && request.method() === 'POST',
  });
  await question.press('Escape');
  expect((await canceledOnClose).failure()?.errorText).toBe('net::ERR_ABORTED');
  await expect(workspaceConversation(page)).toBeFocused();
  await expect(workspaceConversation(page)).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await openWorkspaceConversation(page);
  await expect(link).toHaveCount(0);
  await expect(
    page.getByText('Recent searches and goals', { exact: true }),
  ).toHaveCount(0);
});

test('gateway profile: credential expiry prevents drill-down before the expiry timer redraws evidence', async ({
  page,
}) => {
  const expires = Math.floor(Date.now() / 1000) + 60;
  const accessToken = `fixture.${Buffer.from(JSON.stringify({ exp: expires })).toString('base64url')}.fixture`;
  await interceptPilot(
    page,
    (route) => route.fulfill({ json: articleAnswer }),
    'gateway',
    accessToken,
  );
  await openWorkspace(page, 'gateway', accessToken);
  await page.getByLabel('What do you want to do?').fill(english);
  await page
    .getByRole('button', { name: 'Send this question for assistance' })
    .click();
  const link = page.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' });
  await expect(link).toBeVisible();
  const prevented = await link.evaluate((element, expiry) => {
    const realNow = Date.now;
    Date.now = () => expiry;
    try {
      return !element.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    } finally {
      Date.now = realNow;
    }
  }, expires * 1000);
  expect(prevented).toBe(true);
  await expect(page).not.toHaveURL(/\/products\//);
});

test('gateway profile: changing scope during readiness cannot send the previous question', async ({
  page,
}) => {
  const methods: string[] = [];
  await page.route(`**${goalPath}`, async (route) => {
    methods.push(route.request().method());
    // Leave readiness pending until the browser aborts it on scope change.
  });
  await openWorkspace(page, 'gateway');
  const question = page.getByLabel('What do you want to do?');
  await question.fill(english);
  const probe = page.waitForRequest(
    (request) =>
      request.url().endsWith(goalPath) && request.method() === 'HEAD',
  );
  await page
    .getByRole('button', { name: 'Send this question for assistance' })
    .click();
  await probe;
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().endsWith(goalPath),
  });
  await page.getByLabel('Company and organization').selectOption('1');
  expect((await aborted).failure()?.errorText).toBe('net::ERR_ABORTED');
  await expect(question).toHaveValue('');
  expect(methods).toEqual(['HEAD']);
});

test('fixture: the browser bounds an unresponsive request without retry or fallback', async ({
  page,
}) => {
  let posts = 0;
  await interceptPilot(page, async () => {
    posts += 1;
  });
  await openWorkspace(page);
  await page.getByLabel('What do you want to do?').fill(english);
  await page
    .getByRole('button', { name: 'Send this question for assistance' })
    .click();
  const pilot = page.getByRole('region', { name: /browser fixture only/ });
  await expect(pilot.getByRole('status')).toHaveText(
    'The workspace pilot request timed out.',
    {
      timeout: 15_000,
    },
  );
  expect(posts).toBe(1);
});
