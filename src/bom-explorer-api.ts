import { validRevision, validSku, type RevisionPin } from './bom-revision-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

export const bomExplorerRoute = '/manufacturing/boms';
export const bomReadGrant = 'manufacturing.plan.read';
export const bomDraftGrant = 'manufacturing.bom-revision.draft';
export const bomReleaseGrant = 'manufacturing.bom-revision.release';
export const bomsPath = '/v1/manufacturing/boms';

export function bomDetailPath({ sku, revision }: RevisionPin) {
  return `${bomsPath}/${encodeURIComponent(sku)}/${encodeURIComponent(revision)}`;
}

export interface BomReference extends RevisionPin {
  identifier: string;
  name: string;
}

export interface BomSummary extends BomReference {
  status: 'draft' | 'released';
  source: 'authored' | 'seeded';
  version: number;
  line_count: number;
  valid_from?: string;
  valid_to?: string;
  effective?: boolean;
}

export interface BomLine {
  position: number;
  sku: string;
  name: string;
  revision?: string;
  pieces: number;
  unit: 'EA';
  kind: 'assembly' | 'component';
}

export interface BomDetailRecord extends BomSummary {
  lines: BomLine[];
  revisions?: BomSummary[];
  note?: string;
  based_on_revision?: string;
  released_at?: string;
}

export interface BomCursor extends RevisionPin {
  key: string;
}

export interface BomPage {
  items: (BomSummary & { usage: 'subassembly' | 'top_level' })[];
  next_after: BomCursor | null;
}

export interface BomOwner {
  headers: Record<string, string>;
  signal: AbortSignal;
  current: () => boolean;
}

export interface StructureIssue {
  severity: 'error' | 'warning';
  code: string;
  detail: string;
  sku?: string;
  revision?: string;
}

export type BomResult<T> =
  { value: T } | { message: Message; code?: string; issues?: StructureIssue[] };

export function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function integer(
  value: unknown,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}

