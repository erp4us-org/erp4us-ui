import { expect } from '@playwright/test';
import { capture, test } from './support/ui-audit';
import { personalSettings } from './support/workspace-preferences';
import { openFixtureWorkspace } from './walkthrough/fixture';

test('UI inventory: local access, classic navigation and preferences', async ({
  page,
}) => {
  await page.goto('/local-access');
  await expect(page.getByLabel('Demo token')).toHaveValue('');
  await capture(page, 'local-demo-access');

  await page.goto('/products');
  // One sidebar: the active module lists its sub-areas below it; phones
  // open the same tree from the Menu button.
  const sidebar = page.getByRole('navigation', { name: 'Modules' });
  const menu = sidebar.getByRole('button', { name: 'Menu', exact: true });
  const articles = sidebar.getByRole('link', { name: 'Articles' });
  if (test.info().project.name.startsWith('mobile')) {
    await expect(articles).toBeHidden();
    await menu.press('Enter');
  }
  await articles.focus();
  await expect(articles).toBeVisible();
  await capture(page, 'master-data-navigation');

  if (test.info().project.name === 'mobile-dark') {
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    const preferences = personalSettings(page);
    await preferences.click();
    await page.getByLabel('Language', { exact: true }).selectOption('de');
    await page.getByLabel('Farbschema').selectOption('dark');
    await page.getByLabel('Anzeigedichte').selectOption('compact');
    await preferences.click();
    await expect(
      page.getByRole('heading', { name: 'Artikel', exact: true }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute(
      'data-density',
      'compact',
    );
    await capture(page, 'preferences-german-compact');
  }
});

test('UI inventory: Sales list and confirmation review with synthetic orders', async ({
  page,
  baseURL,
}) => {
  const items = Array.from({ length: 6 }, (_, index) => ({
    id: `00000000-0000-4000-8000-00000000010${index}`,
    customer: {
      id: '00000000-0000-4000-8000-000000000200',
      name: 'Atlas Handling Technologies GmbH',
      code: 'CUS-ATLAS',
    },
    status: index % 2 === 0 ? 'draft' : 'confirmed',
    revision: index % 2,
    currency: 'EUR',
    total: '24900.00',
    line: {
      id: `00000000-0000-4000-8000-00000000030${index}`,
      sku: 'NM-1000',
      product_revision: 'A',
      pieces: '10',
      unit_price: '2490.00',
      unit: 'EA',
    },
  }));
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read', 'sales.order.confirm', 'inventory.reservation.read'],
    (route, url) => {
      if (
        url.pathname === '/v1/sales/orders' &&
        route.request().method() === 'GET'
      )
        return route.fulfill({ json: { items, next_after: null } });
      return undefined;
    },
  );
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(items.length + 1);
  await capture(page, 'sales-dense-table');

  await table
    .getByRole('button', { name: 'Review confirmation' })
    .first()
    .press('Enter');
  await expect(
    page.getByRole('button', { name: 'Confirm order' }),
  ).toBeVisible();
  await capture(page, 'sales-confirmation-review');
  expect(unexpected).toEqual([]);
});
