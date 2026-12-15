import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';
import {
  ownerRead,
  ownerWrite,
  type OwnerRead,
  type OwnerWrite,
} from './owner-client';

// Client for Master Data imports (erp4us#682): one spreadsheet of partners or
// Articles is checked first; nothing is written before it is applied.
export const importRoute = '/master-data/import';
export const importGrants = {
  check: 'master-data.import.check',
  apply: 'master-data.import.apply',
} as const;
export const importLimit = 1024 * 1024;
const path = '/v1/imports';

export const xlsxType =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const importAccept = `.csv,text/csv,.xlsx,${xlsxType}`;

// The column templates the owner reads (master-data-v1.yaml, checkImport).
export const importTemplates = {
  partners: [
    'code',
    'name',
    'roles',
    'contact',
    'street',
    'postal_code',
    'city',
    'country',
    'payment_days',
    'currency',
    'language',
  ],
  articles: [
    'sku',
    'name',
    'kind',
    'unit',
    'currency',
    'sales_price',
    'purchase_price',
    'price_per',
    'supplier_code',
    'lead_time_days',
  ],
} as const;

export type ImportKind = keyof typeof importTemplates;
export const rowStatuses = [
  'new',
  'changed',
  'unchanged',
  'error',
  'created',
  'updated',
] as const;
export type RowStatus = (typeof rowStatuses)[number];
export const changeFields = [
  'roles',
  'address',
  'name',
  'contact',
  'payment_days',
  'currency',
  'language',
  'kind',
  'sales_price',
  'purchase_price',
  'preferred_supplier',
] as const;
export type ChangeField = (typeof changeFields)[number];

export interface ImportRow {
  row: number;
  key: string;
  status: RowStatus;
  changes: ChangeField[];
  errors: string[];
}
export type ImportCounts = Record<RowStatus, number>;
export interface ImportReport {
  counts: ImportCounts;
  rows: ImportRow[];
}
export interface MasterDataImport {
  id: string;
  kind: ImportKind;
  status: 'checked' | 'applying' | 'applied';
  created_at: string;
  ignored_columns: string[];
  check: ImportReport;
  result: (ImportReport & { applied_at: string }) | null;
}

/** An upload the owner could not read: too large, not CSV/XLSX, or a file
 * whose header or rows it rejects (`detail` is the owner's reason). */
export type ImportUpload =
  | { kind: 'ok'; value: MasterDataImport }
  | { kind: 'too-large' | 'type' | 'denied' | 'unavailable' }
  | { kind: 'unreadable'; detail: string };

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const instant = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

function decodeRow(value: unknown): ImportRow | null {
  if (!record(value)) return null;
  const { row, key, status, changes = [], errors = [] } = value;
  if (
    !count(row) ||
    typeof key !== 'string' ||
    !rowStatuses.includes(status as RowStatus) ||
    !strings(changes) ||
    !changes.every((change) => changeFields.includes(change as ChangeField)) ||
    !strings(errors)
  )
    return null;
  return {
    row: row as number,
    key,
    status: status as RowStatus,
    changes: changes as ChangeField[],
    errors,
  };
}

function decodeReport(value: unknown): ImportReport | null {
  if (!record(value) || !record(value['counts'])) return null;
  const counts = value['counts'];
  if (!rowStatuses.every((status) => count(counts[status]))) return null;
  const rows = value['rows'];
  if (!Array.isArray(rows)) return null;
  const decoded = rows.map(decodeRow);
  if (decoded.some((row) => row === null)) return null;
  return {
    counts: Object.fromEntries(
      rowStatuses.map((status) => [status, counts[status]]),
    ) as ImportCounts,
    rows: decoded as ImportRow[],
  };
}

export function decodeImport(value: unknown): MasterDataImport | null {
  if (!record(value)) return null;
  const { id, kind, status, created_at, ignored_columns, result } = value;
  const check = decodeReport(value['check']);
  if (
    typeof id !== 'string' ||
    !isArticleId(id) ||
    (kind !== 'partners' && kind !== 'articles') ||
    (status !== 'checked' && status !== 'applying' && status !== 'applied') ||
    !instant(created_at) ||
    !strings(ignored_columns) ||
    !check
  )
    return null;
  let applied: MasterDataImport['result'] = null;
  if (result !== null) {
    const report = decodeReport(result);
    if (!report || !record(result) || !instant(result['applied_at']))
      return null;
    applied = { ...report, applied_at: result['applied_at'] };
  }
  return {
    id: id.toLowerCase(),
    kind,
    status,
    created_at,
    ignored_columns,
    check,
    result: applied,
  };
}

// 2000 rows with changes and reasons stay well below this.
const answerLimit = 2 * 1024 * 1024;
const call = (headers: Record<string, string>, signal: AbortSignal) => ({
  headers,
  signal,
  limit: answerLimit,
});

/** The media type the owner reads for this file, or null. */
export function importType(file: File) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || file.type === xlsxType) return xlsxType;
  if (name.endsWith('.csv') || file.type === 'text/csv') return 'text/csv';
  return null;
}

/** Upload one file and get its dry run; nothing is written yet. */
export async function checkImport(
  file: File,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ImportUpload> {
  const type = importType(file);
  if (!type) return { kind: 'type' };
  if (file.size > importLimit) return { kind: 'too-large' };
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { ...headers, Accept: 'application/json', 'Content-Type': type },
      body: file,
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.ok) {
      const value = decodeImport(await readBoundedJson(response, answerLimit));
      return value ? { kind: 'ok', value } : { kind: 'unavailable' };
    }
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 413) return { kind: 'too-large' };
    if (response.status === 415) return { kind: 'type' };
    if (response.status === 422) {
      const problem = await readBoundedJson(response, 8192).catch(() => null);
      const detail = record(problem) ? problem['detail'] : undefined;
      return typeof detail === 'string' && detail.trim()
        ? { kind: 'unreadable', detail: detail.trim() }
        : { kind: 'unavailable' };
    }
    void response.body?.cancel().catch(() => undefined);
    return { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

/** `missing` when the import is unknown in this scope. */
export function readImport(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerRead<MasterDataImport>> {
  return ownerRead(
    `${path}/${encodeURIComponent(id)}`,
    call(headers, signal),
    decodeImport,
  );
}

/** Write the import; a repeat answers the recorded result. `conflict` while
 * another apply of it runs. */
export function applyImport(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerWrite<MasterDataImport>> {
  return ownerWrite(
    `${path}/${encodeURIComponent(id)}/apply`,
    {},
    { ...call(headers, signal), timeout: 120000 },
    decodeImport,
  );
}

/** A download link to the template: a CSV with its header row. */
export function templateHref(kind: ImportKind) {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(
    `${importTemplates[kind].join(',')}\r\n`,
  )}`;
}
