import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { capture, test } from './support/ui-audit';
import {
  openProductsPage,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const articleId = 'c91e4897-7e64-4795-9d29-b2640f49c7a1';
const article = {
  id: articleId,
  sku: 'BRACKET-1',
  name: 'Steel bracket',
  revision: 1,
};

async function openArticle(page: Page, verifiedScope = false) {
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-retry-token');
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  if (verifiedScope)
    await expect(page.getByLabel('Company and organization')).toBeVisible();
  await visit(page, `/products/${articleId}`);
}

// Products opens an article on its own page; a link is the way in.
async function visit(page: Page, path: string) {
  await page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

// The article's own status; sections below it report their own loading.
const status = (page: Page) =>
  page.locator('#article-status').getByRole('status');

test('retry a temporary failure by keyboard without re-entering the article ID', async ({
  page,
}) => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests: string[] = [];
  await page.route('**/v1/articles/*', async (route) => {
    requests.push(route.request().url());
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['authorization']).toBe(
      'Bearer synthetic-retry-token',
    );
    expect(route.request().headers()['x-erp4us-tenant']).toBe(
      'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
    );
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      '3e793fb5-75a7-45f6-8f66-45a58fcec674',
    );
    if (requests.length === 1) {
      await route.fulfill({ status: 503 });
      return;
    }
    await pending;
    await route.fulfill({ status: 200, json: article });
  });

  try {
    await openArticle(page);
    await expect(status(page)).toHaveText(/Request failed/);
    await capture(page, 'article-error');
    const retry = page.getByRole('button', { name: 'Retry article retrieval' });
    await retry.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#article-status')).toBeFocused();
    await expect(status(page)).toHaveText('Request in progress …');
    await capture(page, 'article-loading');
    await expect(page.getByRole('definition')).toHaveCount(0);
    await expect.poll(() => requests.length).toBe(2);
    expect(requests.map((url) => new URL(url).pathname)).toEqual([
      `/v1/articles/${articleId}`,
      `/v1/articles/${articleId}`,
    ]);

    release();
    await expect(status(page)).toHaveText('');
    await expect(
      page.getByRole('definition').filter({ hasText: article.sku }),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/products/${articleId}$`));
    await capture(page, 'article-detail');
    await expect(
      page.getByRole('button', { name: 'Retry article retrieval' }),
    ).toHaveCount(0);
    // The commercial section reads the article once on its own.
    expect(requests).toHaveLength(3);
  } finally {
    release();
  }
});

for (const response of [
  {
    status: 403,
    message: 'Access denied in this company and organization.',
    link: 'Workspace access',
  },
  {
    status: 404,
    message: 'No article found with this ID.',
    link: 'Back to articles',
  },
] as const) {
  test(`HTTP ${response.status} remains distinct from a retryable outage`, async ({
    page,
  }) => {
    await page.route('**/v1/articles/*', (route) =>
      route.fulfill({ status: response.status }),
    );
    await openArticle(page);
    await expect(status(page)).toHaveText(response.message);
    await expect(
      page.getByRole('button', { name: 'Retry article retrieval' }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('main').getByRole('link', { name: response.link }),
    ).toBeVisible();
    await expect(page.getByRole('definition')).toHaveCount(0);
  });
}

test('a double activation cannot start two retries', async ({ page }) => {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let attempts = 0;
  await page.route('**/v1/articles/*', async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({ status: 503 });
      return;
    }
    await pending;
    await route.fulfill({ status: 200, json: article });
  });
  try {
    await openArticle(page);
    const retry = page.getByRole('button', { name: 'Retry article retrieval' });
    await retry.evaluate((button) => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await expect(status(page)).toHaveText('Request in progress …');
    await expect.poll(() => attempts).toBe(2);
    release();
    await expect(status(page)).toHaveText('');
    // One retry, then the commercial section's own read.
    await expect.poll(() => attempts).toBe(3);
  } finally {
    release();
  }
});

test('a late retry cannot replace a different article', async ({ page }) => {
  const other = {
    id: '60c458ae-c73e-43c0-849f-221ca737a697',
    sku: 'BOLT-1',
    name: 'Copper bolt',
    revision: 1,
  };
  await page.addInitScript(
    ({ first }) => {
      let attempts = 0;
      const fetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        if (String(input) === `/v1/articles/${first.id}` && ++attempts === 2) {
          await new Promise<void>((resolve) =>
            window.addEventListener('release-stale-retry', () => resolve(), {
              once: true,
            }),
          );
          const response = new Response(JSON.stringify(first), { status: 200 });
          const json = response.json.bind(response);
          response.json = async () => {
            const value: unknown = await json();
            setTimeout(
              () => window.dispatchEvent(new Event('stale-retry-parsed')),
              0,
            );
            return value;
          };
          return response;
        }
        return fetch(input, init);
      };
    },
    { first: article },
  );
  await page.route('**/v1/articles/*', (route) => {
    return route.request().url().endsWith(other.id)
      ? route.fulfill({ status: 200, json: other })
      : route.fulfill({ status: 503 });
  });
  await openArticle(page);
  await page
    .getByRole('button', { name: 'Retry article retrieval' })
    .press('Enter');
  await expect(status(page)).toHaveText('Request in progress …');
  await visit(page, `/products/${other.id}`);
  await expect(
    page.getByRole('definition').filter({ hasText: other.sku }),
  ).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener('stale-retry-parsed', () => resolve(), {
          once: true,
        });
        window.dispatchEvent(new Event('release-stale-retry'));
      }),
  );
  await expect(
    page.getByRole('definition').filter({ hasText: other.sku }),
  ).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: article.sku }),
  ).toHaveCount(0);
});

test('real API: a failed read can be retried for the registered article', async ({
  page,
}) => {
  const token = execFileSync(
    'python3',
    ['tests/integration/identity_fixture.py', 'token'],
    {
      cwd: '..',
      encoding: 'utf8',
    },
  ).trim();
  const sku = `RETRY-${randomUUID().slice(0, 8).toUpperCase()}`;
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(token);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await openProductsPage(page);
  await page.getByRole('link', { name: 'Register article' }).press('Enter');
  await page.getByLabel('Article no.', { exact: true }).fill(sku);
  await page.getByLabel('Name', { exact: true }).fill('Retry proof bracket');
  await page.getByRole('button', { name: 'Save article' }).press('Enter');
  await expect(status(page)).toHaveText('Article registered.');
  const id = new URL(page.url()).pathname.split('/').pop();
  if (!id) throw new Error('Registration did not navigate to the article.');

  let attempts = 0;
  await page.route(`**/v1/articles/${id}`, (route) => {
    attempts += 1;
    return attempts === 1 ? route.fulfill({ status: 503 }) : route.continue();
  });
  // The demo token lives in memory only, so reopen the record in the app.
  const detail = new URL(page.url());
  await openProductsPage(page);
  await page.evaluate((path) => {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, detail.pathname + detail.search);
  await expect(status(page)).toHaveText(/Request failed/);
  const failedReads = attempts;
  await page
    .getByRole('button', { name: 'Retry article retrieval' })
    .press('Enter');
  await expect(status(page)).toHaveText('');
  await expect(
    page.getByRole('definition').filter({ hasText: sku }),
  ).toBeVisible();
  await expect(page).toHaveURL((url) => url.pathname === `/products/${id}`);
  // One failed read, then the retry reads the record again.
  expect(failedReads).toBeGreaterThanOrEqual(1);
  expect(attempts).toBeGreaterThan(failedReads);
});

test('German retry stays available after another failure and is accessible on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let attempts = 0;
  await page.route('**/v1/articles/*', async (route) => {
    const attempt = ++attempts;
    if (attempt === 2) await pending;
    await route.fulfill(
      attempt < 3 ? { status: 503 } : { status: 200, json: article },
    );
  });
  try {
    await page.goto('/local-access');
    await setWorkspaceLanguage(page, 'de');
    await page.getByLabel('Demo-Token').fill('synthetic-retry-token');
    await page
      .getByRole('button', { name: 'Für diese Sitzung verwenden' })
      .press('Enter');
    await visit(page, `/products/${articleId}`);
    await expect(status(page)).toHaveText(/Die Anfrage ist fehlgeschlagen/);
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(scan.violations).toEqual([]);
    expect(
      await page.locator('html').evaluate((element) => element.scrollWidth),
    ).toBe(320);

    const retry = page.getByRole('button', { name: 'Artikel erneut abrufen' });
    await retry.press('Enter');
    await expect(status(page)).toHaveText('Anfrage läuft …');
    await expect.poll(() => attempts).toBe(2);
    release();
    await expect(status(page)).toHaveText(/Die Anfrage ist fehlgeschlagen/);
    await expect(retry).toBeVisible();
    await expect(page.locator('#article-status')).toBeFocused();
    await retry.press('Enter');
    await expect(status(page)).toHaveText('');
    await expect(
      page.getByRole('definition').filter({ hasText: article.sku }),
    ).toBeVisible();
    // Plus the commercial section's own read.
    await expect.poll(() => attempts).toBe(4);
  } finally {
    release();
  }
});

test('a scope change clears the result until the article is read again in its organization', async ({
  page,
}) => {
  const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
  const first = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
  const second = '60c458ae-c73e-43c0-849f-221ca737a697';
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [first, second].map((organization_id) => ({
          tenant_id: tenant,
          organization_id,
          permissions: ['master-data.article.read'],
        })),
      },
    }),
  );
  const scopes: string[] = [];
  await page.route('**/v1/articles/*', (route) => {
    const scope = route.request().headers()['x-erp4us-organization'];
    scopes.push(scope);
    return scope === first
      ? route.fulfill({ status: 200, json: article })
      : route.fulfill({ status: 404 });
  });
  await openArticle(page, true);
  await expect(
    page.getByRole('definition').filter({ hasText: article.sku }),
  ).toBeVisible();
  await page.locator('#organization-scope').selectOption('1');
  await expect(page.getByRole('definition')).toHaveCount(0);
  await expect(status(page)).toContainText('The access context changed.');
  expect(scopes).not.toContain(second);
  await page.locator('#organization-scope').selectOption('0');
  await page
    .getByRole('button', { name: 'Retry article retrieval' })
    .press('Enter');
  await expect(status(page)).toHaveText('');
  await expect(
    page.getByRole('definition').filter({ hasText: article.sku }),
  ).toBeVisible();
  expect(scopes).not.toContain(second);
});
