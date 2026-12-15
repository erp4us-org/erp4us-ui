import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

// Purchasing for a confirmed Sales order (erp4us#660, procurement 1.14.0):
// what is missing, the proposal per preferred supplier, drafts, and the
// order purchase orders with issue and cancellation.
export const orderPurchasingGrants = {
  read: 'procurement.purchase-order.read',
  reservation: 'inventory.reservation.read',
  article: 'master-data.article.read',
  partner: 'master-data.partner.read',
  draft: 'procurement.purchase-order.draft.write',
  issue: 'procurement.purchase-order.issue',
  confirm: 'procurement.purchase-order.confirmation.write',
  receive: 'inventory.purchase-receipt.write',
} as const;

const root = '/v1/procurement';
const idPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isId = (value: unknown): value is string =>
  typeof value === 'string' && idPattern.test(value);
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max = 200): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const isDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const isInstant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
const currency = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Z]{3}$/.test(value);

/** Whole pieces in EA, as text. */
function count(value: unknown): string | null {
  return object(value) &&
    value['unit'] === 'EA' &&
    typeof value['value'] === 'string' &&
    /^(?:0|[1-9]\d{0,9})$/.test(value['value'])
    ? value['value']
    : null;
}

function money(value: unknown, code: string): string | null {
  return object(value) &&
    value['currency'] === code &&
    typeof value['amount'] === 'string' &&
    /^(?:0|[1-9]\d{0,17})(?:\.\d{1,3})?$/.test(value['amount'])
    ? value['amount']
    : null;
}

// The price applies per `per` EA: 1, or a larger whole basis such as
// 100 EA when the supplier quotes it that way.
function unitPrice(
  value: unknown,
  code: string,
): { amount: string; per: string } | null {
  const per = object(value) ? value['per'] : null;
  return object(value) &&
    value['currency'] === code &&
    typeof value['amount'] === 'string' &&
    /^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(value['amount']) &&
    object(per) &&
    typeof per['value'] === 'string' &&
    /^[1-9]\d{0,17}$/.test(per['value']) &&
    per['unit'] === 'EA'
    ? { amount: value['amount'], per: per['value'] }
    : null;
}

function part(value: Record<string, unknown>) {
  const { sku, product_revision: revision } = value;
  return typeof sku === 'string' &&
    /^[A-Z0-9-]{1,32}$/.test(sku) &&
    (revision === null ||
      (typeof revision === 'string' && /^[A-Za-z0-9._-]{1,32}$/.test(revision)))
    ? { sku, revision: revision as string | null }
    : null;
}

export type AvailabilityPart = NonNullable<ReturnType<typeof decodePart>>;
function decodePart(value: unknown) {
  if (!object(value)) return null;
  const key = part(value);
  const lineIds = value['line_ids'];
  const needed = count(value['needed']);
  const inStock = value['in_stock'] === null ? null : count(value['in_stock']);
  const available = count(value['available']);
  const reserved = count(value['reserved']);
  const drafted = count(value['drafted']);
  const ordered = count(value['ordered']);
  const missing = count(value['missing']);
  if (
    !key ||
    !Array.isArray(lineIds) ||
    !lineIds.length ||
    !lineIds.every(isId) ||
    needed === null ||
    (value['in_stock'] !== null && inStock === null) ||
    available === null ||
    reserved === null ||
    drafted === null ||
    ordered === null ||
    missing === null
  )
    return null;
  return {
    ...key,
    lineIds: lineIds as string[],
    needed,
    inStock,
    available,
    reserved,
    drafted,
    ordered,
    missing,
  };
}

export type Availability = NonNullable<ReturnType<typeof decodeAvailability>>;
export function decodeAvailability(value: unknown, orderId: string) {
  if (
    !object(value) ||
    value['sales_order_id'] !== orderId ||
    (value['order_state'] !== 'active' &&
      value['order_state'] !== 'cancelled') ||
    typeof value['blocked'] !== 'boolean' ||
    !Array.isArray(value['parts']) ||
    value['parts'].length > 200
  )
    return null;
  const parts = value['parts'].map(decodePart);
  if (parts.some((entry) => !entry)) return null;
  return {
    orderState: value['order_state'],
    blocked: value['blocked'],
    parts: parts as AvailabilityPart[],
  };
}

const unresolvedReasons = [
  'unknown_article',
  'no_preferred_supplier',
  'supplier_unavailable',
  'no_purchase_price',
  'price_unit_mismatch',
] as const;
export type UnresolvedReason = (typeof unresolvedReasons)[number];

