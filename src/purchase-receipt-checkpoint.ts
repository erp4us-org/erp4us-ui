import { readBoundedJson } from './bounded-json';
import { ownerRead } from './owner-client';
import { timestamp, type PlanSelection } from './material-shortages-api';
import {
  decodeReceiptItem,
  receiptPieces,
  type ReceiptSourceLine,
} from './purchase-receipt-api';
import { calendarDate } from './supplier-confirmation-api';

export interface ReceiptCheckpoint {
  acceptedPieces: string;
  sequence: number;
  observedAt: string;
}

export type CheckpointResult =
  | { kind: 'verified'; checkpoint: ReceiptCheckpoint }
  | { kind: 'denied' | 'missing' | 'stale' | 'incomplete' | 'unavailable' };

interface ReceiptIdentity {
  scope: { tenant_id: string; organization_id: string };
  plan: PlanSelection;
  line: Pick<ReceiptSourceLine, 'purchase_order_id' | 'purchase_line_id'>;
}

interface CheckpointSelection extends ReceiptIdentity {
  line: ReceiptSourceLine;
  issuedAt: string;
  nettedAt: string;
}

function decodeCheckpointSnapshot(
  body: unknown,
  { scope, plan, line }: ReceiptIdentity,
) {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    return { kind: 'incomplete' } as const;
  const row: Record<string, unknown> = { ...body };
  const binding = {
    tenant_id: scope.tenant_id,
    organization_id: scope.organization_id,
    order_id: plan.order,
    line_id: plan.line,
    plan_id: plan.plan,
    purchase_order_id: line.purchase_order_id,
    purchase_line_id: line.purchase_line_id,
  };
  if (Object.entries(binding).some(([field, value]) => row[field] !== value))
    return { kind: 'mismatch' } as const;

  const item = decodeReceiptItem(row);
  const { accepted_pieces, through_receipt_sequence, observed_at } = row;
  if (
    !item ||
    Object.keys(row).length !== 14 ||
    row['completeness'] !== 'complete' ||
    !timestamp(observed_at) ||
    !calendarDate(observed_at.slice(0, 10)) ||
    typeof through_receipt_sequence !== 'number' ||
    !Number.isInteger(through_receipt_sequence) ||
    through_receipt_sequence < 0 ||
    through_receipt_sequence > 1_000_000 ||
    (accepted_pieces !== '0' && !receiptPieces(accepted_pieces)) ||
    (through_receipt_sequence === 0) !== (accepted_pieces === '0')
  )
    return { kind: 'incomplete' } as const;

  return {
    kind: 'verified',
    checkpoint: {
      ...item,
      acceptedPieces: accepted_pieces,
      sequence: through_receipt_sequence,
      observedAt: observed_at,
    },
  } as const;
}

function checkpointPath({ plan, line }: ReceiptIdentity) {
  return `/v1/inventory/reservations/${plan.order}/${plan.line}/material-plan/purchase-orders/${line.purchase_order_id}/lines/${line.purchase_line_id}/receipts/checkpoint`;
}

const fixtureMarker = 'X-Erp4us-Purchase-Receipt-Checkpoint-Fixture';

