import { expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { parseArticleQuery } from '../src/article-query';
import { capture, test } from './support/ui-audit';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';

async function signIn(page: Page, token: string) {
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(token);
  await page.getByRole('button', { name: 'Use for this session' }).click();
}

test('resolves bounded read-only queries without changing exact names', () => {
  expect(parseArticleQuery('Zeige mir den Artikel mit SKU nm-1000')).toEqual({
    kind: 'sku',
    value: 'NM-1000',
  });
  expect(parseArticleQuery('Find article named " Gear  Box? "')).toEqual({
    kind: 'name',
    value: ' Gear  Box? ',
  });
  for (const input of [
    'order 20 sockets',
    'Find article with SKU A or B',
    'Find article named "unfinished',
    'A'.repeat(321),
  ])
    expect(parseArticleQuery(input)).toBeNull();
});

test('distinguishes matches, denial and empty results', async ({ page }) => {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: ['master-data.article.read'],
          },
        ],
      },
    }),
  );
  let status = 200;
  let requests = 0;
  await page.route('**/v1/articles:find-by-sku**', async (route) => {
    expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    if (route.request().method() === 'HEAD') {
      await route.fulfill({ status: status === 403 ? 403 : 204 });
      return;
    }
    expect(route.request().method()).toBe('GET');
    expect(new URL(route.request().url()).searchParams.get('sku')).toBe('NM-1');
    requests++;
    await route.fulfill({
      status,
      json: {
        id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
        sku: 'NM-1',
        name: 'Gearbox',
        revision: 1,
      },
    });
  });
  await page.goto('/search');
  await expect(page.getByRole('status')).toContainText(
    'verified read permission',
  );
  await signIn(page, 'synthetic-reader');
  await page.getByRole('link', { name: 'Search ERP' }).click();
  const input = page.getByLabel('Search ERP', { exact: true });
  await input.fill('show product NM-1');
  const search = page.getByRole('button', { name: 'Search', exact: true });
  await search.click();
  const result = page.getByRole('link', { name: 'NM-1 — Gearbox' });
  await expect(result).toBeVisible();
  status = 404;
  await search.click();
  await expect(page.getByRole('status')).toContainText('No matching Articles');
  await expect(result).toHaveCount(0);
  await capture(page, 'search-empty');
  status = 403;
  await search.click();
  await expect(page.getByRole('status')).toContainText(
    'verified read permission',
  );
  expect(requests).toBe(2);
  await capture(page, 'search-denied');
});

test('real API: global Article search', async ({ page }) => {
  const token = execFileSync(
    'python3',
    ['tests/integration/identity_fixture.py', 'token'],
    { cwd: '..', encoding: 'utf8' },
  ).trim();
  const sku = 'SEARCH-' + randomUUID().slice(0, 8).toUpperCase();
  const name = 'Search fixture ' + sku;
  const response = await page.request.post('/v1/articles:register', {
    headers: {
      Authorization: 'Bearer ' + token,
      'X-Erp4us-Tenant': tenant,
      'X-Erp4us-Organization': organization,
    },
    data: { sku, name },
  });
  expect(response.ok()).toBeTruthy();
  await signIn(page, token);
  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Find article ' + sku);
  await goal.press('Enter');
  const result = page.getByRole('link', { name: sku + ' — ' + name });
  await expect(result).toBeVisible();
  const input = page.getByLabel('Search ERP', { exact: true });
  const button = page.getByRole('button', { name: 'Search', exact: true });
  await input.fill('Find article named "' + name + '"');
  await button.click();
  await expect(result).toBeVisible();
  await input.fill('Find article named "missing ' + sku + '"');
  await button.click();
  await expect(page.getByRole('status')).toContainText('No matching Articles');
});
