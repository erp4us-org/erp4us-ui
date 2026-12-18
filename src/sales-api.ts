import { priceBreakFrom } from './price-breaks';
import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';
import { decodeFulfillment, isServiceHours } from './order-shipping-api';

export { isServiceHours };
import { readOwnerPdf } from './owner-pdf';
import { receiptId } from './purchase-receipt-api';
import { actorName } from './actor-name';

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

/** A Sales line unit: whole pieces of goods, or hours of a service. */
export type LineUnit = 'EA' | 'H';

// Only Sales knows the release that was priced. Never substitute the current
// Master Data release, a Manufacturing revision or the version shipped.
export function offeredVersion(
  line: Record<string, unknown>,
  unit: LineUnit,
): string | null | false {
  const version = line['article_version'];
  if (version === undefined) return null;
  return unit === 'EA' &&
    line['product_revision'] === undefined &&
    isObject(version) &&
    isDirectoryId(version['article_id']) &&
    isDirectoryId(version['version_id']) &&
    typeof version['label'] === 'string' &&
    /^v[1-9]\d{0,9}\.(?:0|[1-9]\d{0,9})$/.test(version['label'])
    ? version['label']
    : false;
}

export function salesArticle(
  line: {
    sku: string;
    product_revision: string | null;
    offeredVersion?: string | null;
  },
  view: 'detail' | 'directory' | 'review' = 'detail',
) {
  if (line.offeredVersion) return `${line.sku} ${line.offeredVersion}`;
  if (!line.product_revision || view === 'review') return line.sku;
  return view === 'directory'
    ? `${line.sku} (${line.product_revision})`
    : `${line.sku} / ${line.product_revision}`;
}

/** A whole number of EA a unit price applies to (Sales `per.value`). */
export const isPriceBasis = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);

/** " / 100 EA" after a unit price per a basis other than 1 EA, else "". */
export const priceBasis = (per: string, unit = 'EA') =>
  per === '1' ? '' : ` / ${per} ${unit}`;

const exactPrice = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,9})(?:\.\d{1,6})?$/.test(value);

/** A Sales line's quantity and unit price in either wire shape: `unit` +
 * `pieces` + EUR text (Sales 2.x), or exact `quantity`, `unit_price` and
 * `net` values (erp4us#648). Whole EA from 1 through 1000. The price is per
 * `price_per` EA: 1 unless Master Data or the actor priced the article per a
 * larger basis, e.g. EUR 23.78 per 100 EA (erp4us#673). A Master Data
 * service is sold in hours (H) with up to two decimals, priced per hour
 * (erp4us#684). */
export function salesLineValues(
  line: Record<string, unknown>,
  // Order lines converted from a quotation hold up to ten digits (erp4us#657).
  wide = false,
): {
  pieces: string;
  unit: LineUnit;
  unit_price: string;
  price_per: string;
  net: string | null;
} | null {
  const pieces = wide ? /^[1-9]\d{0,9}$/ : /^(?:[1-9]\d{0,2}|1000)$/;
  const { quantity, unit_price: price } = line;
  if (quantity === undefined)
    return typeof line['pieces'] === 'string' &&
      pieces.test(line['pieces']) &&
      line['unit'] === 'EA' &&
      isMoney(price)
      ? {
          pieces: line['pieces'],
          unit: 'EA',
          unit_price: price,
          price_per: '1',
          net: null,
        }
      : null;
  const per = isObject(price) ? price['per'] : null;
  const net = salesMoney(line['net']);
  const unit = isObject(quantity) ? quantity['unit'] : null;
  const value = isObject(quantity) ? quantity['value'] : null;
  return (unit === 'EA' || unit === 'H') &&
    typeof value === 'string' &&
    (unit === 'EA' ? pieces.test(value) : isServiceHours(value)) &&
    isObject(price) &&
    price['currency'] === 'EUR' &&
    exactPrice(price['amount']) &&
    isObject(per) &&
    isPriceBasis(per['value']) &&
    per['unit'] === unit &&
    net !== null
    ? {
        pieces: value,
        unit,
        unit_price: price['amount'],
        price_per: per['value'],
        net,
      }
    : null;
}

const percentText = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^(?:100(?:\.0{1,2})?|[1-9]?\d(?:\.\d{1,2})?)$/.test(value);
const isDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const isInstant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
export const maxSalesOrderLines = 50;

/** One order line. Lines converted from a quotation may hold more than
 * 1000 EA and carry a line discount (erp4us#657). */
