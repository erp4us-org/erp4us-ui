import { priceBreakFrom } from './price-breaks';
import { ownerRead, ownerRequest, ownerWrite } from './owner-client';
import { readBoundedJson } from './bounded-json';
import { readOwnerPdf } from './owner-pdf';
import { actorName } from './actor-name';
import { decodeCommercial } from './article-commercial-api';
import {
  isDirectoryId,
  isPriceBasis,
  isServiceHours,
  offeredVersion,
  type LineUnit,
} from './sales-api';

// Sales quotations (sales-v1.yaml, erp4us#541). Sales owns numbering,
// validity, expiry and every lifecycle transition; the browser only sends
// the actor's explicit command with the revision it reviewed.
export const salesQuotationsRoute = '/sales/quotations';
const quotationsPath = `/v1${salesQuotationsRoute}`;
export const quotationPageSize = 25;

export const quotationGrants = {
  read: 'sales.quotation.read',
  draft: 'sales.quotation.draft.write',
  issue: 'sales.quotation.issue',
  decide: 'sales.quotation.record-decision',
  convert: 'sales.quotation.convert',
  orderDraft: 'sales.order.draft.create',
} as const;

export const quotationStatuses = [
  'draft',
  'issued',
  'accepted',
  'declined',
  'expired',
] as const;
export type QuotationStatus = (typeof quotationStatuses)[number];

export type QuotationLine = {
  // Owner line id; Sales 2.x returns its single line without one.
  id: string | null;
  sku: string;
  // Absent (null) for a Master Data article sold without a Manufacturing
  // product revision (Sales 4.1, erp4us#671).
  product_revision: string | null;
  offeredVersion: string | null;
  name: string;
  // Hours (H) for a Master Data service (erp4us#684), else whole EA.
  unit: LineUnit;
  pieces: string;
  // EUR per `price_per` EA as Sales reports it; may carry more than two
  // decimals. The basis is 1 EA unless the article is priced per more,
  // e.g. EUR 23.78 per 100 EA (erp4us#673).
  unit_price: string;
  price_per: string;
  discount_percent: string | null;
  // EUR line net after the line discount, as Sales computed it.
  net: string;
  /** The catalog price came from the quantity break from this quantity. */
  price_break_from: string | null;
  /** The price was entered for this line instead of taken from the catalog. */
  manual_price: boolean;
};

export type QuotationOffer = {
  customer: { id: string; code: string; name: string };
  lines: QuotationLine[];
  currency: 'EUR';
  subtotal: string;
  discount: { percent: string; amount: string } | null;
  total: string;
};

export type Quotation = {
  id: string;
  revision: number;
  status: QuotationStatus;
  createdAt: string;
  updatedAt: string;
  offer: QuotationOffer;
  issuance: {
    number: string;
    issuedAt: string;
    issuedBy: string;
    issuedByName: string | null;
    validUntil: string;
    revision: number;
  } | null;
  decision: {
    outcome: 'accepted' | 'declined';
    decidedAt: string;
    recordedBy: string;
    recordedByName: string | null;
    revision: number;
  } | null;
  conversion: {
    orderId: string;
    convertedAt: string;
    convertedBy: string;
    convertedByName: string | null;
  } | null;
};

// Sales 3.0 write shape: the actor's lines in order. A line without a unit
// price takes the catalog price when Sales saves the draft.
export type QuotationLineInput = {
  sku: string;
  // Omitted for a Master Data article without a product revision.
  product_revision?: string;
  quantity: { value: string; unit: LineUnit };
  unit_price?: {
    amount: string;
    currency: 'EUR';
    per: { value: string; unit: LineUnit };
  };
  discount_percent?: string;
};

export type QuotationOfferInput = {
  customer_id: string;
  lines: QuotationLineInput[];
  discount_percent?: string;
};

export type QuotationRead =
  | { kind: 'found'; quotation: Quotation }
  | { kind: 'missing' | 'denied' | 'unavailable' };
export type QuotationPage =
  | { kind: 'ready'; items: Quotation[]; next: string | null }
  | { kind: 'denied' | 'unavailable' };
export type QuotationCommand =
  | { kind: 'saved'; quotation: Quotation }
  | { kind: 'missing' | 'conflict' | 'invalid' | 'denied' | 'unavailable' };
export type QuotationConversion =
  | { kind: 'converted'; orderId: string }
  | { kind: 'missing' | 'conflict' | 'invalid' | 'denied' | 'unavailable' };
