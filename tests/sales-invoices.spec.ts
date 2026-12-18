import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// Customer invoices and incoming payments (erp4us#768). Synthetic data only.
const money = (amount: string) => ({ amount, currency: 'EUR' });
const ea = (value: string) => ({ value, unit: 'EA' });
const query = `tenant=${scope.tenant_id}&organization=${scope.organization_id}`;
const customer = {
  id: '00000000-0000-4000-8000-000000000201',
  revision: 1,
  code: 'CUS-ATLAS',
  name: 'Atlas Handling Technologies GmbH',
  profile: { currency: 'EUR' },
};
const orderId = '00000000-0000-4000-8000-000000000111';
const lines = [
  ['00000000-0000-4000-8000-000000000311', 'NM-1000', 'Drive module', '2'],
  ['00000000-0000-4000-8000-000000000312', 'NM-2000', 'Sensor kit', '5'],
] as const;
const shipments = [
  ['00000000-0000-4000-8000-000000000411', 'DN-00000041', 0],
  ['00000000-0000-4000-8000-000000000412', 'DN-00000042', 1],
] as const;
const order = {
  id: orderId,
  status: 'confirmed',
  revision: 2,
  customer,
  currency: 'EUR',
  lines: lines.map(([id, sku, name, pieces]) => ({
    id,
    sku,
    product_revision: 'A',
    name,
    quantity: ea(pieces),
    unit_price: { ...money('100.00'), per: ea('1') },
    net: money(`${Number(pieces) * 100}.00`),
  })),
  subtotal: money('700.00'),
  total: money('700.00'),
  fulfillment: {
    status: 'shipped',
    lines: lines.map(([id, , , pieces]) => ({
      line_id: id,
      ordered: ea(pieces),
      shipped: ea(pieces),
      open: ea('0'),
    })),
    shipments: shipments.map(([id, note, index]) => ({
      shipment_id: id,
      delivery_note_number: note,
      shipped_at: `2026-12-1${index}T10:00:00Z`,
      lines: [
        {
          line_id: lines[index][0],
          sku: lines[index][1],
          product_revision: 'A',
          quantity: ea(lines[index][3]),
          shipped_total: ea(lines[index][3]),
        },
      ],
    })),
  },
};
const invoice = (id: string, number: string, line: number, vat: string) => {
  const net = Number(lines[line][3]) * 100;
  const tax = (net * Number(vat)) / 100;
  return {
    id,
    invoice_number: number,
    order_id: orderId,
    order_number: 'SO-00000111',
    issued_at: '2026-11-01T09:00:00Z',
    issued_by: '00000000-0000-4000-8000-000000000901',
    letterhead_revision: 1,
    customer,
    payment_days: 14,
    due_date: '2026-11-15',
    final_invoice: line === 1,
    delivery_notes: [
      {
        shipment_id: shipments[line][0],
        delivery_note_number: shipments[line][1],
        shipped_at: '2026-12-10T10:00:00Z',
      },
    ],
    lines: [
      {
        line_id: lines[line][0],
        sku: lines[line][1],
        name: lines[line][2],
        quantity: ea(lines[line][3]),
        unit_price: { ...money('100.00'), per: ea('1') },
        discount_percent: null,
        order_discount: money('0.00'),
        net: money(`${net}.00`),
        vat_percent: vat,
      },
    ],
    taxes: [
      {
        percent: vat,
        taxable: money(`${net}.00`),
        amount: money(tax.toFixed(2)),
      },
    ],
    net: money(`${net}.00`),
    vat: money(tax.toFixed(2)),
    total: money((net + tax).toFixed(2)),
  };
};
const overdue = invoice(
  '00000000-0000-4000-8000-000000000501',
  'INV-00000041',
  0,
  '19',
);
const visit = (page: Page, path: string) =>
  page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);

