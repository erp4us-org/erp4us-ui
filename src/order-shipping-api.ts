import { actorName } from './actor-name';
import { readBoundedJson } from './bounded-json';
import { readOwnerPdf } from './owner-pdf';

// Shipping a confirmed Sales order from its reservations (erp4us#641,
// Inventory 1.x / Sales 4.1.0): Inventory reports what can ship and records
// the shipment; Sales shows shipped and open quantities and prints the
// delivery note once it learned the shipment. A serial-numbered article ships
// with one serial number per unit (erp4us#687).
export const orderShippingGrants = {
  read: 'inventory.reservation.read',
  ship: 'inventory.shipment.write',
} as const;

/** Hours of a service line: above 0 through 1000, at most two decimals. */
export const isServiceHours = (value: string) =>
  /^(?:1000|[1-9]\d{0,2}(?:\.\d{1,2})?|0\.(?:[1-9]\d?|0[1-9]))$/.test(value);

const idPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (value: unknown): value is string =>
  typeof value === 'string' && idPattern.test(value);
// Sales directory IDs are UUIDs without Inventory's lower-case rule.
const isAnyId = (value: unknown): value is string =>
  typeof value === 'string' && idPattern.test(value.toLowerCase());
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isInstant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
const isNote = (value: unknown): value is string =>
  typeof value === 'string' && /^DN-\d{8}$/.test(value);

/** Whole pieces in EA, as text; `positive` refuses zero. */
function count(value: unknown, positive = false): string | null {
  return object(value) &&
    value['unit'] === 'EA' &&
    typeof value['value'] === 'string' &&
    (positive ? /^[1-9]\d{0,6}$/ : /^(?:0|[1-9]\d{0,6})$/).test(value['value'])
    ? value['value']
    : null;
}

function part(value: Record<string, unknown>) {
  const { sku, product_revision: revision } = value;
  return typeof sku === 'string' &&
    /^[A-Z0-9-]{1,32}$/.test(sku) &&
    (revision === null ||
      (typeof revision === 'string' && /^[A-Za-z0-9._-]{1,32}$/.test(revision)))
    ? { sku, revision: revision as string | null }
    : null;
}

/** A serial number as Inventory keeps it: 1 to 64 characters, no outer
 * spaces or control characters. */
export const isSerialNumber = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 64 &&
  /^\S(?:[^\x00-\x1f\x7f]*\S)?$/.test(value);

/** Serial numbers of a shipped line: absent, or one per unit, each unit an
 * object `{ serial_number }`. */
function serials(value: unknown, quantity: string | null): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || String(value.length) !== quantity) return null;
  const numbers = value.map((unit: unknown) =>
    object(unit) && isSerialNumber(unit['serial_number'])
      ? unit['serial_number']
      : null,
  );
  return numbers.every((number) => number !== null)
    ? (numbers as string[])
    : null;
}

type ShippedVersion = { id: string; label: string; pieces: string };

// Inventory reports the split for this shipment, not the cumulative quantity.
// Picking order says nothing about which serial number has which version.
function shippedVersions(
  value: unknown,
  quantity: string,
): ShippedVersion[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.length || value.length > +quantity)
    return null;
  const nil = '00000000-0000-0000-0000-000000000000';
  const versions: ShippedVersion[] = [];
  const ids = new Set<string>();
  const labels = new Set<string>();
  let article: string | undefined;
  let sum = 0;
  for (const entry of value) {
    if (!object(entry) || !object(entry['article_version'])) return null;
    const { article_id, version_id, label } = entry['article_version'];
    const pieces = count(entry['quantity'], true);
    if (
      !pieces ||
      +pieces > 1_000_000 ||
      !isId(article_id) ||
      article_id === nil ||
      (article !== undefined && article !== article_id) ||
      !isId(version_id) ||
      version_id === nil ||
      ids.has(version_id) ||
      typeof label !== 'string' ||
      label.length > 16 ||
      !/^v[1-9]\d*\.(?:0|[1-9]\d*)$/.test(label) ||
      labels.has(label)
    )
      return null;
    article = article_id;
    ids.add(version_id);
    labels.add(label);
    sum += +pieces;
    versions.push({ id: version_id, label, pieces });
  }
  return sum === +quantity ? versions : null;
}

