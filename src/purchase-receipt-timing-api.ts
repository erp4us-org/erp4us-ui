import { timestamp } from './material-shortages-api';
import { receiptId, receiptPieces } from './purchase-receipt-api';
import type { MatchedConfirmation } from './supplier-confirmation-api';

export interface ReceiptTimingScope {
  tenant_id: string;
  organization_id: string;
}

interface ReceiptLot {
  id: string;
  sequence: number;
  pieces: string;
  postedAt: string;
  acceptedAt: string | null;
}

export interface ReceiptTiming {
  observedAt: string;
  lots: ReceiptLot[];
}

function record(value: unknown, length: number): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).length !== length
  )
    throw new Error('Invalid receipt timing record');
  return value as Record<string, unknown>;
}

function utc(value: unknown): value is string {
  return (
    timestamp(value) &&
    /(?:\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(?:Z|\+00:00)$/.test(value) &&
    new Date(value).toISOString().slice(0, 19) === value.slice(0, 19)
  );
}

export function decodeReceiptTiming(
  value: unknown,
  scope: ReceiptTimingScope,
  plan: string,
  line: MatchedConfirmation['line'],
): ReceiptTiming | null {
  // The owner intentionally does not distinguish denial or invalid/missing
  // Inventory evidence when it returns null.
  if (value === null) return null;
  const timing = record(value, 6);
  const checkpoint = record(timing['checkpoint'], 14);
  const observedAt = checkpoint['observed_at'];
  const receipts: unknown = timing['receipts'];
  if (
    timing['source'] !== 'inventory_confirmed_purchase_receipts' ||
    timing['corrections'] !== 'unsupported' ||
    timing['record_completeness'] !== 'complete' ||
    checkpoint['completeness'] !== 'complete' ||
    checkpoint['tenant_id'] !== scope.tenant_id ||
    checkpoint['organization_id'] !== scope.organization_id ||
    checkpoint['plan_id'] !== plan ||
    !receiptId(checkpoint['order_id']) ||
    !receiptId(checkpoint['line_id']) ||
    checkpoint['purchase_order_id'] !== line.purchase_order_id ||
    checkpoint['purchase_line_id'] !== line.purchase_line_id ||
    checkpoint['sku'] !== line.sku ||
    checkpoint['revision'] !== line.revision ||
    checkpoint['unit'] !== line.unit ||
    !utc(observedAt) ||
    !Array.isArray(receipts) ||
    receipts.length > 50 ||
    checkpoint['through_receipt_sequence'] !== receipts.length
  )
    throw new Error('Invalid receipt timing checkpoint');

  const ids = new Set<string>();
  const lots = receipts.map((value: unknown, index): ReceiptLot => {
    const lot = record(value, 6);
    const id = lot['receipt_id'];
    const sequence = lot['sequence'];
    const pieces = lot['pieces'];
    const postedAt = lot['posted_at'];
    const acceptedAt = lot['effective_accepted_at'];
    if (
      !receiptId(id) ||
      ids.has(id) ||
      sequence !== index + 1 ||
      !receiptPieces(pieces) ||
      !utc(postedAt) ||
      Date.parse(postedAt) > Date.parse(observedAt) ||
      (acceptedAt !== null && !utc(acceptedAt)) ||
      (acceptedAt === null
        ? lot['effective_time_source'] !== 'unknown'
        : lot['effective_time_source'] !== 'receiver_attested' ||
          Date.parse(acceptedAt) > Date.parse(postedAt))
    )
      throw new Error('Invalid receipt timing lot');
    ids.add(id);
    return { id, sequence, pieces, postedAt, acceptedAt };
  });
  const effective = !lots.length
    ? 'no_receipts'
    : lots.some((lot) => lot.acceptedAt === null)
      ? 'incomplete'
      : 'complete';
  const total = lots.reduce((sum, lot) => sum + Number(lot.pieces), 0);
  if (
    timing['effective_time_completeness'] !== effective ||
    checkpoint['accepted_pieces'] !== String(total) ||
    total > Number(line.ordered_pieces)
  )
    throw new Error('Unreconciled receipt timing');
  return { observedAt, lots };
}
