import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  personalSettings,
  selectCompanyScope,
  setWorkspaceLanguage,
  workspaceConversation,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '8af68084-19d6-4e31-8203-f9f4708b9bee';
const path = '/v1/workspace/goals';
const token = 'synthetic-evidence-reader';
const article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'FIX-MOTOR',
  name: 'Synthetic motor',
  revision: 1,
};
const reference = {
  profile: 'catalog',
  article_id: article.id,
  revision: 1,
  source: `/v1/articles/${article.id}`,
  observed_at_unix_seconds: 1797116400,
};
const classical = {
  kind: 'answer',
  source: 'deterministic',
  evidence: '/v1/articles:search',
  data: { matches: [article], truncated: false },
};
const reply = (coverage = 'complete', items: unknown[] = [reference]) => ({
  kind: 'article_evidence',
  classical,
  retrieval: { coverage, items },
});

async function signIn(page: Page, { enabled = true, canRead = true } = {}) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: '77ced91e-b988-4121-a4ed-f77055df87f5',
        grants: [organization, other].map((id) => ({
          tenant_id: tenant,
          organization_id: id,
          organization_name: id === other ? 'Service' : 'Assembly',
          permissions: canRead ? ['master-data.article.read'] : [],
        })),
      },
    }),
  );
  await page.route('**/v1/articles:search', (route) =>
    route.fulfill({ json: classical.data }),
  );
  await connectStockReader(page, token, undefined, {
    workspaceArticleEvidence: enabled,
    workspaceArticleSearch: true,
  });
  return {
    prompt: page.getByLabel('What do you want to do?'),
    section: page.getByRole('region', { name: 'Article evidence preview' }),
    preview: page.getByRole('button', { name: 'Preview synthetic evidence' }),
  };
}

async function intercept(page: Page, respond: (route: Route) => Promise<void>) {
  await page.route(`**${path}`, (route) => {
    const request = route.request();
    const headers = request.headers();
    if (request.method() === 'HEAD') {
      expect(request.postData()).toBeNull();
      expect(headers['authorization']).toBeUndefined();
      expect(headers['cookie']).toBeUndefined();
      expect(headers['x-erp4us-tenant']).toBeUndefined();
      expect(headers['x-erp4us-organization']).toBeUndefined();
      return route.fulfill({
        status: 204,
        headers: {
          'X-Erp4us-Workspace-Article-Evidence-Contract': 'article-evidence-v1',
        },
      });
    }
    expect(request.method()).toBe('POST');
    expect(headers['authorization']).toBe(`Bearer ${token}`);
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    expect(request.postDataJSON()).toEqual({
      text: 'motor',
      mode: 'article_evidence_v1',
      allow_model: false,
    });
    return respond(route);
  });
}

test('fixture: the opt-in preview uses one prompt, scoped links and a fresh Article read', async ({
  page,
}) => {
  const methods: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === path)
      methods.push(request.method());
  });
  await intercept(page, (route) => route.fulfill({ json: reply() }));
  const { prompt, section, preview } = await signIn(page);
  await prompt.fill('motor');
  await prompt.press('Enter');
  await expect(
    page.getByRole('link', { name: 'Show all results' }),
  ).toBeVisible();
  await workspaceConversation(page).press('Enter');
  await expect(section.getByRole('status')).toBeEmpty();
  expect(methods).toEqual([]);
  await expect(preview).toBeEnabled();
  await preview.press('Enter');
  await expect(section.getByRole('status')).toHaveText(
    'Complete within the preview limits.',
  );
  expect(methods).toEqual(['HEAD', 'POST']);
  const evidence = section.getByRole('link', {
    name: 'FIX-MOTOR — Synthetic motor',
  });
  const href = `/products/${article.id}?tenant=${tenant}&organization=${organization}`;
  await expect(evidence).toHaveAttribute('href', href);
  await expect(section.getByText('Revision 1', { exact: false })).toBeVisible();
  await expect(section.locator('time')).toHaveAttribute(
    'datetime',
    new Date(reference.observed_at_unix_seconds * 1000).toISOString(),
  );
  expect(
    (await new AxeBuilder({ page }).include('#workspace-goal-entry').analyze())
      .violations,
  ).toEqual([]);

  await evidence.press('Escape');
  await expect(workspaceConversation(page)).toBeFocused();
  await expect(evidence).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Theme').selectOption('dark');
  await settings.click();
  await setWorkspaceLanguage(page, 'de');
  await workspaceConversation(page).press('Enter');
  await page
    .getByRole('button', { name: 'Synthetische Belege prüfen' })
    .press('Enter');
  const mobile = page.getByRole('region', { name: 'Artikelbeleg-Vorschau' });
  const mobileLink = mobile.getByRole('link', {
    name: 'FIX-MOTOR — Synthetic motor',
  });
  await expect(mobile.getByRole('status')).toHaveText(
    'Vollständig innerhalb der Vorschaugrenzen.',
  );
  await mobileLink.focus();
  await expect(mobileLink).toBeInViewport();
  expect(
    await page.locator('body').evaluate((body) => body.scrollWidth),
  ).toBeLessThanOrEqual(360);

  await page.route(`**${reference.source}`, (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    return route.fulfill({
      json: { ...article, name: 'Current motor', revision: 2 },
    });
  });
  await mobileLink.press('Enter');
  await expect(page).toHaveURL(href);
  await expect(
    page.getByRole('heading', { name: 'Current motor' }),
  ).toBeVisible();
});

