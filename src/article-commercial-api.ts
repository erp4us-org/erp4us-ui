import { decodeArticle, isArticleId, type Article } from './article-api';
import { readBoundedJson } from './bounded-json';
import { isDirectoryId } from './sales-api';

// Article commercial facts (master-data-v1.yaml, erp4us#647): the Article
// kind, its sales and purchase unit prices and the preferred supplier with
// lead time, and the minimum stock below which Procurement proposes to
// reorder (erp4us#717), and whether each unit ships with a serial number
// (erp4us#687), and quantity breaks of both prices (erp4us#803). Master Data
// owns them; the browser shows them and sends the actor's complete
// replacement with the revision it reviewed.
export const articleCommercialWrite = 'master-data.article-commercial.write';
export const articleKinds = [
  'machine',
  'spare_part',
  'bought_in_part',
  // Own work sold in hours, never bought or stocked (erp4us#684).
  'service',
] as const;
export type ArticleKind = (typeof articleKinds)[number];

export type CommercialPrice = {
  amount: string;
  currency: string;
  per: { value: string; unit: string };
};
/** From `from` (a quantity in the price's unit) on, `price` applies. */
export type PriceBreak = {
  from: { value: string; unit: string };
  price: CommercialPrice;
};
/** Master Data keeps at most this many breaks per price. */
export const maxPriceBreaks = 10;
export type ArticleCommercial = {
  kind: ArticleKind;
  salesPrice: CommercialPrice | null;
  purchasePrice: CommercialPrice | null;
  /** Ascending quantity breaks of the sales price; empty when none. */
  salesPriceBreaks: PriceBreak[];
  /** Quantity breaks of the purchase price at the preferred supplier. */
  purchasePriceBreaks: PriceBreak[];
  preferredSupplier: {
    partnerId: string;
    leadTimeDays: number;
    /** The supplier's own number for the article (erp4us#722). */
    supplierArticleNumber: string | null;
  } | null;
  /** Whole pieces (EA); null when no minimum is kept. */
  minimumStock: string | null;
  /** Each unit ships with its own serial number. */
  serialNumbered: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};
/** `invalid`: Master Data reported facts this Workspace cannot read. */
export type CommercialRead = ArticleCommercial | 'invalid' | null;

export type CommercialInput = {
  kind: ArticleKind;
  sales_price?: CommercialPrice;
  purchase_price?: CommercialPrice;
  /** Omitted keeps the stored breaks while their price stays; [] clears. */
  sales_price_breaks?: PriceBreak[];
  purchase_price_breaks?: PriceBreak[];
  preferred_supplier?: {
    partner_id: string;
    lead_time_days: number;
    supplier_article_number?: string;
  };
  /** null clears the minimum; an omitted one is kept by Master Data. */
  minimum_stock?: { value: string; unit: 'EA' } | null;
  serial_numbered?: boolean;
};
export type CommercialResult =
  | { kind: 'saved'; article: Article; commercial: CommercialRead }
  /** `detail`: Master Data's reason for a refused write, when it gave one. */
  | { kind: 'invalid'; detail: string | null }
  | {
      kind: 'conflict' | 'denied' | 'missing' | 'unavailable';
    };

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Canonical decimal text as Master Data stores it: not negative, at most 18
// integer and 6 fractional digits.
const amount = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^(?:0|[1-9]\d{0,17}(?:\.\d{0,5}[1-9])?|0\.\d{0,5}[1-9])$/.test(value);
const code = (value: unknown, pattern: RegExp): value is string =>
  typeof value === 'string' && pattern.test(value);

function decodePrice(value: unknown): CommercialPrice | null | 'invalid' {
  if (value === undefined) return null;
  if (
    !object(value) ||
    !amount(value.amount) ||
    !code(value.currency, /^[A-Z]{3}$/) ||
    !object(value.per) ||
    !code(value.per.value, /^(?!0$)(?:[1-9]\d{0,17}|0)(?:\.\d{1,6})?$/) ||
    !code(value.per.unit, /^[A-Za-z0-9_-]{1,16}$/)
  )
    return 'invalid';
  return {
    amount: value.amount,
    currency: value.currency,
    per: { value: value.per.value, unit: value.per.unit },
  };
}

function decodeBreaks(value: unknown): PriceBreak[] | 'invalid' {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > maxPriceBreaks) return 'invalid';
  const breaks: PriceBreak[] = [];
  for (const step of value) {
    const price = object(step) ? decodePrice(step.price) : 'invalid';
    if (
      !object(step) ||
      price === null ||
      price === 'invalid' ||
      !object(step.from) ||
      !code(step.from.value, /^(?!0$)(?:[1-9]\d{0,17}|0)(?:\.\d{1,6})?$/) ||
      step.from.unit !== price.per.unit
    )
      return 'invalid';
    breaks.push({
      from: { value: step.from.value as string, unit: price.per.unit },
      price,
    });
  }
  return breaks;
}

/** 1 to 64 characters without control characters or outer spaces. */
export const isSupplierArticleNumber = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 64 &&
  /^\S(?:[^\x00-\x1f\x7f]*\S)?$/.test(value);

