import { expect, test, type Page } from '@playwright/test';
import { openCatalogArticle } from './support/article-navigation';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// The article page shows an assembly's bill of materials as a tree, where a
// part is used, and the article's files with kind, version and uploader.
const date = '2026-12-13T16:30:00Z';
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const articles = {
  'REF-STATION': { id: id(1), name: 'Reference station' },
  'REF-DRIVE': { id: id(2), name: 'Reference drive' },
  'REF-MOTOR': { id: id(3), name: 'Reference motor' },
  'REF-GEAR': { id: id(4), name: 'Reference gearbox' },
  'REF-BEARING': { id: id(5), name: 'Reference bearing' },
  'REF-SENSOR': { id: id(6), name: 'Reference sensor' },
} as const;
type Sku = keyof typeof articles;
const article = (sku: Sku) => ({ ...articles[sku], sku, revision: 1 });
const permissions = [
  'master-data.article.read',
  'manufacturing.plan.read',
  'documents.document.read',
  'documents.directory.read',
  'inventory.warehouse-stock.directory.read',
  'procurement.purchase-order.read',
];

function node(
  sku: Sku,
  parent: string,
  level: number,
  pieces: number,
  quantity: number,
  children: object[] = [],
) {
  const assembly = children.length > 0;
  const path = `${parent}>${sku}${assembly ? '/A' : ''}`;
  return {
    sku,
    name: articles[sku].name,
    ...(assembly ? { revision: 'A' } : {}),
    kind: assembly ? 'assembly' : 'component',
    quantity: String(quantity),
    unit: 'EA',
    path,
    level,
    pieces_per_parent: pieces,
    children,
  };
}

const root = 'REF-STATION/A';
const drivePath = `${root}>REF-DRIVE/A`;
const gearPath = `${drivePath}>REF-GEAR/A`;
const tree = [
  node('REF-DRIVE', root, 1, 2, 2, [
    node('REF-MOTOR', drivePath, 2, 1, 2),
    node('REF-GEAR', drivePath, 2, 1, 2, [
      node('REF-BEARING', gearPath, 3, 2, 4),
    ]),
  ]),
  node('REF-SENSOR', root, 1, 4, 4),
];
const reference = (sku: Sku) => ({
  sku,
  revision: 'A',
  identifier: `${sku}/A`,
  name: articles[sku].name,
});
const drawing = {
  document_id: id(90),
  title: 'Gearbox drawing',
  description: null,
  category: 'drawing',
  revision: 2,
  current: {
    version: 2,
    file_name: 'gear-v2.pdf',
    media_type: 'application/pdf',
    size_bytes: 2048,
    released_at: date,
    released_by: id(77),
    released_by_name: 'Jonas Becker',
  },
  references: [
    { kind: 'article', id: articles['REF-GEAR'].id, linked_at: date },
  ],
  created_at: date,
  updated_at: date,
};

async function openArticle(page: Page, baseURL: string | undefined, sku: Sku) {
  await openFixtureWorkspace(page, baseURL, permissions, async (route, url) => {
    const path = url.pathname;
    const query = url.searchParams;
    const json = (value: unknown) => route.fulfill({ json: value });
    const found = Object.entries(articles).find(
      ([, value]) => path === `/v1/articles/${value.id}`,
    );
    if (found) return json(article(found[0] as Sku));
    if (path === '/v1/articles:find-by-sku') {
      const wanted = query.get('sku') as Sku;
      return articles[wanted]
        ? json({ ...article(wanted), ...scope })
        : route.fulfill({ status: 404 });
    }
    if (path === '/v1/manufacturing/explosions')
      return query.get('sku') === 'REF-STATION'
        ? json({
            root: reference('REF-STATION'),
            basis: 'gross',
            tree,
            materials: [],
            assemblies: [],
            unit: 'EA',
            quantity: query.get('quantity'),
            depth: 3,
            edges: 5,
          })
        : route.fulfill({ status: 404 });
    if (path.startsWith('/v1/manufacturing/where-used/')) {
      const component = path.split('/').at(-1);
      const items =
        component === 'REF-MOTOR'
          ? (['REF-DRIVE', 'REF-GEAR'] as const).map((parent, index) => ({
              cursor: parent,
              relation: 'direct',
              parent: reference(parent),
              pieces: index + 1,
            }))
          : [];
      return json({
        component,
        mode: 'direct',
        complete: true,
        next_after: null,
        items,
      });
    }
    if (path === '/v1/documents')
      return json({
        items:
          query.get('category') === 'drawing' ||
          query.get('entity_id') === articles['REF-GEAR'].id
            ? [drawing]
            : [],
        next_cursor: null,
      });
    if (path === '/v1/documents/categories')
      return json([
        {
          code: 'data-sheet',
          name: 'Data sheet',
          description: null,
          created_at: date,
        },
        {
          code: 'drawing',
          name: 'Drawing',
          description: null,
          created_at: date,
        },
        {
          code: 'supplier-quote',
          name: 'Supplier quote',
          description: null,
          created_at: date,
        },
      ]);
    if (path === '/v1/inventory/stock')
      return json({
        rows: [
          {
            warehouse_id: id(50),
            sku: 'REF-BEARING',
            available: '1',
            physical: '1',
          },
          {
            warehouse_id: id(50),
            sku: 'REF-MOTOR',
            available: '5',
            physical: '5',
          },
          {
            warehouse_id: id(50),
            sku: 'REF-SENSOR',
            available: '0',
            physical: '0',
          },
        ],
        next_after: null,
      });
    if (path === '/v1/procurement/purchase-orders')
      return json({ items: [], next_cursor: null });
    return undefined;
  });
  await openCatalogArticle(page, article(sku));
}