export type QuotationPdf =
  | { kind: 'ready'; pdf: Blob }
  | { kind: 'draft' | 'missing' | 'denied' | 'unavailable' };

export function isQuotationNumber(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^SQ-(?!00000000(?![\s\S]))(?:[0-9]{8}|[1-9][0-9]{8,18})(?![\s\S])/.test(
      value,
    )
  );
}

export const isQuotationSku = (value: string) =>
  /^[A-Z0-9-]{1,64}(?![\s\S])/.test(value);

/** The actor's EUR price per 1 EA as Sales' canonical decimal text (no
 * insignificant zeros, at most six decimals, not negative), or null. */
export function canonicalUnitPrice(value: string): string | null {
  return canonicalDecimal(value, 6, 18);
}

/** A discount percentage from 0 to 100 with at most two decimals, as
 * canonical text, or null. */
export function canonicalPercent(value: string): string | null {
  const text = canonicalDecimal(value, 2, 3);
  return text !== null && Number(text) <= 100 ? text : null;
}

function canonicalDecimal(value: string, decimals: number, digits: number) {
  const match = /^0*(\d+)(?:[.,](\d+))?$/.exec(value.trim());
  if (!match) return null;
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (fraction.length > decimals || whole.length > digits) return null;
  return fraction ? `${whole}.${fraction}` : whole;
}
export const isQuotationRevision = (value: string) =>
  /^[A-Za-z0-9._-]{1,32}(?![\s\S])/.test(value);
export const isQuotationPieces = (value: string) =>
  /^(?:[1-9][0-9]{0,2}|1000)$/.test(value);

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
const text = (value: unknown, max = 200): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const instant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
const revision = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 1 &&
  (value as number) <= 4294967295;
const money = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,9})\.\d{2}$/.test(value);
const unitAmount = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,9})(?:\.\d{1,6})?$/.test(value);
const percent = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^(?:100(?:\.0{1,2})?|[1-9]?\d(?:\.\d{1,2})?)$/.test(value);
const eur = (value: unknown): string | null =>
  object(value) && value.currency === 'EUR' && money(value.amount)
    ? value.amount
    : null;
export const maxQuotationLines = 50;

function decodeCustomer(customer: unknown) {
  return object(customer) &&
    isDirectoryId(customer.id) &&
    text(customer.code, 64) &&
    text(customer.name)
    ? // Keep only what the page shows; the captured profile stays with Sales.
      {
        id: customer.id.toLowerCase(),
        code: customer.code,
        name: customer.name,
      }
    : null;
}

// Sales 3.0 (erp4us#637): several lines with money objects, an optional
// discount per line and per document, and the owner's subtotal and total.
function decodeLine(line: unknown): QuotationLine | null {
  if (
    !object(line) ||
    !isDirectoryId(line.id) ||
    typeof line.sku !== 'string' ||
    !isQuotationSku(line.sku) ||
    (line.product_revision !== undefined &&
      (typeof line.product_revision !== 'string' ||
        !isQuotationRevision(line.product_revision))) ||
    !text(line.name) ||
    !object(line.quantity) ||
    (line.quantity.unit !== 'EA' && line.quantity.unit !== 'H') ||
    typeof line.quantity.value !== 'string' ||
    !(line.quantity.unit === 'EA'
      ? /^[1-9]\d{0,9}$/.test(line.quantity.value)
      : isServiceHours(line.quantity.value)) ||
    !object(line.unit_price) ||
    line.unit_price.currency !== 'EUR' ||
    !unitAmount(line.unit_price.amount) ||
    !object(line.unit_price.per) ||
    !isPriceBasis(line.unit_price.per.value) ||
    line.unit_price.per.unit !== line.quantity.unit ||
    (line.discount_percent !== undefined && !percent(line.discount_percent))
  )
    return null;
  const net = eur(line.net);
  const version = offeredVersion(line, line.quantity.unit);
  if (net === null || version === false) return null;
  return {
    id: line.id.toLowerCase(),
    sku: line.sku,
    offeredVersion: version,
    product_revision:
      typeof line.product_revision === 'string' ? line.product_revision : null,
    name: line.name,
    unit: line.quantity.unit,
    pieces: line.quantity.value,
    unit_price: line.unit_price.amount,
    price_per: line.unit_price.per.value,
    discount_percent: (line.discount_percent as string | undefined) ?? null,
    net,
    price_break_from: priceBreakFrom(line.price_break_from, line.quantity.unit),
    manual_price: line.manual_price === true,
  };
}

