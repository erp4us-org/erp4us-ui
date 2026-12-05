import { expect, test } from '@playwright/test';
import type { Article } from '../../src/article-api';
import { openFixtureWorkspace } from './fixture';
import { recordWalkthrough } from './recording';

const article: Article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1000',
  name: 'NovaMotion Drive Module',
  revision: 1,
};
const query = `Find article with SKU ${article.sku}`;
const detailPath = `/products/${article.id}`;

test('find an Article from the workspace and open its details', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['master-data.article.read'],
    (route, url) => {
      const method = route.request().method();
      if (url.pathname === '/v1/articles:find-by-sku') {
        if (method === 'HEAD' && !url.search)
          return route.fulfill({ status: 204 });
        if (method === 'GET' && url.searchParams.get('sku') === article.sku)
          return route.fulfill({ json: article });
      }
      if (method === 'GET' && url.pathname === `/v1/articles/${article.id}`) {
        return route.fulfill({ json: article });
      }
      return undefined;
    },
  );
  const searchLink = page.getByRole('link', {
    name: 'Search ERP',
    exact: true,
  });
  await expect(searchLink).toBeVisible();

  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'global-article-search-v1',
    'Global Article search',
    async (caption) => {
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
      await caption('Open the Article to inspect its SKU and revision.', 3600);
      expect(
        unexpected,
        'No requests may escape the read-only fixture',
      ).toEqual([]);
    },
  );
});