function decodeShipmentLine(value: unknown, inventory: boolean) {
  if (!object(value) || !(inventory ? isId : isAnyId)(value['line_id']))
    return null;
  const key = part(value);
  const quantity = count(value['quantity'], true);
  const total = count(value['shipped_total'], true);
  const ordered = inventory ? count(value['ordered'], true) : null;
  const serialNumbers = serials(value['serials'], quantity);
  if (
    !key ||
    !serialNumbers ||
    quantity === null ||
    total === null ||
    +total < +quantity ||
    (inventory && (ordered === null || +ordered < +total))
  )
    return null;
  const versions = inventory
    ? shippedVersions(value['versions'], quantity)
    : [];
  if (!versions) return null;
  return {
    lineId: value['line_id'],
    ...key,
    versions,
    quantity,
    total,
    ordered,
    serialNumbers,
  };
}

export type ShipmentLine = NonNullable<ReturnType<typeof decodeShipmentLine>>;
export type Shipment = NonNullable<ReturnType<typeof decodeShipmentWith>>;

function decodeShipmentWith(
  value: unknown,
  orderId: string,
  inventory: boolean,
) {
  if (
    !object(value) ||
    !(inventory ? isId : isAnyId)(value['shipment_id']) ||
    (inventory && value['sales_order_id'] !== orderId) ||
    !isNote(value['delivery_note_number']) ||
    !isInstant(value['shipped_at']) ||
    !Array.isArray(value['lines']) ||
    !value['lines'].length ||
    value['lines'].length > 50
  )
    return null;
  const lines = value['lines'].map((line) =>
    decodeShipmentLine(line, inventory),
  );
  if (
    lines.some((line) => !line) ||
    new Set(lines.map((line) => line?.lineId.toLowerCase())).size !==
      lines.length
  )
    return null;
  return {
    id: value['shipment_id'],
    note: value['delivery_note_number'],
    shippedAt: value['shipped_at'],
    // Who shipped, as Inventory recorded it (erp4us#699); Sales' copy of a
    // shipment and older shipments have no actor.
    by: inventory && isId(value['shipped_by']) ? value['shipped_by'] : null,
    byName: inventory ? actorName(value['shipped_by_name']) : null,
    lines: lines as ShipmentLine[],
  };
}

export const decodeShipment = (value: unknown, orderId: string) =>
  decodeShipmentWith(value, orderId, true);

/** Match by delivery and line, never by SKU, array position or offered version. */
export function matchesShipment(sales: Shipment, stock: Shipment) {
  return (
    sales.id.toLowerCase() === stock.id &&
    sales.note === stock.note &&
    sales.lines.length === stock.lines.length &&
    sales.lines.every((line) =>
      stock.lines.some(
        (actual) =>
          line.lineId.toLowerCase() === actual.lineId &&
          line.sku === actual.sku &&
          line.revision === actual.revision &&
          line.quantity === actual.quantity &&
          line.total === actual.total,
      ),
    )
  );
}

const fulfillmentStates = ['not_shipped', 'partly_shipped', 'shipped'] as const;
export type FulfillmentStatus = (typeof fulfillmentStates)[number];

/** A service line of the order: never shipped, marked done in Sales. */
export interface ServiceLine {
  lineId: string;
  hours: string;
  done: { at: string; by: string | null } | null;
}

function decodeService(value: unknown): ServiceLine | null {
  if (!object(value) || !isAnyId(value['line_id'])) return null;
  const { ordered, status } = value;
  const hours =
    object(ordered) &&
    ordered['unit'] === 'H' &&
    typeof ordered['value'] === 'string' &&
    isServiceHours(ordered['value'])
      ? ordered['value']
      : null;
  if (!hours || (status !== 'open' && status !== 'done')) return null;
  if (status === 'open') return { lineId: value['line_id'], hours, done: null };
  if (!isInstant(value['done_at'])) return null;
  return {
    lineId: value['line_id'],
    hours,
    done: {
      at: value['done_at'],
      by: isAnyId(value['done_by']) ? value['done_by'] : null,
    },
  };
}

