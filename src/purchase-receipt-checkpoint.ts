import { readBoundedJson } from './bounded-json';
import { timestamp, type PlanSelection } from './material-shortages-api';
import { receiptPieces, type ReceiptSourceLine } from './purchase-receipt-api';
import { calendarDate } from './supplier-confirmation-api';

export interface ReceiptCheckpoint {
  acceptedPieces: string;
  sequence: number;
  observedAt: string;
}

export type CheckpointResult =
  | { kind: 'verified'; checkpoint: ReceiptCheckpoint }
  | { kind: 'denied' | 'missing' | 'stale' | 'incomplete' | 'unavailable' };

interface CheckpointSelection {
  scope: { tenant_id: string; organization_id: string };
  plan: PlanSelection;
  line: ReceiptSourceLine;
  issuedAt: string;
  nettedAt: string;
}

function decodeCheckpoint(
  body: unknown,
  { scope, plan, line, issuedAt, nettedAt }: CheckpointSelection,
  previous: ReceiptCheckpoint | undefined,
): CheckpointResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    return { kind: 'incomplete' };
  const row: Record<string, unknown> = { ...body };
  const binding = {
    tenant_id: scope.tenant_id,
    organization_id: scope.organization_id,
    order_id: plan.order,
    line_id: plan.line,
    plan_id: plan.plan,
    purchase_order_id: line.purchase_order_id,
    purchase_line_id: line.purchase_line_id,
    sku: line.sku,
    revision: line.revision,
    unit: line.unit,
  };
  if (Object.entries(binding).some(([field, value]) => row[field] !== value))
    return { kind: 'unavailable' };

  const { accepted_pieces, through_receipt_sequence, observed_at } = row;
  if (
    Object.keys(row).length !== 14 ||
    row['completeness'] !== 'complete' ||
    !timestamp(observed_at) ||
    !calendarDate(observed_at.slice(0, 10)) ||
    typeof through_receipt_sequence !== 'number' ||
    !Number.isInteger(through_receipt_sequence) ||
    through_receipt_sequence < 0 ||
    through_receipt_sequence > 1_000_000 ||
    (accepted_pieces !== '0' && !receiptPieces(accepted_pieces)) ||
    (through_receipt_sequence === 0) !== (accepted_pieces === '0') ||
    Number(accepted_pieces) > Number(line.ordered_pieces)
  )
    return { kind: 'incomplete' };

  const observed = Date.parse(observed_at);
  if (
    observed < Math.max(Date.parse(issuedAt), Date.parse(nettedAt)) ||
    (previous &&
      (through_receipt_sequence < previous.sequence ||
        observed < Date.parse(previous.observedAt)))
  )
    return { kind: 'stale' };

  return {
    kind: 'verified',
    checkpoint: {
      acceptedPieces: accepted_pieces,
      sequence: through_receipt_sequence,
      observedAt: observed_at,
    },
  };
}

const fixtureMarker = 'X-Erp4us-Purchase-Receipt-Checkpoint-Fixture';

export async function readFixtureCheckpoint(
  selection: CheckpointSelection,
  headers: Record<string, string>,
  lifetime: AbortSignal,
  previous: ReceiptCheckpoint | undefined,
): Promise<CheckpointResult> {
  const { plan, line } = selection;
  const reservation = `/v1/inventory/reservations/${plan.order}/${plan.line}/material-plan`;
  const path = `${reservation}/purchase-orders/${line.purchase_order_id}/lines/${line.purchase_line_id}/receipts/checkpoint`;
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
    case 200:
      if (response.headers.get(fixtureMarker) !== '1')
        return { kind: 'unavailable' };
      return decodeCheckpoint(
        await readBoundedJson(response, 4 * 1024),
        selection,
        previous,
      );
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
