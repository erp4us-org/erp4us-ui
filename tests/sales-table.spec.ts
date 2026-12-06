import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { setWorkspaceLanguage } from './support/workspace-preferences';
import { openFixtureWorkspace } from './walkthrough/fixture';

const product = {
  sku: 'NM-1000',
  revision: 'A',
  name: 'NovaMotion modular handling system with extended production workspace',
  price_eur: '2490.00',
};
const orders = [
  {
    name: 'Atlas Handling Technologies GmbH',
    status: 'draft',
    total: '2490.00',
  },
  {
    name: 'VectorDrive Components GmbH',
    status: 'confirmed',
    total: '4980.00',
  },
  {
    name: 'Northstar Precision Motion Systems GmbH',
    status: 'draft',
    total: '24900.00',
  },
].map(({ name, status, total }, index) => ({
  id: `00000000-0000-4000-8000-00000000010${index}`,
  customer: {
    id: `00000000-0000-4000-8000-00000000020${index}`,
    name,
    code: `CUS-${index}`,
    profile: { currency: 'EUR' },
  },
  status,
  revision: 1,
  currency: 'EUR',
  total,
  line: {
    id: `00000000-0000-4000-8000-00000000030${index}`,
    sku: product.sku,
    product_revision: product.revision,
    pieces: ['1', '2', '10'][index],
    unit_price: product.price_eur,
    unit: 'EA',
  },
}));

async function openSales(
  page: Page,
  baseURL: string | undefined,
  additionalPermissions: string[] = [],
) {
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read', ...additionalPermissions],
    (route, url) => {
      if (route.request().method() !== 'GET') return undefined;
      switch (url.pathname) {
        case '/v1/sales/orders':
          return route.fulfill({ json: { items: orders, next_after: null } });
        case '/v1/partners':
          return route.fulfill({
            json: {
              items: orders.map((order) => order.customer),
              next_after: null,
            },
          });
        case '/v1/manufacturing/products':
          return route.fulfill({ json: [product] });
        default:
          return undefined;
      }
    },
  );
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  return unexpected;
}