function decodeLines(value: Record<string, unknown>): QuotationOffer | null {
  const customer = decodeCustomer(value.customer);
  const { lines, currency, discount } = value;
  const subtotal = eur(value.subtotal);
  const total = eur(value.total);
  if (
    !customer ||
    !Array.isArray(lines) ||
    !lines.length ||
    lines.length > maxQuotationLines ||
    currency !== 'EUR' ||
    subtotal === null ||
    total === null
  )
    return null;
  const decoded = lines
    .map(decodeLine)
    .filter((line): line is QuotationLine => line !== null);
  if (decoded.length !== lines.length) return null;
  const ids = new Set(decoded.map((line) => line.id));
  if (ids.size !== decoded.length) return null;
  let documentDiscount: QuotationOffer['discount'] = null;
  if (discount !== undefined) {
    const amount = object(discount) ? eur(discount.amount) : null;
    if (!object(discount) || !percent(discount.percent) || amount === null)
      return null;
    documentDiscount = { percent: discount.percent, amount };
  }
  return {
    customer,
    lines: decoded,
    currency,
    subtotal,
    discount: documentDiscount,
    total,
  };
}

function decodeOffer(value: unknown): QuotationOffer | null {
  if (!object(value)) return null;
  if (value.lines !== undefined) return decodeLines(value);
  // Sales 2.x: one flat line whose net is the total.
  const { line, currency, total } = value;
  const customer = decodeCustomer(value.customer);
  if (
    !customer ||
    !object(line) ||
    typeof line.sku !== 'string' ||
    !isQuotationSku(line.sku) ||
    typeof line.product_revision !== 'string' ||
    !isQuotationRevision(line.product_revision) ||
    !text(line.name) ||
    line.unit !== 'EA' ||
    typeof line.pieces !== 'string' ||
    !/^[1-9]\d{0,9}$/.test(line.pieces) ||
    !money(line.unit_price) ||
    currency !== 'EUR' ||
    !money(total)
  )
    return null;
  return {
    customer,
    lines: [
      {
        id: null,
        sku: line.sku,
        product_revision: line.product_revision,
        offeredVersion: null,
        name: line.name,
        unit: 'EA',
        pieces: line.pieces,
        unit_price: line.unit_price,
        price_per: '1',
        discount_percent: null,
        net: total,
        price_break_from: null,
        manual_price: false,
      },
    ],
    currency,
    subtotal: total,
    discount: null,
    total,
  };
}

export function decodeQuotation(value: unknown): Quotation | null {
  if (!object(value)) return null;
  const { id, status, created_at, updated_at, decision, conversion } = value;
  const offer = decodeOffer(value.offer);
  if (
    !isDirectoryId(id) ||
    !revision(value.revision) ||
    !quotationStatuses.includes(status as QuotationStatus) ||
    !instant(created_at) ||
    !instant(updated_at) ||
    !offer
  )
    return null;
  const issued =
    value.quotation_number !== undefined ||
    value.issued_at !== undefined ||
    value.valid_until !== undefined;
  if (
    issued &&
    (!isQuotationNumber(value.quotation_number) ||
      !instant(value.issued_at) ||
      !isDirectoryId(value.issued_by) ||
      !instant(value.valid_until) ||
      !revision(value.issued_revision))
  )
    return null;
  // A draft has no issuance; every later state carries the owner's evidence.
  if ((status === 'draft') === issued) return null;
  let recorded: Quotation['decision'] = null;
  if (decision !== undefined) {
    if (
      !object(decision) ||
      (decision.outcome !== 'accepted' && decision.outcome !== 'declined') ||
      !instant(decision.decided_at) ||
      !isDirectoryId(decision.recorded_by) ||
      !revision(decision.revision)
    )
      return null;
    recorded = {
      outcome: decision.outcome,
      decidedAt: decision.decided_at,
      recordedBy: decision.recorded_by,
      recordedByName: actorName(decision.recorded_by_name),
      revision: decision.revision,
    };
  }
  if (
    (status === 'accepted' || status === 'declined') !== !!recorded ||
    (recorded && recorded.outcome !== status)
  )
    return null;
  let converted: Quotation['conversion'] = null;
  if (conversion !== undefined) {
    if (
      status !== 'accepted' ||
      !object(conversion) ||
      !isDirectoryId(conversion.order_id) ||
      !instant(conversion.converted_at) ||
      !isDirectoryId(conversion.converted_by)
    )
      return null;
    converted = {
      orderId: conversion.order_id.toLowerCase(),
      convertedAt: conversion.converted_at,
      convertedBy: conversion.converted_by,
      convertedByName: actorName(conversion.converted_by_name),
    };
  }
  return {
    id: id.toLowerCase(),
    revision: value.revision as number,
    status: status as QuotationStatus,
    createdAt: created_at,
    updatedAt: updated_at,
    offer,
    issuance: issued
      ? {
          number: value.quotation_number as string,
          issuedAt: value.issued_at as string,
          issuedBy: value.issued_by as string,
          issuedByName: actorName(value.issued_by_name),
          validUntil: value.valid_until as string,
          revision: value.issued_revision as number,
        }
      : null,
    decision: recorded,
    conversion: converted,
  };
}

