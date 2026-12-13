import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import { workspaceConversation } from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '8af68084-19d6-4e31-8203-f9f4708b9bee';
const denied = '8af68084-19d6-4e31-8203-f9f4708b9bef';
const read = 'master-data.article.read';
const articles = Array.from({ length: 21 }, (_, index) => {
  const suffix = String(index + 1).padStart(2, '0');
  return {
    id: `c0120000-0000-4000-8000-0000000000${suffix}`,
    sku: `NM-${suffix}`,
    name: index === 0 ? 'Motor 48V' : `Bracket ${suffix}`,
    revision: 1,
  };
});

for (const viewport of [
  { width: 1280, height: 800, name: 'desktop' },
  { width: 360, height: 800, name: 'mobile' },
]) {
  test(`fixture: ${viewport.name} compact workspace and scoped Article workflow`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.route('**/v1/session', (route) =>
      route.fulfill({
        json: {
          actor_id: 'b068aac8-d2e9-4eba-bd35-d0fbadc70d34',
          display_name: 'Alex Meyer',
          grants: [
            {
              tenant_id: tenant,
              organization_id: other,
              tenant_name: 'NovaMotion',
              organization_name: 'Service West',
              permissions: [read],
            },
            {
              tenant_id: tenant,
              organization_id: organization,
              tenant_name: 'NovaMotion',
              organization_name: 'Main Works',
              permissions: [
                read,
                'master-data.partner.read',
                'master-data.article.rename',
                'master-data.article.register',
              ],
            },
            { tenant_id: tenant, organization_id: denied, permissions: [] },
          ],
        },
      }),
    );
    const calls: string[] = [];
    let motor = articles[0];
    await page.route('**/v1/partners?**', (route) => {
      const request = route.request();
      expect(request.headers()['x-erp4us-organization']).toBe(organization);
      expect(new URL(request.url()).searchParams.get('query')).toBe('motor');
      return route.fulfill({
        json: {
          items: [
            {
              id: 'b068aac8-d2e9-4eba-bd35-d0fbadc70d35',
              code: 'MOTOR-SUP',
              name: 'Motor supply',
              roles: ['supplier'],
              tenant_id: tenant,
              organization_id: organization,
            },
          ],
          next_after: null,
        },
      });
    });
    await page.route(/\/v1\/(?:articles|workspace\/goals)/u, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const scoped = request.headers()['x-erp4us-organization'];
      calls.push(`${request.method()} ${url.pathname}`);
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
      if (url.pathname === '/v1/articles') {
        const after = url.searchParams.get('after');
        const afterName = url.searchParams.get('after_name');
        const prefix = url.searchParams.get('sku_prefix');
        const byName = url.searchParams.get('sort') === 'name';
        const rows = byName
          ? [...articles.slice(1), motor]
          : [motor, ...articles.slice(1)];
        const items =
          scoped === organization
            ? rows.filter(
                ({ sku, name }) =>
                  (!after ||
                    (byName && name !== afterName
                      ? name > (afterName ?? '')
                      : sku > after)) &&
                  (!prefix || sku.startsWith(prefix)),
              )
            : [];
        return route.fulfill({
          json: {
            items: items.slice(0, 20),
            next_after: items.length > 20 ? items[19].sku : null,
          },
        });
      }
      expect(scoped).toBe(organization);
      if (url.pathname === '/v1/articles:catalog') {
        const { query, after, sort, filters } = request.postDataJSON();
        expect(request.method()).toBe('POST');
        expect(request.postDataJSON()).toEqual({
          ...(query ? { query } : {}),
          after,
          filters: {
            lifecycle: ['active'],
            ...(filters.preferred === false ? { preferred: false } : {}),
          },
          limit: 20,
          sort: query ? 'relevance' : 'sku',
        });
        if (query === 'unavailable') return route.fulfill({ status: 404 });
        expect(sort).toBe(query ? 'relevance' : 'sku');
        if (after) expect(after).toEqual({ sku: 'NM-20', name: 'Bracket 20' });
        const matches = query ? [motor] : [motor, ...articles.slice(1)];
        const items = (after ? matches.slice(20) : matches.slice(0, 20)).map(
          (article) => ({
            ...article,
            management: { lifecycle: 'active', preferred: false },
          }),
        );
        return route.fulfill({
          json: {
            items,
            next_after:
              !after && matches.length > 20
                ? { sku: 'NM-20', name: 'Bracket 20' }
                : null,
            truncated: false,
          },
        });
      }
      if (url.pathname === '/v1/articles:search-page') {
        const { query } = request.postDataJSON();
        expect(['motor', 'unavailable']).toContain(query);
        expect(request.postDataJSON()).toEqual({
          query,
          limit: 20,
          sort: 'relevance',
          after: null,
        });
        return route.fulfill({
          json: { items: [motor], next_after: null, truncated: false },
        });
      }
      if (url.pathname === `/v1/articles/${motor.id}/rename`) {
        expect(request.postDataJSON()).toEqual({
          name: 'Motor 48 V',
          expectedRevision: 1,
        });
        motor = { ...motor, name: 'Motor 48 V', revision: 2 };
        return route.fulfill({ json: motor });
      }
      expect(url.pathname).toBe(`/v1/articles/${motor.id}`);
      return route.fulfill({ json: motor });
    });

    await page.goto('/local-access');
    await page.getByLabel('Demo token').fill('synthetic-article-editor');
    await page.getByRole('button', { name: 'Use for this session' }).click();
    const scope = page.getByLabel('Company and organization');
    await expect(scope).toBeVisible();
    await scope.selectOption({ label: 'NovaMotion / Main Works' });
    const header = page.getByRole('banner');
    await expect(header).toContainText('Alex Meyer');
    const goal = header.getByRole('textbox', {
      name: 'What do you want to do?',
    });
    const main = page.getByRole('main');
    const articlesTab = main.getByRole('link', {
      name: 'Articles',
      exact: true,
    });
    const articleResults = main.getByRole('region', {
      name: 'Articles',
      exact: true,
    });

    await goal.fill('motor');
    await goal.press('Enter');
    await expect(
      main.getByRole('heading', { name: 'Extended Search' }),
    ).toBeVisible();
    await expect(goal).toHaveValue('motor');
    await expect(main.getByRole('link', { name: 'MOTOR-SUP' })).toBeVisible();
    await articlesTab.press('Enter');
    await expect(articlesTab).toHaveAttribute('aria-current', 'page');
    await expect(main.getByRole('link', { name: 'MOTOR-SUP' })).toHaveCount(0);
    await expect(
      articleResults.getByRole('link', { name: 'NM-01' }),
    ).toBeVisible();
    await expect(main.getByRole('textbox')).toHaveCount(0);
    await main.getByLabel('Lifecycle', { exact: true }).selectOption('active');
    await main.getByText('Additional filters', { exact: true }).press('Enter');
    await main.getByLabel('Preferred part', { exact: true }).selectOption('no');
    await main.getByRole('button', { name: 'Apply filters' }).press('Enter');
    await expect(
      main.getByRole('button', { name: /Remove filter:.*Not preferred/ }),
    ).toBeVisible();
    const filtered = page.url();
    const motorLink = articleResults.getByRole('link', { name: 'NM-01' });
    await motorLink.click();
    await expect(
      main.getByRole('heading', { name: 'Motor 48V' }),
    ).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(filtered);
    await expect(motorLink).toBeVisible();
    const readsBeforeSwitch = calls.length;
    await scope.selectOption({ label: 'NovaMotion / Service West' });
    await expect(goal).toHaveValue('');
    await expect(motorLink).toHaveCount(0);
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
    expect(calls).toHaveLength(readsBeforeSwitch);
    await scope.selectOption({ label: 'NovaMotion / Main Works' });
    await expect(motorLink).toBeVisible();
    await main
      .getByRole('button', { name: /Remove filter:.*Not preferred/ })
      .click();
    await expect(page).not.toHaveURL(/preferred=no/);
    await main.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).not.toHaveURL(/lifecycle=active/);

    await page
      .getByRole('link', { name: 'Products', exact: true })
      .first()
      .click();
    await expect(main.getByLabel('Search by SKU or name')).toHaveCount(0);
    await expect(main.getByLabel('SKU starts with')).toHaveCount(0);

    await expect(main.getByRole('link', { name: 'NM-01' })).toBeVisible();
    await main.getByLabel('Sort by').selectOption('name');
    await expect(main.getByRole('row').nth(1)).toContainText('Bracket 02');
    await main.getByRole('button', { name: 'Next page' }).click();
    await expect(main.getByRole('link', { name: 'NM-01' })).toBeVisible();
    await main.getByLabel('Sort by').selectOption('sku');
    await expect(main.getByRole('row').nth(1)).toContainText('Motor 48V');
    await main.getByRole('button', { name: 'Next page' }).click();
    await expect(main.getByRole('link', { name: 'NM-21' })).toBeVisible();
    await main.getByRole('button', { name: 'Previous page' }).click();
    await expect(main.getByRole('link', { name: 'NM-01' })).toBeVisible();
    const suggestion = header.getByRole('button', {
      name: 'Find article NM-1000',
    });
    await expect(suggestion).toHaveCount(0);
    await goal.focus();
    await expect(suggestion).toBeVisible();
    await goal.press('Escape');
    await expect(suggestion).toHaveCount(0);
    await expect(header.getByRole('search')).toBeInViewport();
    const filterDisclosure = main.locator('details').filter({
      has: page.getByText('Additional filters', { exact: true }),
    });
    if ((await filterDisclosure.getAttribute('open')) === null)
      await filterDisclosure.locator('summary').press('Enter');
    await expect(filterDisclosure).toHaveJSProperty('open', true);
    await main.getByLabel('Lifecycle', { exact: true }).selectOption('active');
    await main.getByLabel('Preferred part', { exact: true }).selectOption('no');
    const catalogSearch = main.getByRole('button', {
      name: 'Apply filters',
      exact: true,
    });
    await catalogSearch.press('Enter');
    const table = main.getByRole('table', { name: 'Article catalog' });
    await expect(table.getByRole('link')).toHaveCount(20);
    await main.getByRole('button', { name: 'Next page' }).press('Enter');
    await expect(table.getByRole('link')).toHaveText(['NM-21']);
    await main.getByRole('button', { name: 'Previous page' }).press('Enter');
    await expect(table.getByRole('link')).toHaveCount(20);
    await expect(table).toContainText('Not preferred in this scope');
    if (viewport.name === 'mobile') {
      await expect(
        main
          .locator('erp-table-scroll')
          .getByRole('region', { name: 'Article catalog results' }),
      ).toHaveAttribute('tabindex', '0');
    }
    await expect(page.locator('html')).toHaveJSProperty(
      'scrollWidth',
      viewport.width,
    );
    await main.getByRole('link', { name: 'NM-01' }).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath('workspace-catalog.png'),
    });
    await captureDesignReference(page, testInfo, `catalog-${viewport.name}`);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    const conversation = workspaceConversation(page);
    await conversation.click();
    await expect(
      header.getByText('AI assistance is unavailable', { exact: false }),
    ).toBeVisible();
    await conversation.press('Escape');
    await expect(conversation).toBeFocused();
    await expect(conversation).toHaveAttribute('aria-expanded', 'false');
    await expect(header.getByText('Session history')).toBeHidden();
    await conversation.press('Enter');
    await header
      .getByRole('region', { name: 'Workspace conversation' })
      .getByRole('button', { name: 'Close', exact: true })
      .press('Enter');
    await expect(conversation).toBeFocused();

    const detail = main.getByRole('link', { name: 'NM-01' });
    const href = await detail.getAttribute('href');
    await detail.click();
    await main.getByRole('button', { name: 'Edit name' }).click();
    await main.getByLabel('Name', { exact: true }).fill('Motor 48 V');
    await main.getByRole('button', { name: 'Save product' }).click();
    await expect(
      main.getByRole('heading', { name: 'Motor 48 V' }),
    ).toBeVisible();
    await expect(
      main.getByText('Article name saved and read back.'),
    ).toBeVisible();
    expect(calls.slice(-2)).toEqual([
      `POST /v1/articles/${motor.id}/rename`,
      `GET /v1/articles/${motor.id}`,
    ]);

    await scope.selectOption({ label: 'NovaMotion / Service West' });
    await expect(page).toHaveURL(href!);
    await expect(
      main.getByText('Select the company and organization from the link', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(main.getByRole('button', { name: 'Edit name' })).toHaveCount(
      0,
    );
    await scope.selectOption({ value: '2' });
    await expect(main.getByRole('heading', { name: 'Motor 48 V' })).toHaveCount(
      0,
    );
    await conversation.click();
    await expect(
      header.getByText('No completed requests in this scope yet.'),
    ).toBeVisible();
    await conversation.click();
    await main.getByRole('link', { name: 'Back to products' }).click();
    await expect(
      main.getByRole('link', { name: 'Register product' }),
    ).toHaveCount(0);
    await expect(
      main.getByRole('region', { name: 'Article catalog' }).getByRole('status'),
    ).toContainText('Access denied');
    expect(calls).not.toContain('POST /v1/workspace/goals');
  });
}
