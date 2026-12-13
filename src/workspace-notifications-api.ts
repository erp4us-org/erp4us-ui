import { readBoundedJson } from './bounded-json';

const inboxPath = '/v1/workspace/notifications';

export type NotificationReadError = { kind: 'denied' | 'unavailable' };
export type NotificationCount =
  | NotificationReadError
  | { kind: 'count'; total: number; unread: number; truncated: boolean };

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
  write?: { state: 'read' | 'acknowledged' },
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
        return { kind: 'count', total, unread, truncated };
    }
  } catch {
    // Transport, timeout and unusable payloads do not establish an unread count.
  }
  return { kind: 'unavailable' };
}