const call = (headers: Record<string, string>, signal: AbortSignal) => ({
  headers,
  signal,
  timeout: 8000,
  limit: 64 * 1024,
});
const unknownAsUnavailable = <K extends string>(kind: K) =>
  (kind === 'unknown' ? 'unavailable' : kind) as
    Exclude<K, 'unknown'> | 'unavailable';

export async function listQuotations(
  headers: Record<string, string>,
  signal: AbortSignal,
  after?: string,
  // Issued quotations only: one number exactly, or the numbers it starts.
  filter?: { quotation_number: string } | { number_prefix: string },
): Promise<QuotationPage> {
  const query = new URLSearchParams({ limit: String(quotationPageSize) });
  if (after) query.set('after', after);
  for (const [name, value] of Object.entries(filter ?? {}))
    query.set(name, value);
  const read = await ownerRead(
    `${quotationsPath}?${query}`,
    // Up to 25 quotations of up to 50 lines each.
    { ...call(headers, signal), limit: 2 * 1024 * 1024 },
    (body) => {
      if (
        !object(body) ||
        !Array.isArray(body.items) ||
        body.items.length > quotationPageSize
      )
        return null;
      const items: Quotation[] = [];
      const ids = new Set<string>();
      for (const raw of body.items) {
        const quotation = decodeQuotation(raw);
        if (!quotation || ids.has(quotation.id)) return null;
        ids.add(quotation.id);
        items.push(quotation);
      }
      const next = body.next_after;
      if (
        next !== null &&
        (!isDirectoryId(next) || next === after || !items.length)
      )
        return null;
      return { items, next: next === null ? null : next.toLowerCase() };
    },
  );
  return read.kind === 'ok'
    ? { kind: 'ready', ...read.value }
    : { kind: read.kind === 'denied' ? 'denied' : 'unavailable' };
}

