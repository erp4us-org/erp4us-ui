import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';
import { receiptId } from './purchase-receipt-api';

export const salesOrdersRoute = '/sales/orders';
export const salesAllocationSegment = 'warehouse-allocation';
const ordersPath = `/v1${salesOrdersRoute}`;
const directoryPath = '/v1/sales/order-directory';
export const salesDirectoryPageSize = 25;

export const salesFilters = {
  order_number: 'salesOrderNumber',
  customer_code: 'salesCustomerCode',
  customer_id: 'salesCustomerId',
  sku: 'sku',
  order_id: 'salesOrderId',
} as const;
export type SalesFilter = { field: keyof typeof salesFilters; value: string };
export type SalesOrderKind = 'legacy' | 'partial-delivery';

export function salesOrderKindParam(params: {
  getAll(name: string): string[];
}): SalesOrderKind | 'invalid' | null {
  const [kind, ...extra] = params.getAll('kind');
  if (kind === undefined) return null;
  return !extra.length && (kind === 'legacy' || kind === 'partial-delivery')
    ? kind
    : 'invalid';
}

export function isOrderNumber(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^SO-(?!00000000(?![\s\S]))(?:[0-9]{8}|[1-9][0-9]{8,18})(?![\s\S])/.test(
      value,
    )
  );
}

export function isDirectoryId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    isArticleId(value) &&
    value.length === 36 &&
    value !== '00000000-0000-0000-0000-000000000000'
  );
}

export function validSalesFilter({ field, value }: SalesFilter): boolean {
  switch (field) {
    case 'order_number':
      return isOrderNumber(value);
    case 'customer_id':
    case 'order_id':
      return isDirectoryId(value);
    case 'customer_code':
      return /^[A-Z0-9-]{1,32}(?![\s\S])/.test(value);
    case 'sku':
      return /^[A-Z0-9-]{1,64}(?![\s\S])/.test(value);
  }
}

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
  return (await salesResponse(path, headers, signal, body)).json();
}

async function salesResponse(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  body?: unknown,
): Promise<Response> {
  const response = await requestSales(path, headers, signal, body);
  if (!response.ok) throw new SalesHttpError(response.status);
  return response;
}

export function requestSales(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  body?: unknown,
): Promise<Response> {
  return fetch(path, {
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
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isMoney(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,9})\.\d{2}$/.test(value);
}

/** EUR money as Sales reports it: two-decimal text before erp4us#648, a
 * `{amount, currency}` value since. */
export function salesMoney(value: unknown): string | null {
  const amount = (text: unknown): text is string =>
    typeof text === 'string' && /^(?:0|[1-9]\d{0,17})\.\d{2}$/.test(text);
  if (amount(value)) return value;
  return isObject(value) &&
    value['currency'] === 'EUR' &&
    amount(value['amount'])
    ? value['amount']
    : null;
}

const exactPrice = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,9})(?:\.\d{1,6})?$/.test(value);

/** A Sales line's quantity and unit price in either wire shape: `unit` +
 * `pieces` + EUR text (Sales 2.x), or exact `quantity`, `unit_price` per
 * 1 EA and `net` values (erp4us#648). Whole EA from 1 through 1000. */
export function salesLineValues(line: Record<string, unknown>): {
  pieces: string;
  unit: 'EA';
  unit_price: string;
  net: string | null;
} | null {
  const pieces = /^(?:[1-9]\d{0,2}|1000)$/;
  const { quantity, unit_price: price } = line;
  if (quantity === undefined)
    return typeof line['pieces'] === 'string' &&
      pieces.test(line['pieces']) &&
      line['unit'] === 'EA' &&
      isMoney(price)
      ? { pieces: line['pieces'], unit: 'EA', unit_price: price, net: null }
      : null;
  const per = isObject(price) ? price['per'] : null;
  const net = salesMoney(line['net']);
  return isObject(quantity) &&
    quantity['unit'] === 'EA' &&
    typeof quantity['value'] === 'string' &&
    pieces.test(quantity['value']) &&
    isObject(price) &&
    price['currency'] === 'EUR' &&
    exactPrice(price['amount']) &&
    isObject(per) &&
    per['value'] === '1' &&
    per['unit'] === 'EA' &&
    net !== null
    ? {
        pieces: quantity['value'],
        unit: 'EA',
        unit_price: price['amount'],
        net,
      }
    : null;
}

