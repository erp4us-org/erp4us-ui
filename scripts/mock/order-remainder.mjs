import { articles, customer } from './novamotion.mjs';

// A partly shipped order whose customer no longer wants the rest
// (erp4us#710): 2 of 3 motors shipped, the frame kit and the training hours
// are still open.
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const eur = (amount) => ({ amount, currency: 'EUR' });
const ea = (value) => ({ value, unit: 'EA' });
const hours = (value) => ({ value, unit: 'H' });
const orderId = id(27401);
const motorLine = id(27402);
const kitLine = id(27403);
const trainingLine = id(27404);
const remainderPath = `/v1/sales/orders/${orderId}/remainder-cancellation`;

export const isRemainderCancellation = (method, path) =>
  method === 'POST' &&
  /^\/v1\/sales\/orders\/[^/]+\/remainder-cancellation$/.test(path);

const line = (lineId, article, quantity, price) => ({
  id: lineId,
  name: article.name,
  sku: article.sku,
  product_revision: 'A',
  quantity: ea(quantity),
  unit_price: { ...eur(price), per: ea('1') },
  net: eur((Number(price) * Number(quantity)).toFixed(2)),
});

// Sales records the actor's name from the token with the step (erp4us#699).
export function createRemainderScenario(actor, actorName) {
  const order = {
    id: orderId,
    customer,
    status: 'confirmed',
    revision: 3,
    currency: 'EUR',
    lines: [
      line(motorLine, articles[0], '3', '420.00'),
      line(kitLine, articles[1], '2', '180.00'),
      {
        id: trainingLine,
        name: 'Operator training',
        sku: 'NM-SERVICE-TRAIN',
        quantity: hours('4'),
        unit_price: { ...eur('80.00'), per: hours('1') },
        net: eur('320.00'),
      },
    ],
    subtotal: eur('1940.00'),
    total: eur('1940.00'),
    fulfillment: {
      status: 'partly_shipped',
      lines: [
        {
          line_id: motorLine,
          ordered: ea('3'),
          shipped: ea('2'),
          open: ea('1'),
        },
        { line_id: kitLine, ordered: ea('2'), shipped: ea('0'), open: ea('2') },
      ],
      services: [
        { line_id: trainingLine, ordered: hours('4'), status: 'open' },
      ],
      shipments: [
        {
          shipment_id: id(27405),
          delivery_note_number: 'DN-00000011',
          shipped_at: '2026-12-10T09:15:00Z',
          lines: [
            {
              line_id: motorLine,
              sku: articles[0].sku,
              product_revision: 'A',
              quantity: ea('2'),
              shipped_total: ea('2'),
            },
          ],
        },
      ],
    },
  };
  const entry = { order_number: 'SO-00000005', order };
  const saved = new Map();
  const cancel = (path, body) => {
    if (path !== remainderPath)
      return { status: 404, json: { code: 'not_found' } };
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!reason || typeof body?.command_id !== 'string')
      return { status: 400, json: { code: 'invalid_command' } };
    if (saved.has(body.command_id)) return { status: 200, json: order };
    if (body.expected_revision !== order.revision)
      return { status: 409, json: { code: 'stale_revision' } };
    const { lines: goods, services } = order.fulfillment;
    const delivered = (lineId) => {
      const shipped = goods.find((item) => item.line_id === lineId);
      if (shipped) return shipped.shipped.value;
      const service = services.find((item) => item.line_id === lineId);
      return service?.status === 'done' ? service.ordered.value : '0';
    };
    const targets = order.lines.map((item) => {
      const named = body.lines?.find((wanted) => wanted.id === item.id);
      const to = body.lines
        ? (named?.quantity.value ?? item.quantity.value)
        : delivered(item.id);
      return { item, to };
    });
    if (
      targets.some(
        ({ item, to }) =>
          Number(to) < Number(delivered(item.id)) ||
          Number(to) > Number(item.quantity.value),
      )
    )
      return { status: 422, json: { code: 'below_delivered' } };
    const reduced = targets.filter(
      ({ item, to }) => Number(to) < Number(item.quantity.value),
    );
    const kept = targets.filter(({ to }) => Number(to) > 0);
    if (!reduced.length || !kept.length)
      return { status: 422, json: { code: 'nothing_to_cancel' } };
    order.revision += 1;
    order.reductions = [
      ...(order.reductions ?? []),
      {
        reason,
        reduced_at: new Date().toISOString(),
        reduced_by: actor,
        ...(actorName ? { reduced_by_name: actorName } : {}),
        revision: order.revision,
        lines: reduced.map(({ item, to }) => ({
          line_id: item.id,
          sku: item.sku,
          name: item.name,
          from: item.quantity,
          to: { value: to, unit: item.quantity.unit },
        })),
      },
    ];
    for (const { item, to } of reduced) {
      item.quantity = { value: to, unit: item.quantity.unit };
      item.net = eur((Number(item.unit_price.amount) * Number(to)).toFixed(2));
    }
    order.lines = kept.map(({ item }) => item);
    const ids = order.lines.map(({ id: lineId }) => lineId);
    order.fulfillment.lines = goods
      .filter((item) => ids.includes(item.line_id))
      .map((item) => {
        const ordered = order.lines.find(
          ({ id: lineId }) => lineId === item.line_id,
        ).quantity.value;
        return {
          ...item,
          ordered: ea(ordered),
          open: ea(String(Number(ordered) - Number(item.shipped.value))),
        };
      });
    order.fulfillment.services = services.filter((item) =>
      ids.includes(item.line_id),
    );
    const open = order.fulfillment.lines.some(
      ({ open: rest }) => rest.value !== '0',
    );
    order.fulfillment.status = open ? 'partly_shipped' : 'shipped';
    const total = order.lines
      .reduce((sum, item) => sum + Number(item.net.amount), 0)
      .toFixed(2);
    order.subtotal = eur(total);
    order.total = eur(total);
    saved.set(body.command_id, true);
    return { status: 200, json: order };
  };
  // The earlier delivery has no per-version evidence. Its original ordered
  // quantity survives a later reduction of the open remainder.
  const shipments = () => ({
    sales_order_id: orderId,
    lines: order.fulfillment.lines.map(
      ({ line_id, ordered, shipped, open }) => ({
        line_id,
        sku: order.lines.find((item) => item.id === line_id).sku,
        product_revision: 'A',
        ordered,
        shipped,
        ready: ea('0'),
        outstanding: open,
      }),
    ),
    shipments: order.fulfillment.shipments.map((delivery) => ({
      ...delivery,
      sales_order_id: orderId,
      lines: delivery.lines.map((item) => ({ ...item, ordered: ea('3') })),
    })),
  });
  return {
    entry,
    cancel,
    shipments,
    shipmentsPath: `/v1/inventory/sales-orders/${orderId}/shipments`,
  };
}