function decodeLine(line: unknown, many: boolean) {
  if (
    !isObject(line) ||
    typeof line.sku !== 'string' ||
    (line.product_revision !== undefined &&
      (typeof line.product_revision !== 'string' || !line.product_revision)) ||
    (line['discount_percent'] !== undefined &&
      !percentText(line['discount_percent']))
  )
    return null;
  // Order lines share the quotation line shape: whole EA up to ten digits.
  const values = salesLineValues(line, many);
  if (!values) return null;
  const version = offeredVersion(line, values.unit);
  if (version === false) return null;
  return {
    id: isDirectoryId(line.id) ? line.id : undefined,
    name: typeof line.name === 'string' ? line.name : null,
    sku: line.sku,
    offeredVersion: version,
    // Absent for a Master Data article sold without a product revision.
    product_revision:
      typeof line.product_revision === 'string' ? line.product_revision : null,
    pieces: values.pieces,
    unit: values.unit,
    unit_price: values.unit_price,
    price_per: values.price_per,
    discount_percent:
      typeof line['discount_percent'] === 'string'
        ? line['discount_percent']
        : null,
    net: values.net,
    // Which quantity break priced the line, or a price entered for it.
    price_break_from: priceBreakFrom(line['price_break_from'], values.unit),
    manual_price: line['manual_price'] === true,
    shipment_terms:
      line['shipment_terms'] === 'ship-complete'
        ? ('ship-complete' as const)
        : undefined,
  };
}
export type SalesLine = NonNullable<ReturnType<typeof decodeLine>>;

// Decode the displayed subset of the owner's snapshot. Do not retain the
// customer profile or turn an unknown state into a draft. Sales reports
// `lines` since erp4us#657 and earlier versions one `line`; `line` stays set
// only for an order with exactly one line, so single-line work (allocation,
// reservation, execution) never acts on one line of several.
function decodeOrder(value: unknown, orderNumber?: string | null) {
  if (!isObject(value)) return null;
  const { id, status, customer, currency, revision } = value;
  const total = salesMoney(value['total']);
  const wire = value['lines'];
  const many = wire !== undefined;
  const raw = many ? wire : [value['line']];
  if (!Array.isArray(raw) || !raw.length || raw.length > maxSalesOrderLines)
    return null;
  const lines = raw.map((line: unknown) => decodeLine(line, many));
  const ids = lines.map((line) => line?.id).filter(Boolean);
  if (lines.some((line) => !line) || new Set(ids).size !== ids.length)
    return null;
  const decoded = lines as SalesLine[];
  const subtotal =
    value['subtotal'] === undefined ? total : salesMoney(value['subtotal']);
  const discount = value['discount'];
  const discountAmount = isObject(discount)
    ? salesMoney(discount['amount'])
    : null;
  const cancellation = value['cancellation'];
  const delivery = value['delivery_date'];
  // Shipped and open quantities (Sales 4.1); a malformed one fails the read.
  const lineIds = decoded.flatMap((line) => (line.id ? [line.id] : []));
  const fulfillment =
    value['fulfillment'] === undefined
      ? null
      : decodeFulfillment(value['fulfillment'], lineIds);
  if (
    (value['fulfillment'] !== undefined &&
      (fulfillment === null || status === 'draft')) ||
    typeof id !== 'string' ||
    !isArticleId(id) ||
    (status !== 'draft' && status !== 'confirmed' && status !== 'cancelled') ||
    !isObject(customer) ||
    typeof customer.name !== 'string' ||
    typeof customer.code !== 'string' ||
    currency !== 'EUR' ||
    total === null ||
    subtotal === null ||
    (discount !== undefined &&
      (!isObject(discount) ||
        !percentText(discount['percent']) ||
        discountAmount === null)) ||
    (delivery !== undefined && !isDate(delivery)) ||
    (status === 'cancelled') !== (cancellation !== undefined) ||
    (cancellation !== undefined &&
      (!isObject(cancellation) ||
        typeof cancellation['reason'] !== 'string' ||
        !cancellation['reason'] ||
        cancellation['reason'].length > 500 ||
        !isInstant(cancellation['cancelled_at'])))
  )
    return null;
  // Single-line work (reservation, shipment, execution) is for goods only.
  const line =
    decoded.length === 1 && decoded[0]?.unit === 'EA' ? decoded[0] : null;
  return {
    id,
    status: status as 'draft' | 'confirmed' | 'cancelled',
    currency,
    total,
    subtotal,
    discount:
      isObject(discount) && discountAmount !== null
        ? { percent: discount['percent'] as string, amount: discountAmount }
        : null,
    deliveryDate: isDate(delivery) ? delivery : null,
    fulfillment,
    cancellation: isObject(cancellation)
      ? {
          reason: cancellation['reason'] as string,
          cancelledAt: cancellation['cancelled_at'] as string,
        }
      : null,
    reductions: decodeReductions(value['reductions']),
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
    lines: decoded,
    line,
    allocationSource:
      status === 'confirmed' &&
      revision === 2 &&
      line &&
      receiptId(line.id) &&
      receiptId(value['confirmation_event_id']) &&
      !line.shipment_terms
        ? {
            line: line.id,
            revision,
            event: value['confirmation_event_id'],
          }
        : null,
  };
}

