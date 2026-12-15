import { readBoundedJson } from './bounded-json';

// Configured diagnostic event logs v2 (erp4us#614, #619). Read-only.
export const logsV2Grant = 'platform.logs.read';
export const logsV2Limit = 100;
export const serviceIdPattern = /^[a-z][a-z0-9-]{0,62}$/;
const cursorPattern = /^[A-Za-z0-9_-]{1,256}$/;
const codePattern = /^[a-z][a-z0-9_]{0,62}$/;
const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type LogSeverity = 'debug' | 'info' | 'warning' | 'error';
export type LogGap =
  | 'observer_started'
  | 'read_failed'
  | 'inventory_unavailable'
  | 'source_changed'
  | 'poll_gap';
export type LogState =
  'available' | 'pending' | 'absent' | 'unavailable' | 'unsupported' | 'stale';

export interface LogEvent {
  observedAt: number;
  replica: number;
  severity: LogSeverity;
  code: string;
  correlationId: string | null;
}

export interface LogReportV2 {
  id: string;
  state: LogState;
  expiresAt: number | null;
  gap: LogGap | null;
  startedAt: number | null;
  through: number | null;
  page: {
    records: LogEvent[];
    before: string | null;
    after: string;
    gapBefore: boolean;
  } | null;
}

export type LogRead =
  | { kind: 'ok'; report: LogReportV2 }
  | {
      kind:
        | 'denied'
        | 'unknown-service'
        | 'cursor-gone'
        | 'invalid'
        | 'missing'
        | 'unverified'
        | 'unavailable';
    };

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const timestamp = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= 253402300799999;
const nullableTimestamp = (value: unknown): value is number | null =>
  value === null || timestamp(value);
const exactKeys = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const states: readonly LogState[] = [
  'available',
  'pending',
  'absent',
  'unavailable',
  'unsupported',
  'stale',
];
const gaps: readonly LogGap[] = [
  'observer_started',
  'read_failed',
  'inventory_unavailable',
  'source_changed',
  'poll_gap',
];
const severities: readonly LogSeverity[] = [
  'debug',
  'info',
  'warning',
  'error',
];

function decodeEvent(raw: unknown): LogEvent | null {
  const value = object(raw);
  if (
    !value ||
    !exactKeys(value, [
      'observed_at_unix_ms',
      'replica',
      'severity',
      'code',
      'correlation_id',
    ])
  )
    return null;
  const { observed_at_unix_ms, replica, code, correlation_id } = value;
  const severity = severities.find((known) => known === value['severity']);
  return timestamp(observed_at_unix_ms) &&
    Number.isSafeInteger(replica) &&
    (replica as number) >= 1 &&
    (replica as number) <= 999999 &&
    severity &&
    typeof code === 'string' &&
    codePattern.test(code) &&
    (correlation_id === null ||
      (typeof correlation_id === 'string' && uuidV4.test(correlation_id)))
    ? {
        observedAt: observed_at_unix_ms,
        replica: replica as number,
        severity,
        code,
        correlationId: correlation_id,
      }
    : null;
}

export function decodeLogReport(
  raw: unknown,
  service: string,
): LogReportV2 | null {
  const value = object(raw);
  if (
    !value ||
    !exactKeys(value, [
      'id',
      'state',
      'expires_at_unix_ms',
      'gap',
      'started_at_unix_ms',
      'through_unix_ms',
      'page',
    ]) ||
    value['id'] !== service
  )
    return null;
  const state = states.find((known) => known === value['state']);
  const gap =
    value['gap'] === null ? null : gaps.find((known) => known === value['gap']);
  const {
    expires_at_unix_ms,
    started_at_unix_ms,
    through_unix_ms,
    page: rawPage,
  } = value;
  if (
    !state ||
    gap === undefined ||
    !nullableTimestamp(expires_at_unix_ms) ||
    !nullableTimestamp(started_at_unix_ms) ||
    !nullableTimestamp(through_unix_ms) ||
    // A page exists only for an available window.
    (state === 'available') !== (rawPage !== null)
  )
    return null;
  let page: LogReportV2['page'] = null;
  if (rawPage !== null) {
    const body = object(rawPage);
    if (
      !body ||
      !exactKeys(body, [
        'records',
        'before_cursor',
        'after_cursor',
        'gap_before',
      ])
    )
      return null;
    const { records, before_cursor, after_cursor, gap_before } = body;
    if (
      !Array.isArray(records) ||
      records.length > logsV2Limit ||
      !(
        before_cursor === null ||
        (typeof before_cursor === 'string' && cursorPattern.test(before_cursor))
      ) ||
      typeof after_cursor !== 'string' ||
      !cursorPattern.test(after_cursor) ||
      typeof gap_before !== 'boolean'
    )
      return null;
    const events: LogEvent[] = [];
    for (const record of records) {
      const event = decodeEvent(record);
      // Oldest to newest.
      if (!event || event.observedAt < (events.at(-1)?.observedAt ?? 0))
        return null;
      events.push(event);
    }
    page = {
      records: events,
      before: before_cursor,
      after: after_cursor,
      gapBefore: gap_before,
    };
  }
  return {
    id: service,
    state,
    expiresAt: expires_at_unix_ms,
    gap,
    startedAt: started_at_unix_ms,
    through: through_unix_ms,
    page,
  };
}

export async function readLogsV2(
  service: string,
  cursor: string | null,
  headers: { Authorization: string },
  signal: AbortSignal,
): Promise<LogRead> {
  if (!serviceIdPattern.test(service)) return { kind: 'invalid' };
  const query = new URLSearchParams({ service, limit: String(logsV2Limit) });
  if (cursor) query.set('cursor', cursor);
  try {
    const response = await fetch(`/v2/admin/diagnostic-logs?${query}`, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status === 200) {
      const report = decodeLogReport(
        await readBoundedJson(response, 128 * 1024),
        service,
      );
      return report ? { kind: 'ok', report } : { kind: 'unverified' };
    }
    await response.body?.cancel();
    switch (response.status) {
      case 400:
        return { kind: 'invalid' };
      case 401:
      case 403:
        return { kind: 'denied' };
      case 404:
        return { kind: 'unknown-service' };
      case 405:
        return { kind: 'missing' };
      case 410:
        return { kind: 'cursor-gone' };
    }
  } catch {
    // No response bodies or upstream errors are exposed to the UI.
  }
  return { kind: 'unavailable' };
}
