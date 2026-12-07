import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

export const LOG_LIMIT = 100;
export const POLL_MS = 6000;
export const MODEL_HEALTH_PATH = '/v1/admin/workspace-model-health';
const PREVIEW_BODY_LIMIT = 64 * 1024;

export const PREVIEW_SERVICES = {
  'master-data': 'diagnosticsMasterData',
  manufacturing: 'manufacturing',
  'article-relay': 'diagnosticsArticleRelay',
} as const satisfies Record<string, Message>;
const RUNTIME_STATES = {
  present_running: 'runtimeRunning',
  present_exited: 'runtimeExited',
  absent: 'runtimeAbsent',
} as const satisfies Record<string, Message>;
const SEVERITIES = {
  info: 'logsInfo',
  warning: 'logsWarning',
  error: 'logsError',
} as const satisfies Record<string, Message>;
const LOG_CODES = {
  manufacturing: {
    manufacturing_listening: 'logsManufacturingListening',
    plan_read_unavailable: 'logsPlanReadUnavailable',
  },
  'article-relay': {
    relay_connected: 'logsRelayConnected',
    relay_delivery_delayed: 'logsRelayDeliveryDelayed',
  },
} as const satisfies Record<string, Record<string, Message>>;

export type LogService = keyof typeof LOG_CODES;
export const LOG_SERVICES = Object.keys(LOG_CODES).filter(isLogService);
export function isLogService(service: string): service is LogService {
  return Object.hasOwn(LOG_CODES, service);
}

export function serviceLabel(service: string): Message | undefined {
  return lookup(PREVIEW_SERVICES, service);
}

export type RuntimeReport =
  | { state: 'unavailable' | 'unknown' | 'denied' }
  | { state: 'stale'; observedAt: number }
  | {
      state: 'fresh';
      observedAt: number;
      expiresAt: number;
      rows: ReadonlyMap<string, Message>;
    };
export interface LogRow {
  observedAt: number;
  service: LogService;
  severity: Message;
  code: Message;
}
interface LogPage {
  rows: LogRow[];
  before: string | null;
  after: string;
  gap: boolean;
}

export function logSourceUnknown(value: unknown): boolean {
  const report = object(value);
  return report?.['state'] === 'unavailable' && report['page'] === null;
}

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const timestamp = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= 253402300799999;
const cursorToken = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 256 &&
  !/[^A-Za-z0-9_-]/.test(value);
const lookup = <T>(
  values: Readonly<Record<string, T>>,
  key: unknown,
): T | undefined =>
  typeof key === 'string' && Object.hasOwn(values, key)
    ? values[key]
    : undefined;

export function runtimeReport(value: unknown, now: number): RuntimeReport {
  const report = object(value);
  const observedAt = report?.['observed_at_unix_ms'];
  const expiresAt = report?.['expires_at_unix_ms'];
  if (
    report?.['state'] === 'unavailable' &&
    observedAt === null &&
    expiresAt === null &&
    report['services'] === null
  )
    return { state: 'unknown' };
  if (!timestamp(observedAt)) return { state: 'unavailable' };
  if (
    report?.['state'] === 'stale' &&
    expiresAt === null &&
    report['services'] === null
  ) {
    return { state: 'stale', observedAt };
  }
  if (
    report?.['state'] !== 'fresh' ||
    !timestamp(expiresAt) ||
    expiresAt <= observedAt ||
    expiresAt - observedAt > 30000
  )
    return { state: 'unavailable' };
  const services = object(report['services']);
  const names = Object.keys(PREVIEW_SERVICES);
  if (!services || Object.keys(services).length !== names.length)
    return { state: 'unavailable' };
  const rows = new Map<string, Message>();
  for (const name of names) {
    const status = lookup(RUNTIME_STATES, services[name]);
    if (!status) return { state: 'unavailable' };
    rows.set(name, status);
  }
  if (now < observedAt || now >= expiresAt)
    return { state: 'stale', observedAt };
  return { state: 'fresh', observedAt, expiresAt, rows };
}

export function logPage(value: unknown): LogPage | null {
  const report = object(value);
  if (report?.['state'] !== 'available') return null;
  const page = object(report['page']);
  if (!page) return null;
  const {
    records,
    before_cursor: before,
    after_cursor: after,
    gap_before: gap,
  } = page;
  if (
    !Array.isArray(records) ||
    records.length > LOG_LIMIT ||
    (before !== null && !cursorToken(before)) ||
    !cursorToken(after) ||
    typeof gap !== 'boolean'
  )
    return null;
  const rows: LogRow[] = [];
  for (const value of records) {
    const record = object(value);
    if (!record) continue;
    const { observed_at_unix_ms: observedAt, service, severity, code } = record;
    if (typeof service !== 'string' || !isLogService(service)) continue;
    const level = lookup(SEVERITIES, severity);
    const message = lookup<Message>(LOG_CODES[service], code);
    if (timestamp(observedAt) && level && message) {
      // Never keep or render incidental fields from a nonconforming source.
      rows.push({ observedAt, service, severity: level, code: message });
    }
  }
  return { rows, before, after, gap };
}

type LogPath = `/v1/admin/diagnostic-logs?${string}`;

export function logPath(cursor: string | null): LogPath {
  const query = new URLSearchParams({ limit: String(LOG_LIMIT) });
  if (cursor !== null) query.set('cursor', cursor);
  return `/v1/admin/diagnostic-logs?${query}`;
}

type PreviewResponse =
  { kind: 'ok'; body: unknown } | { kind: 'denied' | 'gap' | 'unavailable' };

export async function readPreview(
  path: '/v1/admin/runtime' | LogPath | typeof MODEL_HEALTH_PATH,
  headers: { Authorization: string },
  signal: AbortSignal,
): Promise<PreviewResponse> {
  try {
    const response = await fetch(path, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (
      response.ok &&
      (path !== MODEL_HEALTH_PATH || response.status === 200)
    ) {
      const body = await readBoundedJson(response, PREVIEW_BODY_LIMIT);
      return { kind: 'ok', body };
    }
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 410) return { kind: 'gap' };
  } catch {
    // No response bodies or upstream errors are exposed to the UI.
  }
  return { kind: 'unavailable' };
}
