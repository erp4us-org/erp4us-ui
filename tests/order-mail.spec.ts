import { expect, test, type Page } from '@playwright/test';
import { openFixtureWorkspace, scope } from './walkthrough/fixture';

// A fully shipped single-line order (erp4us-ui#515): the supply panel names
// what was ordered and what is still needed, the order confirmation and the
// delivery note go to the customer from a dialog, and an order without
// documents shows an empty list. Synthetic data only.
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const orderId = id(5101);
const lineId = id(5102);
const shipmentId = id(5103);
const customerId = id(5104);
const ea = (value: string) => ({ value, unit: 'EA' });
const eur = (amount: string) => ({ amount, currency: 'EUR' });
const shipped = {
  line_id: lineId,
  sku: 'NM-1000',
  product_revision: 'A',
  quantity: ea('2'),
  shipped_total: ea('2'),
};
const order = {
  id: orderId,
  status: 'confirmed',
  revision: 2,
  customer: {
    id: customerId,
    revision: 1,
    name: 'Atlas Handling Technologies GmbH',
    code: 'CUS-ATLAS',
    profile: {},
  },
  currency: 'EUR',
  lines: [
    {
      id: lineId,
      sku: 'NM-1000',
      product_revision: 'A',
      name: 'Linear module',
      quantity: ea('2'),
      unit_price: { ...eur('100'), per: ea('1') },
      net: eur('200.00'),
    },
  ],
  subtotal: eur('200.00'),
  total: eur('200.00'),
  fulfillment: {
    status: 'shipped',
    lines: [
      { line_id: lineId, ordered: ea('2'), shipped: ea('2'), open: ea('0') },
    ],
    shipments: [
      {
        shipment_id: shipmentId,
        delivery_note_number: 'DN-00000002',
        shipped_at: '2026-12-16T13:20:00Z',
        lines: [shipped],
      },
    ],
  },
};
const address = {
  street: 'Werkstraße 12',
  postal_code: '70173',
  city: 'Stuttgart',
  country: 'DE',
};
const grants = [
  'sales.order.read',
  'inventory.reservation.read',
  'master-data.partner.read',
  'documents.document.read',
  'documents.mail.read',
  'documents.mail.send',
];
const detail = `/sales/orders/${orderId}?tenant=${scope.tenant_id}&organization=${scope.organization_id}`;

async function serve(
  page: Page,
  baseURL: string | undefined,
  // inventory-v1 1.21 reports what was ordered and shipped; Sales' own
  // figures are the fallback for an older Inventory.
  options: { order: object; counted: boolean },
) {
  const sent: Record<string, unknown>[] = [];
  const conversation: string[] = [];
  const unexpected = await openFixtureWorkspace(
    page,
    baseURL,
    grants,
    (route, url) => {
      const method = route.request().method();
      const path = url.pathname;
      if (method === 'GET' && path === '/v1/sales/order-directory')
        return route.fulfill({
          json: {
            items: [{ order_number: 'SO-00000002', order: options.order }],
            next_after: null,
          },
        });
      if (
        method === 'GET' &&
        path === `/v1/inventory/reservations/${orderId}/${lineId}`
      )
        // Inventory lowers `requested` with each shipment.
        return route.fulfill({
          json: {
            order_id: orderId,
            line_id: lineId,
            warehouse_id: id(5105),
            sku: 'NM-1000',
            product_revision: 'A',
            unit: 'EA',
            requested: '0',
            reserved: '0',
            outstanding: '0',
            ...(options.counted ? { ordered: '2', shipped: '2' } : {}),
            source_event_id: id(5106),
          },
        });
      if (method === 'GET' && path === `/v1/partners/${customerId}`)
        return route.fulfill({
          json: {
            ...order.customer,
            ...scope,
            schema_version: 1,
            roles: ['customer'],
            profile: {
              contact: 'Mara Lind <mara.lind@atlas.example>',
              currency: 'EUR',
              language: 'de',
              payment_days: 30,
              address,
              delivery_address: address,
            },
          },
        });
      if (method === 'GET' && path === '/v1/documents/mail') {
        conversation.push(url.search);
        return route.fulfill({ json: { items: [] } });
      }
      if (method === 'POST' && path === '/v1/documents/mail/outbound') {
        const body = route.request().postDataJSON();
        sent.push(body);
        return route.fulfill({
          status: 201,
          json: {
            id: id(5107),
            direction: 'outbound',
            state: 'sent',
            message_id: '<synthetic@example>',
            from: 'sales@example.com',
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
      }
      if (method === 'GET' && path === '/v1/documents/categories')
        return route.fulfill({ json: [] });
      if (
        method === 'GET' &&
        path === `/v1/inventory/sales-orders/${orderId}/shipments`
      )
        return route.fulfill({
          json: {
            sales_order_id: orderId,
            lines: [
              {
                line_id: lineId,
                sku: 'NM-1000',
                product_revision: 'A',
                ordered: ea('2'),
                shipped: ea('2'),
                ready: ea('0'),
                outstanding: ea('0'),
              },
            ],
            shipments: [
              {
                ...order.fulfillment.shipments[0],
                sales_order_id: orderId,
                shipped_by: id(5108),
                lines: [{ ...shipped, ordered: ea('2') }],
              },
            ],
          },
        });
      // No documents at this order: Documents names the record as missing.
      if (method === 'GET' && path === '/v1/documents')
        return route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          json: {
            type: 'about:blank',
            title: 'Not Found',
            status: 404,
            detail: 'Resource not found',
          },
        });
      return undefined;
    },
  );
  await page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, detail);
  return { sent, conversation, unexpected, main: page.getByRole('main') };
}

