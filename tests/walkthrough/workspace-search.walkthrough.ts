import { expect, test } from '@playwright/test';
import { recordScopeQuery } from '../../src/record-links';
import { openFixtureWorkspace, scope } from './fixture';
import { recordWalkthrough } from './recording';

const motor = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1010',
  name: 'Motor 48V',
  revision: 1,
};
const query = 'Motro 48V';

test('find an Article with a typo and reopen its scoped detail', async ({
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
        url.pathname === '/v1/workspace/goals'
      ) {
        expect(request.postDataJSON()).toEqual({
          text: query,
          mode: 'article_search_v1',
          allow_model: false,
        });
        return route.fulfill({
          json: {
            kind: 'answer',
            source: 'deterministic',
            evidence: '/v1/articles:search',
            data: { matches: [motor], truncated: false },
          },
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
  const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
  const result = page.getByRole('link', { name: 'NM-1010 — Motor 48V' });
  const detail = `/products/${motor.id}?${new URLSearchParams(recordScopeQuery(scope))}`;

  await recordWalkthrough(
    page,
    browser,
    testInfo,
    'workspace-search-v2',
    'Workspace Article search',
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
      await caption('Open the Article to check its SKU and revision.', 6200);
      await page.goBack();
      await expect(page).toHaveURL('/');
      await page.goForward();
      await expect(page).toHaveURL(detail);
      await expect.poll(() => detailReads).toBe(2);
      await caption(
        'The scoped direct link reopens the Article without searching again.',
        6400,
      );
      expect(unexpected).toEqual([]);
    },
    'Browser fixture',
  );
});