export async function readQuotation(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<QuotationRead> {
  const read = await ownerRead(
    `${quotationsPath}/${encodeURIComponent(id)}`,
    call(headers, signal),
    (body) => {
      const quotation = decodeQuotation(body);
      return quotation?.id === id.toLowerCase() ? quotation : null;
    },
  );
  return read.kind === 'ok'
    ? { kind: 'found', quotation: read.value }
    : { kind: read.kind };
}

async function command(
  path: string,
  method: 'POST' | 'PUT',
  body: unknown,
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<QuotationCommand> {
  const write = await ownerWrite(
    path,
    body,
    { ...call(headers, signal), method },
    (answer) => {
      const quotation = decodeQuotation(answer);
      return quotation?.id === id ? quotation : null;
    },
  );
  return write.kind === 'ok'
    ? { kind: 'saved', quotation: write.value }
    : { kind: unknownAsUnavailable(write.kind) };
}

export function createQuotation(
  id: string,
  offer: QuotationOfferInput,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return command(quotationsPath, 'POST', { id, offer }, id, headers, signal);
}

export function updateQuotation(
  quotation: Quotation,
  offer: QuotationOfferInput,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const { id, revision: expected_revision } = quotation;
  return command(
    `${quotationsPath}/${id}`,
    'PUT',
    { expected_revision, offer },
    id,
    headers,
    signal,
  );
}

export function issueQuotation(
  quotation: Quotation,
  validUntil: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const { id, revision: expected_revision } = quotation;
  return command(
    `${quotationsPath}/${id}/issue`,
    'POST',
    { expected_revision, valid_until: validUntil },
    id,
    headers,
    signal,
  );
}

export function decideQuotation(
  quotation: Quotation,
  outcome: 'accept' | 'decline',
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const { id, revision: expected_revision } = quotation;
  return command(
    `${quotationsPath}/${id}/${outcome}`,
    'POST',
    { expected_revision },
    id,
    headers,
    signal,
  );
}

// The caller keeps command_id and order_id for the same reviewed revision so a
// retry after a lost response recovers the original draft.
export async function convertQuotation(
  quotation: Quotation,
  ids: { command: string; order: string; deliveryDate?: string },
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<QuotationConversion> {
  // 422: a delivery date in the past, or (before erp4us#657) several lines
  // or a discount that a single-line order could not hold.
  const write = await ownerWrite(
    `${quotationsPath}/${quotation.id}/conversion`,
    {
      expected_revision: quotation.revision,
      command_id: ids.command,
      order_id: ids.order,
      ...(ids.deliveryDate ? { delivery_date: ids.deliveryDate } : {}),
    },
    call(headers, signal),
    (body) =>
      object(body) &&
      isDirectoryId(body.id) &&
      body.id.toLowerCase() === ids.order
        ? ids.order
        : null,
  );
  return write.kind === 'ok'
    ? { kind: 'converted', orderId: write.value }
    : { kind: unknownAsUnavailable(write.kind) };
}

/** The printable A4 quotation Sales renders from the issued snapshot. */
export function readQuotationPdf(
  quotation: Quotation,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<QuotationPdf> {
  return readOwnerPdf(
    `${quotationsPath}/${encodeURIComponent(quotation.id)}/pdf`,
    headers,
    signal,
  );
}

/** Whether a decision can still be recorded: the owner decides expiry, the
 * browser only hides actions whose deadline has already passed. */
export function quotationOpen(quotation: Quotation, now = Date.now()) {
  return (
    quotation.status === 'issued' &&
    !!quotation.issuance &&
    Date.parse(quotation.issuance.validUntil) > now
  );
}

/** An open offer whose cutoff falls within the next seven days. */
export function quotationExpiringSoon(quotation: Quotation, now = Date.now()) {
  return (
    quotationOpen(quotation, now) &&
    Date.parse(quotation.issuance?.validUntil ?? '') <= now + 7 * 86_400_000
  );
}

/** A Master Data article Sales can quote as it is, without a product
 * revision: Sales prices it from its EUR sales price per N EA (erp4us#671,
 * erp4us#673). */
export type SellableArticle = {
  sku: string;
  name: string;
  price: string;
  per: string;
  // H for a service sold in hours.
  unit: LineUnit;
};
export type SellableArticleLookup =
  | { kind: 'found'; article: SellableArticle }
  | { kind: 'invalid' | 'missing' | 'unpriced' | 'denied' | 'unavailable' };

export async function findSellableArticle(
  sku: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<SellableArticleLookup> {
  if (!isQuotationSku(sku)) return { kind: 'invalid' };
  try {
    const response = await ownerRequest(
      `/v1/articles:find-by-sku?${new URLSearchParams({ sku })}`,
      { headers, signal, timeout: 8000, credentials: 'omit' },
    );
    if (response.status !== 200) {
      await response.body?.cancel();
      if (response.status === 404) return { kind: 'missing' };
      if (response.status === 400) return { kind: 'invalid' };
      if (response.status === 401 || response.status === 403)
        return { kind: 'denied' };
      return { kind: 'unavailable' };
    }
    const body = await readBoundedJson(response, 64 * 1024);
    // Only the exact, case-sensitive SKU identifies the Article.
    if (!object(body) || body.sku !== sku || !text(body.name))
      return { kind: 'unavailable' };
    const commercial = decodeCommercial(body);
    if (commercial === 'invalid') return { kind: 'unavailable' };
    const price = commercial?.salesPrice;
    if (
      !price ||
      price.currency !== 'EUR' ||
      (price.per.unit !== 'EA' && price.per.unit !== 'H') ||
      !isPriceBasis(price.per.value)
    )
      return { kind: 'unpriced' };
    return {
      kind: 'found',
      article: {
        sku,
        name: body.name,
        price: price.amount,
        per: price.per.value,
        unit: price.per.unit,
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}
