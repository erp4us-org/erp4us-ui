import { ownerRead, ownerWrite, type OwnerRead } from './owner-client';
import { isDirectoryId } from './sales-api';

// Customer invoices and incoming payments (sales-v1.yaml, erp4us#768). Sales
// owns numbering, terms, VAT, totals, balances and the overdue status; the
// browser shows them and sends only the actor's confirmed command.
export const salesInvoicesRoute = '/sales/invoices';
const invoicesPath = `/v1${salesInvoicesRoute}`;
export const invoicePageSize = 50;

export const invoiceGrants = {
  read: 'sales.invoice.read',
  issue: 'sales.invoice.issue',
  payment: 'sales.payment.record',
} as const;
// Issuing also reads the order and the company letterhead.
export const invoiceIssueGrants = [
  invoiceGrants.issue,
  'sales.order.read',
  'master-data.company-profile.read',
] as const;

export const invoiceStatuses = [
  'open',
  'partly_paid',
  'overdue',
  'paid',
] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

// The list views: everything, a balance remains, past due, or settled.
export const invoiceViews = ['open', 'overdue', 'paid'] as const;
export type InvoiceView = (typeof invoiceViews)[number];
export function invoiceViewParam(params: { getAll(name: string): string[] }) {
  const [view, ...duplicates] = params.getAll('view');
  return !duplicates.length && invoiceViews.includes(view as InvoiceView)
    ? (view as InvoiceView)
    : null;
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max = 200): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const date = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const instant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  !Number.isNaN(Date.parse(value));
const percent = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^(?:100|[1-9]?[0-9](?:\.[0-9]?[1-9])?)$/.test(value);
const invoiceNumber = /^INV-[0-9]{8,19}$/;

/** EUR amount with exactly two decimals, as Sales reports it. */
function money(value: unknown): string | null {
  return object(value) &&
    value['currency'] === 'EUR' &&
    typeof value['amount'] === 'string' &&
    /^(?:0|[1-9]\d{0,17})\.\d{2}$/.test(value['amount'])
    ? value['amount']
    : null;
}
const cents = (amount: string) => BigInt(amount.replace('.', ''));

/** "1234,5" or "1234.50" as Sales' two-decimal text; null if not a positive
 * amount of at most two decimals. */
export function paymentAmount(value: string): string | null {
  const match = /^(\d{1,15})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const amount = `${whole}.${(match[2] ?? '').padEnd(2, '0')}`;
  return cents(amount) > 0n ? amount : null;
}
export const exceeds = (amount: string, balance: string) =>
  cents(amount) > cents(balance);

export type InvoiceItem = {
  id: string;
  number: string;
  customer: string;
  dueDate: string;
  total: string;
  remaining: string;
  status: InvoiceStatus;
};

function decodeItem(value: unknown): InvoiceItem | null {
  if (!object(value)) return null;
  const total = money(value['total']);
  const remaining = money(value['remaining']);
  const status = value['status'] as InvoiceStatus;
  return isDirectoryId(value['invoice_id']) &&
    typeof value['invoice_number'] === 'string' &&
    invoiceNumber.test(value['invoice_number']) &&
    text(value['customer'], 300) &&
    date(value['due_date']) &&
    total !== null &&
    remaining !== null &&
    !exceeds(remaining, total) &&
    invoiceStatuses.includes(status)
    ? {
        id: value['invoice_id'].toLowerCase(),
        number: value['invoice_number'],
        customer: value['customer'],
        dueDate: value['due_date'],
        total,
        remaining,
        status,
      }
    : null;
}

export type InvoiceLine = {
  lineId: string;
  sku: string;
  name: string;
  quantity: string;
  unitPrice: string;
  per: string;
  discountPercent: string | null;
  orderDiscount: string;
  net: string;
  vatPercent: string;
};
export type Invoice = {
  id: string;
  number: string;
  orderId: string;
  orderNumber: string;
  issuedAt: string;
  issuedBy: string;
  customer: { id: string; code: string; name: string };
  paymentDays: number;
  dueDate: string;
  finalInvoice: boolean;
  deliveryNotes: { shipmentId: string; number: string; shippedAt: string }[];
  lines: InvoiceLine[];
  taxes: { percent: string; taxable: string; amount: string }[];
  net: string;
  vat: string;
  total: string;
};