// Decode the displayed subset of the owner's snapshot. Do not retain the
// customer profile or turn an unknown state into a draft.
function decodeOrder(value: unknown, orderNumber?: string | null) {
  if (!isObject(value)) return null;
  const { id, status, customer, line, currency, revision } = value;
  const total = salesMoney(value['total']);
  const values = isObject(line) ? salesLineValues(line) : null;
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
    !values ||
    currency !== 'EUR' ||
    total === null
  )
    return null;
  return {
    id,
    status,
    currency,
    total,
    orderNumber,
    revision:
      typeof revision === 'number' &&
      Number.isSafeInteger(revision) &&
      revision > 0
        ? revision
        : undefined,
    customer: {
      id: isDirectoryId(customer.id) ? customer.id : undefined,
      name: customer.name,
      code: customer.code,
    },
    line: {
      id: isDirectoryId(line.id) ? line.id : undefined,
      name: typeof line.name === 'string' ? line.name : null,
      sku: line.sku,
      product_revision: line.product_revision,
      pieces: values.pieces,
      unit: values.unit,
      unit_price: values.unit_price,
      shipment_terms:
        line['shipment_terms'] === 'ship-complete'
          ? 'ship-complete'
          : undefined,
    },
    allocationSource:
      status === 'confirmed' &&
      revision === 2 &&
      receiptId(line.id) &&
      receiptId(value['confirmation_event_id']) &&
      !('shipment_terms' in line)
        ? {
            line: line.id,
            revision,
            event: value['confirmation_event_id'],
          }
        : null,
  };
}

export function decodeSalesRow(
  value: unknown,
  orderNumber: string | null | undefined,
) {
  const order = decodeOrder(value, orderNumber);
  if (!order) return null;
  const { customer, line, revision } = order;
  if (
    !customer.id ||
    !line.id ||
    revision === undefined ||
    (orderNumber && order.status !== 'confirmed')
  )
    return null;
  return {
    ...order,
    revision,
    customer: { ...customer, id: customer.id },
    line: { ...line, id: line.id },
  };
}

export type SalesOrder = NonNullable<ReturnType<typeof decodeSalesRow>>;
export type SalesPage = { items: SalesOrder[]; next_after: string | null };
export type SalesDirectoryResult =
  | { kind: 'ready'; page: SalesPage }
  | { kind: 'unsupported' | 'denied' | 'unavailable' };

export function matchesSalesFilter(
  order: SalesOrder,
  filter: SalesFilter | null,
) {
  if (!filter) return true;
  const values = {
    order_number: order.orderNumber,
    order_id: order.id.toLowerCase(),
    customer_id: order.customer.id.toLowerCase(),
    customer_code: order.customer.code,
    sku: order.line.sku,
  };
  return values[filter.field] === filter.value;
}

