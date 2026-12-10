import { readBoundedJson } from './bounded-json';
import { timestamp } from './material-shortages-api';
import { receiptPieces } from './purchase-receipt-api';

interface ReceiptStatusTarget {
  plan: string;
  order: string;
  line: string;
  ordered: string;
  issuedAt: string;
}

export type ReceiptStatusResult =
  | {
      kind: 'observed';
      ordered: string;
      received: string;
      open: string;
      sequence: number;
      projectedAt: string;
    }
  | { kind: 'unknown' | 'denied' | 'missing' | 'unavailable' | 'stale' };

function decodeStatus(
  value: unknown,
  target: ReceiptStatusTarget,
): ReceiptStatusResult {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).length !== 9 ||
    !('purchase_order_id' in value) ||
    value.purchase_order_id !== target.order ||
    !('purchase_line_id' in value) ||
    value.purchase_line_id !== target.line ||
    !('unit' in value) ||
    value.unit !== 'EA' ||
    !('ordered_pieces' in value) ||
    value.ordered_pieces !== target.ordered ||
    !('state' in value) ||
    !('received_pieces' in value) ||
    !('open_pieces' in value) ||
    !('through_receipt_sequence' in value) ||
    !('projected_at' in value)
  )
    return { kind: 'unavailable' };

  const {
    state,
    ordered_pieces: ordered,
    received_pieces: received,
    open_pieces: open,
    through_receipt_sequence: sequence,
    projected_at: projectedAt,
  } = value;
  if (
    state === 'unknown' &&
    received === null &&
    open === null &&
    sequence === null &&
    projectedAt === null
  )
    return { kind: 'unknown' };
  if (
    state !== 'observed' ||
    !receiptPieces(received) ||
    !(open === '0' || receiptPieces(open)) ||
    Number(received) + Number(open) !== Number(ordered) ||
    typeof sequence !== 'number' ||
    !Number.isInteger(sequence) ||
    sequence < 1 ||
    sequence > 1_000_000 ||
    !timestamp(projectedAt)
  )
    return { kind: 'unavailable' };
  if (Date.parse(projectedAt) < Date.parse(target.issuedAt))
    return { kind: 'stale' };
  return { kind: 'observed', ordered, received, open, sequence, projectedAt };
}

export async function readPurchaseReceiptStatus(
  target: ReceiptStatusTarget,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ReceiptStatusResult> {
  const { plan, order, line } = target;
  try {
    const response = await fetch(
      `/v1/procurement/proposals/by-plan/${plan}/purchase-orders/${order}/lines/${line}/receipt-status`,
      {
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
        cache: 'no-store',
        redirect: 'error',
      },
    );
    if (response.status === 200)
      return decodeStatus(await readBoundedJson(response, 4096), target);
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
  } catch {
    // A failed read cannot establish quantities.
  }
  return { kind: 'unavailable' };
}
