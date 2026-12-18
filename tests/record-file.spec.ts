import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// The generic board and record file with the customer order adapter
// (erp4us#821, erp4us-ui#520), from the owner contracts record-stage-v1 and
// record-timeline-v1. Synthetic data only.
const orderId = '6d1f1d3e-4b8c-4f0a-9a51-2f6f1b0c0a12';
const otherId = '6d1f1d3e-4b8c-4f0a-9a51-2f6f1b0c0a13';
const purchase = {
  kind: 'order-purchase-order',
  id: '0b7a3c2e-5d4f-4e7a-8c1b-9e2d3f4a5b6c',
  number: 'PO-00000007',
};
const order = { kind: 'sales-order', id: orderId, number: 'SO-00000012' };
const columns = [
  ['received', 'Order received', 0],
  ['procurement', 'Procurement', 1],
  // A stage this UI has no words or icon for still shows the owner's text.
  ['commissioning', 'Commissioning', 1],
  ['done', 'Done', 0],
] as const;
const stages = columns.map(([id, text]) => ({
  id,
  key: `sales-order.stage.${id}`,
  text,
}));
const blocked = {
  record: order,
  title: 'Synthetic Customer',
  subtitle: 'Linear axis LA-800',
  stage: 'procurement',
  severity: 'blocked',
  reasons: [
    {
      severity: 'blocked',
      key: 'sales-order.reason.missing-parts',
      params: { parts: '1' },
      text: '1 parts are neither in stock nor ordered',
    },
    {
      severity: 'at_risk',
      key: 'sales-order.reason.supply-after-due',
      params: {
        purchase_order: 'PO-00000007',
        supply_date: '2027-01-10',
        due_date: '2027-01-05',
      },
      text: 'Purchase order PO-00000007 arrives 2027-01-10 after the delivery date 2027-01-05',
      record: purchase,
    },
  ],
  due: '2027-01-05',
  progress: { done: 8, total: 12 },
  file: `/v1/sales/orders/${orderId}/file`,
};
const fine = {
  record: { kind: 'sales-order', id: otherId, number: 'SO-00000013' },
  title: 'Other Customer',
  stage: 'commissioning',
  severity: 'ok',
  reasons: [],
  due: '2027-02-01',
  file: `/v1/sales/orders/${otherId}/file`,
};
const board = {
  kind: 'sales-order',
  columns: columns.map(([id, text, count]) => ({
    id,
    key: `sales-order.stage.${id}`,
    text,
    count,
  })),
  summary: { ok: 1, at_risk: 0, blocked: 1 },
  items: [blocked, fine],
  truncated: false,
  incomplete: [],
};
const file = {
  record: order,
  entries: [
    {
      id: `order-purchase-order:${purchase.id}:confirmed`,
      at: '2026-12-16T10:42:00Z',
      record: purchase,
      source: 'supplier_confirmation',
      actor: {
        id: '3f6c1a2b-7d8e-4f90-a1b2-c3d4e5f6a7b8',
        name: 'Alex Example',
      },
      title: {
        key: 'order-purchase-order.confirmed',
        params: {
          supplier: 'Synthetic Parts',
          delivery_date: '2026-12-21',
          expected_date: '2026-12-18',
        },
        text: 'Synthetic Parts confirmed delivery for 2026-12-21 (expected 2026-12-18)',
      },
      refs: [{ kind: 'sales-order', id: orderId }],
      attachments: [],
      severity: 'warning',
    },
    {
      id: `sales-order:${orderId}:legacy`,
      at: '2026-12-15T08:00:00Z',
      record: order,
      source: 'something-new',
      title: { key: 'sales-order.unknown', params: {}, text: 'Imported fact' },
      refs: [],
      attachments: [],
      severity: 'info',
    },
    {
      id: `sales-order:${orderId}:confirmed`,
      at: '2026-12-14T08:15:00Z',
      record: order,
      source: 'user',
      title: {
        key: 'sales-order.confirmed',
        params: { number: 'SO-00000012' },
        text: 'Order SO-00000012 confirmed',
      },
      refs: [],
      attachments: [
        {
          name: 'SO-00000012.pdf',
          media_type: 'application/pdf',
          href: `/v1/sales/orders/${orderId}/pdf`,
        },
      ],
      severity: 'info',
    },
  ],
  links: [
    {
      record: purchase,
      state: 'issued',
      timeline: `/v1/procurement/timeline/order-purchase-order/${purchase.id}`,
    },
  ],
  incomplete: ['documents'],
};