export async function listSalesOrders(
  headers: Record<string, string>,
  signal: AbortSignal,
  filter: SalesFilter | null,
  after?: string,
): Promise<SalesDirectoryResult> {
  const query = new URLSearchParams({ limit: String(salesDirectoryPageSize) });
  if (filter) query.set(filter.field, filter.value);
  if (after) query.set('after', after);
  try {
    const response = await salesResponse(
      `${directoryPath}?${query}`,
      headers,
      signal,
    );
    const body = await readBoundedJson(response, 256 * 1024);
    if (
      !isObject(body) ||
      !Array.isArray(body['items']) ||
      body['items'].length > salesDirectoryPageSize
    )
      return { kind: 'unavailable' };
    const items: SalesOrder[] = [];
    for (const entry of body['items']) {
      if (!isObject(entry)) return { kind: 'unavailable' };
      const { order_number: number, order: snapshot } = entry;
      if (number !== null && !isOrderNumber(number))
        return { kind: 'unavailable' };
      const row = decodeSalesRow(snapshot, number);
      if (
        !row ||
        row.id <= (items.at(-1)?.id ?? after ?? '') ||
        !matchesSalesFilter(row, filter)
      )
        return { kind: 'unavailable' };
      items.push(row);
    }
    const next = body['next_after'];
    if (next !== null && (!isDirectoryId(next) || next !== items.at(-1)?.id))
      return { kind: 'unavailable' };
    return { kind: 'ready', page: { items, next_after: next } };
  } catch (error) {
    if (error instanceof SalesHttpError) {
      if (error.status === 401 || error.status === 403)
        return { kind: 'denied' };
      if (error.status === 404 || error.status === 405)
        return { kind: 'unsupported' };
    }
    return { kind: 'unavailable' };
  }
}

export async function listLegacySalesOrders(
  headers: Record<string, string>,
  signal: AbortSignal,
  after?: string,
): Promise<SalesPage> {
  const path =
    ordersPath + (after ? `?after=${encodeURIComponent(after)}` : '');
  const response = await salesResponse(path, headers, signal);
  const body = await readBoundedJson(response, 512 * 1024);
  if (!isObject(body) || !Array.isArray(body['items']))
    throw new Error('Invalid Sales page');
  const items = body['items'].map((value: unknown) => {
    const row = decodeSalesRow(value, undefined);
    if (!row) throw new Error('Invalid Sales order');
    return row;
  });
  const next = body['next_after'];
  if (next !== null && !isDirectoryId(next))
    throw new Error('Invalid Sales cursor');
  return { items, next_after: next };
}

export async function saveSalesDraft(
  headers: Record<string, string>,
  signal: AbortSignal,
  command: {
    id: string;
    customer_id: string;
    sku: string;
    product_revision: string;
    pieces: string;
    shipment_terms?: 'ship-complete';
  },
): Promise<SalesOrder> {
  // Exact quantity on the wire (erp4us#648): whole EA as a Quantity value.
  const { pieces, ...rest } = command;
  const response = await salesResponse(ordersPath, headers, signal, {
    ...rest,
    quantity: { value: pieces, unit: 'EA' },
  });
  const row = decodeSalesRow(await readBoundedJson(response, 16 * 1024), null);
  if (row?.id !== command.id || row.status !== 'draft')
    throw new Error('Unverified Sales draft');
  return row;
}

export async function confirmSalesOrder(
  headers: Record<string, string>,
  signal: AbortSignal,
  order: SalesOrder,
  commandId: string,
): Promise<SalesOrder> {
  const response = await salesResponse(
    `${ordersPath}/${encodeURIComponent(order.id)}/confirmation`,
    headers,
    signal,
    { command_id: commandId, expected_revision: order.revision },
  );
  const number = response.headers.get('Sales-Order-Number');
  const row = decodeSalesRow(
    await readBoundedJson(response, 16 * 1024),
    isOrderNumber(number) ? number : undefined,
  );
  if (row?.id !== order.id || row.status !== 'confirmed')
    throw new Error('Unverified Sales confirmation');
  return row;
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

export async function readSalesOrderDetail(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): ReturnType<typeof readSalesOrder> {
  // The directory entry contains the full Sales snapshot and its reference.
  const directory = await listSalesOrders(headers, signal, {
    field: 'order_id',
    value: id,
  });
  if (directory.kind === 'ready') {
    const [order] = directory.page.items;
    if (directory.page.next_after || directory.page.items.length > 1)
      return { kind: 'unavailable' };
    return order ? { kind: 'found', order } : { kind: 'missing' };
  }
  if (directory.kind === 'unsupported' && !signal.aborted)
    return readSalesOrder(id, headers, signal);
  return {
    kind: directory.kind === 'denied' ? 'denied' : 'unavailable',
  };
}
