import { readBoundedJson } from './bounded-json';
import {
  exactPlan,
  frozenShortagesPath,
  timestamp,
  type PlanSelection,
} from './material-shortages-api';
import { receiptId } from './purchase-receipt-api';
import type { OwnerText } from './record-file-api';
import type { Severity } from './severity';
import { ownerText, type TaskRecord } from './workspace-tasks-api';

const inboxPath = '/v1/workspace/notifications';
const pageSize = 25;

export type NotificationUpdate = 'read' | 'acknowledged';
type NotificationState = 'unread' | NotificationUpdate;
/** Inventory's frozen material shortage (contract 1.0). */
export interface ShortageNotification {
  kind: 'shortage';
  id: string;
  severity: Severity;
  occurredAt: string;
  uncoveredMaterials: number;
  evidence: PlanSelection;
  state: NotificationState;
}
/** What the Workspace derives from the open work of the actor's areas
 * (contract 1.1, include=all). Unknown codes show the owner's English. */
export interface RecordNotification {
  kind: 'record';
  id: string;
  code: string;
  severity: Severity;
  occurredAt: string;
  title: OwnerText;
  detail?: OwnerText;
  record: TaskRecord;
  state: NotificationState;
}
export type WorkspaceNotification = ShortageNotification | RecordNotification;

export type NotificationReadError = { kind: 'denied' | 'unavailable' };
export type NotificationCount =
  NotificationReadError | { kind: 'count'; unread: number; truncated: boolean };
export type NotificationPage =
  | NotificationReadError
  | { kind: 'page'; items: WorkspaceNotification[]; nextCursor: string | null };

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function integer(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

function notificationRequest(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  write?: { state: NotificationUpdate },
): Promise<Response> {
  return fetch(path, {
    headers: write
      ? { ...headers, 'Content-Type': 'application/json' }
      : headers,
    method: write ? 'PUT' : 'GET',
    body: write ? JSON.stringify(write) : undefined,
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    mode: 'same-origin',
  });
}

async function readError(response: Response): Promise<NotificationReadError> {
  await response.body?.cancel();
  return {
    kind:
      response.status === 401 || response.status === 403
        ? 'denied'
        : 'unavailable',
  };
}

export async function readNotificationCount(
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<NotificationCount> {
  try {
    const response = await notificationRequest(
      `${inboxPath}/count?include=all`,
      headers,
      signal,
    );
    if (response.status !== 200) return await readError(response);
    const body = await readBoundedJson(response, 4096);
    if (object(body)) {
      const { total, unread, truncated } = body;
      if (
        integer(total, 0, 1000) &&
        integer(unread, 0, total) &&
        typeof truncated === 'boolean'
      )
        return { kind: 'count', unread, truncated };
    }
  } catch {
    // Transport, timeout and unusable payloads do not establish an unread count.
  }
  return { kind: 'unavailable' };
}

const states: readonly unknown[] = ['unread', 'read', 'acknowledged'];
const severities: readonly unknown[] = ['info', 'success', 'warning', 'error'];

function decodeRecordNotification(
  value: Record<string, unknown>,
): RecordNotification {
  const { id, code, severity, occurredAt, record, state } = value;
  const title = ownerText(value['title']);
  const detail =
    value['detail'] === undefined || value['detail'] === null
      ? undefined
      : ownerText(value['detail']);
  if (
    !receiptId(id) ||
    typeof code !== 'string' ||
    !timestamp(occurredAt) ||
    !title ||
    detail === null ||
    !object(record) ||
    typeof record['kind'] !== 'string' ||
    !receiptId(record['id']) ||
    (record['number'] !== undefined && typeof record['number'] !== 'string') ||
    !states.includes(state)
  )
    throw new Error('Invalid Workspace notification');
  return {
    kind: 'record',
    id,
    code,
    // A severity this UI does not know yet reads as info.
    severity: severities.includes(severity) ? (severity as Severity) : 'info',
    occurredAt,
    title,
    ...(detail ? { detail } : {}),
    record: {
      kind: record['kind'],
      id: record['id'],
      ...(typeof record['number'] === 'string'
        ? { number: record['number'] }
        : {}),
    },
    state: state as NotificationState,
  };
}

function decodeNotification(value: unknown): WorkspaceNotification {
  if (!object(value)) throw new Error('Invalid Workspace notification');
  if (value['code'] !== 'inventory.material-shortage')
    return decodeRecordNotification(value);
  const { id, occurredAt, parameters, evidence, state } = value;
  if (
    !receiptId(id) ||
    !timestamp(occurredAt) ||
    !receiptId(value['correlationId']) ||
    value['code'] !== 'inventory.material-shortage' ||
    value['category'] !== 'business-alert' ||
    value['severity'] !== 'warning' ||
    !object(parameters) ||
    !integer(parameters['uncoveredMaterials'], 1, 256) ||
    !object(evidence) ||
    evidence['kind'] !== 'frozen-material-shortages' ||
    (state !== 'unread' && state !== 'read' && state !== 'acknowledged')
  )
    throw new Error('Invalid Workspace notification');
  const plan = exactPlan(
    evidence['orderId'],
    evidence['lineId'],
    evidence['planId'],
  );
  if (!plan || evidence['path'] !== frozenShortagesPath(plan))
    throw new Error('Invalid frozen evidence reference');
  return {
    kind: 'shortage',
    id,
    severity: 'warning',
    occurredAt,
    uncoveredMaterials: parameters['uncoveredMaterials'],
    evidence: plan,
    state,
  };
}

export async function readNotificationPage(
  headers: Record<string, string>,
  signal: AbortSignal,
  cursor: string | null,
): Promise<NotificationPage> {
  const query = new URLSearchParams({
    limit: String(pageSize),
    include: 'all',
  });
  if (cursor !== null) query.set('cursor', cursor);
  try {
    const response = await notificationRequest(
      `${inboxPath}?${query}`,
      headers,
      signal,
    );
    if (response.status !== 200) return await readError(response);
    const body = await readBoundedJson(response, 64 * 1024);
    if (!object(body)) return { kind: 'unavailable' };
    const { items, nextCursor } = body;
    if (
      !Array.isArray(items) ||
      items.length > pageSize ||
      (nextCursor !== null &&
        (typeof nextCursor !== 'string' ||
          nextCursor.length < 1 ||
          nextCursor.length > 64 ||
          nextCursor === cursor))
    )
      return { kind: 'unavailable' };
    const decoded = items.map(decodeNotification);
    if (new Set(decoded.map(({ id }) => id)).size === decoded.length)
      return { kind: 'page', items: decoded, nextCursor };
  } catch {
    // Unknown codes, bad references and failed reads cannot establish a page.
  }
  return { kind: 'unavailable' };
}

export async function advanceNotificationState(
  headers: Record<string, string>,
  signal: AbortSignal,
  id: string,
  state: NotificationUpdate,
): Promise<'confirmed' | 'denied' | 'missing' | 'unconfirmed'> {
  try {
    const response = await notificationRequest(
      `${inboxPath}/${id}/state`,
      headers,
      signal,
      { state },
    );
    if (response.status === 204) return 'confirmed';
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) return 'denied';
    if (response.status === 404) return 'missing';
  } catch {
    // A lost response does not establish whether the actor state advanced.
  }
  return 'unconfirmed';
}