function decodeLine(value: unknown): InvoiceLine | null {
  if (!object(value)) return null;
  const quantity = value['quantity'];
  const price = value['unit_price'];
  const per = object(price) ? price['per'] : null;
  const unitPrice =
    object(price) &&
    price['currency'] === 'EUR' &&
    typeof price['amount'] === 'string' &&
    /^\d{1,12}(?:\.\d{1,6})?$/.test(price['amount'])
      ? price['amount']
      : null;
  const orderDiscount = money(value['order_discount']);
  const net = money(value['net']);
  const discount = value['discount_percent'];
  if (
    !isDirectoryId(value['line_id']) ||
    !text(value['sku'], 64) ||
    !text(value['name'], 300) ||
    !object(quantity) ||
    quantity['unit'] !== 'EA' ||
    typeof quantity['value'] !== 'string' ||
    !/^[1-9]\d{0,3}$/.test(quantity['value']) ||
    unitPrice === null ||
    !object(per) ||
    per['unit'] !== 'EA' ||
    typeof per['value'] !== 'string' ||
    !/^[1-9]\d{0,5}$/.test(per['value']) ||
    (discount !== null && discount !== undefined && !percent(discount)) ||
    orderDiscount === null ||
    net === null ||
    !percent(value['vat_percent'])
  )
    return null;
  return {
    lineId: value['line_id'].toLowerCase(),
    sku: value['sku'],
    name: value['name'],
    quantity: quantity['value'],
    unitPrice,
    per: per['value'],
    discountPercent: typeof discount === 'string' ? discount : null,
    orderDiscount,
    net,
    vatPercent: value['vat_percent'],
  };
}

export function decodeInvoice(value: unknown): Invoice | null {
  if (!object(value)) return null;
  const customer = value['customer'];
  const notes = value['delivery_notes'];
  const lines = value['lines'];
  const taxes = value['taxes'];
  const net = money(value['net']);
  const vat = money(value['vat']);
  const total = money(value['total']);
  const days = value['payment_days'];
  if (
    !isDirectoryId(value['id']) ||
    typeof value['invoice_number'] !== 'string' ||
    !invoiceNumber.test(value['invoice_number']) ||
    !isDirectoryId(value['order_id']) ||
    !text(value['order_number'], 40) ||
    !instant(value['issued_at']) ||
    !isDirectoryId(value['issued_by']) ||
    !object(customer) ||
    !isDirectoryId(customer['id']) ||
    !text(customer['code'], 64) ||
    !text(customer['name'], 300) ||
    typeof days !== 'number' ||
    !Number.isInteger(days) ||
    days < 0 ||
    days > 365 ||
    !date(value['due_date']) ||
    typeof value['final_invoice'] !== 'boolean' ||
    !Array.isArray(notes) ||
    !notes.length ||
    notes.length > 50 ||
    !Array.isArray(lines) ||
    !lines.length ||
    lines.length > 50 ||
    !Array.isArray(taxes) ||
    !taxes.length ||
    taxes.length > 50 ||
    net === null ||
    vat === null ||
    total === null
  )
    return null;
  const deliveryNotes = notes.map((note: unknown) =>
    object(note) &&
    isDirectoryId(note['shipment_id']) &&
    text(note['delivery_note_number'], 40) &&
    instant(note['shipped_at'])
      ? {
          shipmentId: note['shipment_id'].toLowerCase(),
          number: note['delivery_note_number'],
          shippedAt: note['shipped_at'],
        }
      : null,
  );
  const decodedLines = lines.map(decodeLine);
  const decodedTaxes = taxes.map((tax: unknown) => {
    if (!object(tax) || !percent(tax['percent'])) return null;
    const taxable = money(tax['taxable']);
    const amount = money(tax['amount']);
    return taxable !== null && amount !== null
      ? { percent: tax['percent'], taxable, amount }
      : null;
  });
  if (
    deliveryNotes.some((note) => !note) ||
    decodedLines.some((line) => !line) ||
    decodedTaxes.some((tax) => !tax)
  )
    return null;
  return {
    id: value['id'].toLowerCase(),
    number: value['invoice_number'],
    orderId: value['order_id'].toLowerCase(),
    orderNumber: value['order_number'],
    issuedAt: value['issued_at'],
    issuedBy: value['issued_by'],
    customer: {
      id: customer['id'].toLowerCase(),
      code: customer['code'],
      name: customer['name'],
    },
    paymentDays: days,
    dueDate: value['due_date'],
    finalInvoice: value['final_invoice'],
    deliveryNotes: deliveryNotes as Invoice['deliveryNotes'],
    lines: decodedLines as InvoiceLine[],
    taxes: decodedTaxes as Invoice['taxes'],
    net,
    vat,
    total,
  };
}