/** Sales' shipped and open quantities of a confirmed or cancelled order:
 * `lines` are the goods lines, `services` the service lines (erp4us#684).
 * `undefined` on the wire is "no fulfillment"; anything malformed fails the
 * whole order read. */
export function decodeFulfillment(value: unknown, lineIds: string[]) {
  const wire = object(value) ? (value['services'] ?? []) : null;
  const services = Array.isArray(wire) ? wire.map(decodeService) : null;
  if (
    !object(value) ||
    !fulfillmentStates.includes(value['status'] as FulfillmentStatus) ||
    !Array.isArray(value['lines']) ||
    !services ||
    services.length > 50 ||
    services.some((service) => !service || !lineIds.includes(service.lineId)) ||
    // An order of services only has no goods lines to ship.
    !(value['lines'].length || services.length) ||
    value['lines'].length > 50 ||
    !Array.isArray(value['shipments']) ||
    value['shipments'].length > 100
  )
    return null;
  const lines = value['lines'].map((line: unknown) => {
    if (!object(line) || !isAnyId(line['line_id'])) return null;
    const ordered = count(line['ordered'], true);
    const shipped = count(line['shipped']);
    const open = count(line['open']);
    return ordered !== null &&
      shipped !== null &&
      open !== null &&
      +shipped + +open <= +ordered
      ? { lineId: line['line_id'], ordered, shipped, open }
      : null;
  });
  const shipments = value['shipments'].map((shipment: unknown) =>
    decodeShipmentWith(shipment, '', false),
  );
  const ids = lines.map((line) => line?.lineId);
  if (
    lines.some((line) => !line || !lineIds.includes(line.lineId)) ||
    new Set(ids).size !== ids.length ||
    shipments.some((shipment) => !shipment) ||
    new Set(shipments.map((shipment) => shipment?.id.toLowerCase())).size !==
      shipments.length
  )
    return null;
  const status = value['status'] as FulfillmentStatus;
  const decoded = lines as NonNullable<(typeof lines)[number]>[];
  const anyShipped = decoded.some((line) => line.shipped !== '0');
  const anyOpen = decoded.some((line) => line.open !== '0');
  // The status must agree with the quantities it summarises.
  if (
    (status === 'not_shipped' && (anyShipped || shipments.length)) ||
    (status === 'shipped' && (anyOpen || !shipments.length)) ||
    (status === 'partly_shipped' && (!anyShipped || !shipments.length))
  )
    return null;
  return {
    status,
    lines: decoded,
    services: services as ServiceLine[],
    shipments: shipments as Shipment[],
  };
}
export type Fulfillment = NonNullable<ReturnType<typeof decodeFulfillment>>;

export function decodeOrderShipments(value: unknown, orderId: string) {
  if (
    !object(value) ||
    value['sales_order_id'] !== orderId ||
    !Array.isArray(value['lines']) ||
    value['lines'].length > 200 ||
    !Array.isArray(value['shipments']) ||
    value['shipments'].length > 100
  )
    return null;
  const lines = value['lines'].map((line: unknown) => {
    if (!object(line) || !isId(line['line_id'])) return null;
    const key = part(line);
    const ordered = count(line['ordered']);
    const shipped = count(line['shipped']);
    const ready = count(line['ready']);
    const outstanding = count(line['outstanding']);
    return key &&
      ordered !== null &&
      shipped !== null &&
      ready !== null &&
      outstanding !== null &&
      +shipped + +ready + +outstanding <= +ordered
      ? {
          lineId: line['line_id'],
          ...key,
          ordered,
          shipped,
          ready,
          outstanding,
          // Ship one serial number per unit (Master Data's article flag).
          serialNumbered: line['serial_numbered'] === true,
        }
      : null;
  });
  const shipments = value['shipments'].map((shipment: unknown) =>
    decodeShipment(shipment, orderId),
  );
  const ids = lines.map((line) => line?.lineId);
  if (
    lines.some((line) => !line) ||
    new Set(ids).size !== ids.length ||
    shipments.some((shipment) => !shipment) ||
    new Set(shipments.map((shipment) => shipment?.id)).size !== shipments.length
  )
    return null;
  return {
    lines: lines as NonNullable<(typeof lines)[number]>[],
    shipments: shipments as Shipment[],
  };
}
export type OrderShipments = NonNullable<
  ReturnType<typeof decodeOrderShipments>
