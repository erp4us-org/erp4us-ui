import { positivePieces } from './order-admission-api';
import { receiptId } from './purchase-receipt-api';
import { isDirectoryId, isOrderNumber, salesLineValues } from './sales-api';
import {
  warehouseItemRevision,
  warehouseRequest,
  warehouseSku,
} from './warehouse-api';

export function partialOrderPath(id: string) {
  return `/v1/sales/partial-orders/${id}`;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodeLine(raw: unknown) {
  if (!object(raw)) return null;
  const { id, sku, product_revision, name } = raw;
  // Either `unit` + `pieces` or an exact `quantity` (erp4us#648).
  const values = salesLineValues(raw);
  const pieces = values?.pieces;
  const unit = values?.unit;
  return receiptId(id) &&
    typeof sku === 'string' &&
    warehouseSku.test(sku) &&
    typeof product_revision === 'string' &&
    warehouseItemRevision.test(product_revision) &&
    typeof name === 'string' &&
    positivePieces(pieces) &&
    unit === 'EA'
    ? ({ id, sku, product_revision, name, pieces, unit } as const)
    : null;
}

export type PartialOrderLine = NonNullable<ReturnType<typeof decodeLine>>;

export function decodePartialOrder(raw: unknown, id: string) {
  if (!object(raw)) return null;
  const { status, revision, shipment_terms, order_number, customer, lines } =
    raw;
  if (
    raw['id'] !== id ||
    shipment_terms !== 'partial-delivery' ||
    !object(customer) ||
    typeof customer['code'] !== 'string' ||
    typeof customer['name'] !== 'string' ||
    !Array.isArray(lines) ||
    lines.length < 2 ||
    lines.length > 8
  )
    return null;
  const decoded = new Map<string, PartialOrderLine>();
  for (const rawLine of lines) {
    const line = decodeLine(rawLine);
    if (!line || decoded.has(line.id)) return null;
    decoded.set(line.id, line);
  }
  const snapshot = {
    id,
    customer: {
      id: isDirectoryId(customer['id']) ? customer['id'] : undefined,
      code: customer['code'],
      name: customer['name'],
    },
    lines: [...decoded.values()],
  };
  if (status === 'confirmed' && revision === 2 && isOrderNumber(order_number))
    return { ...snapshot, status, revision, orderNumber: order_number };
  if (status === 'draft' && revision === 1 && order_number === undefined)
    return { ...snapshot, status, revision, orderNumber: null };
  return null;
}

export type PartialOrder = NonNullable<ReturnType<typeof decodePartialOrder>>;

export function readPartialOrder(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return warehouseRequest(partialOrderPath(id), headers, signal, (raw) =>
    decodePartialOrder(raw, id),
  );
}

export const partialOrderLimits = { min: 2, max: 8 } as const;
export const partialPieces = /^(?:[1-9][0-9]{0,2}|1000)$/;

export interface PartialLineInput {
  sku: string;
  product_revision: string;
  pieces: string;
}

/** Saves an unnumbered draft with explicit partial-delivery terms. The
 * client-generated ID makes an exact retry return the saved draft. */
export function createPartialOrder(
  command: { id: string; customer_id: string; lines: PartialLineInput[] },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return warehouseRequest(
    '/v1/sales/partial-orders',
    headers,
    signal,
    (raw) => {
      const order = decodePartialOrder(raw, command.id);
      // The owner must echo the requested customer and lines as a draft.
      const key = (line: PartialLineInput) =>
        `${line.sku}|${line.product_revision}|${line.pieces}`;
      const requested = command.lines.map(key).sort();
      const echoed = order?.lines.map(key).sort() ?? [];
      return order?.status === 'draft' &&
        order.customer.id === command.customer_id &&
        echoed.length === requested.length &&
        echoed.every((line, index) => line === requested[index])
        ? order
        : null;
    },
    {
      method: 'POST',
      body: {
        id: command.id,
        customer_id: command.customer_id,
        shipment_terms: 'partial-delivery',
        lines: command.lines.map(({ sku, product_revision, pieces }) => ({
          sku,
          product_revision,
          quantity: { value: pieces, unit: 'EA' },
        })),
      },
    },
  );
}

/** Freezes the lines and allocates the order number in one owner step. */
export function confirmPartialOrder(
  order: PartialOrder,
  commandId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return warehouseRequest(
    `${partialOrderPath(order.id)}/confirmation`,
    headers,
    signal,
    (raw) => {
      const confirmed = decodePartialOrder(raw, order.id);
      return confirmed?.status === 'confirmed' &&
        confirmed.lines.length === order.lines.length &&
        confirmed.lines.every((line) => {
          const draft = order.lines.find(({ id }) => id === line.id);
          return (
            draft !== undefined &&
            line.sku === draft.sku &&
            line.product_revision === draft.product_revision &&
            line.pieces === draft.pieces
          );
        })
        ? confirmed
        : null;
    },
    {
      method: 'POST',
      body: { command_id: commandId, expected_revision: order.revision },
    },
  );
}
