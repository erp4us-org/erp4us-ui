import { articles, customer } from './novamotion.mjs';

// An order with a machine and on-site hours (erp4us#684): the service line is
// never shipped; Sales marks it done.
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const eur = (amount) => ({ amount, currency: 'EUR' });
const ea = (value) => ({ value, unit: 'EA' });
const orderId = id(27301);
const machineLine = id(27302);
const serviceLine = id(27303);
export const serviceDonePermission = 'sales.order.service-done';
const donePath = new RegExp(
  `^/v1/sales/orders/${orderId}/service-lines/([^/]+)/done$`,
);

export const isServiceDone = (method, path) =>
  method === 'POST' &&
  /^\/v1\/sales\/orders\/[^/]+\/service-lines\//.test(path);

export function createServiceScenario(actor, motorVersion) {
  const machine = articles.find((item) => item.sku === 'NM-MOTOR-48');
  const order = {
    id: orderId,
    customer,
    status: 'confirmed',
    revision: 2,
    currency: 'EUR',
    lines: [
      {
        id: machineLine,
        name: machine.name,
        sku: machine.sku,
        ...(motorVersion
          ? { article_version: motorVersion }
          : { product_revision: 'A' }),
        quantity: ea('1'),
        unit_price: { ...eur('1890'), per: ea('1') },
        net: eur('1890.00'),
      },
      {
        id: serviceLine,
        name: 'Commissioning on site',
        sku: 'NM-SERVICE-COMM',
        quantity: { value: '2.5', unit: 'H' },
        unit_price: { ...eur('95.00'), per: { value: '1', unit: 'H' } },
        net: eur('237.50'),
      },
    ],
    subtotal: eur('2127.50'),
    total: eur('2127.50'),
    fulfillment: {
      status: 'not_shipped',
      lines: [
        {
          line_id: machineLine,
          ordered: ea('1'),
          shipped: ea('0'),
          open: ea('1'),
        },
      ],
      services: [
        {
          line_id: serviceLine,
          ordered: { value: '2.5', unit: 'H' },
          status: 'open',
        },
      ],
      shipments: [],
    },
  };
  const entry = { order_number: 'SO-00000004', order };
  const done = (path) => {
    const match = donePath.exec(path);
    if (!match) return { status: 404, json: { code: 'not_found' } };
    const service = order.fulfillment.services.find(
      ({ line_id }) => line_id === match[1],
    );
    if (!service)
      return match[1] === machineLine
        ? { status: 422, json: { code: 'not_a_service_line' } }
        : { status: 404, json: { code: 'not_found' } };
    if (service.status === 'open')
      Object.assign(service, {
        status: 'done',
        done_at: new Date().toISOString(),
        done_by: actor,
      });
    return { status: 200, json: order };
  };
  return { entry, done };
}
