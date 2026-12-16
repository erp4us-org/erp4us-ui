import { expect, test } from '@playwright/test';
import { recordScopeQuery } from '../../src/record-links';
import { openFixtureWorkspace, scope } from './fixture';
import { recordWalkthrough } from './recording';
import {
  openWorkspaceSearch,
  workspaceGoal,
} from '../support/workspace-search';

const motor = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1010',
  name: 'Motor 48V',
  revision: 1,
};
const query = 'Motro 48V';

test('find an article with a typo and reopen its scoped detail', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.skip(
    baseURL !== 'http://127.0.0.1:4200',
    'Uses the Workspace search profile.',
  );
  let detailReads = 0;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['master-data.article.read'],
    (route, url) => {
      const request = route.request();
      if (
        request.method() === 'POST' &&
        url.pathname === '/v1/articles:search-page'
      ) {
        expect(request.postDataJSON()).toEqual({
          query,
          sort: 'relevance',
          after: null,
          limit: 20,
        });
        return route.fulfill({
          json: { items: [motor], next_after: null, truncated: false },
        });
      }
      if (
        request.method() === 'GET' &&
        url.pathname === `/v1/articles/${motor.id}`
      ) {
        detailReads++;
        return route.fulfill({ json: motor });
      }
      return undefined;
    },
    [],
    { settings: { workspaceArticleSearch: true } },
  );
  const goal = workspaceGoal(page);
  const result = page.getByRole('link', { name: 'NM-1010 — Motor 48V' });
  const detail = `/products/${motor.id}?${new URLSearchParams(recordScopeQuery(scope))}`;

  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'workspace-search-v2',
    'Workspace article search',
    async (caption) => {
      await caption('Start in the global Workspace search.', 5000);
      await goal.click();
      await goal.pressSequentially(query, { delay: 140 });
      await caption('Enter “Motro 48V” with the letters transposed.', 5000);
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await expect(result).toHaveAttribute('href', detail);
      await caption(
        'The search fixture returns Motor 48V, SKU NM-1010.',
        6500,
        'poster.png',
      );
      await result.click();
      await expect(page).toHaveURL(detail);
      await expect(
        page.getByRole('heading', { name: motor.name }),
      ).toBeVisible();
      await caption('Open the article to check its SKU and revision.', 6200);
      await page.goBack();
      await expect(page).toHaveURL('/');
      await page.goForward();
      await expect(page).toHaveURL(detail);
      await expect.poll(() => detailReads).toBe(2);
      await caption(
        'The scoped direct link reopens the article without searching again.',
        6400,
      );
      expect(unexpected).toEqual([]);
    },
    'Browser fixture',
  );
});