for (const scenario of [
  {
    width: 390,
    theme: 'light',
    locale: 'en',
    table: 'Saved orders',
    hint: 'Scroll sideways for more columns',
    headers: [
      'Customer',
      'Product and revision',
      'Pieces',
      'Order total',
      'Status',
      'Actions',
    ],
    draft: 'Draft',
    confirmed: 'Confirmed',
    save: 'Save draft',
    review: 'Review confirmation',
    reservation: 'Check reservation',
    confirm: 'Confirm order',
  },
  {
    width: 720,
    theme: 'dark',
    locale: 'de',
    table: 'Gespeicherte Aufträge',
    hint: 'Seitlich scrollen für weitere Spalten',
    headers: [
      'Kunde',
      'Produkt und Revision',
      'Stück',
      'Auftragssumme',
      'Status',
      'Aktionen',
    ],
    draft: 'Entwurf',
    confirmed: 'Bestätigt',
    save: 'Entwurf speichern',
    review: 'Bestätigung prüfen',
    reservation: 'Reservierung prüfen',
    confirm: 'Auftrag bestätigen',
  },
] as const) {
  test.describe(`${scenario.width}px Sales workspace`, () => {
    test.use({
      colorScheme: scenario.theme,
      reducedMotion: 'reduce',
    });

    test('preserves readable table rows and the keyboard path to the exact draft review', async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: scenario.width, height: 844 });
      const unexpected = await openSales(page, baseURL, [
        'sales.order.confirm',
        'inventory.reservation.read',
        'sales.order.draft.create',
        'master-data.partner.read',
        'manufacturing.plan.read',
      ]);
      await setWorkspaceLanguage(page, scenario.locale);
      const region = page.getByRole('region', { name: scenario.table });
      const table = region.getByRole('table', { name: scenario.table });
      await expect(table.getByRole('columnheader')).toHaveText([
        ...scenario.headers,
      ]);
      await expect(page.locator('html')).toHaveCSS(
        'color-scheme',
        scenario.theme,
      );
      await expect(
        page.getByText(scenario.hint, { exact: false }),
      ).toBeVisible();
      await expect(region).toHaveAccessibleDescription(
        new RegExp(scenario.hint),
      );
      await expect(page.locator('html')).toHaveJSProperty(
        'scrollWidth',
        scenario.width,
      );

      const draftRow = table.getByRole('row').filter({ hasText: orders[2].id });
      const customer = draftRow.getByRole('rowheader', {
        name: /Northstar Precision Motion Systems GmbH/,
      });
      const amount = draftRow.getByRole('cell', {
        name: 'EUR 24900.00',
        exact: true,
      });
      const status = draftRow.getByRole('cell', {
        name: scenario.draft,
        exact: true,
      });
      const confirmedRow = table
        .getByRole('row')
        .filter({ hasText: orders[1].id });
      const confirmed = confirmedRow.getByRole('cell', {
        name: scenario.confirmed,
        exact: true,
      });
      await expect(confirmed).toHaveCSS('white-space', 'nowrap');
      await customer.scrollIntoViewIfNeeded();
      await expect(customer).toBeInViewport({ ratio: 1 });
      expect(
        await customer.evaluate((cell) => cell.clientWidth),
      ).toBeGreaterThanOrEqual(180);
      expect(await customer.evaluate((cell) => cell.clientHeight)).toBeLessThan(
        140,
      );
      await expect(amount).toHaveCSS('white-space', 'nowrap');
      expect(
        await status.evaluate((cell) => cell.clientWidth),
      ).toBeGreaterThanOrEqual(90);

      const save = page.getByRole('button', { name: scenario.save });
      await expect(save).toBeEnabled();
      await save.focus();
      await page.keyboard.press('Tab');
      await expect(region).toBeFocused();
      await expect(region).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('ArrowRight');
      await expect
        .poll(() => region.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(0);
      await expect(page.locator('html')).toHaveJSProperty('scrollLeft', 0);

      await page.keyboard.press('Tab');
      await expect(
        table.getByRole('button', { name: scenario.review }).first(),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        confirmedRow.getByRole('link', { name: scenario.reservation }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      const reviewAction = draftRow.getByRole('button', {
        name: scenario.review,
      });
      await expect(reviewAction).toBeFocused();
      await expect(reviewAction).toBeInViewport({ ratio: 1 });
      await expect(status).toBeInViewport({ ratio: 1 });
      await expect(reviewAction).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      const review = page.getByRole('region', { name: scenario.review });
      await expect(review).toContainText(
        'Northstar Precision Motion Systems GmbH · 10 EA × NM-1000 · EUR 24900.00',
      );
      await expect(
        review.getByRole('button', { name: scenario.confirm }),
      ).toBeEnabled();
      await expect(status).toHaveText(scenario.draft);
      expect(unexpected).toEqual([]);

      const scan = await new AxeBuilder({ page })
        .include('erp-table-scroll')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(scan.violations).toEqual([]);
    });
  });
}

test('only adds a scroll stop when the read-only Sales table needs it', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const unexpected = await openSales(page, baseURL);
  const table = page.getByRole('table', { name: 'Saved orders' });
  const region = page.getByRole('region', { name: 'Saved orders' });
  await expect(table.getByRole('columnheader')).toHaveCount(5);
  await expect(table.getByRole('button')).toHaveCount(0);
  await expect(table.getByRole('link')).toHaveCount(0);
  await expect(region).toHaveCount(0);
  await expect(
    table.getByRole('cell', { name: 'EUR 24900.00' }),
  ).toBeInViewport({ ratio: 1 });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(region).toHaveAttribute('tabindex', '0');
  await expect(region.getByRole('table')).toHaveCount(1);
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(region).toHaveCount(0);
  await expect(page.getByText('Scroll sideways', { exact: false })).toHaveCount(
    0,
  );
  expect(unexpected).toEqual([]);
});