async function serve(
  page: Page,
  baseURL: string | undefined,
  grants: string[],
) {
  const invoices = [structuredClone(overdue)];
  const payments = new Map<string, object[]>([[overdue.id, []]]);
  const posted: { path: string; body: Record<string, unknown> }[] = [];
  const item = (saved: typeof overdue) => {
    const list = payments.get(saved.id) as { remaining: { amount: string } }[];
    const remaining = list.at(-1)?.remaining ?? saved.total;
    return {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      customer: customer.name,
      due_date: saved.due_date,
      total: saved.total,
      remaining,
      status:
        remaining.amount === '0.00'
          ? 'paid'
          : saved.due_date < '2026-12-18'
            ? 'overdue'
            : 'open',
    };
  };
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    grants,
    (route, url) => {
      const method = route.request().method();
      const path = url.pathname;
      if (method === 'POST') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        posted.push({ path, body });
        if (path === `/v1/sales/orders/${orderId}/invoices`) {
          const issued = invoice(
            body['command_id'] as string,
            'INV-00000042',
            1,
            '7',
          );
          invoices.push(issued);
          payments.set(issued.id, []);
          return route.fulfill({ status: 201, json: issued });
        }
        const paying = /^\/v1\/sales\/invoices\/([^/]+)\/payments$/.exec(path);
        const saved = invoices.find(({ id }) => id === paying?.[1]);
        if (!saved) return route.fulfill({ status: 404, json: {} });
        const before = item(saved).remaining.amount;
        const amount = (body['amount'] as { amount: string }).amount;
        const receipt = {
          payment: body,
          recorded_by: '00000000-0000-4000-8000-000000000901',
          recorded_at: '2026-12-18T09:30:00Z',
          remaining: money((Number(before) - Number(amount)).toFixed(2)),
        };
        payments.get(saved.id)?.push(receipt);
        return route.fulfill({ json: receipt });
      }
      if (method !== 'GET') return undefined;
      if (path === '/v1/sales/order-directory')
        return route.fulfill({
          json: {
            items: [{ order_number: 'SO-00000111', order }],
            next_after: null,
          },
        });
      if (path === '/v1/sales/invoices') {
        const rows = invoices
          .map(item)
          .filter(
            (row) =>
              url.searchParams.get('overdue') !== 'true' ||
              row.status === 'overdue',
          );
        return route.fulfill({ json: { items: rows, next_after: null } });
      }
      const read = /^\/v1\/sales\/invoices\/([^/]+)(\/payments)?$/.exec(path);
      const saved = invoices.find(({ id }) => id === read?.[1]);
      if (saved)
        return route.fulfill({
          json: read?.[2]
            ? { item: item(saved), payments: payments.get(saved.id) }
            : saved,
        });
      return undefined;
    },
  );
  return { posted, unexpected };
}