function decodeUnresolved(value: unknown) {
  if (!object(value)) return null;
  const key = part(value);
  const missing = count(value['missing']);
  const reason = value['reason'];
  const name = value['name'];
  return key &&
    missing !== null &&
    (name === null || text(name)) &&
    unresolvedReasons.includes(reason as UnresolvedReason)
    ? {
        ...key,
        name: name as string | null,
        missing,
        reason: reason as UnresolvedReason,
      }
    : null;
}

function decodeSupplier(value: unknown) {
  return object(value) &&
    isId(value['id']) &&
    typeof value['code'] === 'string' &&
    /^[A-Z0-9-]{1,32}$/.test(value['code']) &&
    text(value['name'], 120)
    ? { id: value['id'], code: value['code'], name: value['name'] }
    : null;
}

function decodeLine(value: unknown, code: string) {
  if (!object(value)) return null;
  const key = part(value);
  const quantity = count(value['quantity']);
  const price = unitPrice(value['unit_price'], code);
  const net = money(value['net'], code);
  const lead = value['lead_time_days'];
  return key &&
    text(value['name']) &&
    quantity !== null &&
    quantity !== '0' &&
    price !== null &&
    net !== null &&
    Number.isInteger(lead) &&
    (lead as number) >= 0 &&
    (lead as number) <= 365
    ? {
        ...key,
        name: value['name'] as string,
        quantity,
        unitPrice: price.amount,
        pricePer: price.per,
        net,
        leadTimeDays: lead as number,
      }
    : null;
}
export type PurchaseLine = NonNullable<ReturnType<typeof decodeLine>>;

function decodeLines(value: unknown, code: string) {
  if (!Array.isArray(value) || !value.length || value.length > 200) return null;
  const lines = value.map((line) => decodeLine(line, code));
  return lines.some((line) => !line) ? null : (lines as PurchaseLine[]);
}

export type Proposal = NonNullable<ReturnType<typeof decodeProposal>>;
export function decodeProposal(value: unknown, orderId: string) {
  if (
    !object(value) ||
    value['sales_order_id'] !== orderId ||
    !Array.isArray(value['purchase_orders']) ||
    !Array.isArray(value['unresolved'])
  )
    return null;
  const orders = value['purchase_orders'].map((order: unknown) => {
    if (!object(order) || !currency(order['currency'])) return null;
    const code = order['currency'];
    const supplier = decodeSupplier(order['supplier']);
    const total = money(order['total'], code);
    const lines = decodeLines(order['lines'], code);
    return supplier && total !== null && lines && isDate(order['expected_date'])
      ? {
          supplier,
          currency: code,
          expectedDate: order['expected_date'],
          total,
          lines,
        }
      : null;
  });
  const unresolved = value['unresolved'].map(decodeUnresolved);
  if (orders.some((order) => !order) || unresolved.some((entry) => !entry))
    return null;
  return {
    purchaseOrders: orders as NonNullable<(typeof orders)[number]>[],
    unresolved: unresolved as NonNullable<(typeof unresolved)[number]>[],
  };
}

const orderStates = [
  'draft',
  'issued',
  'partly_received',
  'received',
  'cancelled',
] as const;
export type OrderPurchaseState = (typeof orderStates)[number];

// Received so far per line (Procurement 1.15, erp4us#664); older owners
// report no line IDs and no received quantities.
function decodeReceivedLines(value: unknown, lines: PurchaseLine[]) {
  if (!Array.isArray(value)) return null;
  const received = value.map((line: unknown, index) => {
    if (!object(line)) return null;
    const id = line['line_id'];
    const total = line['received'];
    if (total === undefined)
      return id === undefined || isId(id)
        ? { lineId: (id as string | undefined) ?? null, received: null }
        : null;
    const pieces = count(total);
    return isId(id) &&
      pieces !== null &&
      +pieces <= +(lines[index]?.quantity ?? 0)
      ? { lineId: id, received: pieces }
      : null;
  });
  const known = received.filter((line) => line !== null);
  return known.length === lines.length
    ? lines.map((line, index) => ({ ...line, ...known[index] }))
    : null;
}