/** Commercial facts from an Article read; null when Master Data reports none. */
export function decodeCommercial(value: unknown): CommercialRead {
  if (!object(value) || !('commercial' in value) || value.commercial == null)
    return null;
  const facts = value.commercial;
  if (!object(facts) || !articleKinds.includes(facts.kind as ArticleKind))
    return 'invalid';
  const salesPrice = decodePrice(facts.sales_price);
  const purchasePrice = decodePrice(facts.purchase_price);
  const supplier = facts.preferred_supplier;
  if (salesPrice === 'invalid' || purchasePrice === 'invalid') return 'invalid';
  const salesPriceBreaks = decodeBreaks(facts.sales_price_breaks);
  const purchasePriceBreaks = decodeBreaks(facts.purchase_price_breaks);
  if (salesPriceBreaks === 'invalid' || purchasePriceBreaks === 'invalid')
    return 'invalid';
  const minimum = facts.minimum_stock;
  if (
    minimum != null &&
    (!object(minimum) ||
      minimum.unit !== 'EA' ||
      !code(minimum.value, /^(?:0|[1-9]\d{0,17})$/))
  )
    return 'invalid';
  if (
    supplier !== undefined &&
    (!object(supplier) ||
      !isDirectoryId(supplier.partner_id) ||
      !Number.isInteger(supplier.lead_time_days) ||
      (supplier.lead_time_days as number) < 0 ||
      (supplier.lead_time_days as number) > 365 ||
      (supplier.supplier_article_number !== undefined &&
        !isSupplierArticleNumber(supplier.supplier_article_number)))
  )
    return 'invalid';
  const serial = facts.serial_numbered;
  if (serial !== undefined && typeof serial !== 'boolean') return 'invalid';
  const updatedAt =
    typeof facts.updated_at === 'string' &&
    !Number.isNaN(Date.parse(facts.updated_at))
      ? facts.updated_at
      : null;
  return {
    kind: facts.kind as ArticleKind,
    salesPrice,
    purchasePrice,
    salesPriceBreaks,
    purchasePriceBreaks,
    preferredSupplier: object(supplier)
      ? {
          partnerId: (supplier.partner_id as string).toLowerCase(),
          leadTimeDays: supplier.lead_time_days as number,
          supplierArticleNumber:
            (supplier.supplier_article_number as string | undefined) ?? null,
        }
      : null,
    minimumStock: object(minimum) ? (minimum.value as string) : null,
    serialNumbered: serial === true,
    updatedAt,
    updatedBy: isDirectoryId(facts.updated_by)
      ? facts.updated_by.toLowerCase()
      : null,
  };
}

/** Canonical EUR price per 1 EA (or per hour) from the actor's text. */
export function eurPerEach(
  text: string,
  unit: 'EA' | 'H' = 'EA',
): CommercialPrice | null {
  const match = /^0*(\d+)(?:[.,](\d+))?$/.exec(text.trim());
  if (!match) return null;
  const whole = match[1].replace(/^0+(?=\d)/, '');
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (whole.length > 18 || fraction.length > 6) return null;
  return {
    amount: fraction ? `${whole}.${fraction}` : whole,
    currency: 'EUR',
    per: { value: '1', unit },
  };
}

export function isEurPerEach(price: CommercialPrice, unit: 'EA' | 'H' = 'EA') {
  return (
    price.currency === 'EUR' &&
    price.per.value === '1' &&
    price.per.unit === unit
  );
}

export async function readArticleCommercial(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<
  | { kind: 'ready'; article: Article; commercial: CommercialRead }
  | { kind: 'denied' | 'missing' | 'unavailable' }
> {
  if (!isArticleId(id)) return { kind: 'missing' };
  try {
    const response = await fetch(`/v1/articles/${id}`, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (!response.ok) return { kind: 'unavailable' };
    const body = await readBoundedJson(response, 64 * 1024);
    const article = decodeArticle(body);
    return article && article.id.toLowerCase() === id.toLowerCase()
      ? { kind: 'ready', article, commercial: decodeCommercial(body) }
      : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

// The plain reason of a refused write (RFC 9457 `detail`), when it has one.
async function problemDetail(response: Response): Promise<string | null> {
  try {
    const body = await readBoundedJson(response, 4096);
    const detail = object(body) ? body['detail'] : null;
    return typeof detail === 'string' &&
      detail.length <= 200 &&
      !/[\x00-\x1f\x7f]/.test(detail)
      ? detail
      : null;
  } catch {
    return null;
  }
}

/** Replaces all commercial facts at the reviewed Article revision. */
export async function setArticleCommercial(
  article: Article,
  input: CommercialInput,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<CommercialResult> {
  if (!isArticleId(article.id)) return { kind: 'missing' };
  try {
    const response = await fetch(`/v1/articles/${article.id}/set-commercial`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expected_revision: article.revision, ...input }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 409) return { kind: 'conflict' };
    if (response.status === 400 || response.status === 422)
      return { kind: 'invalid', detail: await problemDetail(response) };
    if (!response.ok) return { kind: 'unavailable' };
    const body = await readBoundedJson(response, 64 * 1024);
    const saved = decodeArticle(body);
    return saved &&
      saved.id.toLowerCase() === article.id.toLowerCase() &&
      saved.revision === article.revision + 1
      ? { kind: 'saved', article: saved, commercial: decodeCommercial(body) }
      : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}