test('fixture: incomplete, empty, disabled, unavailable, denied and invalid evidence stay distinct', async ({
  page,
}) => {
  const { prompt, section, preview } = await signIn(page);
  await prompt.fill('motor');
  await workspaceConversation(page).press('Enter');
  await page.route(`**${path}`, (route) => {
    expect(route.request().method()).toBe('HEAD');
    return route.fulfill({ status: 204 });
  });
  const status = section.getByRole('status');
  await preview.click();
  await expect(status).toHaveText(
    'The Article evidence preview could not be read.',
  );

  const cases = [
    { json: reply('incomplete'), text: /^Incomplete:/, references: 1 },
    {
      json: reply('complete', []),
      text: /No verified references/,
      references: 0,
    },
    {
      json: reply('disabled', []),
      text: /disabled for this scope/,
      references: 0,
    },
    {
      json: reply('unavailable', []),
      text: /evidence sources are unavailable/,
      references: 0,
    },
    { status: 503, text: /preview could not be read/, references: 0 },
    { status: 403, text: /requires a verified read permission/, references: 0 },
    {
      json: reply('complete', [{ ...reference, organization_id: other }]),
      text: /did not return verifiable/,
      references: 0,
    },
    {
      json: reply('complete', [{ ...reference, source: '/v1/articles/wrong' }]),
      text: /did not return verifiable/,
      references: 0,
    },
  ];
  for (const { text, references, ...response } of cases) {
    const answered = page.waitForResponse(
      (request) =>
        new URL(request.url()).pathname === path &&
        request.request().method() === 'POST',
    );
    await intercept(page, (route) => route.fulfill(response));
    await preview.click();
    await answered;
    await expect(status).toHaveText(text);
    await expect(section.locator('time')).toHaveCount(references);
    if (response.json?.retrieval.coverage === 'unavailable') {
      await section
        .getByText('Classic Article results', { exact: true })
        .press('Enter');
      await expect(
        section.getByRole('link', { name: 'FIX-MOTOR — Synthetic motor' }),
      ).toBeVisible();
    }
  }
});

test('fixture: changing organization cancels the pending preview and clears the query', async ({
  page,
}) => {
  const { prompt, section, preview } = await signIn(page);
  const pending = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === path && request.method() === 'POST',
  );
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await intercept(page, async (route) => {
    await held;
    await route.fulfill({ json: reply() });
  });
  await prompt.fill('motor');
  await workspaceConversation(page).press('Enter');
  await preview.click();
  await pending;
  await expect(section.getByRole('status')).toHaveText('Searching …');
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: (request) =>
      new URL(request.url()).pathname === path && request.method() === 'POST',
  });
  try {
    await selectCompanyScope(
      page.getByLabel('Company and organization'),
      tenant,
      other,
    );
    await expect(section).toBeHidden();
    await cancelled;
  } finally {
    release();
  }
  await workspaceConversation(page).press('Enter');
  await expect(prompt).toHaveValue('');
  await expect(preview).toBeDisabled();
  await expect(section.getByRole('status')).toBeEmpty();
  await expect(section.locator('time')).toHaveCount(0);
});

test('fixture: disabled profile and missing local read grant never probe Registry', async ({
  page,
}) => {
  const methods: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === path)
      methods.push(request.method());
  });
  const { prompt, section, preview } = await signIn(page, { enabled: false });
  await prompt.fill('motor');
  await prompt.press('Enter');
  await expect(
    page.getByRole('link', { name: 'Show all results' }),
  ).toBeVisible();
  await workspaceConversation(page).press('Enter');
  await expect(section).toHaveCount(0);
  await signIn(page, { canRead: false });
  await prompt.fill('motor');
  await workspaceConversation(page).press('Enter');
  await expect(preview).toBeDisabled();
  await expect(section).toContainText('Article read access');
  expect(methods).toEqual([]);
});
