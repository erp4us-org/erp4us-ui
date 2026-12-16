import { actorName } from './actor-name';
import { readBoundedJson } from './bounded-json';
import {
  isPurchaseOrder,
  isPurchaseRecordId,
  type PurchaseOrder,
} from './purchase-batch-api';

export const purchaseDirectoryRoute = '/purchase-orders';

const purchaseOrderNumberPattern = /^PO-[0-9]{8,19}(?![\s\S])/;
export const isPurchaseOrderNumber = (value: string) =>
  purchaseOrderNumberPattern.test(value);
export const purchaseSupplierCodePattern = /^[A-Z0-9-]{1,32}(?![\s\S])/;
export const purchaseSkuPattern = /^[A-Z0-9-]{1,64}(?![\s\S])/;

export function purchaseOrderSelector(reference: string) {
  if (purchaseOrderNumberPattern.test(reference))
    return { purchase_order_number: reference };
  if (isPurchaseRecordId(reference))
    return { purchase_order_id: reference.toLowerCase() };
  return null;
}

export interface PurchaseDirectoryFilters {
  purchase_order_number?: string;
  purchase_order_id?: string;
  supplier_id?: string;
  supplier_code?: string;
  sku?: string;
  state?: 'issued';
}

type ReceiptObservation =
  | { state: 'unknown' }
  | {
      state: 'observed';
      receivedPieces: string;
      sequence: number;
      projectedAt: string;
    };

interface ReceiptEvidence {
  purchase_line_id: string;
  observation: ReceiptObservation;
}

export interface DirectoryOrder {
  planId: string;
  batchId: string;
  issuedAt: string;
  // Who issued the batch, and their name when Procurement recorded one
  // (erp4us#699); absent on older batches.
  issuedBy: string | null;
  issuedByName: string | null;
  currency: 'EUR';
  number: string | null;
  order: PurchaseOrder;
  evidence: ReadonlyMap<string, ReceiptObservation>;
}

type DirectoryRead =
  | {
      kind: 'ready';
      items: readonly DirectoryOrder[];
      nextCursor: string | null;
    }
  | { kind: 'denied' | 'rejected' | 'unavailable' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function decodeReceipt(entry: unknown): ReceiptEvidence | null {
  if (!isRecord(entry) || !isPurchaseRecordId(entry['purchase_line_id']))
    return null;
  const {
    purchase_line_id,
    state,
    received_pieces,
    through_receipt_sequence,
    projected_at,
  } = entry;
  if (
    state === 'unknown' &&
    received_pieces === null &&
    through_receipt_sequence === null &&
    projected_at === null
  )
    return { purchase_line_id, observation: { state } };

  if (
    state !== 'observed' ||
    typeof received_pieces !== 'string' ||
    !/^[1-9][0-9]*(?![\s\S])/.test(received_pieces) ||
    typeof through_receipt_sequence !== 'number' ||
    !Number.isInteger(through_receipt_sequence) ||
    through_receipt_sequence < 1 ||
    through_receipt_sequence > 4294967295 ||
    !timestamp(projected_at)
  )
    return null;
  return {
    purchase_line_id,
    observation: {
      state,
      receivedPieces: received_pieces,
      sequence: through_receipt_sequence,
      projectedAt: projected_at,
    },
  };
}

function decodeOrder(row: unknown): DirectoryOrder | null {
  if (!isRecord(row)) return null;
  const {
    plan_id,
    batch_id,
    issued_at,
    issued_by,
    issued_by_name,
    state,
    currency,
    purchase_order_number,
    order,
    receipt_evidence,
  } = row;
  if (
    !isPurchaseRecordId(plan_id) ||
    !isPurchaseRecordId(batch_id) ||
    !timestamp(issued_at) ||
    state !== 'issued' ||
    currency !== 'EUR' ||
    (purchase_order_number !== null &&
      (typeof purchase_order_number !== 'string' ||
        !purchaseOrderNumberPattern.test(purchase_order_number))) ||
    !isPurchaseOrder(order) ||
    order.lines.length > 32 ||
    !Array.isArray(receipt_evidence) ||
    receipt_evidence.length !== order.lines.length
  )
    return null;
  const evidence = new Map<string, ReceiptObservation>();
  const lineIds = new Set(order.lines.map((line) => line.purchase_line_id));
  if (lineIds.size !== order.lines.length) return null;
  for (const raw of receipt_evidence) {
    const receipt = decodeReceipt(raw);
    if (!receipt || !lineIds.delete(receipt.purchase_line_id)) return null;
    evidence.set(receipt.purchase_line_id, receipt.observation);
  }
  return {
    planId: plan_id,
    batchId: batch_id,
    issuedAt: issued_at,
    issuedBy: isPurchaseRecordId(issued_by) ? issued_by : null,
    issuedByName: actorName(issued_by_name),
    currency,
    number: purchase_order_number,
    order,
    evidence,
  };
}

export async function readPurchaseDirectory(
  headers: Record<string, string>,
  signal: AbortSignal,
  filters: PurchaseDirectoryFilters,
  after: string | null,
  limit: number,
): Promise<DirectoryRead> {
  const query = new URLSearchParams({ ...filters, limit: String(limit) });
  if (after) query.set('after', after);
  try {
    const response = await fetch(`/v1/procurement/purchase-orders?${query}`, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 400) return { kind: 'rejected' };
    if (response.status === 200) {
      const page = await readBoundedJson(response, 1024 * 1024);
      if (!isRecord(page)) return { kind: 'unavailable' };
      const cursor = page['next_cursor'];
      const rows = page['items'];
      if (
        Array.isArray(rows) &&
        rows.length <= limit &&
        (cursor === null ||
          (typeof cursor === 'string' &&
            cursor.length === 73 &&
            cursor !== after &&
            rows.length === limit))
      ) {
        const items: DirectoryOrder[] = [];
        const seen = new Set<string>();
        for (const row of rows) {
          const item = decodeOrder(row);
          if (
            !item ||
            seen.has(item.order.purchase_order_id) ||
            (filters.purchase_order_number &&
              item.number !== filters.purchase_order_number) ||
            (filters.purchase_order_id &&
              item.order.purchase_order_id !== filters.purchase_order_id) ||
            (filters.supplier_id &&
              item.order.supplier.id !== filters.supplier_id) ||
            (filters.supplier_code &&
              item.order.supplier.code !== filters.supplier_code) ||
            (filters.sku &&
              !item.order.lines.some((line) => line.sku === filters.sku))
          )
            return { kind: 'unavailable' };
          items.push(item);
          seen.add(item.order.purchase_order_id);
        }
        return { kind: 'ready', items, nextCursor: cursor };
      }
    }
  } catch {
    // Transport failures and malformed owner responses cannot resolve this read.
  }
  return { kind: 'unavailable' };
}