export function date(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function bomItems<T>(
  value: unknown,
  max: number,
  decode: (item: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const items: T[] = [];
  for (const raw of value) {
    const item = decode(raw);
    if (item === null) return null;
    items.push(item);
  }
  return items;
}

export function bomReference(value: unknown): BomReference | null {
  const row = object(value);
  if (!row) return null;
  const { sku, revision, identifier, name } = row;
  return validSku(sku) &&
    validRevision(revision) &&
    identifier === `${sku}/${revision}` &&
    typeof name === 'string'
    ? { sku, revision, identifier, name }
    : null;
}

export function bomSummary(value: unknown): BomSummary | null {
  const row = object(value);
  const ref = bomReference(value);
  if (!row || !ref) return null;
  const {
    status,
    source,
    version,
    line_count,
    valid_from,
    valid_to,
    effective,
  } = row;
  if (
    (status !== 'draft' && status !== 'released') ||
    (source !== 'authored' && source !== 'seeded') ||
    !integer(version) ||
    !integer(line_count, 0, 100) ||
    (valid_from !== undefined && !date(valid_from)) ||
    (valid_to !== undefined && !date(valid_to)) ||
    (effective !== undefined && typeof effective !== 'boolean')
  )
    return null;
  return {
    ...ref,
    status,
    source,
    version,
    line_count,
    valid_from,
    valid_to,
    effective,
  };
}

function bomLine(value: unknown): BomLine | null {
  const row = object(value);
  if (!row) return null;
  const { position, sku, name, revision, pieces, unit, kind } = row;
  if (
    !integer(position) ||
    !validSku(sku) ||
    typeof name !== 'string' ||
    !integer(pieces, 1, 1_000_000) ||
    unit !== 'EA'
  )
    return null;
  if (kind === 'assembly' && validRevision(revision))
    return { position, sku, name, revision, pieces, unit, kind };
  return kind === 'component' && revision === undefined
    ? { position, sku, name, pieces, unit, kind }
    : null;
}

export function decodeBomDetail(
  value: unknown,
  pin: RevisionPin,
): BomDetailRecord | null {
  const row = object(value);
  const summary = bomSummary(value);
  if (
    !row ||
    !summary ||
    summary.sku !== pin.sku ||
    summary.revision !== pin.revision
  )
    return null;
  const lines = bomItems(row['lines'], 100, bomLine);
  const revisions =
    row['revisions'] === undefined
      ? undefined
      : bomItems(row['revisions'], 1000, bomSummary);
  const { note, based_on_revision, released_at } = row;
  if (
    !lines ||
    lines.length !== summary.line_count ||
    revisions === null ||
    revisions?.some((item) => item.sku !== pin.sku) ||
    (note !== undefined && typeof note !== 'string') ||
    (based_on_revision !== undefined && !validRevision(based_on_revision)) ||
    (released_at !== undefined && typeof released_at !== 'string')
  )
    return null;
  return { ...summary, lines, revisions, note, based_on_revision, released_at };
}

export function readBomDetail(owner: BomOwner, pin: RevisionPin) {
  return bomRequest(
    owner,
    bomDetailPath(pin),
    (value) => decodeBomDetail(value, pin),
    undefined,
    'bomMissingRevision',
  );
}

function directoryRow(value: unknown): BomPage['items'][number] | null {
  const item = bomSummary(value);
  const usage = object(value)?.['usage'];
  return item && (usage === 'subassembly' || usage === 'top_level')
    ? { ...item, usage }
    : null;
}

function bomPage(value: unknown): BomPage | null {
  const row = object(value);
  const items = bomItems(row?.['items'], 100, directoryRow);
  if (!row || !items) return null;
  if (row['next_after'] === null) return { items, next_after: null };
  const cursor = object(row['next_after']);
  if (!cursor) return null;
  const { key, sku, revision } = cursor;
  return typeof key === 'string' && validSku(sku) && validRevision(revision)
    ? { items, next_after: { key, sku, revision } }
    : null;
}

export interface BomFilters {
  q?: string;
  sku?: string;
  status: 'draft' | 'released' | 'all';
  asOf: string;
  sort: 'sku' | 'name';
}

export function readBomDirectory(
  owner: BomOwner,
  filters: BomFilters,
  cursor: BomCursor | null,
  limit = 10,
) {
  const query = new URLSearchParams({
    status: filters.status,
    sort: filters.sort,
    limit: String(limit),
  });
  if (filters.q) query.set('q', filters.q);
  if (filters.sku) query.set('sku', filters.sku);
  if (filters.asOf) query.set('as_of', filters.asOf);
  if (cursor) {
    query.set('after_key', cursor.key);
    query.set('after_sku', cursor.sku);
    query.set('after_revision', cursor.revision);
  }
  return bomRequest(owner, `${bomsPath}?${query}`, bomPage);
}

export function structureIssue(value: unknown): StructureIssue | null {
  const row = object(value);
  if (!row) return null;
  const { severity, code, detail, sku, revision } = row;
  return (severity === 'error' || severity === 'warning') &&
    typeof code === 'string' &&
    typeof detail === 'string' &&
    (sku === undefined || validSku(sku)) &&
    (revision === undefined || validRevision(revision))
    ? { severity, code, detail, sku, revision }
    : null;
}

export async function bomRequest<T>(
  owner: BomOwner,
  path: string,
  decode: (value: unknown) => T | null,
  options?: { method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: object },
  notFound: Message = 'bomOwnerUnavailable',
): Promise<BomResult<T>> {
  try {
    const body =
      options?.body === undefined ? undefined : JSON.stringify(options.body);
    const response = await fetch(path, {
      method: options?.method ?? 'GET',
      headers: {
        ...owner.headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      signal: AbortSignal.any([owner.signal, AbortSignal.timeout(10_000)]),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      mode: 'same-origin',
    });
    if (response.ok) {
      const value = decode(
        response.status === 204
          ? undefined
          : await readBoundedJson(response, 2_097_152),
      );
      if (value !== null) return { value };
    }
    if (response.status === 401 || response.status === 403)
      return { message: 'bomDenied' };
    if (response.status === 404) return { message: notFound };
    if ([400, 409, 422].includes(response.status)) {
      const problem = object(await readBoundedJson(response, 65_536));
      const code =
        typeof problem?.['code'] === 'string' ? problem['code'] : undefined;
      const issues =
        bomItems(problem?.['issues'], 1024, structureIssue) ?? undefined;
      return {
        message: code === 'stale_revision' ? 'bomStale' : 'bomRejected',
        code,
        issues,
      };
    }
  } catch {
    // Transport failures and invalid owner responses do not establish an outcome.
  }
  return { message: options ? 'bomUnknown' : 'bomOwnerUnavailable' };
}
