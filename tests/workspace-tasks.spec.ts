import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// "My tasks" (erp4us#826, registry-workspace-tasks-v1): work belongs to an
// area; a person only takes it over. Synthetic data only.
const orderId = '6d1f1d3e-4b8c-4f0a-9a51-2f6f1b0c0a21';
const invoiceId = '6d1f1d3e-4b8c-4f0a-9a51-2f6f1b0c0a22';
const quotationId = '6d1f1d3e-4b8c-4f0a-9a51-2f6f1b0c0a23';
const colleague = {
  id: '3f6c1a2b-7d8e-4f90-a1b2-c3d4e5f6a7b8',
  name: 'Alex Example',
  at: '2026-12-18T08:00:00Z',
};
const me = {
  id: 'b068aac8-d2e9-4eba-bd35-d0fbadc70d34',
  name: 'Sam Synthetic',
  at: '2026-12-18T09:00:00Z',
};
const blocked = {
  id: `sales-order-blocked:${orderId}`,
  kind: 'sales-order-blocked',
  record: { kind: 'sales-order', id: orderId, number: 'SO-00000012' },
  area: 'purchasing',
  title: {
    key: 'task.sales-order-blocked',
    params: { order: 'SO-00000012', customer: 'Synthetic Customer' },
    text: 'Order SO-00000012 is blocked',
  },
  detail: {
    key: 'sales-order.reason.missing-parts',
    params: { parts: '1' },
    text: '1 parts are neither in stock nor ordered',
  },
  due: '2020-01-05',
  severity: 'problem',
  derived_at: '2026-12-18T10:00:00Z',
};
const invoice = {
  id: `supplier-invoice-check:${invoiceId}`,
  kind: 'supplier-invoice-check',
  record: { kind: 'supplier-invoice', id: invoiceId, number: 'RE-1001' },
  area: 'purchasing',
  title: {
    key: 'task.supplier-invoice-check',
    params: { invoice: 'RE-1001', supplier: 'Synthetic Parts' },
    text: 'Check invoice RE-1001 from Synthetic Parts',
  },
  severity: 'info',
  derived_at: '2026-12-18T10:00:00Z',
};
// A step this UI has no words for shows the owner's English text.
const unknown = {
  id: `quotation-follow-up:${quotationId}`,
  kind: 'quotation-follow-up',
  record: { kind: 'sales-quotation', id: quotationId, number: 'SQ-00000003' },
  area: 'sales',
  title: { key: 'task.quotation-follow-up', params: {}, text: 'Call back' },
  severity: 'info',
  derived_at: '2026-12-18T10:00:00Z',
};
const away = { absent: false, until: null };

async function serve(
  page: Page,
  baseURL: string | undefined,
  respond: (route: Route, url: URL) => Promise<void> | undefined,
) {
  return openFixtureWorkspace(
    page,
    baseURL,
    ['sales.order.read'],
    respond,
    [],
    { settings: { workspacePreferences: true } },
  );
}

