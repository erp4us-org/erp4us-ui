import { test, expect } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';
import { execFileSync } from 'node:child_process';
import { openFixtureWorkspace } from './walkthrough/fixture';

test('fixture: material needs only displays the selected revision and quantity', async ({
  page,
  baseURL,
}) => {
  const product = {
    sku: 'AC-42',
    name: 'Drive module',
    revision: 'A',
    price_eur: '100.00',
  };
  const part = { sku: 'AC-1', name: 'Motor', pieces: '12' };
  const plan = {
    sku: product.sku,
    revision: 'B',
    pieces: '6',
    tree: [
      {
        sku: 'AC-2',
        name: 'Drive',
        revision: 'C',
        pieces: '6',
        children: [{ ...part, revision: null, children: [] }],
      },
    ],
    materials: [{ ...part, unit: 'EA' }],
  };
  let catalog = 503;
  const calls: unknown[] = [];
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['manufacturing.plan.read'],
    (route, url) => {
      if (url.pathname === '/v1/manufacturing/products')
        return route.fulfill({
          status: catalog,
          json: [product, { ...product, revision: 'B' }],
        });
      if (url.pathname !== '/v1/manufacturing/requirements:preview') return;
      calls.push(route.request().postDataJSON());
      switch (calls.length) {
        case 1:
          return pending.then(() => route.fulfill({ json: plan }));
        case 2:
          return route.fulfill({ json: { ...plan, revision: 'A' } });
        case 3:
          return route.fulfill({ status: 404 });
        case 4:
          return route.fulfill({
            json: { ...plan, tree: [{ ...plan.tree[0], children: null }] },
          });
        case 5:
          return route.fulfill({
            json: {
              ...plan,
              materials: [{ ...plan.materials[0], pieces: '4294967296' }],
            },
          });
        default:
          return route.fulfill({ json: plan });
      }
    },
  );
  await page.getByRole('link', { name: 'Manufacturing', exact: true }).click();
  const main = page.getByRole('main');
  await expect(main).toContainText('Could not load planning data');
  catalog = 200;
  const retry = main.getByRole('button', { name: 'Reload articles' });
  await retry.click();
  const article = main.getByLabel('Article and revision');
  const pieces = main.getByLabel('Pieces', { exact: true });
  const button = main.getByRole('button', { name: 'Calculate gross needs' });
  const table = main.getByRole('table', {
    name: 'Gross material requirements',
  });
  await article.selectOption('AC-42/B');
  await pieces.fill('1001');
  await pieces.press('Enter');
  await expect(pieces).toHaveAccessibleDescription(
    'Enter 1 to 1,000 whole pieces.',
  );
  expect(calls).toEqual([]);
  await pieces.fill('6');
  await button.click();
  await expect.poll(() => calls.length).toBe(1);
  await pieces.fill('7');
  await expect(button).toBeEnabled();
  release();
  await pieces.fill('6');
  await button.click();
  await expect(main).toContainText('The result does not match');
  await expect(table).toHaveCount(0);
  await button.click();
  await expect(main).toContainText('This revision is no longer listed');
  await retry.click();
  await expect(article).toHaveValue('AC-42/B');
  await expect(pieces).toHaveValue('6');
  for (const invalid of ['missing children', 'overflowing material count']) {
    await button.click();
    await expect(main, invalid).toContainText('The result does not match');
    await expect(table, invalid).toHaveCount(0);
  }
  await button.click();
  await expect(table).toContainText('12 EA');
  await main.locator('summary').filter({ hasText: 'AC-2' }).press('Enter');
  await expect(main.getByText('12 × AC-1', { exact: false })).toBeHidden();
  await expect(table).toContainText('12 EA');
  await pieces.fill('8');
  await expect(table).toHaveCount(0);
  await pieces.fill('6');
  await button.click();
  await expect(table).toBeVisible();
  await article.selectOption('AC-42/A');
  await expect(table).toHaveCount(0);
  expect(calls).toEqual(
    Array(7).fill({ sku: 'AC-42', revision: 'B', pieces: '6' }),
  );
  expect(unexpected).toEqual([]);
});

test('authorized NovaMotion planner explores two persisted manufacturing structures', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_MANUFACTURING_E2E !== '1',
    'Requires the Manufacturing Compose overlay',
  );
  const accessToken = execFileSync(
    'python3',
    ['tests/integration/identity_fixture.py', 'token'],
    {
      cwd: '..',
      encoding: 'utf8',
    },
  ).trim();
  await page.goto('/manufacturing');
  await expect(page.getByRole('link', { name: 'Manufacturing' })).toHaveCount(
    0,
  );
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(accessToken);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page.getByRole('link', { name: 'Manufacturing' }).click();
  await expect(page.getByLabel('Company and organization')).toHaveValue('0');
  await expect(
    page.getByLabel('Article and revision').locator('option'),
  ).toHaveCount(2);
  await page.getByLabel('Pieces').fill('10');
  await page.getByRole('button', { name: 'Calculate gross needs' }).click();
  await expect(
    page.getByText('10 × NM-1100', { exact: false }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('10 × NM-1200', { exact: false }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'NM-ENDPLATE' }),
  ).toContainText('20 EA');
  await expect(
    page.getByRole('row').filter({ hasText: 'NM-SCREW' }),
  ).toContainText('120 EA');
  await page.getByLabel('Article and revision').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Calculate gross needs' }).click();
  await expect(
    page.getByRole('heading', { name: 'Bill of materials: NM-2000 · A × 10' }),
  ).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'NM-MOTOR' }),
  ).toHaveCount(0);
  await page.getByLabel('Company and organization').selectOption({ index: 2 });
  await expect(
    page.getByText('Sign in with permission', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});