export async function readFixtureCheckpoint(
  selection: CheckpointSelection,
  headers: Record<string, string>,
  lifetime: AbortSignal,
  previous: ReceiptCheckpoint | undefined,
): Promise<CheckpointResult> {
  const path = checkpointPath(selection);
  const options = {
    signal: AbortSignal.any([lifetime, AbortSignal.timeout(10_000)]),
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  } satisfies RequestInit;
  // Only a test fixture opts this exact path in. A normal owner or proxy
  // response cannot enable the authenticated read.
  const probe = await fetch(path, { ...options, method: 'HEAD' });
  if (probe.status !== 204 || probe.headers.get(fixtureMarker) !== '1')
    return { kind: 'unavailable' };

  const response = await fetch(path, { ...options, headers });
  switch (response.status) {
    case 200: {
      if (response.headers.get(fixtureMarker) !== '1')
        return { kind: 'unavailable' };
      const result = decodeCheckpointSnapshot(
        await readBoundedJson(response, 4 * 1024),
        selection,
      );
      if (result.kind === 'mismatch') return { kind: 'unavailable' };
      if (result.kind !== 'verified') return result;
      const { checkpoint } = result;
      const { line, issuedAt, nettedAt } = selection;
      if (
        checkpoint.sku !== line.sku ||
        checkpoint.revision !== line.revision ||
        checkpoint.unit !== line.unit
      )
        return { kind: 'unavailable' };
      if (Number(checkpoint.acceptedPieces) > Number(line.ordered_pieces))
        return { kind: 'incomplete' };
      const observed = Date.parse(checkpoint.observedAt);
      if (
        observed < Math.max(Date.parse(issuedAt), Date.parse(nettedAt)) ||
        (previous &&
          (checkpoint.sequence < previous.sequence ||
            observed < Date.parse(previous.observedAt)))
      )
        return { kind: 'stale' };
      return result;
    }
    case 401:
    case 403:
      return { kind: 'denied' };
    case 404:
      return { kind: 'missing' };
    case 409:
      return { kind: 'stale' };
    case 206:
      return { kind: 'incomplete' };
    default:
      return { kind: 'unavailable' };
  }
}

/** One booked receipt: when the goods arrived (the receiver's attested time,
 * else the booking time) and how many. */
export interface ReceivedLot {
  receivedAt: string;
  pieces: string;
}

type SavedTimingResult =
  | { kind: 'mismatch' | 'incomplete' }
  | {
      kind: 'verified';
      checkpoint: ReturnType<typeof decodeCheckpointSnapshot> extends infer R
        ? R extends { kind: 'verified'; checkpoint: infer C }
          ? C & { lots: ReceivedLot[] }
          : never
        : never;
    };

function decodeSavedTiming(
  body: unknown,
  selection: ReceiptIdentity,
): SavedTimingResult {
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== 6
  )
    return { kind: 'incomplete' };
  const timing = body as Record<string, unknown>;
  const snapshot = decodeCheckpointSnapshot(timing['checkpoint'], selection);
  if (snapshot.kind !== 'verified') return snapshot;
  const receipts = timing['receipts'];
  if (
    timing['record_completeness'] !== 'complete' ||
    !Array.isArray(receipts) ||
    receipts.length !== snapshot.checkpoint.sequence
  )
    return { kind: 'incomplete' };
  const lots: ReceivedLot[] = [];
  let total = 0n;
  for (const [index, value] of receipts.entries()) {
    if (typeof value !== 'object' || value === null)
      return { kind: 'incomplete' };
    const lot = value as Record<string, unknown>;
    const { pieces, posted_at: posted, effective_accepted_at: accepted } = lot;
    if (
      lot['sequence'] !== index + 1 ||
      !receiptPieces(pieces) ||
      !timestamp(posted) ||
      (accepted !== null && !timestamp(accepted))
    )
      return { kind: 'incomplete' };
    total += BigInt(pieces);
    lots.push({ receivedAt: (accepted as string | null) ?? posted, pieces });
  }
  return String(total) === snapshot.checkpoint.acceptedPieces
    ? { kind: 'verified', checkpoint: { ...snapshot.checkpoint, lots } }
    : { kind: 'incomplete' };
}

/** The receipts Inventory booked for one purchase line, with their times
 * (`/receipts/timing`). */
export async function readSavedReceiptTiming(
  selection: ReceiptIdentity,
  headers: Record<string, string>,
  lifetime: AbortSignal,
) {
  const read = await ownerRead(
    checkpointPath(selection).replace(/\/checkpoint$/, '/timing'),
    { headers, signal: lifetime, limit: 64 * 1024 },
    (body) => body,
  );
  return read.kind === 'ok'
    ? decodeSavedTiming(read.value, selection)
    : { kind: read.kind };
}