>;
export type ShippableLine = OrderShipments['lines'][number];

export type ShippingRead =
  | { kind: 'ok'; value: OrderShipments }
  | { kind: 'denied' | 'missing' | 'unavailable' };
export type ShippingWrite =
  | { kind: 'ok'; value: Shipment }
  | {
      kind: 'denied' | 'missing' | 'conflict' | 'invalid' | 'unknown';
    }
  /** A serial number already shipped for the same article. */
  | { kind: 'serialTaken'; serial: string }
  /** Serial numbers do not match the articles (one per unit, or none). */
  | { kind: 'serialRefused' };

const shipmentsPath = (orderId: string) =>
  `/v1/inventory/sales-orders/${encodeURIComponent(orderId)}/shipments`;

export async function readOrderShipments(
  orderId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ShippingRead> {
  try {
    const response = await fetch(shipmentsPath(orderId), {
      headers: { ...headers, Accept: 'application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (!response.ok) return { kind: 'unavailable' };
    const value = decodeOrderShipments(
      await readBoundedJson(response, 512 * 1024),
      orderId,
    );
    return value ? { kind: 'ok', value } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Ship the given quantities. The command ID is also the shipment ID: a
 * repeat after a lost answer returns the recorded shipment. */
export async function shipOrder(
  orderId: string,
  commandId: string,
  lines: { lineId: string; quantity: string; serialNumbers?: string[] }[],
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ShippingWrite> {
  try {
    const response = await fetch(shipmentsPath(orderId), {
      method: 'POST',
      headers: {
        ...headers,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        command_id: commandId,
        lines: lines.map((line) => ({
          line_id: line.lineId,
          quantity: { value: line.quantity, unit: 'EA' },
          ...(line.serialNumbers?.length
            ? { serial_numbers: line.serialNumbers }
            : {}),
        })),
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 409 || response.status === 422) {
      // Inventory names serial number refusals in the problem detail.
      const detail = await problemDetail(response);
      const taken =
        /^Serial number (.+) was already shipped for this article$/.exec(
          detail,
        );
      if (response.status === 409 && taken)
        return { kind: 'serialTaken', serial: taken[1] };
      if (
        response.status === 422 &&
        (detail === 'Enter one serial number per unit' ||
          detail === 'This article has no serial numbers')
      )
        return { kind: 'serialRefused' };
      return { kind: response.status === 409 ? 'conflict' : 'invalid' };
    }
    if (response.status === 400) return { kind: 'invalid' };
    if (response.status !== 200 && response.status !== 201)
      return { kind: 'unknown' };
    const shipment = decodeShipment(
      await readBoundedJson(response, 256 * 1024),
      orderId,
    );
    // Only the shipment this command recorded, with exactly the sent lines.
    const sent = new Map(lines.map((line) => [line.lineId, line.quantity]));
    return shipment &&
      shipment.id === commandId &&
      shipment.lines.length === sent.size &&
      shipment.lines.every((line) => sent.get(line.lineId) === line.quantity)
      ? { kind: 'ok', value: shipment }
      : { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  }
}

async function problemDetail(response: Response) {
  try {
    const body = await readBoundedJson(response, 16 * 1024);
    return object(body) && typeof body['detail'] === 'string'
      ? body['detail']
      : '';
  } catch {
    return '';
  }
}

/** The delivery note Sales prints for one shipment; 404 until Sales has
 * learned the shipment from Inventory. */
export function readDeliveryNote(
  orderId: string,
  shipmentId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return readOwnerPdf(
    `/v1/sales/orders/${encodeURIComponent(orderId)}/shipments/${encodeURIComponent(shipmentId)}/delivery-note`,
    headers,
    signal,
  );
}
