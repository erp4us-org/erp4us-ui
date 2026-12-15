import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

/** A read from an owner API. `denied` covers 401 and 403; `unavailable` covers
 * 503, other failures, timeouts and answers that do not decode. */
export type OwnerRead<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'denied' | 'missing' | 'unavailable'; problem?: string };

/** A write to an owner API. A write whose answer is lost or does not decode is
 * `unknown`: the caller may repeat the same command ID, which the owner
 * replays. */
export type OwnerWrite<T> =
  | { kind: 'ok'; value: T }
  | {
      kind: 'denied' | 'missing' | 'conflict' | 'invalid' | 'unknown';
      problem?: string;
    };

export type OwnerFailure<R extends { kind: string }> = Exclude<R['kind'], 'ok'>;

/** The page's own words for each failure of an owner call. */
export type FailureMessages<R extends { kind: string }> = Record<
  OwnerFailure<R>,
  Message
>;

export interface OwnerCall {
  headers: Record<string, string>;
  signal: AbortSignal;
  /** Milliseconds before the call is given up (default 10 s). */
  timeout?: number;
  /** Largest JSON answer read (default 512 KiB). */
  limit?: number;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** `omit` where the owner must not see cookies. */
  credentials?: RequestCredentials;
}

/** One request to an owner API: same-origin path, JSON, no cache, no
 * redirects, bounded in time. */
export function ownerRequest(
  path: string,
  { headers, signal, timeout = 10000, method, credentials }: OwnerCall,
  body?: unknown,
): Promise<Response> {
  return fetch(path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers:
      body === undefined
        ? { ...headers, Accept: 'application/json' }
        : {
            ...headers,
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    cache: 'no-store',
    redirect: 'error',
    ...(credentials ? { credentials } : {}),
  });
}

/** The machine-readable `code` (or `type`) of a problem+json answer. */
async function problemCode(response: Response): Promise<string | undefined> {
  const type = response.headers.get('Content-Type')?.split(';')[0]?.trim();
  if (type !== 'application/problem+json') {
    void response.body?.cancel().catch(() => undefined);
    return undefined;
  }
  const body = await readBoundedJson(response, 4096).catch(() => null);
  if (body === null || typeof body !== 'object') return undefined;
  const { code, type: problemType } = body as Record<string, unknown>;
  return typeof code === 'string'
    ? code
    : typeof problemType === 'string' && problemType !== 'about:blank'
      ? problemType
      : undefined;
}

export async function ownerRead<T>(
  path: string,
  call: OwnerCall,
  decode: (body: unknown) => T | null,
): Promise<OwnerRead<T>> {
  try {
    const response = await ownerRequest(path, call);
    if (!response.ok) {
      const kind =
        response.status === 401 || response.status === 403
          ? 'denied'
          : response.status === 404
            ? 'missing'
            : 'unavailable';
      const problem = await problemCode(response);
      return problem ? { kind, problem } : { kind };
    }
    const value = decode(await readBoundedJson(response, call.limit ?? 524288));
    return value === null ? { kind: 'unavailable' } : { kind: 'ok', value };
  } catch {
    return { kind: 'unavailable' };
  }
}

export async function ownerWrite<T>(
  path: string,
  body: unknown,
  call: OwnerCall,
  decode: (body: unknown) => T | null,
): Promise<OwnerWrite<T>> {
  try {
    const response = await ownerRequest(path, call, body);
    if (!response.ok) {
      const kind =
        response.status === 401 || response.status === 403
          ? 'denied'
          : response.status === 404
            ? 'missing'
            : response.status === 409
              ? 'conflict'
              : response.status === 400 || response.status === 422
                ? 'invalid'
                : 'unknown';
      const problem = await problemCode(response);
      return problem ? { kind, problem } : { kind };
    }
    const value = decode(await readBoundedJson(response, call.limit ?? 524288));
    return value === null ? { kind: 'unknown' } : { kind: 'ok', value };
  } catch {
    return { kind: 'unknown' };
  }
}
