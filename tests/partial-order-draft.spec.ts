import { expect, test, type Page, type Route } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

const customer = {
  id: '00000000-0000-4000-8000-000000000201',
  code: 'CUS-ATLAS',
  name: 'Atlas Handling Technologies GmbH',
  roles: ['customer'],
  profile: { currency: 'EUR' },
};
const products = [
  {
    sku: 'NM-1000',
    revision: 'A',
    name: 'Modular handling system',
    price_eur: '2490.00',
  },
  {
    sku: 'NM-2000',
    revision: 'A',
    name: 'Servo drive assembly',
    price_eur: '620.00',
  },
];
const lineIds = [
  '00000000-0000-4000-8000-000000000302',
  '00000000-0000-4000-8000-000000000303',
  '00000000-0000-4000-8000-000000000304',
];

type Body = {
  id: string;
  customer_id: string;
  shipment_terms: string;
  lines: {
    sku: string;
    product_revision: string;
    quantity: { value: string; unit: string };
  }[];
};

function snapshot(body: Body, status: 'draft' | 'confirmed') {
  return {
    id: body.id,
    status,
    revision: status === 'draft' ? 1 : 2,
    created_at: '2026-12-15T09:00:00Z',
    customer: { id: customer.id, code: customer.code, name: customer.name },
    shipment_terms: 'partial-delivery',
    currency: 'EUR',
    total: { amount: '1.00', currency: 'EUR' },
    lines: body.lines.map((line, index) => ({
      id: lineIds[index],
      sku: line.sku,
      product_revision: line.product_revision,
      name: products.find(({ sku }) => sku === line.sku)?.name ?? line.sku,
      quantity: line.quantity,
      unit_price: {
        amount: '1',
        currency: 'EUR',
        per: { value: '1', unit: 'EA' },
      },
      net: { amount: '1.00', currency: 'EUR' },
    })),
    ...(status === 'confirmed'
      ? { order_number: 'SO-00000301', confirmed_at: '2026-12-15T09:05:00Z' }
      : {}),
  };
}

async function openPartialDraft(
  page: Page,
  baseURL: string | undefined,
  permissions: string[],
  sales: (route: Route, url: URL) => Promise<void> | undefined,
) {
  await openFixtureWorkspace(
    page,
    baseURL,
    [
      'sales.order.read',
      'sales.order.draft.create',
      'master-data.partner.read',
      'manufacturing.plan.read',
      ...permissions,
    ],
    (route, url) => {
      if (url.pathname.startsWith('/v1/sales/partial-orders'))
        return sales(route, url);
      if (route.request().method() !== 'GET') return undefined;
      switch (url.pathname) {
        case '/v1/sales/orders':
          return route.fulfill({ json: { items: [], next_after: null } });
        case '/v1/partners':
          return route.fulfill({
            json: { items: [{ ...customer, ...scope }], next_after: null },
          });
        case '/v1/manufacturing/products':
          return route.fulfill({ json: products });
        default:
          return undefined;
      }
    },
  );
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await page
    .getByRole('button', { name: 'New partial-delivery order' })
    .click();
  const form = page.getByRole('region', { name: 'New partial-delivery order' });
  await form.getByRole('button', { name: 'Choose customer' }).click();
  const query = page.getByRole('textbox', { name: 'Customer name or code' });
  await query.fill('Atlas');
  await query.press('Enter');
  await page.getByRole('button', { name: /CUS-ATLAS/ }).click();
  return form;
}

async function fillLines(form: ReturnType<Page['getByRole']>) {
  const first = form.getByRole('group', { name: 'Line 1' });
  await first
    .getByLabel('Article and revision')
    .selectOption({ label: 'NM-1000 · Modular handling system (A)' });
  await first.getByLabel('Quantity (EA)').fill('10');
  const second = form.getByRole('group', { name: 'Line 2' });
  await second
    .getByLabel('Article and revision')
    .selectOption({ label: 'NM-2000 · Servo drive assembly (A)' });
  await second.getByLabel('Quantity (EA)').fill('3');
}