function decodeConfirmation(value: unknown, lineIds: (string | null)[]) {
  if (value === undefined || value === null) return null;
  if (
    !object(value) ||
    !isDate(value['delivery_date']) ||
    !isInstant(value['confirmed_at']) ||
    (value['supplier_reference'] !== null &&
      !text(value['supplier_reference'], 64)) ||
    !Array.isArray(value['lines']) ||
    value['lines'].length > 50
  )
    return undefined;
  const lines = value['lines'].map((line: unknown) =>
    object(line) &&
    isId(line['line_id']) &&
    lineIds.includes(line['line_id']) &&
    isDate(line['delivery_date'])
      ? { lineId: line['line_id'], deliveryDate: line['delivery_date'] }
      : null,
  );
  if (lines.some((line) => !line)) return undefined;
  return {
    deliveryDate: value['delivery_date'],
    supplierReference: value['supplier_reference'] as string | null,
    lines: lines as { lineId: string; deliveryDate: string }[],
    confirmedAt: value['confirmed_at'],
  };
}

export type OrderPurchaseOrder = NonNullable<
  ReturnType<typeof decodeOrderPurchaseOrder>
>;
export function decodeOrderPurchaseOrder(value: unknown) {
  if (!object(value) || !currency(value['currency'])) return null;
  const code = value['currency'];
  const state = value['state'];
  const number = value['purchase_order_number'];
  const revision = value['revision'];
  const supplier = decodeSupplier(value['supplier']);
  const total = money(value['total'], code);
  const purchaseLines = decodeLines(value['lines'], code);
  const lines = purchaseLines
    ? decodeReceivedLines(value['lines'], purchaseLines)
    : null;
  const confirmation = lines
    ? decodeConfirmation(
        value['confirmation'],
        lines.map((line) => line.lineId),
      )
    : undefined;
  const cancellation = value['cancellation'];
  const issuedAt = value['issued_at'];
  if (
    !isId(value['purchase_order_id']) ||
    !isId(value['sales_order_id']) ||
    !orderStates.includes(state as OrderPurchaseState) ||
    confirmation === undefined ||
    (number !== null &&
      !(typeof number === 'string' && /^PO-\d{8,19}$/.test(number))) ||
    !Number.isSafeInteger(revision) ||
    (revision as number) < 1 ||
    !supplier ||
    total === null ||
    !lines ||
    !isDate(value['expected_date']) ||
    typeof value['overdue'] !== 'boolean' ||
    !isInstant(value['created_at']) ||
    (issuedAt !== null && !isInstant(issuedAt)) ||
    (cancellation !== null &&
      !(
        object(cancellation) &&
        text(cancellation['reason'], 500) &&
        isInstant(cancellation['cancelled_at'])
      )) ||
    (state === 'cancelled') !== (cancellation !== null) ||
    (state === 'draft') !== (number === null)
  )
    return null;
  return {
    id: value['purchase_order_id'],
    number: number as string | null,
    salesOrderId: value['sales_order_id'],
    revision: revision as number,
    state: state as OrderPurchaseState,
    supplier,
    currency: code,
    total,
    expectedDate: value['expected_date'],
    overdue: value['overdue'],
    lines,
    confirmation,
    issuedAt: issuedAt as string | null,
    cancellation: object(cancellation)
      ? {
          reason: cancellation['reason'] as string,
          cancelledAt: cancellation['cancelled_at'] as string,
        }
      : null,
  };
}

export type PurchasingRead<T> =
  { kind: 'ok'; value: T } | { kind: 'denied' | 'missing' | 'unavailable' };
export type PurchasingWrite<T> =
  | { kind: 'ok'; value: T }
  | {
      kind: 'denied' | 'missing' | 'conflict' | 'invalid' | 'unknown';
    };

async function request(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  body?: unknown,
) {
  return fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers:
      body === undefined
        ? { ...headers, Accept: 'application/json' }
        : {
            ...headers,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    cache: 'no-store',
    redirect: 'error',
  });
}

async function read<T>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (body: unknown) => T | null,
): Promise<PurchasingRead<T>> {
  try {
    const response = await request(path, headers, signal);
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (!response.ok) return { kind: 'unavailable' };
    const value = decode(await readBoundedJson(response, 512 * 1024));
    return value === null ? { kind: 'unavailable' } : { kind: 'ok', value };
  } catch {
    return { kind: 'unavailable' };
  }
}

// A write whose answer is lost or unverifiable is "unknown": the caller may
// repeat the same command ID, which the owner replays.
async function write<T>(
  path: string,
  body: unknown,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (body: unknown) => T | null,
): Promise<PurchasingWrite<T>> {
  try {
    const response = await request(path, headers, signal, body);
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 409) return { kind: 'conflict' };
    if (response.status === 400 || response.status === 422)
      return { kind: 'invalid' };
    if (!response.ok) return { kind: 'unknown' };
    const value = decode(await readBoundedJson(response, 512 * 1024));
    return value === null ? { kind: 'unknown' } : { kind: 'ok', value };
  } catch {
    return { kind: 'unknown' };
  }
}

