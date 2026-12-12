import { isArticleId } from './article-api';
import { receiptId } from './purchase-receipt-api';

export const salesOrdersRoute = '/sales/orders';
export const salesAllocationSegment = 'warehouse-allocation';
const ordersPath = `/v1${salesOrdersRoute}`;

export class SalesHttpError extends Error {
  constructor(readonly status: number) {
    super('Sales request failed');
  }
}

export async function fetchSalesJson<T>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  body?: unknown,
): Promise<T> {
  const response = await fetch(path, {
    headers:
      body === undefined
        ? headers
        : { ...headers, 'Content-Type': 'application/json' },
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new SalesHttpError(response.status);
  return response.json();
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isMoney(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,9})\.\d{2}$/.test(value);
}

// Decode the displayed subset of the owner's snapshot. Do not retain the
// customer profile or turn an unknown state into a draft.
function decodeOrder(value: unknown) {
  if (!isObject(value)) return null;
  const { id, status, customer, line, currency, total } = value;
  if (
    typeof id !== 'string' ||
    !isArticleId(id) ||
    (status !== 'draft' && status !== 'confirmed') ||
    !isObject(customer) ||
    typeof customer.name !== 'string' ||
    typeof customer.code !== 'string' ||
    !isObject(line) ||
    typeof line.sku !== 'string' ||
    typeof line.product_revision !== 'string' ||
    typeof line.pieces !== 'string' ||
    !/^(?:[1-9]\d{0,2}|1000)$/.test(line.pieces) ||
    line.unit !== 'EA' ||
    !isMoney(line.unit_price) ||
    currency !== 'EUR' ||
    !isMoney(total)
  )
    return null;
  return {
    id,
    status,
    customerName: customer.name,
    customerCode: customer.code,
    sku: line.sku,
    productRevision: line.product_revision,
    pieces: line.pieces,
    unit: line.unit,
    unitPrice: line.unit_price,
    currency,
    total,
    productName: typeof line.name === 'string' ? line.name : null,
    allocationSource:
      status === 'confirmed' &&
      value['revision'] === 2 &&
      receiptId(line.id) &&
      receiptId(value['confirmation_event_id']) &&
      !('shipment_terms' in line)
        ? {
            line: line.id,
            revision: value['revision'],
            event: value['confirmation_event_id'],
          }
        : null,
  };
}

export async function readSalesOrder(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  try {
    const body = await fetchSalesJson<unknown>(
      `${ordersPath}/${encodeURIComponent(id)}`,
      headers,
      signal,
    );
    const order = decodeOrder(body);
    if (!order || order.id !== id) return { kind: 'unavailable' } as const;
    return { kind: 'found', order } as const;
  } catch (error) {
    if (error instanceof SalesHttpError) {
      if (error.status === 401 || error.status === 403)
        return { kind: 'denied' } as const;
      if (error.status === 404) return { kind: 'missing' } as const;
    }
    return { kind: 'unavailable' } as const;
  }
}
