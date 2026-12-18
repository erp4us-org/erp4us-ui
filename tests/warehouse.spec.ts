import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import type { ReserveStock } from '../src/warehouse-api';
import { openWorkspaceSearch, searchPage } from './support/workspace-search';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const otherTenant = '2162664d-f630-48cb-845b-30aa730f4b60';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '8af68084-19d6-4e31-8203-f9f4708b9bee';
const actor = 'bd0bf80d-d628-4e16-9e90-d5a7c3a8028f';
const warehouse = '49e7372b-0b8d-4363-b610-99ce38348825';
const location = '49e7372b-0b8d-4363-b610-99ce38348826';
const root = '/v1/inventory/warehouses';
const detail = `${root}/${warehouse}`;
const bookmark = `/warehouses/${warehouse}?tenant=${tenant}&organization=${organization}`;
const row = {
  id: warehouse,
  code: 'A-MAIN',
  name: 'Main store',
  active: true,
  revision: 1,
  linked_existing: true,
};
const reader = [
  'inventory.warehouse.read',
  'inventory.warehouse-stock.read',
  'inventory.warehouse-stock.journal.read',
  'inventory.warehouse-stock.directory.read',
];

async function connect(page: Page, permissions = reader) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: actor,
        grants: [
          ...[organization, other].map((id) => ({
            tenant_id: tenant,
            organization_id: id,
            permissions,
            tenant_name: 'Synthetic Works',
            organization_name: id === organization ? 'Operations' : 'Other',
          })),
          {
            tenant_id: otherTenant,
            organization_id: other,
            permissions,
            tenant_name: 'Second company',
            organization_name: 'Other',
          },
        ],
      },
    }),
  );
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill('synthetic-warehouse-reader');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'Synthetic Works / Operations' });
}

test('fixture: stock versions follow the exact warehouse and revision and retry only their own read', async ({
  page,
}) => {
  const sku = 'PACK-1';
  const quantities = { physical: null, reserved: null, available: '5' };
  const item = {
    warehouse_id: warehouse,
    location_id: null,
    sku,
    revision: 'B',
    unit: 'EA',
  };
  await page.route('**/v1/inventory/stock?*', (route) =>
    route.fulfill({
      json: { rows: [{ ...item, ...quantities }], next_after: null },
    }),
  );
  let stockReads = 0;
  await page.route(`**${detail}/stock?*`, (route) => {
    stockReads++;
    return route.fulfill({
      json: {
        ...item,
        total: quantities,
        buckets: [{ ...quantities, location_id: null }],
      },
    });
  });
  const qty = (value: string) => ({ unit: 'EA', value });
  const layers = [location, actor].map((version_id, index) => ({
    article_version: {
      article_id: organization,
      version_id,
      label: `v1.${index}`,
    },
    in_stock: null,
    available: qty(index ? '3' : '2'),
  }));
  const pool = {
    warehouse_id: warehouse,
    in_stock: null,
    available: qty('5'),
    versions: layers,
  };
  let reads = 0;
  await page.route('**/v1/inventory/article-stock?*', (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    expect(Object.fromEntries(new URL(request.url()).searchParams)).toEqual({
      sku,
      product_revision: 'B',
    });
    reads++;
    if (reads === 6) return route.fulfill({ status: 403 });
    const current =
      reads === 1
        ? { ...pool, available: qty('6') }
        : reads === 2
          ? { ...pool, versions: [layers[0], layers[0]], available: qty('4') }
          : reads === 3
            ? {
                ...pool,
                versions: [{ ...layers[0], in_stock: qty('2') }, layers[1]],
              }
            : reads === 5
              ? { ...pool, versions: undefined }
              : pool;
    return route.fulfill({
      json: {
        sku,
        product_revision: 'B',
        warehouses: [
          {
            ...pool,
            warehouse_id: other,
            versions: undefined,
            available: qty('100'),
          },
          current,
        ],
      },
    });
  });
  await page.goto(`${bookmark}#warehouse-stock`);
  await connect(page, [
    'inventory.warehouse-stock.read',
    'inventory.warehouse-stock.directory.read',
    'inventory.reservation.read',
  ]);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  const stock = page.getByRole('region', { name: 'Recorded stock' });
  await stock.getByRole('button', { name: 'Show', exact: true }).click();
  const toggle = stock.getByRole('button', {
    name: 'Stock by article version',
    exact: true,
  });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(reads).toBe(0);
  await toggle.press('Enter');
  const retry = stock.getByRole('button', { name: 'Reload stock by version' });
  for (const count of [1, 2, 3]) {
    await expect.poll(() => reads).toBe(count);
    await expect(
      stock.getByText('The stock by version could not be verified. Try again.'),
    ).toBeVisible();
    await retry.press('Enter');
  }
  const table = stock.getByRole('table', {
    name: /Stock outside bins by version/,
  });
  await expect(
    table.getByRole('row', { name: /v1\.1 Not evidenced 3/ }),
  ).toBeVisible();
  await expect(
    table.getByRole('row', { name: /v1\.0 Not evidenced 2/ }),
  ).toBeVisible();
  await expect(table).not.toContainText('100');
  await toggle.click();
  await expect(table).toBeHidden();
  await toggle.click();
  await expect(stock.getByText(/without a version breakdown/)).toBeVisible();
  await toggle.click();
  await toggle.click();
  await expect(stock.getByText(/Ask for access to reservations/)).toBeVisible();
  await expect(table).toBeHidden();
  expect(stockReads).toBe(1);
});

