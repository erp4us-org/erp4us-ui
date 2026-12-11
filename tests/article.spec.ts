import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

async function setDemoAccess(page: Page, token: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(token);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await expect(page.getByLabel('Demo token')).toBeEmpty();
}

test('real API: keyboard registration, duplicate recovery and retrieval after reload', async ({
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
  await page.goto('/');
  await setDemoAccess(page, token);
  await page.getByRole('link', { name: 'Open products' }).click();
  await page.getByRole('link', { name: 'Register product' }).press('Enter');
  const save = page.getByRole('button', { name: 'Save product' });
  await save.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Check the SKU and name.');
  const skuInput = page.getByLabel('SKU', { exact: true });
  const nameInput = page.getByLabel('Name', { exact: true });
  await expect(skuInput).toBeFocused();
  const sku = `UI-${randomUUID().slice(0, 8).toUpperCase()}`;
  await skuInput.fill(sku);
  await nameInput.fill('Steel bracket');
  await save.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Article registered.');
  await expect(
    page.getByRole('definition').filter({ hasText: sku }),
  ).toBeVisible();
  const detailUrl = page.url();
  const id = new URL(detailUrl).pathname.split('/').at(-1)!;

  await page.goto('/products/new');
  await setDemoAccess(page, token);
  await page.getByRole('link', { name: 'Open products' }).click();
  await page.getByRole('link', { name: 'Register product' }).click();
  await skuInput.fill(sku);
  await nameInput.fill('Steel bracket');
  await save.press('Enter');
  await expect(page.getByRole('status')).toHaveText(/SKU already exists/);
  await expect(skuInput).toBeFocused();
  await expect(nameInput).toHaveValue('Steel bracket');

  await page.goto(detailUrl);
  await expect(page.getByRole('status')).toHaveText(
    'Set a local demo credential first.',
  );
  await openWorkspaceAccess(page);
  await expect(page.getByLabel('Demo token')).toBeEmpty();
  await page.getByLabel('Demo token').fill(token);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await page.getByRole('link', { name: 'Open products' }).click();
  await page.getByLabel('Article ID').fill(id);
  await page.getByRole('button', { name: 'Retrieve article' }).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Article retrieved.');
  await expect(
    page.getByRole('definition').filter({ hasText: sku }),
  ).toBeVisible();
});

test('lookup displays pending and API error states without inventing a record', async ({
  page,
}) => {
  await page.goto('/');
  await setDemoAccess(page, 'playwright-fixture-credential');
  let release!: () => void;
  const response = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/v1/articles/*', async (route) => {
    await response;
    await route.fulfill({ status: 503 });
  });
  await page.getByRole('link', { name: 'Open products' }).click();
  const lookupStatus = page.locator('#lookup-feedback').getByRole('status');
  await page.getByRole('button', { name: 'Retrieve article' }).click();
  await expect(page.getByLabel('Article ID')).toBeFocused();
  await expect(lookupStatus).toHaveText(/valid article ID/);
  await page.getByLabel('Article ID').fill(randomUUID());
  await page.getByRole('button', { name: 'Retrieve article' }).click();
  const detailStatus = page.locator('#article-status').getByRole('status');
  await expect(detailStatus).toHaveText('Request in progress …');
  release();
  await expect(detailStatus).toHaveText(/Request failed/);
  await expect(page.getByRole('definition')).toHaveCount(0);
});

test('fixture: Article help explains the SKU without submitting or clearing the form', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(/\/v1\/(?:articles|workspace\/goals)/, (route) => {
    requests.push(route.request().method());
    return route.fulfill({ status: 503 });
  });
  await page.goto('/products/new');
  const sku = page.getByLabel('SKU', { exact: true });
  await expect(sku).toHaveAccessibleDescription(
    /Stock Keeping Unit.*internal article number.*BOLT-08.*1–32/,
  );
  const name = page.getByLabel('Name', { exact: true });
  await expect(name).toHaveAccessibleDescription(/120 characters.*M8 bolt/);
  await sku.fill('PART-01');
  await name.fill('Sample part');

  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', { name: 'Product guide' });
  await expect(
    guide.getByRole('heading', { name: 'Product guide' }),
  ).toBeFocused();
  await expect(guide).toContainText('2 CASE correspond to 24 EA');
  await expect(guide).toContainText('Revision 2');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(sku).toHaveValue('PART-01');
  await expect(name).toHaveValue('Sample part');

  await page.setViewportSize({ width: 320, height: 720 });
  await setWorkspaceLanguage(page, 'de');
  await expect(sku).toHaveAccessibleDescription(
    /Stock Keeping Unit.*interne Artikelnummer.*BOLT-08.*1–32/,
  );
  const germanHelp = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await germanHelp.press('Enter');
  const germanGuide = page.getByRole('complementary', { name: 'Produkthilfe' });
  await expect(germanGuide).toContainText('keine Bestände gebucht');
  await expect(germanGuide).toContainText('2 CASE genau 24 EA');
  await expect(germanGuide).toContainText('Version 2 desselben Datensatzes');
  expect(
    (await new AxeBuilder({ page }).include('#context-panel').analyze())
      .violations,
  ).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(requests).toEqual([]);
});
