import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { selectCompanyScope } from './support/workspace-preferences';

// Article versions (Master Data 0.13, erp4us#753) with synthetic records: a
// draft is released with one question, and the open purchase orders still
// on the older version are listed afterwards.
const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const actor = '2fe61841-322a-452b-8663-88c08a69ce61';
const articleId = '30c9748a-99e0-4b79-a841-72168b19cc1f';
const first = '7d0c1f1e-3a52-4f7b-9d1e-2c4b5a6d7e80';
const draftId = '7d0c1f1e-3a52-4f7b-9d1e-2c4b5a6d7e81';
const orderId = '5b1e8a3c-2d4f-4e6a-8b9c-0d1e2f3a4b5c';
const scopeFields = { tenant_id: tenant, organization_id: organization };
const read = ['master-data.article.read', 'procurement.purchase-order.read'];
const write = 'master-data.article-lifecycle.write';

const version = (overrides: Record<string, unknown>) => ({
  id: first,
  article_id: articleId,
  line: 1,
  order: 0,
  label: 'v1.0',
  state: 'released',
  reason: null,
  files: [],
  revision: 1,
  created_at: '2026-10-01T08:00:00Z',
  released_at: '2026-10-01T08:00:00Z',
  released_by: null,
  released_by_name: null,
  ...overrides,
});

async function serve(page: Page, grants: string[]) {
  const versions = [
    version({
      id: draftId,
      line: null,
      order: null,
      label: null,
      state: 'draft',
      reason: 'Plate 2 mm thicker.',
      released_at: null,
    }),
    version({}),
  ];
  let current = { id: first, line: 1, order: 0, label: 'v1.0' };
  const releases: unknown[] = [];
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: actor,
        grants: [{ ...scopeFields, permissions: grants }],
      },
    }),
  );
  await page.route(`**/v1/articles/${articleId}`, (route) =>
    route.fulfill({
      json: {
        ...scopeFields,
        id: articleId,
        sku: 'NM-PLATE-12',
        name: 'Mounting plate 12 mm',
        revision: 3,
        current_version: current,
      },
    }),
  );
  await page.route(`**/v1/articles/${articleId}/versions`, (route) =>
    route.fulfill({
      json: {
        article_id: articleId,
        current_version_id: current.id,
        items: versions,
      },
    }),
  );
  await page.route(
    `**/v1/articles/${articleId}/versions/${draftId}/release`,
    (route) => {
      const body = route.request().postDataJSON();
      releases.push(body);
      const released = version({
        id: draftId,
        line: 1,
        order: 1,
        label: 'v1.1',
        reason: 'Plate 2 mm thicker.',
        revision: 2,
        released_at: '2026-12-16T09:00:00Z',
        released_by: actor,
        released_by_name: 'Synthetic Engineer',
      });
      versions[0] = released;
      current = { id: draftId, line: 1, order: 1, label: 'v1.1' };
      return route.fulfill({ json: released });
    },
  );
  await page.route(
    '**/v1/procurement/order-purchase-orders:other-version-lines?*',
    (route) =>
      route.fulfill({
        json: {
          items: [
            {
              purchase_order_id: orderId,
              purchase_order_number: 'PO-00000801',
              state: 'issued',
              supplier: {
                id: '00000020-0000-4000-8000-000000000001',
                code: 'FIX-SUP',
                name: 'Fixture Supplier GmbH',
              },
              line_id: '00000020-0000-4000-8000-000000000009',
              name: 'Mounting plate 12 mm',
              quantity: { value: '20', unit: 'EA' },
              received: { value: '0', unit: 'EA' },
              article_version: {
                article_id: articleId,
                version_id: first,
                label: 'v1.0',
              },
            },
          ],
          truncated: false,
        },
      }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-versions-demo');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectCompanyScope(
    page.getByLabel('Company and organization'),
    tenant,
    organization,
  );
  await page.evaluate((path) => {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, `/products/${articleId}?tenant=${tenant}&organization=${organization}#versions`);
  return releases;
}

test('A draft version is released with one question and lists the open orders on the older version', async ({
  page,
}) => {
  const releases = await serve(page, [...read, write]);
  await expect(page.getByText('NM-PLATE-12 · v1.0')).toBeVisible();
  const versions = page.locator('erp-article-versions');
  await expect(versions.getByRole('row', { name: /v1\.0/ })).toContainText(
    'Current',
  );
  await expect(versions.getByRole('row', { name: /Draft/ })).toContainText(
    'Plate 2 mm thicker.',
  );

  await versions.getByRole('button', { name: 'Release…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(
    'Can the new part replace the old one everywhere?',
  );
  await expect(dialog).toContainText('It becomes v1.1.');
  await expect(dialog).toContainText('It becomes v2.0, a new main version.');
  expect(
    (await new AxeBuilder({ page }).include('dialog').analyze()).violations,
  ).toEqual([]);
  await dialog.getByLabel(/Yes, it fits/).check();
  await dialog.getByRole('button', { name: 'Release', exact: true }).click();

  expect(releases).toEqual([{ expected_revision: 1, replaces_previous: true }]);
  await expect(versions).toContainText('Released as v1.1.');
  await expect(versions.getByRole('row', { name: /v1\.1/ })).toContainText(
    'Synthetic Engineer',
  );
  const affected = versions.getByRole('region', {
    name: 'Open purchase orders on an older version',
  });
  await expect(
    affected.getByRole('link', { name: 'PO-00000801' }),
  ).toBeVisible();
  await expect(affected).toContainText('Fixture Supplier GmbH');
  await expect(affected).toContainText('v1.0');
  await expect(page.getByText('NM-PLATE-12 · v1.1')).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('erp-article-versions').analyze())
      .violations,
  ).toEqual([]);
});

test('Without the lifecycle grant the versions are read only', async ({
  page,
}) => {
  await serve(page, read);
  const versions = page.locator('erp-article-versions');
  await expect(versions.getByRole('row', { name: /v1\.0/ })).toBeVisible();
  // Column headings can still be sorted by a reader.
  await expect(versions.locator('button:not(thead button)')).toHaveCount(0);
});
