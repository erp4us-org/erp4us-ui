import {
  computed,
  effect,
  inject,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { ArticleApi } from './article-api';
import { readBoundedJson } from './bounded-json';

// Diagnostics v1 platform reads: GET /v1/admin/services, /databases and /nats.
// Each carries observed_at/expires_at; the UI marks values stale at expiry
// and never extrapolates them.

export type Observation<T> =
  | { kind: 'restricted' }
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'unavailable'; status: number | null }
  | { kind: 'observed' | 'stale'; value: T; observedAt: number };

export type Readiness = 'ready' | 'unready' | 'unavailable' | 'unknown';

export interface ServiceRow {
  id: string;
  displayName: string;
  readiness: Readiness;
  version: string | null;
}

export interface DatabaseCollection {
  name: string;
  state: 'observed' | 'missing' | 'unavailable';
  documents: number | null;
  dataBytes: number | null;
  storageBytes: number | null;
  indexBytes: number | null;
  indexes: number | null;
}

export interface DatabaseReport {
  server: { readiness: Readiness; version: string | null };
  databases: {
    name: string;
    ownerService: string | null;
    storageBytes: number | null;
    collections: DatabaseCollection[];
  }[];
}

export interface ConsumerMetrics {
  pending: number;
  ackPending: number;
  redelivered: number;
}