test('fixture: page the warehouse catalog and read a scoped journal and unknown stock on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let stockReadCount = 0;
  const journalAfter: (string | null)[] = [];
  const cursor = 'abcdef012345';
  await page.route('**/v1/inventory/stock?*', (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('warehouse_id')).toBe(warehouse);
    const prefix = url.searchParams.get('sku_prefix') ?? '';
    return route.fulfill({
      json: {
        rows: 'BOOK-1'.startsWith(prefix)
          ? [
              {
                warehouse_id: warehouse,
                location_id: null,
                sku: 'BOOK-1',
                revision: null,
                unit: 'EA',
                physical: null,
                reserved: null,
                available: '5',
              },
            ]
          : [],
        next_after: null,
      },
    });
  });
  await page.route(`**${root}**`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    const url = new URL(request.url());
    switch (url.pathname) {
      case root:
        return route.fulfill({
          json: url.searchParams.has('prefix')
            ? {
                rows: row.code.startsWith(url.searchParams.get('prefix') ?? '')
                  ? [row]
                  : [],
                next_after: null,
              }
            : url.searchParams.has('after')
              ? {
                  rows: [{ ...row, code: 'Z-DEPOT', name: 'Depot' }],
                  next_after: null,
                }
              : { rows: [row], next_after: row.code },
        });
      case detail:
        return route.fulfill({ json: row });
      case `${detail}/bin-usage`:
        return route.fulfill({
          json: {
            warehouse_revision: 1,
            rows: [
              {
                warehouse: row.code,
                location_id: location,
                code: 'GENERAL',
                capacity: { value: '40', unit: 'EA' },
                used: '12',
              },
            ],
          },
        });
      case `${detail}/locations`:
        return route.fulfill({
          json: {
            warehouse_revision: 1,
            next_after: null,
            rows: [
              {
                id: location,
                code: 'GENERAL',
                name: 'General',
                capacity: { value: '40', unit: 'EA' },
                active: true,
                parent_id: null,
              },
            ],
          },
        });
      case `${detail}/stock`: {
        stockReadCount++;
        const sku = url.searchParams.get('sku');
        const reported =
          sku === 'BOOK-1'
            ? { physical: null, reserved: null, available: '5' }
            : null;
        return route.fulfill({
          json: {
            sku,
            warehouse_id: warehouse,
            revision: null,
            location_id: null,
            unit: 'EA',
            total: reported,
            buckets: reported ? [{ ...reported, location_id: null }] : [],
          },
        });
      }
      case `${detail}/stock-movements`:
        journalAfter.push(url.searchParams.get('after'));
        return route.fulfill({
          json: url.searchParams.has('after')
            ? { rows: [], next_after: null }
            : {
                rows: [
                  {
                    kind: 'purchase-receipt',
                    item: { sku: 'BOOK-1', revision: null },
                    unit: 'EA',
                    quantity: '5',
                    warehouse_delta: '5',
                    actor: 'synthetic-receiver',
                    recorded_at: '2026-01-02T10:00:00Z',
                    source: null,
                    destination: { location_id: null },
                    references: { receipt_id: location },
                  },
                ],
                next_after: cursor,
              },
        });
      default:
        return route.fulfill({ status: 404 });
    }
  });
  await page.goto('/warehouses');
  await connect(page);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  const main = page.getByRole('main');
  const catalog = main.getByRole('region', { name: 'Warehouse catalog' });
  const prompt = await openWorkspaceSearch(page);
  await prompt.fill('Find warehouses A-MA');
  const filtered = page.waitForRequest(
    (request) =>
      new URL(request.url()).searchParams.get('prefix') === 'A-MA' &&
      new URL(request.url()).pathname === root,
  );
  await prompt.press('Enter');
  await filtered;
  await expect(
    catalog.getByRole('link', { name: 'Main store · A-MAIN' }),
  ).toBeVisible();
  await Promise.all([
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === root && !url.searchParams.has('prefix');
    }),
    catalog.getByRole('link', { name: 'Clear filters' }).click(),
  ]);
  await expect(page).not.toHaveURL(/[?&]prefix=/);
  await expect(
    catalog.getByRole('link', { name: 'Main store · A-MAIN' }),
  ).toBeVisible();
  // Plain words in the central search filter the loaded catalog page.
  const pageFilter = await openWorkspaceSearch(page);
  await pageFilter.fill('absent');
  await pageFilter.press('Enter');
  await expect(
    catalog.getByText('No matching warehouse on this page.'),
  ).toBeVisible();
  await main.getByRole('button', { name: 'Remove filter: “absent”' }).click();
  await catalog.getByRole('button', { name: 'Next page' }).click();
  await expect(
    catalog.getByRole('link', { name: 'Depot · Z-DEPOT' }),
  ).toBeVisible();
  await catalog.getByRole('button', { name: 'Previous page' }).click();
  await catalog
    .getByRole('link', { name: 'Main store · A-MAIN' })
    .press('Enter');
  await expect(page).toHaveURL(bookmark);

  const tabs = main.getByRole('navigation', { name: 'Warehouses' });
  const layoutTab = tabs.getByRole('link', { name: 'Layout and locations' });
  const stockTab = tabs.getByRole('link', { name: 'Recorded stock' });
  await expect(layoutTab).toHaveAttribute(
    'href',
    `${bookmark}#warehouse-layout`,
  );
  await layoutTab.press('Enter');
  await expect(page).toHaveURL(`${bookmark}#warehouse-layout`);
  await expect(main.getByText('Used: 12 / 40 EA')).toBeVisible();
  await expect(layoutTab).toHaveAttribute('aria-current', 'location');
  await stockTab.click();
  await expect(page).toHaveURL(`${bookmark}#warehouse-stock`);
  await page.goBack();
  await expect(layoutTab).toHaveAttribute('aria-current', 'location');
  await page.goForward();
  await expect(stockTab).toHaveAttribute('aria-current', 'location');
  await page.reload();
  await expect(
    main.getByRole('link', { name: 'Workspace access' }),
  ).toHaveAttribute('href', /returnTo=.*%23warehouse-stock$/);
  await connect(page);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(`${bookmark}#warehouse-stock`);
  await expect(stockTab).toHaveAttribute('aria-current', 'location');

  const stock = main.getByRole('region', { name: 'Recorded stock' });
  const journal = main.getByRole('region', { name: 'Movement journal' });
  // The warehouse lists its stock; a row opens its balances.
  await stock.getByRole('button', { name: 'Show' }).click();
  await expect(
    stock.getByRole('row', {
      name: 'Not on a location Physical Not evidenced Held Not evidenced Free 5',
      exact: true,
    }),
  ).toBeVisible();
  await expect(journal.getByText('Outside the warehouse')).toBeVisible();
  await expect(
    stock.getByRole('button', { name: 'Stock by article version' }),
  ).toHaveCount(0);
  await expect(journal.getByText('Not on a location')).toBeVisible();
  const receiptId = journal.getByText(location, { exact: true });
  await expect(receiptId).toBeHidden();
  await journal
    .getByText('Who and which records', { exact: true })
    .press('Enter');
  await expect(receiptId).toBeVisible();
  await journal.getByRole('button', { name: 'Next page' }).click();
  await expect(
    journal.getByText('No posted movements on this page.'),
  ).toBeVisible();
  expect(journalAfter).toEqual([null, null, cursor]);
  // The central search narrows the stock list; the page has no own search.
  await searchPage(page, 'absent');
  await expect(
    stock.getByText('No stock in this warehouse matches the search.'),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Edit warehouse' }),
  ).toHaveCount(0);
  await expect(
    main.getByRole('button', { name: 'Post reviewed movement' }),
  ).toHaveCount(0);

  await setWorkspaceLanguage(page, 'de');
  await expect(
    main.getByRole('heading', { name: 'Bewegungsjournal' }),
  ).toBeVisible();
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth),
  ).resolves.toBeLessThanOrEqual(360);
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
  await page
    .getByLabel('Mandant und Organisation')
    .selectOption({ label: 'Synthetic Works / Other' });
  await expect(
    main.getByText('Synthetic Works / Operations', { exact: true }),
  ).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Main store' })).toHaveCount(
    0,
  );
  expect(stockReadCount).toBe(1);
});

