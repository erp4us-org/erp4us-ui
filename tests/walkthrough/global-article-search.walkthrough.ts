import { expect, test } from '@playwright/test';
import type { Article } from '../../src/article-api';
import { openFixtureWorkspace, scope } from './fixture';
import { recordWalkthrough } from './recording';
import {
  openWorkspaceSearch,
  workspaceGoal,
} from '../support/workspace-search';

const article: Article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1000',
  name: 'NovaMotion Drive Module',
  revision: 1,
};
const query = `Find article with SKU ${article.sku}`;
const detailPath = `/products/${article.id}`;
const scopedDetail = `${detailPath}?${new URLSearchParams({
  tenant: scope.tenant_id,
  organization: scope.organization_id,
})}`;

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
  const input = workspaceGoal(page);
  await expect(input).toBeVisible();

  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'global-article-search-v1',
    'Global Article search',
    async (caption) => {
      await caption('Use the global Workspace input at the top of the page.');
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
        page.locator('dd').filter({
          hasText: /^Scope name unavailable \(1\)$/,
        }),
      ).toBeVisible();
      await expect(result).toHaveAttribute('href', scopedDetail);
      await caption(
        'Review the interpreted filter and the NovaMotion result.',
        3200,
        'poster.png',
      );
      await result.click();

      await expect(page).toHaveURL(scopedDetail);
      const main = page.getByRole('main');
      await expect(
        main.getByRole('heading', { name: article.name }),
      ).toBeVisible();
      await expect(main.getByText('Revision', { exact: true })).toBeVisible();
      await caption('Open the Article to inspect its SKU and revision.', 3600);
      expect(
        unexpected,
        'No requests may escape the read-only fixture',
      ).toEqual([]);
    },
  );
});
