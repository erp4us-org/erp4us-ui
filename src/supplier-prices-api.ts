import { readBoundedJson } from './bounded-json';
import { type Supplier, unitPrice } from './procurement-terms-api';
import { receiptId } from './purchase-receipt-api';
import { calendarDate } from './supplier-confirmation-api';

export const supplierPricesRoute = '/supplier-prices';
export const supplierPricePermission = 'master-data.supplier-catalog.read';
export const supplierPriceEndpoint = '/v1/supplier-catalog:preview-prices';
export const supplierPriceHeader =
  'supplier_item_id,price,currency,unit,effective_date';
export const supplierPriceMaxBytes = 4096;
const maxRows = 20;
const supplierPageSize = 25;

const invalidReasons = [
  'columns',
  'supplierItemId',
  'price',
  'currency',
  'unit',
  'effectiveDate',
] as const;
type InvalidReason = (typeof invalidReasons)[number];
type ValidOutcome =
  | {
      status: 'currentPriceUnknown';
      articleId: string;
      mappingSource: 'master-data.supplier-catalog';
    }
  | {
      status:
        | 'duplicateRow'
        | 'conflictingRows'
        | 'mappingNotFound'
        | 'mappingUnavailable';
    };
interface Proposal {
  supplierItemId: string;
  price: string;
  currency: string;
  unit: string;
  effectiveDate: string;
}
interface SourceRow {
  sourceLine: number;
  source: string;
}
type Row = SourceRow &
  (
    | {
        outcome: { status: 'invalidRow'; reason: InvalidReason };
        proposed?: never;
      }
    | { outcome: ValidOutcome; proposed: Proposal }
  );
type Failure = { kind: 'denied' } | { kind: 'failed' };
type PreviewResult =
  { kind: 'ready'; rows: Row[] } | { kind: 'rejected' } | Failure;
type SuppliersResult =
  | {
      kind: 'ready';
      items: Supplier[];
      next: string | null;
    }
  | Failure;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function responseFailure(response: Response): Failure {
  return response.status === 401 || response.status === 403
    ? { kind: 'denied' }
    : { kind: 'failed' };
}

export async function readPriceSuppliers(
  headers: Record<string, string>,
  signal: AbortSignal,
  after: string | null,
): Promise<SuppliersResult> {
  const query = new URLSearchParams({
    role: 'supplier',
    limit: String(supplierPageSize),
  });
  if (after) query.set('after', after);
  try {
    const response = await fetch(`/v1/partners?${query}`, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status !== 200) return responseFailure(response);
    const page = await readBoundedJson(response, 64 * 1024);
    const partnerCode = /^[A-Z0-9-]{1,32}(?![\s\S])/;
    if (
      !record(page) ||
      !Array.isArray(page['items']) ||
      page['items'].length > supplierPageSize
    )
      return { kind: 'failed' };
    const items: Supplier[] = [];
    for (const raw of page['items']) {
      if (!record(raw)) return { kind: 'failed' };
      const { id, code, name, roles } = raw;
      if (
        raw['tenant_id'] !== headers['X-Erp4us-Tenant'] ||
        raw['organization_id'] !== headers['X-Erp4us-Organization'] ||
        !receiptId(id) ||
        !matches(code, partnerCode) ||
        code <= (items.at(-1)?.code ?? after ?? '') ||
        typeof name !== 'string' ||
        name.trim() === '' ||
        Array.from(name).length > 120 ||
        !Array.isArray(roles) ||
        !roles.includes('supplier') ||
        items.some((item) => item.id === id)
      )
        return { kind: 'failed' };
      items.push({ id, code, name });
    }
    const next = page['next_after'];
    if (
      next !== null &&
      (!matches(next, partnerCode) || next !== items.at(-1)?.code)
    )
      return { kind: 'failed' };
    return { kind: 'ready', items, next };
  } catch {
    return { kind: 'failed' };
  }
}

export function supplierPriceRequest(supplierId: string, csv: string) {
  if (csv.length > supplierPriceMaxBytes || !receiptId(supplierId)) return null;
  const body = JSON.stringify({ supplierId, csv });
  if (new TextEncoder().encode(body).length > supplierPriceMaxBytes)
    return null;
  const [header, ...lines] = csv
    .replace(/\r?\n(?![\s\S])/u, '')
    .split(/\r?\n/u);
  if (header !== supplierPriceHeader || !lines.length || lines.length > maxRows)
    return null;
  return { supplierId, body, lines };
}

function decodeRow(
  value: unknown,
  sourceLine: number,
  source: string,
): Row | null {
  if (
    !record(value) ||
    value['sourceLine'] !== sourceLine ||
    value['source'] !== source
  )
    return null;
  const raw = value['outcome'];
  if (!record(raw)) return null;
  const { status, reason, articleId, mappingSource } = raw;
  const proposal = value['proposed'];
  if (status === 'invalidRow') {
    const invalidReason = invalidReasons.find((known) => known === reason);
    return invalidReason &&
      Object.keys(value).length === 3 &&
      Object.keys(raw).length === 2
      ? { sourceLine, source, outcome: { status, reason: invalidReason } }
      : null;
  }
  if (
    !record(proposal) ||
    Object.keys(value).length !== 4 ||
    Object.keys(proposal).length !== 5
  )
    return null;
  const { supplierItemId, price, currency, unit, effectiveDate } = proposal;
  if (
    !matches(supplierItemId, /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}(?![\s\S])/) ||
    !matches(price, unitPrice) ||
    !matches(currency, /^[A-Z]{3}(?![\s\S])/) ||
    !matches(unit, /^[A-Z][A-Z0-9]{0,11}(?![\s\S])/) ||
    !calendarDate(effectiveDate) ||
    [supplierItemId, price, currency, unit, effectiveDate].join(',') !== source
  )
    return null;
  const proposed = { supplierItemId, price, currency, unit, effectiveDate };
  if (status === 'currentPriceUnknown') {
    return Object.keys(raw).length === 3 &&
      receiptId(articleId) &&
      mappingSource === 'master-data.supplier-catalog'
      ? {
          sourceLine,
          source,
          proposed,
          outcome: { status, articleId, mappingSource },
        }
      : null;
  }
  if (
    Object.keys(raw).length === 1 &&
    (status === 'duplicateRow' ||
      status === 'conflictingRows' ||
      status === 'mappingNotFound' ||
      status === 'mappingUnavailable')
  )
    return { sourceLine, source, proposed, outcome: { status } };
  return null;
}

export async function previewSupplierPrices(
  request: NonNullable<ReturnType<typeof supplierPriceRequest>>,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PreviewResult> {
  try {
    const response = await fetch(supplierPriceEndpoint, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: request.body,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 413 || response.status === 422)
      return { kind: 'rejected' };
    if (response.status !== 200) return responseFailure(response);
    const result = await readBoundedJson(response, 16 * 1024);
    if (
      !record(result) ||
      Object.keys(result).length !== 2 ||
      result['supplierId'] !== request.supplierId ||
      !Array.isArray(result['rows']) ||
      result['rows'].length !== request.lines.length
    )
      return { kind: 'failed' };
    const rows: Row[] = [];
    for (const [index, source] of request.lines.entries()) {
      const row = decodeRow(result['rows'][index], index + 2, source);
      if (!row) return { kind: 'failed' };
      rows.push(row);
    }
    return { kind: 'ready', rows };
  } catch {
    return { kind: 'failed' };
  }
}