test('fixture: an assembly shows its bill of materials as a tree a keyboard can walk', async ({
  page,
  baseURL,
}) => {
  await openArticle(page, baseURL, 'REF-STATION');
  await page
    .getByRole('navigation', { name: 'Article sections' })
    .getByRole('link', { name: 'Bill of materials', exact: true })
    .click();
  const bom = page.getByRole('tree', {
    name: 'Bill of materials · REF-STATION',
  });
  const row = (path: string) => bom.locator(`[data-path="${path}"]`);
  await expect(page.getByText('Revision A, released')).toBeVisible();
  // First-level assemblies start open; deeper levels wait.
  await expect(row(drivePath)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(`${drivePath}>REF-MOTOR`)).toHaveAttribute(
    'aria-level',
    '2',
  );
  await expect(row(`${gearPath}>REF-BEARING`)).toHaveCount(0);
  // Stock against the total need; the drawing mark comes from Documents.
  await expect(row(`${drivePath}>REF-MOTOR`)).toContainText('In stock');
  await expect(row(`${root}>REF-SENSOR`)).toContainText('Short');
  await expect(
    row(gearPath).getByRole('link', {
      name: 'Drawing available, open the files of REF-GEAR',
    }),
  ).toBeVisible();

  // Arrow keys move and open like a file tree.
  await row(drivePath).focus();
  await page.keyboard.press('ArrowDown');
  await expect(row(`${drivePath}>REF-MOTOR`)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(row(gearPath)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(row(gearPath)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(row(`${gearPath}>REF-BEARING`)).toBeFocused();
  await expect(row(`${gearPath}>REF-BEARING`)).toContainText('Short');
  await page.keyboard.press('ArrowLeft');
  await expect(row(gearPath)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(row(`${gearPath}>REF-BEARING`)).toHaveCount(0);

  await page.getByRole('button', { name: 'Collapse all' }).click();
  await expect(row(`${drivePath}>REF-MOTOR`)).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand all' }).click();
  await expect(row(`${gearPath}>REF-BEARING`)).toBeVisible();

  // Quantities follow the number of pieces to build.
  await page.getByLabel('Pieces to build').fill('0');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(
    page.getByText('Enter a whole number from 1 to 1,000,000.'),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(row(`${gearPath}>REF-BEARING`)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
});

test('fixture: a part shows the assemblies it is used in', async ({
  page,
  baseURL,
}) => {
  await openArticle(page, baseURL, 'REF-MOTOR');
  await page
    .getByRole('navigation', { name: 'Article sections' })
    .getByRole('link', { name: 'Bill of materials', exact: true })
    .click();
  await expect(page.getByText('Used in 2 assemblies')).toBeVisible();
  await expect(page.getByRole('link', { name: 'REF-GEAR' })).toBeVisible();
  await expect(page.getByRole('tree')).toHaveCount(0);
});

test('fixture: article files show kind, version and who uploaded them', async ({
  page,
  baseURL,
}) => {
  await openArticle(page, baseURL, 'REF-GEAR');
  await page
    .getByRole('navigation', { name: 'Article sections' })
    .getByRole('link', { name: 'Files', exact: true })
    .click();
  const file = page.getByRole('row').filter({ hasText: 'Gearbox drawing' });
  await expect(file).toContainText('Drawing');
  await expect(file).toContainText('Jonas Becker');
  await expect(file.getByRole('cell').nth(1)).toHaveText(/Version\s*2/);
  // Reading is allowed, uploading is not: no new version is offered.
  await expect(file.getByRole('button', { name: /^New version/ })).toHaveCount(
    0,
  );
  await expect(
    file.getByRole('button', { name: 'Gearbox drawing' }),
  ).toHaveAttribute('aria-haspopup', 'dialog');
});
