import { readBoundedJson } from './bounded-json';
import {
  exactPlan,
  frozenShortagesPath,
  timestamp,
  type PlanSelection,
} from './material-shortages-api';
import { receiptId } from './purchase-receipt-api';
import type { Severity } from './severity';

const inboxPath = '/v1/workspace/notifications';
const pageSize = 25;

export type NotificationUpdate = 'read' | 'acknowledged';
export interface WorkspaceNotification {
  id: string;
  severity: Severity;
  occurredAt: string;
  uncoveredMaterials: number;
  evidence: PlanSelection;
  state: 'unread' | NotificationUpdate;
}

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
      `${inboxPath}/count`,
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

function decodeNotification(value: unknown): WorkspaceNotification {
  if (!object(value)) throw new Error('Invalid Workspace notification');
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
  const query = new URLSearchParams({ limit: String(pageSize) });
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