test('fixture: stale, uncertain and unsupported bin reservations keep distinct recovery paths', async ({
  page,
}) => {
  const reservationPath = `${detail}/stock-reservations`;
  const posts: ReserveStock[] = [];
  let revision = 1;
  let recorded = false;
  let readCount = 0;
  let abortCommitmentRead = false;
  let revealCommitment = false;
  const article = {
    id: '955c6eed-539b-421a-a6d3-50d408b25703',
    name: 'Aluminium profile',
    sku: 'NM-PROFILE',
    revision: 8,
  };
  await page.route('**/v1/inventory/stock?*', (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            warehouse_id: warehouse,
            location_id: location,
            sku: article.sku,
            revision: null,
            unit: 'EA',
            physical: '0',
            reserved: '0',
            available: '0',
          },
        ],
        next_after: null,
      },
    }),
  );
  await page.route(`**${detail}**`, (route) => {
    const request = route.request();
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    const url = new URL(request.url());
    switch (url.pathname) {
      case detail:
        return route.fulfill({ json: { ...row, revision } });
      case `${detail}/locations`:
        return route.fulfill({
          json: {
            warehouse_revision: revision,
            next_after: null,
            rows: [
              {
                id: location,
                code: 'GENERAL',
                name: 'General',
                active: true,
                parent_id: null,
              },
            ],
          },
        });
      case `${detail}/stock`:
        expect(url.searchParams.get('sku')).toBe(article.sku);
        expect(url.searchParams.has('revision')).toBe(false);
        return route.fulfill({
          json: {
            sku: article.sku,
            warehouse_id: warehouse,
            revision: null,
            location_id: location,
            unit: 'EA',
            total: null,
            buckets: [],
          },
        });
      case `${detail}/stock-movements`:
        return route.fulfill({ json: { rows: [], next_after: null } });
      case reservationPath: {
        expect(request.method()).toBe('POST');
        const command = request.postDataJSON() as ReserveStock;
        posts.push(command);
        expect(command.revision).toBeNull();
        if (posts.length === 1) {
          expect(command.expected_revision).toBe(1);
          revision++;
          return route.fulfill({ status: 409 });
        }
        if (posts.length === 2) {
          expect(command.expected_revision).toBe(2);
          expect(command.reservation_id).not.toBe(posts[0].reservation_id);
          return route.fulfill({ status: 503 });
        }
        if (posts.length === 3) {
          expect(command).toEqual(posts[1]);
          recorded = true;
          return route.fulfill({ status: 200, json: allocation(command) });
        }
        return route.fulfill({ status: 405 });
      }
      default:
        if (url.pathname === `${reservationPath}/${posts[1]?.reservation_id}`) {
          expect(request.method()).toBe('GET');
          readCount++;
          if (abortCommitmentRead) return route.abort('failed');
          if (recorded && revealCommitment)
            return route.fulfill({
              json: { allocation: allocation(posts[1]), settlement: null },
            });
        }
        return route.fulfill({ status: 404 });
    }
  });
  function allocation(command: ReserveStock) {
    return {
      reservation_id: command.reservation_id,
      location_id: location,
      sku: article.sku,
      revision: null,
      unit: 'EA',
      requested: command.quantity,
      allocated: '0',
      shortage: command.quantity,
      business_reference: command.business_reference,
      actor,
      recorded_at: '2026-01-02T10:00:00Z',
    };
  }
  await page.goto(bookmark);
  const permissions = [
    ...reader,
    'inventory.warehouse-stock.reserve',
    'inventory.warehouse-stock.reservation.read',
    'inventory.warehouse-stock.settle',
  ];
  await connect(page, permissions);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  const located = page.getByRole('region', { name: 'Reserve stock in a bin' });
  const button = (name: string) =>
    located.getByRole('button', { name, exact: true });
  // The article comes from the warehouse stock list, not a page search.
  const reserve = page
    .getByRole('region', { name: 'Recorded stock' })
    .getByRole('button', { name: 'Reserve', exact: true });
  await reserve.click();
  await expect(located.getByText(/No balance is recorded/)).toBeVisible();
  await located.getByLabel('Requested quantity (whole EA)').fill('7');
  await located.getByLabel('Business reference').fill('SYNTHETIC-ORDER');
  await button('Review reservation').click();
  await expect(
    located.getByRole('heading', { name: 'Review reservation' }),
  ).toBeFocused();
  expect(posts).toHaveLength(0);
  await button('Submit reviewed reservation').click();
  await expect(
    located.getByText(/Someone changed this warehouse in the meantime/),
  ).toBeVisible();
  await expect(button('Review reservation')).toHaveCount(0);
  const recordDetails = page.getByText('Warehouse record details', {
    exact: true,
  });
  await recordDetails.click();
  await expect(
    recordDetails.locator('..').getByText('2', { exact: true }),
  ).toBeVisible();
  await recordDetails.click();
  await reserve.click();
  await button('Review reservation').click();
  await button('Submit reviewed reservation').click();
  await expect(
    located.getByText(
      'Inventory could not verify a fresh, consistent snapshot. Check again later.',
    ),
  ).toBeVisible();
  await button('Read saved commitment').click();
  await expect(
    located.getByText(/Inventory did not return this reservation/),
  ).toBeVisible();
  await expect(
    located.getByText(/does not establish that the decision failed/),
  ).toBeVisible();
  const unknownHold = located.getByText(/Current hold status is unknown/);
  const expectUnverifiedHold = async () => {
    await expect(unknownHold).toBeVisible();
    await expect(button('Review release')).toHaveCount(0);
    await expect(button('Review consumption')).toHaveCount(0);
  };
  await expectUnverifiedHold();
  await expect(button('Replay exact decision')).toBeEnabled();
  abortCommitmentRead = true;
  await button('Read saved commitment').click();
  await expect(located.getByText(/could not be read right now/)).toBeVisible();
  await expectUnverifiedHold();
  await expect(button('Replay exact decision')).toBeEnabled();
  expect(posts).toHaveLength(2);
  expect(readCount).toBe(2);
  abortCommitmentRead = false;
  await button('Replay exact decision').press('Enter');
  const savedAllocation = located.getByRole('region', {
    name: 'Recorded allocation',
  });
  await expect(
    located.getByText(/Inventory did not return this reservation/),
  ).toBeVisible();
  expect(posts).toHaveLength(3);
  expect(readCount).toBe(3);
  await expect(savedAllocation.getByText('SYNTHETIC-ORDER')).toBeVisible();
  await expect(
    savedAllocation.getByText('0 EA', { exact: true }),
  ).toBeVisible();
  await expectUnverifiedHold();
  revealCommitment = true;
  await button('Read saved commitment').click();
  await expect(located.getByText('Held at readback: 0 EA')).toBeVisible();
  await expect(unknownHold).toHaveCount(0);
  await expect(button('Review release')).toBeVisible();
  await expect(button('Review consumption')).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect(
    (
      await new AxeBuilder({ page })
        .include('#located-stock-heading, erp-warehouse-reservation')
        .analyze()
    ).violations,
  ).toEqual([]);

  const link = located.getByRole('link', { name: 'Open scoped commitment' });
  const href = await link.getAttribute('href');
  await link.click();
  const commitment = page.getByRole('region', {
    name: 'Located stock commitment',
  });
  await expect(commitment.getByText('SYNTHETIC-ORDER')).toBeVisible();
  const readsBeforeSwitch = readCount;
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'Second company / Other' });
  await expect(commitment).toHaveCount(0);
  expect(readCount).toBe(readsBeforeSwitch);
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'Synthetic Works / Operations' });
  await expect(commitment.getByText('SYNTHETIC-ORDER')).toBeVisible();
  await page.reload();
  await connect(page, permissions);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(href);
  await expect(commitment.getByText('SYNTHETIC-ORDER')).toBeVisible();

  await page.getByRole('link', { name: 'Back to warehouse' }).click();
  await reserve.click();
  await located.getByLabel('Requested quantity (whole EA)').fill('1');
  await located.getByLabel('Business reference').fill('OTHER-ORDER');
  await button('Review reservation').click();
  await button('Submit reviewed reservation').click();
  await expect(located.getByText(/An older owner may support/)).toBeVisible();
  await expect(
    located.getByRole('link', { name: 'Recorded stock' }),
  ).toHaveAttribute('href', `${bookmark}#warehouse-stock`);
});

test('fixture: older Inventory catalog is explicitly unavailable', async ({
  page,
}) => {
  await page.route(`**${root}?**`, (route) => route.fulfill({ status: 404 }));
  await page.goto('/warehouses');
  await connect(page, [
    ...reader,
    'inventory.warehouse.write',
    'inventory.stock-threshold.read',
  ]);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  const main = page.getByRole('main');
  await expect(main.getByText('No warehouses to show.')).toBeVisible();
  await expect(
    main.getByRole('link', { name: 'Check stock below a threshold' }),
  ).toHaveAttribute('href', '/stock-threshold');
  await expect(
    main.getByRole('button', { name: 'Create or adopt warehouse' }),
  ).toHaveCount(0);
  await expect(
    main.getByText('No warehouse layouts in this selection.'),
  ).toHaveCount(0);
});