async function serve(page: Page, baseURL: string | undefined) {
  const reads: string[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    (route, url) => {
      if (route.request().method() !== 'GET') return undefined;
      const path = url.pathname;
      reads.push(path);
      if (path === '/v1/sales/board/sales-order')
        return route.fulfill({ json: board });
      if (path === `/v1/sales/stage/sales-order/${orderId}`)
        return route.fulfill({
          json: { stages, item: blocked, incomplete: [] },
        });
      if (path === `/v1/sales/orders/${orderId}/file`)
        return route.fulfill({ json: file });
      if (path === '/v1/sales/order-directory')
        return route.fulfill({ json: { items: [], next_after: null } });
      return undefined;
    },
  );
  return { reads, unexpected };
}

const visit = (page: Page, path: string) =>
  page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);

test('fixture: the order board shows the owner columns and opens the order file', async ({
  page,
  baseURL,
}) => {
  const { reads, unexpected } = await serve(page, baseURL);
  await visit(page, '/sales/order-board');
  const main = page.getByRole('main');
  const columnsList = main.getByRole('list', { name: 'Order flow' });
  await expect(
    columnsList.getByRole('heading', { name: /Commissioning\s*1/ }),
  ).toBeVisible();
  await expect(
    columnsList.getByRole('heading', { name: /Procurement\s*1/ }),
  ).toBeVisible();
  const card = columnsList.getByRole('link', { name: /SO-00000012/ });
  await expect(card).toContainText('Parts missing');
  await expect(card).toContainText('8/12');

  // "Blocked" narrows the board to the blocked order.
  await main.getByRole('button', { name: '1 blocked' }).click();
  await expect(columnsList.getByRole('link')).toHaveCount(1);
  await main.getByRole('button', { name: '1 blocked' }).click();
  await expect(columnsList.getByRole('link')).toHaveCount(2);

  await main.getByRole('button', { name: 'List' }).click();
  const table = main.getByRole('table', { name: 'Order flow' });
  await expect(table.getByRole('row', { name: /SO-00000013/ })).toContainText(
    'Commissioning',
  );
  await main.getByRole('button', { name: 'Board' }).click();

  // The hover card reads the file only when it opens.
  expect(reads).not.toContain(`/v1/sales/orders/${orderId}/file`);
  await card.hover();
  await expect(page.getByText('Latest entries')).toBeVisible();
  await expect(
    page.locator('hlm-hover-card-content').getByText('Delivery date confirmed'),
  ).toBeVisible();
  await page.mouse.move(1, 1);

  await card.click();
  await expect(page).toHaveURL(
    new RegExp(
      `/sales/orders/${orderId}/file\\?tenant=${scope.tenant_id}&organization=${scope.organization_id}$`,
    ),
  );
  await expect(page.getByText('Blocked').first()).toBeVisible();
  const timeline = main.getByRole('tabpanel');
  await expect(timeline).toContainText('Delivery date confirmed');
  await expect(timeline).toContainText(
    'Synthetic Parts · 12/18/2026 → 12/21/2026',
  );
  // Unknown keys and sources show the owner's text, never a guess.
  await expect(timeline).toContainText('Imported fact');
  await expect(timeline).toContainText('Source: Source not recorded');
  await expect(timeline).toContainText(
    'Some parts could not be read (documents)',
  );
  await expect(main).toContainText(
    'Purchase order PO-00000007 arrives on 01/10/2027 – after the delivery date 01/05/2027',
  );
  await expect(
    main.getByRole('link', { name: 'PO-00000007' }).first(),
  ).toBeVisible();
  await expect(
    main.getByRole('navigation', { name: 'Sales order navigation' }),
  ).toContainText('Commissioning');

  await main.getByRole('tab', { name: /Documents/ }).click();
  await expect(main.getByRole('tabpanel')).toContainText('SO-00000012.pdf');

  const audit = await new AxeBuilder({ page }).include('main').analyze();
  expect(audit.violations).toEqual([]);
  expect(unexpected).toEqual([]);
});