test('fixture: a shipped order reads as fulfilled and sends its confirmation and delivery note to the customer', async ({
  page,
  baseURL,
}) => {
  const { sent, conversation, unexpected, main } = await serve(page, baseURL, {
    order,
    counted: false,
  });

  const supply = main.getByRole('region', { name: 'Supply' });
  await expect(supply.getByText('Fulfilled')).toBeVisible();
  await expect(supply).toContainText('Ordered by the customer2 EA');
  await expect(supply).toContainText('Shipped2 EA');
  await expect(supply).toContainText('Still needed0 EA');
  await expect(supply).not.toContainText('Fully reserved');

  // The conversation at the order is read by reference.
  await expect
    .poll(() => conversation)
    .toContain(`?limit=50&reference=sales-order%3A${orderId}`);
  await main.getByRole('button', { name: 'Send to customer' }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Send order confirmation SO-00000002',
  });
  await expect(dialog).toContainText('mara.lind@atlas.example');
  await expect(dialog.getByLabel('Subject')).toHaveValue(
    'Auftragsbestätigung SO-00000002',
  );
  await dialog.getByRole('button', { name: 'Send mail' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Sent to mara.lind@atlas.example.' }),
  ).toBeVisible();
  const record = { kind: 'sales-order', id: orderId };
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    to: ['mara.lind@atlas.example'],
    attachments: [record],
    about: record,
    purpose: 'sales',
    references: [
      { ...record, number: 'SO-00000002' },
      { kind: 'partner', id: customerId },
    ],
  });

  // Documents prints the delivery note from Sales: nothing is stored first.
  await main
    .getByRole('button', { name: 'Send delivery note DN-00000002' })
    .click();
  const note = page.getByRole('dialog', {
    name: 'Send delivery note DN-00000002',
  });
  await expect(note).toContainText('DN-00000002.pdf');
  await note.getByRole('button', { name: 'Send mail' }).click();
  await expect(note).toHaveCount(0);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({
    attachments: [
      { ...record, print: 'delivery-note', shipment_id: shipmentId },
    ],
    about: record,
  });

  await expect(
    main.getByText('No documents for this record yet.'),
  ).toBeVisible();
  await expect(main).not.toContainText(
    'The document or its record link is unavailable',
  );
  expect(unexpected).toEqual([]);
});

test('fixture: the supply panel reads ordered and shipped from Inventory', async ({
  page,
  baseURL,
}) => {
  // Without Sales' fulfillment the panel still knows the line is done.
  const { fulfillment: _, ...unshipped } = order;
  const { unexpected, main } = await serve(page, baseURL, {
    order: unshipped,
    counted: true,
  });
  const supply = main.getByRole('region', { name: 'Supply' });
  await expect(supply.getByText('Fulfilled')).toBeVisible();
  await expect(supply).toContainText('Ordered by the customer2 EA');
  await expect(supply).toContainText('Shipped2 EA');
  await expect(supply).toContainText('Still needed0 EA');
  expect(unexpected).toEqual([]);
});
