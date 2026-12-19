import { ownerRead, type OwnerCall, type OwnerRead } from './owner-client';

// Generic record files and boards (erp4us#821, erp4us-ui#520). Every owner
// serves the timeline of its records (record-timeline-v1) and the stage of
// its records (record-stage-v1) in the same shape, whatever the area:
// customer orders first, later production orders, purchase orders,
// quotations, complaints, service orders and article files. Nothing here
// knows an area; adapters map records to routes and add their own facts.

export const timelineSources = [
  'user',
  'assistant',
  'mail',
  'document',
  'bom',
  'supplier_confirmation',
  'e_invoice',
  'import',
  'rule',
  'system',
  'unrecorded',
] as const;
export type TimelineSource = (typeof timelineSources)[number];
export type EntrySeverity = 'info' | 'warning' | 'problem';
export type StageSeverity = 'ok' | 'at_risk' | 'blocked';

export interface RecordRef {
  readonly kind: string;
  readonly id: string;
  readonly number?: string;
}

/** An owner's translation key with its parameters and English fallback. */
export interface OwnerText {
  readonly key: string;
  readonly params: Readonly<Record<string, string>>;
  readonly text: string;
}

export interface TimelineAttachment {
  readonly name: string;
  readonly mediaType: string;
  /** Same-origin API path; read with the reader's own token. */
  readonly href?: string;
  /** A Documents document: its current version downloads through a grant. */
  readonly documentId?: string;
}

export interface TimelineEntry {
  readonly id: string;
  readonly at: string;
  readonly record: RecordRef;
  readonly source: TimelineSource;
  readonly actor?: { readonly id?: string; readonly name?: string };
  readonly title: OwnerText;
  readonly refs: readonly RecordRef[];
  readonly attachments: readonly TimelineAttachment[];
  readonly severity: EntrySeverity;
}

export interface TimelineLink {
  readonly record: RecordRef;
  readonly state?: string;
  readonly timeline: string;
}

export interface Timeline {
  readonly record: RecordRef;
  readonly entries: readonly TimelineEntry[];
  readonly links: readonly TimelineLink[];
  readonly incomplete: readonly string[];
}

export interface Stage {
  readonly id: string;
  readonly key: string;
  readonly text: string;
}

export interface StageReason extends OwnerText {
  readonly severity: StageSeverity;
  readonly record?: RecordRef;
}

/** What to do next, as the owner derived it (a hint; nothing is done). */
export interface NextStep extends OwnerText {
  /** The record the step is about, when there is one. */
  readonly record?: RecordRef;
}

export interface RecordStage {
  readonly record: RecordRef;
  readonly title: string;
  readonly subtitle?: string;
  readonly stage: string;
  readonly severity: StageSeverity;
  readonly reasons: readonly StageReason[];
  readonly due?: string;
  readonly assignee?: { readonly id?: string; readonly name?: string };
  readonly progress?: { readonly done: number; readonly total: number };
  readonly file: string;
  readonly nextStep?: NextStep;
}

export interface Board {
  readonly kind: string;
  readonly columns: readonly (Stage & { readonly count: number })[];
  readonly summary: {
    readonly ok: number;
    readonly atRisk: number;
    readonly blocked: number;
  };
  readonly items: readonly RecordStage[];
  readonly truncated: boolean;
  readonly incomplete: readonly string[];
}

export interface OneStage {
  readonly stages: readonly Stage[];
  readonly item: RecordStage;
  readonly incomplete: readonly string[];
}

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max = 500): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const optional = (value: unknown, max = 500) =>
  text(value, max) ? value : undefined;
const count = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;
const uuid = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
/** Only same-origin owner API paths, never a URL elsewhere. */
export const apiPath = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 300 &&
  /^\/v\d+\/[A-Za-z0-9._~/-]+$/.test(value) &&
  !value.includes('..') &&
  !value.includes('//');
const isoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const instant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
const list = <T>(value: unknown, decode: (item: unknown) => T | null) => {
  if (!Array.isArray(value) || value.length > 1000) return null;
  const items: T[] = [];
  for (const item of value) {
    const decoded = decode(item);
    if (decoded === null) return null;
    items.push(decoded);
  }
  return items;
};
const words = (value: unknown) =>
  list(value, (item) => (text(item, 100) ? item : null));

export function decodeRecordRef(value: unknown): RecordRef | null {
  if (
    !object(value) ||
    typeof value['kind'] !== 'string' ||
    !/^[a-z][a-z0-9-]{0,31}$/.test(value['kind']) ||
    !uuid(value['id'])
  )
    return null;
  const number = optional(value['number'], 64);
  return {
    kind: value['kind'],
    id: value['id'].toLowerCase(),
    ...(number ? { number } : {}),
  };
}

function decodeOwnerText(value: unknown): OwnerText | null {
  if (
    !object(value) ||
    typeof value['key'] !== 'string' ||
    !text(value['text'])
  )
    return null;
  const params: Record<string, string> = {};
  if (value['params'] !== undefined) {
    if (!object(value['params'])) return null;
    for (const [name, param] of Object.entries(value['params']))
      if (typeof param === 'string' && param.length <= 500)
        params[name] = param;
  }
  return { key: value['key'].slice(0, 100), params, text: value['text'] };
}

const person = (value: unknown) => {
  if (!object(value)) return undefined;
  const id = optional(value['id'], 64);
  const name = optional(value['name'], 200);
  return id || name
    ? { ...(id ? { id } : {}), ...(name ? { name } : {}) }
    : undefined;
};

function decodeEntry(value: unknown): TimelineEntry | null {
  if (!object(value) || !text(value['id'], 300) || !instant(value['at']))
    return null;
  const record = decodeRecordRef(value['record']);
  const title = decodeOwnerText(value['title']);
  const refs = list(value['refs'] ?? [], decodeRecordRef);
  const attachments = list(value['attachments'] ?? [], (item) =>
    object(item) && text(item['name'], 200) && text(item['media_type'], 100)
      ? {
          name: item['name'],
          mediaType: item['media_type'],
          ...(apiPath(item['href']) ? { href: item['href'] } : {}),
          ...(uuid(item['document_id'])
            ? { documentId: item['document_id'].toLowerCase() }
            : {}),
        }
      : null,
  );
  if (!record || !title || !refs || !attachments) return null;
  // Readers accept new sources and severities: unknown reads as unrecorded.
  const source = timelineSources.find((kind) => kind === value['source']);
  const severity = (['info', 'warning', 'problem'] as const).find(
    (kind) => kind === value['severity'],
  );
  const actor = person(value['actor']);
  return {
    id: value['id'],
    at: value['at'],
    record,
    source: source ?? 'unrecorded',
    ...(actor ? { actor } : {}),
    title,
    refs,
    attachments,
    severity: severity ?? 'info',
  };
}

