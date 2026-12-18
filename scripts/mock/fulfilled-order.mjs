import { articles, customer } from './novamotion.mjs';
import { syntheticPdf } from './quotations.mjs';

// A single-line order that shipped in full (erp4us-ui#515): Sales reports
// 2 ordered, 2 shipped, 0 open, while Inventory has lowered the line's
// requested quantity with the shipment to 0. Synthetic only.
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const eur = (amount) => ({ amount, currency: 'EUR' });
const ea = (value) => ({ value, unit: 'EA' });
export const fulfilledOrderId = id(27601);
const motorLine = id(27602);
const shipmentId = id(27603);
const shipmentsPath = `/v1/inventory/sales-orders/${fulfilledOrderId}/shipments`;
const reservationPath = `/v1/inventory/reservations/${fulfilledOrderId}/${motorLine}`;
const notePath = `/v1/sales/orders/${fulfilledOrderId}/shipments/${shipmentId}/delivery-note`;

export const fulfilledOrderPermission = (method, path) =>
  method !== 'GET'
    ? null
    : path === shipmentsPath || path === reservationPath
      ? 'inventory.reservation.read'
      : path === notePath
        ? 'sales.order.read'
        : null;

export function createFulfilledOrderScenario(actor) {
  const motor = articles.find(({ sku }) => sku === 'NM-MOTOR-24');
  const shippedAt = '2026-12-16T13:20:00Z';
  const line = {
    line_id: motorLine,
    sku: motor.sku,
    product_revision: 'A',
    quantity: ea('2'),
    shipped_total: ea('2'),
  };
  const order = {
    id: fulfilledOrderId,
    customer,
    status: 'confirmed',
    revision: 2,
    currency: 'EUR',
    lines: [
      {
        id: motorLine,
        name: motor.name,
        sku: motor.sku,
        product_revision: 'A',
        quantity: ea('2'),
        unit_price: { ...eur('149'), per: ea('1') },
        net: eur('298.00'),
      },
    ],
    subtotal: eur('298.00'),
    total: eur('298.00'),
    delivery_date: '2026-12-17',
    fulfillment: {
      status: 'shipped',
      lines: [
        {
          line_id: motorLine,
          ordered: ea('2'),
          shipped: ea('2'),
          open: ea('0'),
        },
      ],
      shipments: [
        {
          shipment_id: shipmentId,
          delivery_note_number: 'DN-00000041',
          shipped_at: shippedAt,
          lines: [line],
        },
      ],
    },
  };
  const entry = { order_number: 'SO-00000009', order };
  const handle = (method, path) => {
    if (path === reservationPath)
      return {
        status: 200,
        json: {
          order_id: fulfilledOrderId,
          line_id: motorLine,
          warehouse_id: id(1),
          sku: motor.sku,
          product_revision: 'A',
          unit: 'EA',
          // Inventory counts down `requested` with each shipment and
          // reports what was ordered and shipped (inventory-v1 1.21).
          requested: '0',
          reserved: '0',
          outstanding: '0',
          ordered: '2',
          shipped: '2',
          source_event_id: id(27604),
        },
      };
    if (path === shipmentsPath)
      return {
        status: 200,
        json: {
          sales_order_id: fulfilledOrderId,
          lines: [
            {
              line_id: motorLine,
              sku: motor.sku,
              product_revision: 'A',
              ordered: ea('2'),
              shipped: ea('2'),
              ready: ea('0'),
              outstanding: ea('0'),
            },
          ],
          shipments: [
            {
              shipment_id: shipmentId,
              sales_order_id: fulfilledOrderId,
              delivery_note_number: 'DN-00000041',
              shipped_at: shippedAt,
              shipped_by: actor,
              lines: [{ ...line, ordered: ea('2') }],
            },
          ],
        },
      };
    if (path === notePath)
      return {
        name: 'DN-00000041',
        pdf: syntheticPdf([
          'Delivery note DN-00000041 (synthetic)',
          `Order ${entry.order_number}`,
          `${customer.code} - ${customer.name}`,
          '',
          `${motor.name} ${motor.sku}: ordered 2 EA, delivered 2 EA, open 0 EA`,
        ]),
      };
    return { status: 404, json: { code: 'not_found' } };
  };
  return { entry, handle };
}
