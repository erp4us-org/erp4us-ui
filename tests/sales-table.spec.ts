import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { partialOrder } from '../scripts/mock/partial-fulfillment.mjs';
import { captureDesignReference } from './support/design-reference';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';
import { openWorkspaceSearch } from './support/workspace-search';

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
      'Order number · Customer',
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
    amount: 'EUR 24,900.00',
  },
  {
    width: 720,
    theme: 'dark',
    locale: 'de',
    table: 'Gespeicherte Aufträge',
    hint: 'Seitlich scrollen für weitere Spalten',
    headers: [
      'Auftragsnummer · Kunde',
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
    amount: 'EUR 24.900,00',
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
    }, testInfo) => {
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
      await expect(
        table.getByRole('columnheader', {
          name: scenario.headers[2],
          exact: true,
        }),
      ).toHaveCSS('white-space', 'nowrap');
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
        name: scenario.amount,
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

      // The draft form opens on request from the page heading.
      await page
        .getByRole('button', { name: /^(New draft|Neuer Entwurf)$/ })
        .click();
      const save = page.getByRole('button', { name: scenario.save });
      await expect(save).toBeEnabled();
      // The table scroll region follows the draft form in keyboard order.
      await page
        .getByLabel(/Customer name or code|Kundenname oder Kundencode/)
        .first()
        .focus();
      for (
        let step = 0;
        step < 12 &&
        !(await region.evaluate((el) => el === document.activeElement));
        step++
      )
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
        table.getByRole('link', { name: orders[0].id }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        table.getByRole('button', { name: scenario.review }).first(),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        confirmedRow.getByRole('link', { name: orders[1].id }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        confirmedRow.getByRole('link', { name: scenario.reservation }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        draftRow.getByRole('link', { name: orders[2].id }),
      ).toBeFocused();
      await page.keyboard.press('Tab');
      const reviewAction = draftRow.getByRole('button', {
        name: scenario.review,
      });
      await expect(reviewAction).toBeFocused();
      await expect(reviewAction).toBeInViewport({ ratio: 1 });
      await expect(status).toBeInViewport({ ratio: 1 });
      await expect(reviewAction).toHaveCSS('outline-style', 'solid');
      await captureDesignReference(page, testInfo, `sales-${scenario.width}`);
      await page.keyboard.press('Enter');
      const review = page.getByRole('region', { name: scenario.review });
      await expect(review).toContainText(
        `Northstar Precision Motion Systems GmbH · 10 EA × NM-1000 · ${scenario.amount}`,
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
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const unexpected = await openSales(page, baseURL);
  const table = page.getByRole('table', { name: 'Saved orders' });
  const region = page.getByRole('region', { name: 'Saved orders' });
  await expect(table.getByRole('columnheader')).toHaveCount(5);
  await expect(table.getByRole('button')).toHaveCount(0);
  await expect(table.getByRole('link')).toHaveCount(orders.length);
  await expect(region).toHaveCount(0);
  const amount = table.getByRole('cell', { name: 'EUR 24,900.00' });
  await amount.scrollIntoViewIfNeeded();
  await expect(amount).toBeInViewport({ ratio: 1 });
  await captureDesignReference(page, testInfo, 'sales-desktop');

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

test('fixture: Sales directory keeps exact filters across pages and separates denied, empty and older owners', async ({
  page,
  baseURL,
}) => {
  const first = { order_number: null, order: orders[0] };
  const second = { order_number: 'SO-00000001', order: orders[1] };
  let failure: number | undefined;
  const queries: string[] = [];
  let legacyReads = 0;
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read', 'master-data.partner.read'],
    (route, url) => {
      if (
        url.pathname === '/v1/partners' &&
        url.searchParams.get('query') === 'Vector'
      ) {
        expect(url.searchParams.get('role')).toBe('customer');
        return route.fulfill({
          json: {
            items: [{ ...orders[1].customer, ...scope, roles: ['customer'] }],
            next_after: null,
          },
        });
      }
      if (url.pathname === '/v1/sales/orders') {
        legacyReads++;
        return route.fulfill({ json: { items: orders, next_after: null } });
      }
      if (url.pathname !== '/v1/sales/order-directory') return undefined;
      queries.push(url.search);
      if (failure) return route.fulfill({ status: failure });
      if (url.searchParams.get('order_number') === second.order_number)
        return route.fulfill({ json: { items: [second], next_after: null } });
      if (url.searchParams.has('order_number'))
        return route.fulfill({ json: { items: [], next_after: null } });
      if (url.searchParams.has('customer_id')) {
        expect(url.searchParams.get('customer_id')).toBe(orders[1].customer.id);
        return route.fulfill({ json: { items: [second], next_after: null } });
      }
      if (url.searchParams.has('after'))
        return route.fulfill({ json: { items: [second], next_after: null } });
      return route.fulfill({
        json: { items: [first], next_after: orders[0].id },
      });
    },
  );
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Find sales orders SO-00000001');
  await goal.press('Enter');
  await expect(
    page.getByRole('link', { name: second.order_number }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: `Remove filter: Order number: ${second.order_number}`,
    }),
  ).toBeVisible();

  await searchOrdersBy(page, 'sku', 'NM-1000');
  await expect(
    page.getByText('Draft · number assigned on confirmation'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(
    page.getByRole('link', { name: second.order_number }),
  ).toBeVisible();
  expect(queries.slice(-2)).toEqual([
    '?limit=25&sku=NM-1000',
    `?limit=25&sku=NM-1000&after=${orders[0].id}`,
  ]);
  // A single customer match is applied directly as the filter.
  await searchOrdersBy(page, 'customer', 'Vector');
  await expect(
    page.getByRole('button', {
      name: 'Remove filter: Customer: VectorDrive Components GmbH',
    }),
  ).toBeVisible();
  await expect
    .poll(() => queries.at(-1))
    .toBe(`?limit=25&customer_id=${orders[1].customer.id}`);
  await expect(
    page.getByRole('link', { name: second.order_number }),
  ).toBeVisible();

  const search = () => searchOrdersBy(page, 'order_number', 'SO-99999999');
  await search();
  await expect(
    page.getByText('No orders match this reference', { exact: false }),
  ).toBeVisible();
  failure = 403;
  await search();
  await expect(
    page.getByText('does not grant access to sales orders', { exact: false }),
  ).toBeVisible();
  failure = 404;
  await search();
  await expect(
    page.getByText('does not support exact search', { exact: false }),
  ).toBeVisible();
  expect(legacyReads).toBe(0);
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Browse all orders' }).click();
  await expect(
    page.getByText('supports browsing saved orders without order numbers', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: orders[1].id })).toBeVisible();
  expect(legacyReads).toBe(1);
  expect(unexpected).toEqual([]);
});

// Sales list filters live in the central search: choose the field, then
// search the open page with the typed text.
async function searchOrdersBy(
  page: Page,
  field: 'order_number' | 'customer_code' | 'sku' | 'customer',
  text: string,
) {
  const goal = await openWorkspaceSearch(page);
  await page.locator('#sales-search-field').selectOption(field);
  await goal.fill(text);
  await goal.press('Enter');
}

const ordersPath = '/sales/orders';
const salesApiPath = `/v1${ordersPath}`;
const bookmark = (id: string) =>
  `${ordersPath}/${id}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;

test('fixture: combined Sales rows keep their kind, filter and owner page through Back', async ({
  page,
  baseURL,
}) => {
  const endpoint = '/v1/sales/order-directory/combined';
  const legacy = {
    kind: 'legacy',
    order_number: 'SO-00000001',
    order: orders[1],
  };
  const partial = {
    kind: 'partial-delivery',
    order_number: partialOrder.order_number,
    order: { ...partialOrder, id: orders[1].id },
  };
  const cursor = `${legacy.order.id}:legacy`;
  const respondWith = (
    route: Route,
    items: unknown[],
    next_after: string | null = null,
  ) => route.fulfill({ json: { items, next_after } });
  let exactFailure: 'ambiguous' | 'unavailable' | undefined;
  const reads: string[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    (route, url) => {
      if (url.pathname === '/v1/sales/order-directory') {
        expect(url.searchParams.get('order_id')).toBe(legacy.order.id);
        return respondWith(route, [legacy]);
      }
      if (url.pathname === `/v1/sales/partial-orders/${partial.order.id}`)
        return route.fulfill({ json: partial.order });
      if (url.pathname !== endpoint) return;
      reads.push(url.search);
      if (url.searchParams.has('order_number')) {
        expect(url.searchParams.has('after')).toBe(false);
        if (exactFailure === 'ambiguous')
          return route.fulfill({
            status: 409,
            json: { code: 'ambiguous_order_number' },
          });
        if (exactFailure === 'unavailable')
          return route.fulfill({ status: 503 });
        expect(url.searchParams.get('order_number')).toBe(partial.order_number);
        return respondWith(route, [partial]);
      }
      if (url.searchParams.has('after')) {
        expect(url.searchParams.get('after')).toBe(cursor);
        expect(url.searchParams.get('sku')).toBe('NM-1000');
        return respondWith(route, [partial]);
      }
      return respondWith(route, [legacy], cursor);
    },
  );
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  const legacyLink = page.getByRole('link', {
    name: legacy.order_number,
    exact: true,
  });
  await expect(legacyLink).toHaveAttribute(
    'href',
    `${bookmark(legacy.order.id)}&kind=legacy`,
  );
  await searchOrdersBy(page, 'sku', 'NM-1000');
  await expect(legacyLink).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  const partialLink = page.getByRole('link', {
    name: partial.order_number,
    exact: true,
  });
  await expect(partialLink).toHaveAttribute(
    'href',
    `${bookmark(partial.order.id)}&kind=partial-delivery`,
  );
  const results = page.getByRole('table', { name: 'Saved orders' });
  await expect(results).toContainText('Partial delivery');
  await expect(results).toContainText('NM-2000 (A) · 3 EA');
  await partialLink.press('Enter');
  await expect(
    page.getByRole('heading', { name: partial.order_number }),
  ).toBeVisible();
  await page.goBack();
  await expect(partialLink).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Remove filter: SKU: NM-1000' }),
  ).toBeVisible();
  const pageQuery = new URLSearchParams({
    limit: '25',
    sku: 'NM-1000',
    after: cursor,
  });
  expect(reads.slice(-2)).toEqual([`?${pageQuery}`, `?${pageQuery}`]);

  const findPartial = () =>
    searchOrdersBy(page, 'order_number', partial.order_number);
  await findPartial();
  await expect(
    page.getByRole('button', {
      name: `Remove filter: Order number: ${partial.order_number}`,
    }),
  ).toBeVisible();
  await expect(partialLink).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390);
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);

  exactFailure = 'ambiguous';
  await findPartial();
  await expect(
    page.getByText('More than one order has this number', { exact: false }),
  ).toBeVisible();
  await expect(partialLink).toHaveCount(0);
  exactFailure = 'unavailable';
  await findPartial();
  const retry = page.getByRole('button', { name: 'Retry order list' });
  await expect(retry).toBeVisible();
  exactFailure = undefined;
  await retry.click();
  await expect(partialLink).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('fixture: a saved result opens the exact live status through history and sign-in return', async ({
  page,
  baseURL,
}) => {
  let saved: Record<string, unknown> | undefined;
  const writes: string[] = [];
  const bodies: unknown[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    [
      'sales.order.read',
      'sales.order.draft.create',
      'master-data.partner.read',
      'manufacturing.plan.read',
    ],
    (route, url) => {
      if (
        url.pathname === salesApiPath &&
        route.request().method() === 'POST'
      ) {
        const body = route.request().postDataJSON();
        writes.push(body.id);
        bodies.push(body);
        // Sales since erp4us#648 answers with exact values on the line.
        const { line, total, ...rest } = orders[0];
        saved = {
          ...rest,
          id: body.id,
          line: {
            id: line.id,
            sku: line.sku,
            product_revision: line.product_revision,
            quantity: { value: line.pieces, unit: 'EA' },
            unit_price: {
              amount: '2490',
              currency: 'EUR',
              per: { value: '1', unit: 'EA' },
            },
            net: { amount: total, currency: 'EUR' },
          },
          total: { amount: total, currency: 'EUR' },
        };
        return route.fulfill({ status: 201, json: saved });
      }
      if (route.request().method() !== 'GET') return undefined;
      if (url.pathname === salesApiPath)
        return route.fulfill({
          json: { items: saved ? [saved] : [], next_after: null },
        });
      if (url.pathname === '/v1/partners')
        return route.fulfill({
          json: { items: [orders[0].customer], next_after: null },
        });
      if (url.pathname === '/v1/manufacturing/products')
        return route.fulfill({ json: [product] });
      if (saved && url.pathname === `${salesApiPath}/${saved.id}`)
        return route.fulfill({ json: saved });
      return undefined;
    },
  );
  await page.getByRole('link', { name: 'Sales orders', exact: true }).click();
  await page.getByRole('button', { name: 'New draft' }).click();
  await expect(page.getByRole('option', { name: /CUS-0/ })).toHaveCount(1);
  await page.getByLabel('Pieces', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Save draft' }).click();
  const link = page.getByRole('link', { name: 'Open saved order' });
  await expect(link).toBeVisible();
  expect(bodies).toEqual([
    {
      id: writes[0],
      customer_id: orders[0].customer.id,
      sku: product.sku,
      product_revision: product.revision,
      quantity: { value: '1', unit: 'EA' },
    },
  ]);
  const target = bookmark(writes[0]);
  await expect(link).toHaveAttribute('href', target);
  await link.press('Enter');
  const main = page.getByRole('main');
  await expect(page).toHaveURL(target);
  const navigator = main.getByRole('navigation', {
    name: 'Sales order navigation',
  });
  await expect(
    navigator.getByRole('link', { name: 'Sales orders' }),
  ).toHaveAttribute('href', ordersPath);
  await expect(navigator.locator('[aria-current="step"]')).toHaveText(
    /Order\s*·\s*in progress/,
  );
  // Sales reports no quotation, reservation or shipment for this draft.
  await expect(navigator.getByRole('link')).toHaveCount(1);
  await expect(
    main.getByRole('heading', { name: 'Status: Draft' }),
  ).toBeVisible();
  const technical = main.getByText('Technical order ID', { exact: true });
  const id = main.getByText(writes[0], { exact: true });
  await expect(id).toBeHidden();
  await technical.press('Enter');
  await expect(id).toBeVisible();
  await expect(main).toContainText('EUR 2,490.00');
  await expect(
    main.getByRole('button', { name: /Confirm order|Save draft/ }),
  ).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 900 });
  await setWorkspaceLanguage(page, 'de');
  await expect(
    main.getByRole('heading', { name: 'Status: Entwurf' }),
  ).toBeVisible();
  await expect(main).toContainText('EUR 2.490,00');
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  await expect(
    page.getByRole('heading', {
      name: 'Hilfe zu gespeicherten Kundenaufträgen',
    }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await setWorkspaceLanguage(page, 'en');

  await page.goBack();
  await expect(page).toHaveURL(ordersPath);
  // Only the owner response changes; the same bookmark now reads confirmed.
  saved = { ...orders[0], id: writes[0], status: 'confirmed', revision: 2 };
  await page.goForward();
  await expect(page).toHaveURL(target);
  await expect(
    main.getByRole('heading', { name: 'Status: Confirmed' }),
  ).toBeVisible();
  await page.reload();
  await expect(main).toContainText('Sign in through Workspace access');
  await expect(main).not.toContainText(writes[0]);
  await openWorkspaceAccess(page, { keyboard: true });
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(target);
  await page.getByLabel('Demo token').fill('synthetic-walkthrough');
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .press('Enter');
  await expect(page).toHaveURL(target);
  await expect(
    main.getByRole('heading', { name: 'Status: Confirmed' }),
  ).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(unexpected).toEqual([]);
});

test('fixture: scoped order reads reject invalid identity, distinguish failures and cancel obsolete work', async ({
  page,
  baseURL,
}) => {
  const id = orders[0].id;
  const target = bookmark(id);
  const endpoint = '/v1/sales/order-directory';
  const detailQuery = `?limit=25&order_id=${id}`;
  const pageFor = (order: unknown) => ({
    items: [{ order_number: null, order }],
    next_after: null,
  });
  const otherOrg = orders[1].id;
  const withoutRead = orders[2].id;
  const reads: string[] = [];
  let respond = (route: Route) => route.fulfill({ json: pageFor(orders[0]) });
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    (route, url) => {
      if (
        url.pathname === `/v1/sales/partial-orders/${id}` &&
        route.request().method() === 'GET'
      )
        return route.fulfill({ status: 404 });
      if (url.pathname !== endpoint || route.request().method() !== 'GET')
        return undefined;
      reads.push(url.search);
      expect(url.search).toBe(detailQuery);
      return respond(route);
    },
    [
      {
        ...scope,
        organization_id: otherOrg,
        permissions: ['sales.order.read'],
      },
      { ...scope, organization_id: withoutRead, permissions: [] },
    ],
  );
  const main = page.getByRole('main');
  async function navigate(path: string) {
    await page.evaluate((target) => {
      history.pushState(null, '', target);
      dispatchEvent(new PopStateEvent('popstate'));
    }, path);
    await expect(
      main.getByRole('heading', { name: 'Saved customer order' }),
    ).toBeVisible();
  }
  for (const invalid of [
    target.replace(scope.tenant_id, otherOrg),
    target.replace(scope.organization_id, withoutRead),
    target.replace(id, 'not-an-order'),
    `${target}&tenant=${scope.tenant_id}`,
    `${target}&extra=1`,
    `${ordersPath}/${id}`,
  ]) {
    await navigate(invalid);
    await expect(main).toContainText(
      'where you have permission to open this record',
    );
  }
  expect(reads).toEqual([]);

  const scopePicker = page.getByLabel('Company and organization');
  await scopePicker.selectOption('1');
  await navigate(target);
  await expect(main).toContainText(
    'Select the company and organization from the link',
  );
  expect(reads).toEqual([]);
  for (const [status, message] of [
    [403, 'This organization does not grant access to sales orders.'],
    [200, 'No matching order was found'],
    [503, 'Sales could not verify this order'],
  ] as const) {
    respond = (route) =>
      status === 200
        ? route.fulfill({ json: { items: [], next_after: null } })
        : route.fulfill({ status });
    await scopePicker.selectOption('0');
    await expect(main).toContainText(message);
    await expect(main).not.toContainText(orders[0].customer.name);
    if (status !== 503) await scopePicker.selectOption('1');
  }
  const retry = main.getByRole('button', { name: 'Read order again' });
  const detailUrl = `**${endpoint}${detailQuery}`;
  for (const order of [orders[1], { ...orders[0], status: 'unknown' }]) {
    respond = (route) => route.fulfill({ json: pageFor(order) });
    const response = page.waitForResponse(detailUrl);
    await retry.press('Enter');
    expect((await response).status()).toBe(200);
    await expect(retry).toBeVisible();
    await expect(main.getByRole('heading', { name: /Status:/ })).toHaveCount(0);
  }
  respond = (route) =>
    route.fulfill({
      json: pageFor({ ...orders[0], status: 'confirmed', revision: 2 }),
    });
  await retry.press('Enter');
  await expect(main).toContainText(orders[0].customer.name);
  await expect(
    main.getByRole('heading', { name: 'Legacy order · no order number' }),
  ).toBeVisible();
  await scopePicker.selectOption('1');
  await expect(main).not.toContainText(orders[0].customer.name);

  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  respond = async (route) => {
    await delayed;
    await route.fulfill({ json: pageFor(orders[0]) });
  };
  const requested = page.waitForRequest(detailUrl);
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => new URL(request.url()).pathname === endpoint,
  });
  try {
    await scopePicker.selectOption('0');
    await requested;
    await scopePicker.selectOption('1');
    await aborted;
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
    await expect(main).not.toContainText(orders[0].customer.name);
  } finally {
    release();
  }
  expect(reads).toHaveLength(7);
  expect(unexpected).toEqual([]);
});