export function decodeTimeline(value: unknown): Timeline | null {
  if (!object(value)) return null;
  const record = decodeRecordRef(value['record']);
  const entries = list(value['entries'], decodeEntry);
  const links = list(value['links'] ?? [], (item) => {
    if (!object(item) || !apiPath(item['timeline'])) return null;
    const linked = decodeRecordRef(item['record']);
    const state = optional(item['state'], 64);
    return linked
      ? {
          record: linked,
          timeline: item['timeline'],
          ...(state ? { state } : {}),
        }
      : null;
  });
  const incomplete = words(value['incomplete'] ?? []);
  if (!record || !entries || !links || !incomplete) return null;
  return {
    record,
    // Newest first, whatever order the parts arrived in.
    entries: [...entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    links,
    incomplete,
  };
}

const stageSeverity = (value: unknown): StageSeverity | null =>
  value === 'ok' || value === 'at_risk' || value === 'blocked' ? value : null;

function decodeStage(value: unknown): Stage | null {
  return object(value) &&
    text(value['id'], 64) &&
    typeof value['key'] === 'string' &&
    text(value['text'], 200)
    ? { id: value['id'], key: value['key'].slice(0, 100), text: value['text'] }
    : null;
}

export function decodeRecordStage(value: unknown): RecordStage | null {
  if (
    !object(value) ||
    !text(value['title'], 300) ||
    !text(value['stage'], 64) ||
    !apiPath(value['file'])
  )
    return null;
  const record = decodeRecordRef(value['record']);
  const severity = stageSeverity(value['severity']);
  const reasons = list(value['reasons'] ?? [], (item) => {
    const reason = decodeOwnerText(item);
    const level = object(item) ? stageSeverity(item['severity']) : null;
    if (!reason || !level || !object(item)) return null;
    const about =
      item['record'] === undefined
        ? undefined
        : decodeRecordRef(item['record']);
    if (about === null) return null;
    return { ...reason, severity: level, ...(about ? { record: about } : {}) };
  });
  const progress = value['progress'];
  if (!record || !severity || !reasons) return null;
  if (value['due'] !== undefined && !isoDate(value['due'])) return null;
  const subtitle = optional(value['subtitle'], 300);
  const assignee = person(value['assignee']);
  // A next step that does not read is left out; the card still shows.
  const next = decodeOwnerText(value['next_step']);
  const about =
    next && object(value['next_step'])
      ? decodeRecordRef(value['next_step']['record'])
      : null;
  return {
    record,
    title: value['title'],
    ...(subtitle ? { subtitle } : {}),
    stage: value['stage'],
    severity,
    reasons,
    ...(value['due'] ? { due: value['due'] as string } : {}),
    ...(assignee ? { assignee } : {}),
    ...(object(progress) &&
    count(progress['done']) &&
    count(progress['total']) &&
    progress['total'] > 0
      ? {
          progress: {
            done: Math.min(progress['done'], progress['total']),
            total: progress['total'],
          },
        }
      : {}),
    file: value['file'],
    ...(next
      ? { nextStep: { ...next, ...(about ? { record: about } : {}) } }
      : {}),
  };
}

export function decodeBoard(value: unknown): Board | null {
  if (!object(value) || !text(value['kind'], 32) || !object(value['summary']))
    return null;
  const columns = list(value['columns'], (item) => {
    const stage = decodeStage(item);
    return stage && object(item) && count(item['count'])
      ? { ...stage, count: item['count'] }
      : null;
  });
  const items = list(value['items'], decodeRecordStage);
  const incomplete = words(value['incomplete'] ?? []);
  const { ok, at_risk, blocked } = value['summary'];
  if (
    !columns ||
    !items ||
    !incomplete ||
    !count(ok) ||
    !count(at_risk) ||
    !count(blocked)
  )
    return null;
  return {
    kind: value['kind'],
    columns,
    summary: { ok, atRisk: at_risk, blocked },
    items,
    truncated: value['truncated'] === true,
    incomplete,
  };
}

export function decodeOneStage(value: unknown): OneStage | null {
  if (!object(value)) return null;
  const stages = list(value['stages'], decodeStage);
  const item = decodeRecordStage(value['item']);
  const incomplete = words(value['incomplete'] ?? []);
  return stages && item && incomplete ? { stages, item, incomplete } : null;
}

export const readTimeline = (
  path: string,
  call: OwnerCall,
): Promise<OwnerRead<Timeline>> =>
  apiPath(path)
    ? ownerRead(path, { limit: 1048576, ...call }, decodeTimeline)
    : Promise.resolve({ kind: 'unavailable' });

export const readBoard = (
  path: string,
  call: OwnerCall,
): Promise<OwnerRead<Board>> =>
  apiPath(path.split('?')[0])
    ? ownerRead(path, { limit: 1048576, ...call }, decodeBoard)
    : Promise.resolve({ kind: 'unavailable' });

export const readStage = (
  path: string,
  call: OwnerCall,
): Promise<OwnerRead<OneStage>> =>
  apiPath(path)
    ? ownerRead(path, call, decodeOneStage)
    : Promise.resolve({ kind: 'unavailable' });