export type Payment = {
  commandId: string;
  amount: string;
  paymentDate: string;
  reference: string;
  recordedBy: string;
  recordedAt: string;
  remaining: string;
};

function decodePayment(value: unknown): Payment | null {
  if (!object(value) || !object(value['payment'])) return null;
  const payment = value['payment'];
  const amount = money(payment['amount']);
  const remaining = money(value['remaining']);
  return isDirectoryId(payment['command_id']) &&
    amount !== null &&
    date(payment['payment_date']) &&
    text(payment['reference'], 140) &&
    isDirectoryId(value['recorded_by']) &&
    instant(value['recorded_at']) &&
    remaining !== null
    ? {
        commandId: payment['command_id'].toLowerCase(),
        amount,
        paymentDate: payment['payment_date'],
        reference: payment['reference'],
        recordedBy: value['recorded_by'],
        recordedAt: value['recorded_at'],
        remaining,
      }
    : null;
}

const call = (headers: Record<string, string>, signal: AbortSignal) => ({
  headers,
  signal,
  timeout: 10000,
});

export type InvoicePage = { items: InvoiceItem[]; next: string | null };

/** One page of invoice balances, sorted by invoice ID. */
export function listInvoices(
  headers: Record<string, string>,
  signal: AbortSignal,
  filter: { unpaid?: boolean; overdue?: boolean } = {},
  after?: string,
): Promise<OwnerRead<InvoicePage>> {
  const query = new URLSearchParams({ limit: String(invoicePageSize) });
  if (after) query.set('after', after);
  if (filter.unpaid) query.set('unpaid', 'true');
  if (filter.overdue) query.set('overdue', 'true');
  return ownerRead(
    `${invoicesPath}?${query}`,
    { ...call(headers, signal), limit: 256 * 1024 },
    (body) => {
      if (
        !object(body) ||
        !Array.isArray(body['items']) ||
        body['items'].length > invoicePageSize
      )
        return null;
      const items = body['items'].map(decodeItem);
      const ids = new Set(items.map((item) => item?.id));
      const next = body['next_after'];
      if (
        items.some((item) => !item) ||
        ids.size !== items.length ||
        (next !== null &&
          (!isDirectoryId(next) || next === after || !items.length))
      )
        return null;
      return {
        items: items as InvoiceItem[],
        next: next === null ? null : next.toLowerCase(),
      };
    },
  );
}

/** How many invoices are overdue, across at most `pages` pages; null when
 * there are more (an incomplete count is not a count). */
export async function countOverdueInvoices(
  headers: Record<string, string>,
  signal: AbortSignal,
  pages = 8,
): Promise<OwnerRead<number | null>> {
  let count = 0;
  let after: string | undefined;
  for (let page = 0; page < pages; page++) {
    const read = await listInvoices(headers, signal, { overdue: true }, after);
    if (read.kind !== 'ok') return read;
    count += read.value.items.filter(
      (item) => item.status === 'overdue',
    ).length;
    if (!read.value.next) return { kind: 'ok', value: count };
    after = read.value.next;
  }
  return { kind: 'ok', value: null };
}

