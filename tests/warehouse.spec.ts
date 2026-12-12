import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '8af68084-19d6-4e31-8203-f9f4708b9bee';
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
];

async function connect(page: Page, permissions = reader) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [organization, other].map((id) => ({
          tenant_id: tenant,
          organization_id: id,
          permissions,
          tenant_name: 'Synthetic Works',
          organization_name: id === organization ? 'Operations' : 'Other',
        })),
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

test('fixture: page the warehouse catalog and read a scoped journal and unknown stock on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let stockReadCount = 0;
  const journalAfter: (string | null)[] = [];
  const cursor = 'abcdef012345';
  await page.route(`**${root}**`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    const url = new URL(request.url());
    switch (url.pathname) {
      case root:
        return route.fulfill({
          json: url.searchParams.has('after')
            ? {
                rows: [{ ...row, code: 'Z-DEPOT', name: 'Depot' }],
                next_after: null,
              }
            : { rows: [row], next_after: row.code },
        });
      case detail:
        return route.fulfill({ json: row });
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
  await catalog
    .getByRole('searchbox', { name: 'Filter this page by name or code' })
    .fill('absent');
  await expect(
    catalog.getByText('No matching warehouse on this page.'),
  ).toBeVisible();
  await catalog
    .getByRole('searchbox', { name: 'Filter this page by name or code' })
    .clear();
  await catalog.getByRole('button', { name: 'Next page' }).click();
  await expect(
    catalog.getByRole('link', { name: 'Depot · Z-DEPOT' }),
  ).toBeVisible();
  await catalog.getByRole('button', { name: 'Previous page' }).click();
  await catalog
    .getByRole('link', { name: 'Main store · A-MAIN' })
    .press('Enter');
  await expect(page).toHaveURL(bookmark);

  const stock = main.getByRole('region', { name: 'Recorded stock' });
  const journal = main.getByRole('region', { name: 'Movement journal' });
  const sku = stock.getByLabel('Exact item SKU', { exact: true });
  await sku.fill('BOOK-1');
  await stock.getByRole('button', { name: 'Read stock' }).click();
  await expect(
    stock.getByRole('row', {
      name: 'Unlocated warehouse pool Not evidenced Not evidenced 5',
    }),
  ).toBeVisible();
  await expect(journal.getByText('No warehouse endpoint')).toBeVisible();
  await expect(journal.getByText('Unlocated warehouse pool')).toBeVisible();
  await expect(journal.getByText(location, { exact: true })).toBeVisible();
  await journal.getByRole('button', { name: 'Next page' }).click();
  await expect(
    journal.getByText('No posted movements on this page.'),
  ).toBeVisible();
  expect(journalAfter).toEqual([null, cursor]);
  await sku.fill('ABSENT');
  await stock.getByRole('button', { name: 'Read stock' }).click();
  await expect(
    stock.getByText(
      'No balance evidence for this selection. The quantities are unknown.',
    ),
  ).toBeVisible();
  await expect(stock.getByRole('table')).toHaveCount(0);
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
  expect(stockReadCount).toBe(2);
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
  await expect(
    main.getByText(
      /This Inventory owner does not expose the warehouse catalog/,
    ),
  ).toBeVisible();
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