test('fixture: working alone, everything open is simply My tasks', async ({
  page,
  baseURL,
}) => {
  const unexpected = await serve(page, baseURL, (route, url) => {
    if (url.pathname === '/v1/workspace/tasks')
      return route.fulfill({
        json: {
          mine: [
            { ...blocked, shared: false },
            { ...invoice, shared: false },
            { ...unknown, shared: false },
          ],
          unowned: [],
          others: [],
          shared: false,
          me: away,
          incomplete: ['mail'],
        },
      });
    return undefined;
  });
  const main = page.getByRole('main');
  const mine = main.getByRole('list').first();
  await expect(main.getByRole('heading', { name: /My tasks/ })).toBeVisible();
  const order = mine.getByRole('link', { name: /SO-00000012/ });
  await expect(order).toContainText(
    'Order SO-00000012 for Synthetic Customer is blocked',
  );
  await expect(order).toContainText('1 part is neither in stock nor ordered.');
  await expect(order).toContainText('(overdue)');
  await expect(mine.getByRole('link', { name: /Call back/ })).toBeVisible();
  await expect(main).toContainText(
    'Not everything could be read (mail); those tasks are missing here.',
  );
  // Alone in the area: nothing to take over, no absence.
  await expect(main.getByText('Open in my area')).toHaveCount(0);
  await expect(main.getByRole('button', { name: /Take over/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Personal settings/ }).click();
  await expect(page.getByRole('button', { name: 'Away …' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  const audit = await new AxeBuilder({ page }).include('main').analyze();
  expect(audit.violations).toEqual([]);

  // An order opens its file.
  await order.click();
  await expect(page).toHaveURL(
    new RegExp(
      `/sales/orders/${orderId}/file\\?tenant=${scope.tenant_id}&organization=${scope.organization_id}$`,
    ),
  );
  expect(unexpected.filter((call) => !call.includes('/v1/sales/'))).toEqual([]);
});

test('fixture: in a shared area an item is taken over and the person can mark themselves away', async ({
  page,
  baseURL,
}) => {
  let taken = false;
  let absence: { absent: boolean; until: string | null } = away;
  const writes: string[] = [];
  const unexpected = await serve(page, baseURL, async (route, url) => {
    const method = route.request().method();
    // An absent person's take-overs are open in the area again.
    const mineNow = taken && !absence.absent;
    if (url.pathname === '/v1/workspace/tasks' && method === 'GET')
      return route.fulfill({
        json: {
          mine: mineNow
            ? [{ ...blocked, shared: true, taken_over_by: me }]
            : [],
          unowned: mineNow ? [] : [{ ...blocked, shared: true }],
          others: [{ ...invoice, shared: true, taken_over_by: colleague }],
          shared: true,
          me: absence,
          incomplete: [],
        },
      });
    if (
      url.pathname ===
        `/v1/workspace/tasks/${encodeURIComponent(blocked.id)}/take-over` &&
      method === 'POST'
    ) {
      writes.push('take-over');
      taken = true;
      return route.fulfill({
        json: { ...blocked, shared: true, taken_over_by: me },
      });
    }
    if (url.pathname === '/v1/workspace/absence' && method === 'PUT') {
      const body = route.request().postDataJSON() as typeof absence;
      writes.push(JSON.stringify(body));
      absence = { absent: body.absent, until: body.until ?? null };
      return route.fulfill({ json: { ...absence, user_id: me.id } });
    }
    return undefined;
  });
  const main = page.getByRole('main');
  await expect(main.getByText('Nothing open for you right now.')).toBeVisible();
  const others = main.getByRole('button', { name: /With colleagues/ });
  await expect(others).toHaveAttribute('aria-expanded', 'false');
  await others.click();
  await expect(main).toContainText('Taken over by Alex Example');

  await main
    .getByRole('button', {
      name: 'Take over: Order SO-00000012 for Synthetic Customer is blocked',
    })
    .click();
  await expect(
    main.getByRole('button', {
      name: 'Give back to the area: Order SO-00000012 for Synthetic Customer is blocked',
    }),
  ).toBeVisible();
  await expect(main.getByText('Nothing open in your area.')).toBeVisible();
  expect(writes).toEqual(['take-over']);

  await page.getByRole('button', { name: /Personal settings/ }).click();
  await page.getByRole('button', { name: 'Away …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Away' });
  await dialog.getByLabel('Last day away (optional)').fill('2099-01-15');
  await dialog.getByRole('button', { name: 'Mark as away' }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes[1]).toBe('{"absent":true,"until":"2099-01-15"}');
  await expect(main).toContainText('You are marked away until Jan 15, 2099.');
  await expect(
    main.getByRole('button', { name: /^Take over: Order SO-00000012/ }),
  ).toBeVisible();

  const audit = await new AxeBuilder({ page }).include('main').analyze();
  expect(audit.violations).toEqual([]);
  expect(unexpected).toEqual([]);
});