export function readInvoice(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${invoicesPath}/${encodeURIComponent(id)}`,
    { ...call(headers, signal), limit: 256 * 1024 },
    decodeInvoice,
  );
}

export function findInvoice(
  number: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${invoicesPath}/by-number/${encodeURIComponent(number)}`,
    { ...call(headers, signal), limit: 256 * 1024 },
    decodeInvoice,
  );
}
export const isInvoiceNumber = (value: string) => invoiceNumber.test(value);

export type InvoiceBalance = { item: InvoiceItem; payments: Payment[] };

export function readInvoicePayments(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${invoicesPath}/${encodeURIComponent(id)}/payments`,
    { ...call(headers, signal), limit: 256 * 1024 },
    (body): InvoiceBalance | null => {
      if (!object(body) || !Array.isArray(body['payments'])) return null;
      const item = decodeItem(body['item']);
      const payments = body['payments'].slice(0, 1000).map(decodePayment);
      return item && payments.every(Boolean)
        ? { item, payments: payments as Payment[] }
        : null;
    },
  );
}

export type PaymentInput = {
  amount: string;
  paymentDate: string;
  reference: string;
};

/** Records a confirmed incoming payment; the same command replays. */
export function recordPayment(
  invoiceId: string,
  commandId: string,
  input: PaymentInput,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerWrite(
    `${invoicesPath}/${encodeURIComponent(invoiceId)}/payments`,
    {
      command_id: commandId,
      amount: { amount: input.amount, currency: 'EUR' },
      payment_date: input.paymentDate,
      reference: input.reference,
    },
    call(headers, signal),
    decodePayment,
  );
}

export type IssueInput = {
  revision: number;
  shipmentIds: string[];
  vatRates: { lineId: string; percent: string }[];
  paymentDays?: number;
};

/** Issues one invoice for whole delivery notes of an order. A new invoice
 * takes its ID from the command; an identical retry returns it. */
export function issueInvoice(
  orderId: string,
  commandId: string,
  input: IssueInput,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerWrite(
    `/v1/sales/orders/${encodeURIComponent(orderId)}/invoices`,
    {
      command_id: commandId,
      expected_revision: input.revision,
      shipment_ids: input.shipmentIds,
      vat_rates: input.vatRates.map(({ lineId, percent }) => ({
        line_id: lineId,
        percent,
      })),
      ...(input.paymentDays === undefined
        ? {}
        : { payment_days: input.paymentDays }),
    },
    { ...call(headers, signal), limit: 256 * 1024 },
    decodeInvoice,
  );
}

export const invoicePdfPath = (id: string) =>
  `${invoicesPath}/${encodeURIComponent(id)}/pdf`;

export type InvoiceXml =
  | { kind: 'ready'; xml: Blob; name: string }
  | { kind: 'denied' | 'missing' | 'incomplete' | 'unavailable' };

/** The EN 16931 XML Sales renders beside the PDF, kept in memory. */
export async function readInvoiceXml(
  id: string,
  number: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<InvoiceXml> {
  try {
    const response = await fetch(
      `${invoicesPath}/${encodeURIComponent(id)}/xml`,
      {
        headers: { ...headers, Accept: 'application/xml' },
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        cache: 'no-store',
        redirect: 'error',
      },
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    // The issued snapshot lacks a required detail, e.g. the seller VAT ID.
    if (response.status === 422) return { kind: 'incomplete' };
    const type = response.headers.get('Content-Type') ?? '';
    if (!response.ok || !/^(?:application|text)\/xml(?:;|$)/i.test(type))
      return { kind: 'unavailable' };
    const xml = await response.blob();
    if (!xml.size || xml.size > 2 * 1024 * 1024) return { kind: 'unavailable' };
    return {
      kind: 'ready',
      xml: new Blob([xml], { type: 'application/xml' }),
      name: `${number}.xml`,
    };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** Saves a file read into memory under the given name. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