export interface NatsReport {
  serverState: string;
  observerConnection: string | null;
  jetstreamReadiness: Readiness;
  storage: { memoryBytes: number | null; fileBytes: number | null };
  stream: {
    name: string;
    messages: number | null;
    bytes: number | null;
    maxBytes: number | null;
  } | null;
  consumers: { name: string; metrics: ConsumerMetrics | null }[];
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
const text = (value: unknown, max = 120): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= max
    ? value
    : null;
const time = (value: unknown): number | null => {
  const ms = count(value);
  return ms !== null && ms <= 253402300799999 ? ms : null;
};
const READINESS: readonly Readiness[] = [
  'ready',
  'unready',
  'unavailable',
  'unknown',
];
const readiness = (value: unknown): Readiness =>
  READINESS.find((state) => state === value) ?? 'unknown';
const list = (value: unknown, max: number): unknown[] | null =>
  Array.isArray(value) && value.length <= max ? value : null;

export function decodeServices(value: unknown): ServiceRow[] | null {
  const rows = list(record(value)?.['services'], 64);
  if (!rows) return null;
  const services: ServiceRow[] = [];
  for (const row of rows) {
    const item = record(row);
    const id = text(item?.['id'], 63);
    if (!item || !id || !/^[a-z][a-z0-9-]{0,62}$/.test(id)) return null;
    services.push({
      id,
      displayName: text(item['display_name'], 80) ?? id,
      readiness: readiness(item['readiness']),
      version: text(item['version'], 32),
    });
  }
  return services;
}

export function decodeDatabases(value: unknown): DatabaseReport | null {
  const body = record(value);
  const server = record(body?.['server']);
  const databases = list(body?.['databases'], 16);
  if (!body || !server || !databases) return null;
  return {
    server: {
      readiness: readiness(server['readiness']),
      version: text(server['version'], 32),
    },
    databases: databases.flatMap((entry) => {
      const database = record(entry);
      const name = text(database?.['name'], 64);
      if (!database || !name) return [];
      const collections = list(database['collections'], 16) ?? [];
      return [
        {
          name,
          ownerService: text(database['owner_service'], 63),
          storageBytes: count(database['storage_bytes']),
          collections: collections.flatMap((candidate) => {
            const collection = record(candidate);
            const collectionName = text(collection?.['name'], 64);
            if (!collection || !collectionName) return [];
            const stats = record(collection['stats']);
            const state = collection['state'];
            return [
              {
                name: collectionName,
                state:
                  state === 'observed' || state === 'missing'
                    ? state
                    : 'unavailable',
                documents: count(stats?.['documents']),
                dataBytes: count(stats?.['data_bytes']),
                storageBytes: count(stats?.['storage_bytes']),
                indexBytes: count(stats?.['index_bytes']),
                indexes: list(collection['indexes'], 64)?.length ?? null,
              } as const,
            ];
          }),
        },
      ];
    }),
  };
}

export function decodeNats(value: unknown): NatsReport | null {
  const body = record(value);
  const server = record(body?.['server']);
  const jetstream = record(body?.['jetstream']);
  if (!body || !server || !jetstream) return null;
  const storage = record(jetstream['account_storage']);
  const stream = record(jetstream['stream']);
  const streamMetrics = record(stream?.['metrics']);
  return {
    serverState: text(server['state'], 32) ?? 'unknown',
    observerConnection: text(server['observer_connection'], 32),
    jetstreamReadiness: readiness(jetstream['readiness']),
    storage: {
      memoryBytes: count(storage?.['memory_bytes']),
      fileBytes: count(storage?.['file_bytes']),
    },
    stream:
      stream && text(stream['name'], 64)
        ? {
            name: text(stream['name'], 64) ?? '',
            messages: count(streamMetrics?.['messages']),
            bytes: count(streamMetrics?.['bytes']),
            maxBytes: count(streamMetrics?.['max_bytes']),
          }
        : null,
    consumers: (list(jetstream['consumers'], 32) ?? []).flatMap((entry) => {
      const consumer = record(entry);
      const name = text(consumer?.['name'], 64);
      if (!consumer || !name) return [];
      const metrics = record(consumer['metrics']);
      const pending = count(metrics?.['pending']);
      const ackPending = count(metrics?.['ack_pending']);
      const redelivered = count(metrics?.['redelivered']);
      return [
        {
          name,
          metrics:
            pending !== null && ackPending !== null && redelivered !== null
              ? { pending, ackPending, redelivered }
              : null,
        },
      ];
    }),
  };
}

const POLL_MS = 5000;

// Polls one platform read while `active` is true; one request in flight.
export function platformObservation<T>(
  path: string,
  permission: string,
  decode: (value: unknown) => T | null,
  active: Signal<boolean>,
) {
  const api = inject(ArticleApi);
  const allowed = computed(() =>
    api.platformPermissions().includes(permission),
  );
  const state = signal<Observation<T>>({ kind: 'loading' });
  const tick = signal(0);

  effect((onCleanup) => {
    tick();
    if (!allowed()) {
      state.set({ kind: 'restricted' });
      return;
    }
    if (!active()) return;
    const lifetime = new AbortController();
    const signal = AbortSignal.any([api.diagnosticsContext(), lifetime.signal]);
    let poll: number | undefined;
    let expiry: number | undefined;
    const refresh = async () => {
      const started = performance.now();
      const next = await read(
        path,
        decode,
        untracked(() => api.bearerHeaders()),
        signal,
      );
      if (signal.aborted) return;
      window.clearTimeout(expiry);
      if (next.kind === 'fresh') {
        const elapsed = performance.now() - started;
        const remaining = next.expiresAt - next.observedAt - elapsed;
        if (remaining > 0) {
          state.set({
            kind: 'observed',
            value: next.value,
            observedAt: next.observedAt,
          });
          expiry = window.setTimeout(
            () =>
              state.set({
                kind: 'stale',
                value: next.value,
                observedAt: next.observedAt,
              }),
            remaining,
          );
        } else
          state.set({
            kind: 'stale',
            value: next.value,
            observedAt: next.observedAt,
          });
      } else state.set(next);
      if (next.kind !== 'denied')
        poll = window.setTimeout(() => void refresh(), POLL_MS);
    };
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(poll);
        window.clearTimeout(expiry);
      },
      { once: true },
    );
    void refresh();
    onCleanup(() => lifetime.abort());
  });

  return {
    allowed,
    state: state.asReadonly(),
    refresh: () => tick.update((value) => value + 1),
  };
}

async function read<T>(
  path: string,
  decode: (value: unknown) => T | null,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<
  | { kind: 'fresh'; value: T; observedAt: number; expiresAt: number }
  | { kind: 'denied' }
  | { kind: 'unavailable'; status: number | null }
> {
  try {
    const response = await fetch(path, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return [401, 403].includes(response.status)
        ? { kind: 'denied' }
        : { kind: 'unavailable', status: response.status };
    }
    const body = await readBoundedJson(response, 128 * 1024);
    const observedAt = time(record(body)?.['observed_at_unix_ms']);
    const expiresAt = time(record(body)?.['expires_at_unix_ms']);
    const value = decode(body);
    if (
      value !== null &&
      observedAt !== null &&
      expiresAt !== null &&
      expiresAt > observedAt
    )
      return { kind: 'fresh', value, observedAt, expiresAt };
  } catch {
    // Transport failures, timeouts and invalid JSON leave no usable observation.
  }
  return { kind: 'unavailable', status: null };
}
