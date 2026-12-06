import { readBoundedJson } from './bounded-json';
import { timestamp } from './material-shortages-api';
import {
  decodeReceiptSourceLine,
  receiptId,
  receiptLineKey,
  type ReceiptSourceLine,
} from './purchase-receipt-api';
import { calendarDate } from './supplier-confirmation-api';

type Delivery =
  | { status: 'unknown' }
  | { status: 'confirmed'; date: string; revision: number; recordedAt: string };

export type SupplyLine = ReceiptSourceLine & {
  key: string;
  delivery: Delivery;
};

export type PurchaseSupplyResult =
  | {
      kind: 'observed';
      batchId: string;
      issuedAt: string;
      observedAt: string;
      lines: SupplyLine[];
      hasRevisionedLines: boolean;
    }
  | { kind: 'denied' | 'stale' | 'unavailable' | 'missing' | 'incomplete' };

export interface PurchaseSupplySelection {
  plan: string;
  sku: string;
  nettedAt: string;
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const ownerTimestamp = (value: unknown): value is string =>
  timestamp(value) && calendarDate(value.slice(0, 10));

function decodeDelivery(
  value: unknown,
  issuedAt: number,
  observedAt: number,
): Delivery {
  if (!object(value)) throw new Error('Invalid delivery evidence');
  if (value['status'] === 'unknown' && Object.keys(value).length === 1)
    return { status: 'unknown' };
  const { confirmed_delivery_date, confirmation_revision, recorded_at } = value;
  if (
    value['status'] !== 'confirmed' ||
    !calendarDate(confirmed_delivery_date) ||
    typeof confirmation_revision !== 'number' ||
    !Number.isSafeInteger(confirmation_revision) ||
    confirmation_revision < 1 ||
    !ownerTimestamp(recorded_at) ||
    Date.parse(recorded_at) < issuedAt ||
    Date.parse(recorded_at) > observedAt
  )
    throw new Error('Invalid confirmed delivery evidence');
  return {
    status: 'confirmed',
    date: confirmed_delivery_date,
    revision: confirmation_revision,
    recordedAt: recorded_at,
  };
}

function decodeSupply(
  body: unknown,
  selection: PurchaseSupplySelection,
): PurchaseSupplyResult {
  if (!object(body)) throw new Error('Invalid Procurement evidence');
  const { batch_id, issued_at, observed_at, lines } = body;
  if (
    body['plan_id'] !== selection.plan ||
    body['sku'] !== selection.sku ||
    body['balance_status'] !== 'unavailable' ||
    body['outstanding_pieces'] !== null ||
    !receiptId(batch_id) ||
    !ownerTimestamp(issued_at) ||
    !ownerTimestamp(observed_at) ||
    !Array.isArray(lines) ||
    lines.length > 32
  )
    throw new Error('Unverified Procurement evidence');

  const issuedAt = Date.parse(issued_at);
  const observedAt = Date.parse(observed_at);
  if (observedAt < issuedAt || observedAt < Date.parse(selection.nettedAt))
    return { kind: 'stale' };

  const issuedLines: SupplyLine[] = [];
  let hasRevisionedLines = false;
  let previousKey = '';
  for (const row of lines as unknown[]) {
    const line = decodeReceiptSourceLine(row);
    if (!line || line.sku !== selection.sku || !object(row))
      throw new Error('Invalid issued line');
    const key = receiptLineKey(line);
    if (key <= previousKey)
      throw new Error('Invalid issued line order or duplicate');
    previousKey = key;
    const delivery = decodeDelivery(row['delivery'], issuedAt, observedAt);
    // Frozen Inventory leaf quantities do not identify a material revision.
    if (line.revision === null) issuedLines.push({ ...line, key, delivery });
    else hasRevisionedLines = true;
  }
  return {
    kind: 'observed',
    batchId: batch_id,
    issuedAt: issued_at,
    observedAt: observed_at,
    lines: issuedLines,
    hasRevisionedLines,
  };
}

export async function readPurchaseSupply(
  selection: PurchaseSupplySelection,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PurchaseSupplyResult> {
  const query = new URLSearchParams({ sku: selection.sku });
  const response = await fetch(
    `/v1/procurement/proposals/by-plan/${selection.plan}/purchase-orders/expected-supply?${query}`,
    {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      cache: 'no-store',
      redirect: 'error',
    },
  );
  switch (response.status) {
    case 200:
      return decodeSupply(
        await readBoundedJson(response, 64 * 1024),
        selection,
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