/** One cancelled open rest (erp4us#710): when, by whom, why and each
 * line's quantity before and after. A line reduced to nothing it shipped
 * leaves the order; Sales keeps its SKU and name as they were at the
 * reduction (erp4us#724), absent on older reductions. */
export interface OrderReduction {
  reason: string;
  reducedAt: string;
  reducedBy: string;
  /** The name Sales recorded with the step (erp4us#699), if any. */
  reducedByName: string | null;
  lines: {
    lineId: string;
    sku: string | null;
    name: string | null;
    from: string;
    to: string;
    unit: LineUnit;
  }[];
}

const reductionText = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value : null;

function decodeReductions(value: unknown): OrderReduction[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 50).flatMap((entry: unknown) => {
    if (
      !isObject(entry) ||
      typeof entry['reason'] !== 'string' ||
      !entry['reason'] ||
      !isInstant(entry['reduced_at']) ||
      typeof entry['reduced_by'] !== 'string' ||
      !Array.isArray(entry['lines'])
    )
      return [];
    const lines = entry['lines'].flatMap((line: unknown) => {
      if (!isObject(line)) return [];
      const { from, to, line_id: lineId } = line;
      if (typeof lineId !== 'string' || !isArticleId(lineId)) return [];
      const unit = isObject(from) ? from['unit'] : null;
      return isObject(from) &&
        isObject(to) &&
        (unit === 'EA' || unit === 'H') &&
        to['unit'] === unit &&
        typeof from['value'] === 'string' &&
        typeof to['value'] === 'string'
        ? [
            {
              lineId,
              sku: reductionText(line['sku']),
              name: reductionText(line['name']),
              from: from['value'],
              to: to['value'],
              unit: unit as LineUnit,
            },
          ]
        : [];
    });
    return lines.length
      ? [
          {
            reason: entry['reason'],
            reducedAt: entry['reduced_at'],
            reducedBy: entry['reduced_by'],
            reducedByName: actorName(entry['reduced_by_name']),
            lines,
          },
        ]
      : [];
  });
}

/** The owner's order snapshot as a command response returns it. */
export const decodeSalesOrder = decodeOrder;

export function decodeSalesRow(
  value: unknown,
  orderNumber: string | null | undefined,
) {
  const order = decodeOrder(value, orderNumber);
  if (!order) return null;
  const { customer, revision } = order;
  const identified = order.lines.flatMap(({ id, ...line }) =>
    id ? [{ ...line, id }] : [],
  );
  if (
    !customer.id ||
    identified.length !== order.lines.length ||
    revision === undefined ||
    (orderNumber && order.status === 'draft')
  )
    return null;
  return {
    ...order,
    revision,
    customer: { ...customer, id: customer.id },
    lines: identified,
    line:
      identified.length === 1 && identified[0].unit === 'EA'
        ? identified[0]
        : null,
  };
}

/** The order confirmation Sales renders at the current revision (confirmed
 * or cancelled orders; drafts answer 409). */
export const salesOrderPdfPath = (id: string) =>
  `${ordersPath}/${encodeURIComponent(id)}/pdf`;

export function readSalesOrderPdf(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return readOwnerPdf(salesOrderPdfPath(id), headers, signal);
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
  };
  if (filter.field === 'sku')
    return order.lines.some((line) => line.sku === filter.value);
  return values[filter.field] === filter.value;
}

export async function listSalesOrders(
  headers: Record<string, string>,
  signal: AbortSignal,
  filter: SalesFilter | null,
  after?: string,
  limit = salesDirectoryPageSize,
): Promise<SalesDirectoryResult> {
  const query = new URLSearchParams({ limit: String(limit) });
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
      body['items'].length > limit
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
