import { articles, customer } from './novamotion.mjs';
import { syntheticPdf } from './quotations.mjs';

// An order for two packaging stations, a serial-numbered machine (erp4us#687):
// Inventory asks for one serial number per unit, refuses a number that already
// shipped, and Sales lists the numbers on the delivery note.
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const eur = (amount) => ({ amount, currency: 'EUR' });
const ea = (value) => ({ value, unit: 'EA' });
const orderId = id(27501);
const machineLine = id(27502);
const shipmentsPath = `/v1/inventory/sales-orders/${orderId}/shipments`;
const notePath = new RegExp(
  `^/v1/sales/orders/${orderId}/shipments/([^/]+)/delivery-note$`,
);
// Shipped before with another order.
const alreadyShipped = ['PS-2026-0007'];

export const serialShippingPermission = (method, path) =>
  path === shipmentsPath
    ? method === 'POST'
      ? 'inventory.shipment.write'
      : 'inventory.reservation.read'
    : method === 'GET' && notePath.test(path)
      ? 'sales.order.read'
      : null;

const valid = (serial) =>
  typeof serial === 'string' &&
  serial.length <= 64 &&
  /^\S(?:[^\x00-\x1f\x7f]*\S)?$/.test(serial);

export function createSerialShippingScenario(
  actor,
  actorName,
  articleVersions,
) {
  const machine = articles.find(({ sku }) => sku === 'NM-PACKER');
  const releases = articleVersions?.shippedReleases(machine.id);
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
        ...(releases ? { article_version: releases[0] } : {}),
        quantity: ea('2'),
        unit_price: { ...eur('48900'), per: ea('1') },
        net: eur('97800.00'),
      },
    ],
    subtotal: eur('97800.00'),
    total: eur('97800.00'),
    fulfillment: {
      status: 'not_shipped',
      lines: [
        {
          line_id: machineLine,
          ordered: ea('2'),
          shipped: ea('0'),
          open: ea('2'),
        },
      ],
      shipments: [],
    },
  };
  const entry = { order_number: 'SO-00000006', order };
  const inventory = [];
  const shipped = () => order.fulfillment.lines[0].shipped.value;
  const view = () => ({
    sales_order_id: orderId,
    lines: [
      {
        line_id: machineLine,
        sku: machine.sku,
        product_revision: null,
        ordered: ea('2'),
        shipped: ea(shipped()),
        ready: ea(String(2 - Number(shipped()))),
        outstanding: ea('0'),
        ...(machine.commercial?.serial_numbered
          ? { serial_numbered: true }
          : {}),
      },
    ],
    shipments: inventory,
  });
  const ship = (body, at = new Date()) => {
    const repeated = inventory.find(
      ({ shipment_id }) => shipment_id === body?.command_id,
    );
    if (repeated) return { status: 200, json: repeated };
    const [line] = body?.lines ?? [];
    const count = Number(line?.quantity?.value);
    const ready = 2 - Number(shipped());
    if (
      body?.lines?.length !== 1 ||
      line.line_id !== machineLine ||
      !Number.isInteger(count) ||
      count < 1
    )
      return { status: 400, json: { code: 'invalid_command' } };
    if (count > ready) return { status: 422, json: { code: 'over_shipment' } };
    const serials = (line.serial_numbers ?? []).map((serial) =>
      typeof serial === 'string' ? serial.trim() : serial,
    );
    if (!serials.every(valid) || new Set(serials).size !== serials.length)
      return { status: 400, json: { code: 'invalid_command' } };
    const numbered = machine.commercial?.serial_numbered === true;
    if (numbered ? serials.length !== count : serials.length)
      return {
        status: 422,
        json: {
          status: 422,
          detail: numbered
            ? 'Enter one serial number per unit'
            : 'This article has no serial numbers',
        },
      };
    const taken = serials.find(
      (serial) =>
        alreadyShipped.includes(serial) ||
        inventory.some(({ lines }) =>
          lines.some(({ serials: known = [] }) =>
            known.some(({ serial_number }) => serial_number === serial),
          ),
        ),
    );
    if (taken)
      return {
        status: 409,
        json: {
          status: 409,
          detail: `Serial number ${taken} was already shipped for this article`,
        },
      };
    const total = String(Number(shipped()) + count);
    const shipment = {
      shipment_id: body.command_id,
      sales_order_id: orderId,
      delivery_note_number: `DN-${String(31 + inventory.length).padStart(8, '0')}`,
      shipped_at: at.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      shipped_by: actor,
      ...(actorName ? { shipped_by_name: actorName } : {}),
      lines: [
        {
          line_id: machineLine,
          sku: machine.sku,
          product_revision: null,
          quantity: ea(String(count)),
          shipped_total: ea(total),
          ordered: ea('2'),
          ...(releases
            ? {
                versions: releases
                  .slice(Number(shipped()), Number(total))
                  .map((article_version) => ({
                    article_version,
                    quantity: ea('1'),
                  })),
              }
            : {}),
          ...(serials.length
            ? {
                serials: serials.map((serial) => ({ serial_number: serial })),
              }
            : {}),
        },
      ],
    };
    inventory.push(shipment);
    // Sales learns the shipment from Inventory's event.
    const fulfillment = order.fulfillment;
    fulfillment.lines[0] = {
      ...fulfillment.lines[0],
      shipped: ea(total),
      open: ea(String(2 - Number(total))),
    };
    fulfillment.status = total === '2' ? 'shipped' : 'partly_shipped';
    fulfillment.shipments.push({
      shipment_id: shipment.shipment_id,
      delivery_note_number: shipment.delivery_note_number,
      shipped_at: shipment.shipped_at,
      lines: shipment.lines.map(
        ({ ordered: _ordered, versions: _versions, ...rest }) => rest,
      ),
    });
    return { status: 201, json: shipment };
  };
  const handle = (method, path, body) => {
    if (path === shipmentsPath)
      return method === 'POST' ? ship(body) : { status: 200, json: view() };
    const note = notePath.exec(path);
    const shipment = order.fulfillment.shipments.find(
      ({ shipment_id }) => shipment_id === note?.[1],
    );
    if (!shipment) return { status: 404, json: { code: 'not_found' } };
    return {
      name: shipment.delivery_note_number,
      pdf: syntheticPdf([
        `Delivery note ${shipment.delivery_note_number} (synthetic)`,
        `Order ${entry.order_number}`,
        '',
        ...shipment.lines.flatMap((line) => [
          `${machine.name} ${machine.sku}: ${line.quantity.value} EA`,
          ...(line.serials
            ? [
                `S/N: ${line.serials.map(({ serial_number }) => serial_number).join(', ')}`,
              ]
            : []),
        ]),
      ]),
    };
  };
  if (releases)
    ship(
      {
        command_id: id(27503),
        lines: [
          {
            line_id: machineLine,
            quantity: ea('2'),
            serial_numbers: ['PS-2026-0011', 'PS-2026-0012'],
          },
        ],
      },
      new Date('2026-12-04T10:30:00Z'),
    );
  return { entry, handle, shipments: () => inventory };
}
