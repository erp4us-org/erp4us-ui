import { isArticleId } from './article-api';

export const issuedPurchaseRoute = '/issued-purchases';

export interface PurchaseLine {
  purchase_line_id: string;
  sku: string;
  revision: string | null;
  unit: 'EA';
  pieces: string;
  unit_price: string;
  line_total: string;
}

export interface PurchaseOrder {
  purchase_order_id: string;
  supplier: { id: string; code: string; name: string };
  total: string;
  lines: PurchaseLine[];
}

export interface PurchaseBatch {
  batch_id: string;
  plan_id: string;
  proposal_id: string;
  order_id: string;
  line_id: string;
  terms_revision: number;
  policy_id: string;
  policy_revision: number;
  state: 'issued';
  currency: 'EUR';
  total: string;
  issued_at: string;
  purchase_orders: PurchaseOrder[];
}

const exactAmount = /^(?:0|[1-9][0-9]{0,14})\.[0-9]{2}(?![\s\S])/;
const wholePieces = /^(?:[1-9][0-9]{0,5}|1000000)(?![\s\S])/;
export const isPurchaseRecordId = (value: unknown): value is string =>
  typeof value === 'string' &&
  isArticleId(value) &&
  value !== '00000000-0000-0000-0000-000000000000';
export const isPurchaseAmount = (value: unknown): value is string =>
  typeof value === 'string' && exactAmount.test(value);
export const isPurchaseRevision = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= 2147483647;

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isPurchaseLine(value: unknown): value is PurchaseLine {
  return (
    object(value) &&
    isPurchaseRecordId(value['purchase_line_id']) &&
    typeof value['sku'] === 'string' &&
    (value['revision'] === null || typeof value['revision'] === 'string') &&
    value['unit'] === 'EA' &&
    typeof value['pieces'] === 'string' &&
    wholePieces.test(value['pieces']) &&
    isPurchaseAmount(value['unit_price']) &&
    isPurchaseAmount(value['line_total'])
  );
}

export function isPurchaseOrder(value: unknown): value is PurchaseOrder {
  if (!object(value)) return false;
  const supplier = value['supplier'];
  const lines = value['lines'];
  return (
    isPurchaseRecordId(value['purchase_order_id']) &&
    object(supplier) &&
    isPurchaseRecordId(supplier['id']) &&
    typeof supplier['code'] === 'string' &&
    typeof supplier['name'] === 'string' &&
    isPurchaseAmount(value['total']) &&
    Array.isArray(lines) &&
    lines.length > 0 &&
    lines.every(isPurchaseLine)
  );
}

function isPurchaseBatch(value: unknown): value is PurchaseBatch {
  if (!object(value)) return false;
  const orders = value['purchase_orders'];
  return (
    isPurchaseRecordId(value['batch_id']) &&
    isPurchaseRecordId(value['plan_id']) &&
    isPurchaseRecordId(value['proposal_id']) &&
    isPurchaseRecordId(value['order_id']) &&
    isPurchaseRecordId(value['line_id']) &&
    isPurchaseRecordId(value['policy_id']) &&
    isPurchaseRevision(value['policy_revision']) &&
    isPurchaseRevision(value['terms_revision']) &&
    value['state'] === 'issued' &&
    value['currency'] === 'EUR' &&
    isPurchaseAmount(value['total']) &&
    typeof value['issued_at'] === 'string' &&
    Number.isFinite(Date.parse(value['issued_at'])) &&
    Array.isArray(orders) &&
    orders.length > 0 &&
    orders.every(isPurchaseOrder)
  );
}

export async function decodePurchaseBatch(response: Response, plan: string) {
  const batch: unknown = await response.json();
  if (!isPurchaseBatch(batch) || batch.plan_id !== plan)
    throw new Error('Invalid issued purchase batch');
  return batch;
}

interface BatchRequest {
  plan: string;
  headers: Record<string, string>;
  signal: AbortSignal;
}

export function requestPurchaseBatch(
  { plan, headers, signal }: BatchRequest,
  body?: string,
) {
  return fetch(`/v1/procurement/proposals/by-plan/${plan}/purchase-orders`, {
    method: body === undefined ? 'GET' : 'POST',
    body,
    headers: {
      ...headers,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(body === undefined ? 6000 : 10000),
    ]),
    cache: 'no-store',
    redirect: 'error',
  });
}

type BatchRead =
  | { kind: 'issued'; batch: PurchaseBatch }
  | { kind: 'missing' | 'denied' | 'unavailable' };

export async function readPurchaseBatch(
  request: BatchRequest,
): Promise<BatchRead> {
  try {
    const response = await requestPurchaseBatch(request);
    if (response.status === 200)
      return {
        kind: 'issued',
        batch: await decodePurchaseBatch(response, request.plan),
      };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
  } catch {
    // Transport failures and invalid owner responses cannot resolve the read.
  }
  return { kind: 'unavailable' };
}
