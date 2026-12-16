import { decodeArticle, isArticleId, type Article } from './article-api';
import { readBoundedJson } from './bounded-json';
import { isDirectoryId } from './sales-api';

// Article commercial facts (master-data-v1.yaml, erp4us#647): the Article
// kind, its sales and purchase unit prices and the preferred supplier with
// lead time, and the minimum stock below which Procurement proposes to
// reorder (erp4us#717), and whether each unit ships with a serial number
// (erp4us#687). Master Data owns them; the browser shows them and sends the
// actor's complete replacement with the revision it reviewed.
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
export type ArticleCommercial = {
  kind: ArticleKind;
  salesPrice: CommercialPrice | null;
  purchasePrice: CommercialPrice | null;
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
  | {
      kind: 'conflict' | 'invalid' | 'denied' | 'missing' | 'unavailable';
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
      return { kind: 'invalid' };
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
