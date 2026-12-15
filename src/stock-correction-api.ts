import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';
import {
  ownerRead,
  ownerRequest,
  ownerWrite,
  type OwnerRead,
  type OwnerWrite,
} from './owner-client';

// Inventory stock corrections (erp4us#683): what a count would book, the
// booking guarded by the expected stock, and an article's history.
export const stockCorrectionRoute = '/stock/corrections';
const path = '/v1/inventory/stock-corrections';
export const stockSku = /^[A-Z0-9-]{1,32}$/;
export const stockRevision = /^[A-Za-z0-9._-]{1,32}$/;
export const countedPieces = /^(?:0|[1-9][0-9]{0,5}|1000000)$/;

/** An order line that gets found pieces or gives reserved pieces back. */
export interface CorrectionLine {
  orderId: string;
  deliveryDate: string | null;
  quantity: string;
}
export interface CorrectionOutcome {
  sku: string;
  revision: string | null;
  // Whole EA as text; `difference` carries its sign.
  expected: string;
  counted: string;
  difference: string;
  available: string;
  allocations: CorrectionLine[];
  withdrawals: CorrectionLine[];
}
export interface StockCorrection extends CorrectionOutcome {
  id: string;
  reason: string;
  recordedAt: string;
  recordedBy: string;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const pieces = (value: unknown, pattern = /^(?:0|[1-9][0-9]{0,9})$/) =>
  record(value) &&
  value['unit'] === 'EA' &&
  typeof value['value'] === 'string' &&
  pattern.test(value['value'])
    ? value['value']
    : null;

function lines(value: unknown): CorrectionLine[] | null {
  if (!Array.isArray(value) || value.length > 500) return null;
  const decoded = value.map((line) => {
    if (!record(line)) return null;
    const { sales_order_id: order, delivery_date: date } = line;
    const quantity = pieces(line['quantity'], /^[1-9][0-9]{0,6}$/);
    return typeof order === 'string' &&
      isArticleId(order) &&
      (date === null ||
        (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))) &&
      quantity
      ? { orderId: order.toLowerCase(), deliveryDate: date, quantity }
      : null;
  });
  return decoded.every(Boolean) ? (decoded as CorrectionLine[]) : null;
}

function decodeOutcome(value: unknown): CorrectionOutcome | null {
  if (!record(value)) return null;
  const { sku, product_revision: revision } = value;
  const expected = pieces(value['expected']);
  const counted = pieces(value['counted'], countedPieces);
  const available = pieces(value['available']);
  const difference = pieces(value['difference'], /^(?:0|-?[1-9][0-9]{0,6})$/);
  const allocations = lines(value['allocations']);
  const withdrawals = lines(value['withdrawals']);
  if (
    typeof sku !== 'string' ||
    !stockSku.test(sku) ||
    (revision !== null &&
      (typeof revision !== 'string' || !stockRevision.test(revision))) ||
    expected === null ||
    counted === null ||
    available === null ||
    difference === null ||
    !allocations ||
    !withdrawals
  )
    return null;
  return {
    sku,
    revision: revision as string | null,
    expected,
    counted,
    difference,
    available,
    allocations,
    withdrawals,
  };
}

function decodeCorrection(value: unknown): StockCorrection | null {
  const outcome = decodeOutcome(value);
  if (!outcome || !record(value)) return null;
  const { correction_id: id, reason, recorded_at: at, recorded_by: by } = value;
  return typeof id === 'string' &&
    isArticleId(id) &&
    typeof reason === 'string' &&
    reason.length > 0 &&
    typeof at === 'string' &&
    !Number.isNaN(Date.parse(at)) &&
    typeof by === 'string' &&
    isArticleId(by)
    ? {
        ...outcome,
        id: id.toLowerCase(),
        reason,
        recordedAt: at,
        recordedBy: by.toLowerCase(),
      }
    : null;
}

const call = (headers: Record<string, string>, signal: AbortSignal) => ({
  headers,
  signal,
  limit: 1024 * 1024,
});

/** What counting `counted` pieces would book now; nothing is written.
 * `refused` (409): the company has no warehouse, or warehouse work holds
 * pieces that would have to be taken back. */
export async function previewStockCorrection(
  sku: string,
  revision: string | null,
  counted: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerRead<CorrectionOutcome> | { kind: 'refused' }> {
  const query = new URLSearchParams({ sku, counted });
  if (revision) query.set('product_revision', revision);
  try {
    const response = await ownerRequest(
      `${path}/preview?${query}`,
      call(headers, signal),
    );
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      return response.status === 409
        ? { kind: 'refused' }
        : response.status === 401 || response.status === 403
          ? { kind: 'denied' }
          : { kind: 'unavailable' };
    }
    const value = decodeOutcome(await readBoundedJson(response, 1024 * 1024));
    return value ? { kind: 'ok', value } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** The article's booked corrections, newest first. */
export function readStockCorrections(
  sku: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerRead<StockCorrection[]>> {
  return ownerRead(
    `${path}?${new URLSearchParams({ sku })}`,
    call(headers, signal),
    (value) => {
      if (!record(value) || !Array.isArray(value['items'])) return null;
      const items = value['items'].map(decodeCorrection);
      return items.every(Boolean) ? (items as StockCorrection[]) : null;
    },
  );
}

/** Book the count. `conflict` when the stock is no longer `expected` (or no
 * warehouse); `invalid` when the count equals the expected stock. The
 * command ID makes a repeat return the same correction. */
export function bookStockCorrection(
  command: {
    command_id: string;
    sku: string;
    product_revision: string | null;
    counted: string;
    expected: string;
    reason: string;
  },
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerWrite<StockCorrection>> {
  const { product_revision: revision, counted, expected, ...rest } = command;
  return ownerWrite(
    path,
    {
      ...rest,
      ...(revision ? { product_revision: revision } : {}),
      counted: { value: counted, unit: 'EA' },
      expected: { value: expected, unit: 'EA' },
    },
    { ...call(headers, signal), timeout: 20000 },
    decodeCorrection,
  );
}