const salesOrderPath = (id: string) =>
  `${root}/sales-orders/${encodeURIComponent(id)}`;

export function readAvailability(
  orderId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return read(
    `${salesOrderPath(orderId)}/availability`,
    headers,
    signal,
    (body) => decodeAvailability(body, orderId),
  );
}

export function readProposal(
  orderId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return read(
    `${salesOrderPath(orderId)}/purchase-proposal`,
    headers,
    signal,
    (body) => decodeProposal(body, orderId),
  );
}

export function createDrafts(
  orderId: string,
  commandId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return write(
    `${salesOrderPath(orderId)}/purchase-orders`,
    { command_id: commandId },
    headers,
    signal,
    (body) => {
      if (
        !object(body) ||
        body['sales_order_id'] !== orderId ||
        body['command_id'] !== commandId ||
        !Array.isArray(body['purchase_orders'])
      )
        return null;
      const orders = body['purchase_orders'].map(decodeOrderPurchaseOrder);
      return orders.every(
        (order) => order?.salesOrderId === orderId && order.state === 'draft',
      )
        ? (orders as OrderPurchaseOrder[])
        : null;
    },
  );
}

export function listOrderPurchaseOrders(
  filter: { salesOrderId?: string; overdue?: boolean; after?: string },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ limit: '50' });
  if (filter.salesOrderId) query.set('sales_order_id', filter.salesOrderId);
  if (filter.overdue) query.set('overdue', 'true');
  if (filter.after) query.set('after', filter.after);
  return read(
    `${root}/order-purchase-orders?${query}`,
    headers,
    signal,
    (body) => {
      if (
        !object(body) ||
        !Array.isArray(body['items']) ||
        body['items'].length > 50
      )
        return null;
      const items = body['items'].map(decodeOrderPurchaseOrder);
      const next = body['next_cursor'];
      if (
        items.some(
          (item) =>
            !item ||
            (filter.salesOrderId &&
              item.salesOrderId !== filter.salesOrderId) ||
            (filter.overdue && !item.overdue),
        ) ||
        (next !== null && !isId(next))
      )
        return null;
      return {
        items: items as OrderPurchaseOrder[],
        next: next as string | null,
      };
    },
  );
}

function orderCommand(
  order: OrderPurchaseOrder,
  segment: 'issue' | 'cancellation' | 'supplier-confirmation',
  body: Record<string, unknown>,
  expected: OrderPurchaseOrder['state'],
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return write(
    `${root}/order-purchase-orders/${encodeURIComponent(order.id)}/${segment}`,
    { ...body, expected_revision: order.revision },
    headers,
    signal,
    (value) => {
      const saved = decodeOrderPurchaseOrder(value);
      return saved?.id === order.id &&
        saved.state === expected &&
        saved.revision === order.revision + 1
        ? saved
        : null;
    },
  );
}

export function issueOrderPurchaseOrder(
  order: OrderPurchaseOrder,
  commandId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return orderCommand(
    order,
    'issue',
    { command_id: commandId },
    'issued',
    headers,
    signal,
  );
}

export function cancelOrderPurchaseOrder(
  order: OrderPurchaseOrder,
  commandId: string,
  reason: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return orderCommand(
    order,
    'cancellation',
    { command_id: commandId, reason },
    'cancelled',
    headers,
    signal,
  );
}

/** Record the supplier's order confirmation of an issued or partly received
 * order; the delivery date applies to every line. */
export function confirmOrderPurchaseOrder(
  order: OrderPurchaseOrder,
  commandId: string,
  confirmation: { deliveryDate: string; supplierReference: string | null },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return orderCommand(
    order,
    'supplier-confirmation',
    {
      command_id: commandId,
      delivery_date: confirmation.deliveryDate,
      ...(confirmation.supplierReference
        ? { supplier_reference: confirmation.supplierReference }
        : {}),
    },
    order.state,
    headers,
    signal,
  );
}

// Goods receipt in Inventory for an issued order purchase order (erp4us#664).
const receiptLine = (value: unknown) => {
  if (!object(value) || !isId(value['line_id'])) return null;
  const key = part(value);
  return key ? { lineId: value['line_id'], ...key } : null;
};

export type ReceiptLine = NonNullable<
  ReturnType<typeof decodeReceiptStatusLine>
>;
function decodeReceiptStatusLine(value: unknown) {
  const line = receiptLine(value);
  if (!line || !object(value)) return null;
  const ordered = count(value['ordered']);
  const received = count(value['received']);
  const open = count(value['open']);
  return ordered !== null &&
    received !== null &&
    open !== null &&
    +received + +open === +ordered
    ? { ...line, ordered, received, open }
    : null;
}

