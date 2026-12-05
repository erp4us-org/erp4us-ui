import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Article } from '../../src/article-api';

const scenario = 'global-article-search-v1';
const fixtureMarker = 'synthetic-walkthrough';
const scope = {
  tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
  organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
};
const article: Article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1000',
  name: 'NovaMotion Drive Module',
  revision: 1,
};
const query = `Find article with SKU ${article.sku}`;
const detailPath = `/products/${article.id}`;

async function seedCatalog(page: Page, origin: string) {
  const unexpected: string[] = [];
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (
      url.origin === origin &&
      !url.pathname.startsWith('/v1/') &&
      url.pathname !== '/demo-oidc.json' &&
      method === 'GET'
    ) {
      return route.continue();
    }
    if (url.origin === origin && url.pathname === '/demo-oidc.json') {
      return route.fulfill({ status: 404 });
    }

    const headers = request.headers();
    if (
      url.origin === origin &&
      headers.authorization === `Bearer ${fixtureMarker}`
    ) {
      if (method === 'GET' && url.pathname === '/v1/session') {
        return route.fulfill({
          json: {
            grants: [{ ...scope, permissions: ['master-data.article.read'] }],
          },
        });
      }
      if (
        headers['x-erp4us-tenant'] === scope.tenant_id &&
        headers['x-erp4us-organization'] === scope.organization_id
      ) {
        if (url.pathname === '/v1/articles:find-by-sku') {
          if (method === 'HEAD' && !url.search)
            return route.fulfill({ status: 204 });
          if (method === 'GET' && url.searchParams.get('sku') === article.sku)
            return route.fulfill({ json: article });
        }
        if (method === 'GET' && url.pathname === `/v1/articles/${article.id}`) {
          return route.fulfill({ json: article });
        }
      }
    }

    unexpected.push(`${method} ${url.pathname}`);
    return route.abort();
  });
  return unexpected;
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

test('find an Article from the workspace and open its details', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  if (!baseURL)
    throw new Error('The walkthrough requires its loopback server.');
  expect(git('status', '--porcelain'), 'Record from a clean Git checkout').toBe(
    '',
  );
  const commit = git('rev-parse', 'HEAD');
  const unexpected = await seedCatalog(page, baseURL);

  // The hard-coded, inert fixture marker is used only before recording.
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(fixtureMarker);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const searchLink = page.getByRole('link', {
    name: 'Search ERP',
    exact: true,
  });
  await expect(searchLink).toBeVisible();
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  const output = testInfo.outputPath(scenario);
  await mkdir(testInfo.outputDir, { recursive: true });
  const staging = await mkdtemp(testInfo.outputPath('recording-'));
  const video = join(staging, 'walkthrough.webm');
  const recordedAt = new Date().toISOString();
  const captions: string[] = [];
  // These holds are for viewers. Visibility and navigation use bounded assertions.
  async function caption(text: string, hold = 2800, screenshot?: string) {
    captions.push(text);
    const overlay = await page.screencast.showOverlay(
      `<div style="position:absolute;inset:auto 0 52px;text-align:center">
        <span style="display:inline-block;background:#14213a;color:white;padding:10px 18px;border-radius:6px;font:600 19px/1.4 var(--font-ui, sans-serif)">
          Synthetic UI walkthrough · ${text}
        </span></div>`,
    );
    if (screenshot) {
      await page.screenshot({
        path: join(staging, screenshot),
        animations: 'disabled',
      });
    }
    await page.waitForTimeout(hold);
    await overlay.dispose();
  }

  try {
    const recording = await page.screencast.start({
      path: video,
      size: { width: 1280, height: 800 },
      fps: 25,
    });
    try {
      await page.screencast.showActions();
      await caption('Open Search ERP from the workspace header.');
      await searchLink.click();
      const input = page.getByLabel('Search ERP', { exact: true });
      await expect(input).toBeVisible();
      await input.pressSequentially(query, { delay: 55 });
      await caption(`Search for the exact Article SKU ${article.sku}.`);
      await input.press('Enter');

      const result = page.getByRole('link', {
        name: `${article.sku} — ${article.name}`,
      });
      await expect(page.getByRole('status')).toHaveText('Matching Articles');
      await expect(
        page.getByText('Interpreted filter', { exact: true }),
      ).toBeVisible();
      await expect(
        page.locator('dd').filter({ hasText: /^NovaMotion$/ }),
      ).toBeVisible();
      await expect(result).toHaveAttribute('href', detailPath);
      await caption(
        'Review the interpreted filter and the NovaMotion result.',
        3200,
        'poster.png',
      );
      await result.click();

      await expect(page).toHaveURL(detailPath);
      await expect(
        page.getByRole('heading', { name: article.name }),
      ).toBeVisible();
      await expect(page.getByText('Revision', { exact: true })).toBeVisible();
      await caption(
        'Open the Article to inspect its SKU and revision.',
        3600,
        'article-details.png',
      );
    } finally {
      await recording.dispose();
    }

    expect(unexpected, 'No requests may escape the read-only fixture').toEqual(
      [],
    );
    expect(
      (await stat(video)).size,
      'Saved WebM must contain video',
    ).toBeGreaterThan(0);
    await writeFile(
      join(staging, 'transcript.md'),
      [
        '# Global Article search',
        '',
        'Silent capture of the Angular UI with a synthetic browser fixture.',
        '',
        ...captions.map((text, index) => `${index + 1}. ${text}`),
        '',
      ].join('\n'),
    );
    await writeFile(
      join(staging, 'provenance.json'),
      JSON.stringify(
        {
          scenario,
          commit,
          recordedAt,
          evidence: 'synthetic-browser-fixture',
          browser: `Chromium ${browser.version()}`,
          viewport: page.viewportSize(),
          locale: 'en-US',
        },
        null,
        2,
      ) + '\n',
    );
    await rename(staging, output);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
});