test('fixture: a partial-delivery order is saved as a draft and confirmed explicitly', async ({
  page,
  baseURL,
}) => {
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  let saved: Body | null = null;
  let failCreate = true;
  const form = await openPartialDraft(
    page,
    baseURL,
    ['sales.order.confirm'],
    (route, url) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      writes.push({ path: url.pathname, body });
      if (url.pathname === '/v1/sales/partial-orders') {
        if (failCreate) {
          failCreate = false;
          return route.fulfill({ status: 503 });
        }
        saved = body as unknown as Body;
        return route.fulfill({ status: 201, json: snapshot(saved, 'draft') });
      }
      if (
        saved &&
        url.pathname === `/v1/sales/partial-orders/${saved.id}/confirmation`
      )
        return route.fulfill({ json: snapshot(saved, 'confirmed') });
      return route.fulfill({ status: 404 });
    },
  );
  await expect(form.getByRole('group', { name: /^Line/ })).toHaveCount(2);
  await expect(form.getByRole('button', { name: /Remove line/ })).toHaveCount(
    0,
  );
  await form.getByRole('button', { name: 'Add line' }).click();
  await expect(form.getByRole('group', { name: /^Line/ })).toHaveCount(3);
  await form.getByRole('button', { name: 'Remove line 3' }).click();
  await fillLines(form);

  // An unreachable owner keeps the command for an exact retry.
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form).toContainText('Sales could not be reached');
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form.getByRole('status').first()).toHaveText(
    'Draft saved. It is not confirmed yet.',
  );
  expect(writes[0]?.body).toEqual(writes[1]?.body);
  expect(writes[1]?.body).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    customer_id: customer.id,
    shipment_terms: 'partial-delivery',
    lines: [
      {
        sku: 'NM-1000',
        product_revision: 'A',
        quantity: { value: '10', unit: 'EA' },
      },
      {
        sku: 'NM-2000',
        product_revision: 'A',
        quantity: { value: '3', unit: 'EA' },
      },
    ],
  });
  const lines = form.getByRole('table', { name: 'Lines as saved by Sales' });
  await expect(lines.getByRole('row')).toHaveCount(3);
  await expect(lines).toContainText('Servo drive assembly');

  await form.getByRole('button', { name: 'Confirm order' }).click();
  await expect(form).toContainText('Order confirmed: SO-00000301');
  expect(writes[2]?.body).toEqual({
    command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    expected_revision: 1,
  });
  await expect(form.getByRole('button', { name: 'Confirm order' })).toHaveCount(
    0,
  );
  await expect(
    form.getByRole('link', { name: 'Open saved order' }),
  ).toHaveAttribute('href', /kind=partial-delivery/);
});

test('fixture: partial-delivery orders keep invalid, rejected, disabled and unverified outcomes distinct', async ({
  page,
  baseURL,
}) => {
  const replies: Parameters<Route['fulfill']>[0][] = [
    { status: 422 },
    { status: 404 },
  ];
  let requests = 0;
  const form = await openPartialDraft(page, baseURL, [], (route) => {
    requests++;
    const reply = replies.shift();
    if (reply) return route.fulfill(reply);
    // A response with another customer is not the saved request.
    const body = route.request().postDataJSON() as Body;
    const draft = snapshot(body, 'draft');
    return route.fulfill({
      status: 201,
      json: { ...draft, customer: { ...draft.customer, id: lineIds[2] } },
    });
  });
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form).toContainText('Choose an article for every line');
  expect(requests).toBe(0);

  await fillLines(form);
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form).toContainText('Sales rejected the order');
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form).toContainText('not enabled for this installation');
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form).toContainText('does not match the request');
  await expect(form.getByRole('table')).toHaveCount(0);
});

test('fixture: without the confirmation grant a saved draft stays unconfirmed', async ({
  page,
  baseURL,
}) => {
  const form = await openPartialDraft(page, baseURL, [], (route) => {
    const body = route.request().postDataJSON() as Body;
    return route.fulfill({ status: 201, json: snapshot(body, 'draft') });
  });
  await fillLines(form);
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form).toContainText('Draft saved. It is not confirmed yet.');
  await expect(form.getByRole('button', { name: 'Confirm order' })).toHaveCount(
    0,
  );
  await expect(form).toContainText(
    'Confirming requires the Sales order confirmation permission.',
  );
});