function decodeAllocation(value: unknown) {
  const line = receiptLine(value);
  if (!line || !object(value) || !isId(value['sales_order_id'])) return null;
  const quantity = count(value['quantity']);
  const date = value['delivery_date'];
  return quantity !== null &&
    quantity !== '0' &&
    (date === null || isDate(date))
    ? {
        ...line,
        salesOrderId: value['sales_order_id'],
        quantity,
        deliveryDate: date as string | null,
      }
    : null;
}

export type PurchaseReceipt = NonNullable<ReturnType<typeof decodeReceipt>>;
function decodeReceipt(value: unknown, purchaseOrderId: string) {
  if (
    !object(value) ||
    !isId(value['receipt_id']) ||
    value['purchase_order_id'] !== purchaseOrderId ||
    !isInstant(value['recorded_at']) ||
    !Array.isArray(value['lines']) ||
    !value['lines'].length ||
    value['lines'].length > 50 ||
    !Array.isArray(value['allocations']) ||
    value['allocations'].length > 200
  )
    return null;
  const lines = value['lines'].map((line: unknown) => {
    const key = receiptLine(line);
    if (!key || !object(line)) return null;
    const quantity = count(line['quantity']);
    const total = count(line['received_total']);
    const ordered = count(line['ordered']);
    return quantity !== null && total !== null && ordered !== null
      ? { ...key, quantity, receivedTotal: total, ordered }
      : null;
  });
  const allocations = value['allocations'].map(decodeAllocation);
  if (lines.some((line) => !line) || allocations.some((entry) => !entry))
    return null;
  return {
    id: value['receipt_id'],
    recordedAt: value['recorded_at'],
    lines: lines as NonNullable<(typeof lines)[number]>[],
    allocations: allocations as NonNullable<(typeof allocations)[number]>[],
  };
}

export type ReceiptStatus = NonNullable<ReturnType<typeof decodeReceiptStatus>>;
function decodeReceiptStatus(value: unknown, purchaseOrderId: string) {
  if (
    !object(value) ||
    value['purchase_order_id'] !== purchaseOrderId ||
    !['open', 'received', 'cancelled'].includes(value['state'] as string) ||
    !Array.isArray(value['lines']) ||
    value['lines'].length > 50 ||
    !Array.isArray(value['receipts']) ||
    value['receipts'].length > 100
  )
    return null;
  const lines = value['lines'].map(decodeReceiptStatusLine);
  const receipts = value['receipts'].map((receipt: unknown) =>
    decodeReceipt(receipt, purchaseOrderId),
  );
  if (lines.some((line) => !line) || receipts.some((receipt) => !receipt))
    return null;
  return {
    state: value['state'] as 'open' | 'received' | 'cancelled',
    lines: lines as ReceiptLine[],
    receipts: receipts as PurchaseReceipt[],
  };
}

const receiptsPath = (purchaseOrderId: string) =>
  `/v1/inventory/purchase-orders/${encodeURIComponent(purchaseOrderId)}/receipts`;

export function readReceipts(
  purchaseOrderId: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return read(receiptsPath(purchaseOrderId), headers, signal, (body) =>
    decodeReceiptStatus(body, purchaseOrderId),
  );
}

/** Book received goods; the command ID is the receipt ID, so a repeated
 * command after an unknown answer returns the recorded receipt. */
export function receiveGoods(
  purchaseOrderId: string,
  commandId: string,
  lines: { lineId: string; pieces: string }[],
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return write(
    receiptsPath(purchaseOrderId),
    {
      command_id: commandId,
      lines: lines.map((line) => ({
        line_id: line.lineId,
        quantity: { value: line.pieces, unit: 'EA' },
      })),
    },
    headers,
    signal,
    (body) => {
      const receipt = decodeReceipt(body, purchaseOrderId);
      return receipt?.id === commandId ? receipt : null;
    },
  );
}

export const orderStateLabels = {
  draft: 'orderPurchasingDraft',
  issued: 'orderPurchasingIssued',
  partly_received: 'orderPurchasingPartlyReceived',
  received: 'orderPurchasingReceived',
  cancelled: 'orderPurchasingCancelledState',
} as const satisfies Record<OrderPurchaseOrder['state'], Message>;
export function orderStateTone(order: OrderPurchaseOrder) {
  return order.state === 'issued' || order.state === 'received'
    ? 'success'
    : order.state === 'cancelled'
      ? 'warning'
      : 'neutral';
}