test('fixture: Today opens overdue invoices and a partial payment keeps the rest open', async ({
  page,
  baseURL,
}) => {
  const { posted } = await serve(page, baseURL, [
    'sales.invoice.read',
    'sales.payment.record',
  ]);
  const main = page.getByRole('main');
  const today = main.getByRole('region', { name: 'Today' });
  await today.getByRole('link', { name: /1\s*Overdue invoices/ }).click();
  await expect(page).toHaveURL(
    new RegExp(`/sales/invoices\\?${query}&view=overdue$`),
  );
  await expect(
    main.getByRole('button', { name: 'Remove filter: Show: Overdue' }),
  ).toBeVisible();
  const table = main.getByRole('table', { name: 'Invoices' });
  await expect(table.getByRole('row', { name: /INV-00000041/ })).toContainText(
    'Overdue',
  );
  await table.getByRole('link', { name: 'INV-00000041' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/sales/invoices/${overdue.id}\\?${query}$`),
  );
  await expect(main).toContainText(
    'Overdue since Nov 15, 2026. EUR 238.00 is still open.',
  );
  await expect(
    main.getByRole('navigation', { name: 'Sales order navigation' }),
  ).toContainText('Invoice');

  await main.getByRole('button', { name: 'Record payment' }).click();
  await expect(main.getByLabel('Amount (EUR)')).toHaveValue('238.00');
  await main.getByLabel('Amount (EUR)').fill('100,5');
  await main.getByRole('button', { name: 'Record this payment' }).click();
  await expect(main).toContainText('Enter an amount above 0');
  expect(posted).toHaveLength(0);
  await main.getByLabel('Reference', { exact: true }).fill('Transfer 0001');
  await main.getByRole('button', { name: 'Record this payment' }).click();
  await expect(main).toContainText(
    'Payment recorded. EUR 137.50 is still open.',
  );
  expect(posted).toEqual([
    {
      path: `/v1/sales/invoices/${overdue.id}/payments`,
      body: {
        command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        amount: money('100.50'),
        payment_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        reference: 'Transfer 0001',
      },
    },
  ]);
  const paid = main.getByRole('table', { name: 'Payments' });
  await expect(paid.getByRole('row', { name: /Transfer 0001/ })).toContainText(
    'EUR 137.50',
  );
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
});

test('fixture: a shipped order issues an invoice for a chosen delivery note', async ({
  page,
  baseURL,
}) => {
  const { posted } = await serve(page, baseURL, [
    'sales.order.read',
    'sales.invoice.read',
    'sales.invoice.issue',
    'master-data.company-profile.read',
  ]);
  const main = page.getByRole('main');
  await visit(page, `/sales/orders/${orderId}?${query}`);
  await expect(
    main.getByRole('navigation', { name: 'Sales order navigation' }),
  ).toContainText('Invoice');
  await main.getByRole('button', { name: 'Create invoice' }).first().click();
  const form = main.locator('#order-invoicing-form');
  await form.getByRole('button', { name: 'Issue invoice' }).click();
  await expect(main).toContainText('Choose at least one delivery note');
  await form.getByRole('checkbox', { name: /DN-00000042/ }).click();
  await form.getByLabel(/Sensor kit/).selectOption('7');
  await form.getByRole('button', { name: 'Issue invoice' }).click();
  await expect(page).toHaveURL(/\/sales\/invoices\/[0-9a-f-]{36}\?/);
  await expect(main).toContainText('Final invoice');
  await expect(main).toContainText('VAT 7% on EUR 500.00');
  expect(posted).toEqual([
    {
      path: `/v1/sales/orders/${orderId}/invoices`,
      body: {
        command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        expected_revision: 2,
        shipment_ids: [shipments[1][0]],
        vat_rates: [{ line_id: lines[1][0], percent: '7' }],
      },
    },
  ]);
});

test('fixture: the invoice mail carries the e-invoice XML unless it is switched off', async ({
  page,
  baseURL,
}) => {
  const { posted } = await serve(page, baseURL, [
    'sales.invoice.read',
    'master-data.partner.read',
    'documents.mail.read',
    'documents.mail.send',
  ]);
  // Documents prints the PDF and the XML from Sales (documents-v1 1.10).
  const address = {
    street: 'Werkstraße 12',
    postal_code: '70173',
    city: 'Stuttgart',
    country: 'DE',
  };
  await page.route(`**/v1/partners/${customer.id}`, (route) =>
    route.fulfill({
      json: {
        ...customer,
        ...scope,
        schema_version: 1,
        roles: ['customer'],
        profile: {
          contact: 'Mara Lind <mara.lind@atlas.example>',
          currency: 'EUR',
          language: 'de',
          payment_days: 14,
          address,
          delivery_address: address,
        },
      },
    }),
  );
  await page.route(`**/v1/sales/invoices/${overdue.id}/xml`, (route) =>
    route.fulfill({
      contentType: 'application/xml',
      body: '<?xml version="1.0"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"/>',
    }),
  );
  await page.route('**/v1/documents/mail?*', (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route('**/v1/documents/mail/outbound', (route) => {
    const body = route.request().postDataJSON();
    posted.push({ path: '/v1/documents/mail/outbound', body });
    return route.fulfill({
      status: 201,
      json: {
        id: '00000000-0000-4000-8000-000000000701',
        direction: 'outbound',
        state: 'sent',
        message_id: '<synthetic@example>',
        from: 'invoices@example.com',
        to: body.to,
        subject: body.subject,
        attachments: [],
        about: body.about,
        command_id: body.command_id,
        size_bytes: 2048,
        attempts: 1,
        error: null,
        created_at: '2026-12-18T09:00:00Z',
        sent_at: '2026-12-18T09:00:00Z',
      },
    });
  });
  const main = page.getByRole('main');
  await visit(page, `/sales/invoices/${overdue.id}?${query}`);
  const record = { kind: 'sales-invoice', id: overdue.id };
  const dialog = page.getByRole('dialog', {
    name: 'Send invoice INV-00000041',
  });
  const xml = dialog.getByRole('checkbox', {
    name: 'Attach the e-invoice (XML)',
  });

  await main.getByRole('button', { name: 'Send to customer' }).click();
  await expect(xml).toBeChecked();
  await expect(dialog).toContainText('INV-00000041.xml');
  await dialog.getByRole('button', { name: 'Send mail' }).click();
  await expect(dialog).toHaveCount(0);

  await main.getByRole('button', { name: 'Send to customer' }).click();
  await xml.click();
  await expect(xml).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Send mail' }).click();
  await expect(dialog).toHaveCount(0);

  const mails = posted.filter(
    ({ path }) => path === '/v1/documents/mail/outbound',
  );
  expect(mails.map(({ body }) => body['attachments'])).toEqual([
    [record, { ...record, print: 'xml' }],
    [record],
  ]);
});
