import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ArticleApi } from './article-api';
import { readBoundedJson } from './bounded-json';
import { POLL_MS } from './diagnostics-preview-api';
import type { Message } from './messages';

export const PIPELINE_CONSUMERS = [
  {
    key: 'inventory_sales',
    durable: 'inventory-sales-v1',
    label: 'jetstreamInventorySales',
  },
  {
    key: 'procurement_material_plans',
    durable: 'procurement-material-plans-v1',
    label: 'jetstreamProcurementMaterialPlans',
  },
] as const;
export type Readiness = 'ready' | 'unready' | 'unreachable';
export const READINESS_LABELS: Record<Readiness, Message> = {
  ready: 'healthReady',
  unready: 'healthUnready',
  unreachable: 'healthUnreachable',
};
const CHECK_LABELS = {
  'master-data': 'diagnosticsMasterData',
  manufacturing: 'manufacturing',
  jetstream: 'diagnosticsJetStream',
  'article-relay': 'diagnosticsArticleRelay',
} as const satisfies Record<string, Message>;

// Unknown owner identifiers stay visible verbatim rather than being guessed.
export function checkLabel(service: string): Message | undefined {
  return Object.hasOwn(CHECK_LABELS, service)
    ? CHECK_LABELS[service as keyof typeof CHECK_LABELS]
    : undefined;
}
export type HeartbeatState =
  'waiting' | 'fresh' | 'stale' | 'disabled' | 'unavailable';

type HealthObservation = NonNullable<ReturnType<typeof readObservation>>;
type HealthState =
  | { kind: 'restricted' | 'loading' | 'denied' | 'unavailable' }
  | { kind: 'observed' | 'stale'; report: HealthObservation };

function object(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value))
    return value as Record<string, unknown>;
  return undefined;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function consumer(value: unknown) {
  const record = object(value);
  const pending = count(record?.['pending']);
  const ack_pending = count(record?.['ack_pending']);
  const redelivered = count(record?.['redelivered']);
  return pending === null || ack_pending === null || redelivered === null
    ? null
    : { pending, ack_pending, redelivered };
}

function stream(value: unknown) {
  const record = object(value);
  const messages = count(record?.['messages']);
  const bytes = count(record?.['bytes']);
  return messages === null || bytes === null ? null : { messages, bytes };
}

function heartbeat(value: unknown) {
  const record = object(value);
  const state = record?.['state'];
  const interval = count(record?.['interval_seconds']);
  const age = count(record?.['age_seconds']);
  const instance = record?.['instance_id'];
  if (
    (interval === null && record?.['interval_seconds'] !== null) ||
    (interval !== null && interval > 3600) ||
    (age === null && record?.['age_seconds'] !== null) ||
    (instance !== null && typeof instance !== 'string')
  )
    return null;

  switch (state) {
    case 'waiting':
    case 'fresh':
    case 'stale':
    case 'disabled':
    case 'unavailable':
      return {
        state,
        interval_seconds: interval,
        age_seconds: age,
        instance_id: instance,
      };
    default:
      return null;
  }
}

function readObservation(value: unknown) {
  const record = object(value);
  const observed = count(record?.['observed_at_unix_ms']);
  const rows: unknown = record?.['application_checks'];
  const jetstream = object(record?.['jetstream']);
  if (
    observed === null ||
    observed > 253402300799999 ||
    !Array.isArray(rows) ||
    !jetstream
  )
    return null;

  const checks: { service: string; readiness: Readiness }[] = [];
  for (const row of rows as unknown[]) {
    const check = object(row);
    const service = check?.['service'];
    const readiness = check?.['readiness'];
    if (
      typeof service !== 'string' ||
      !service.trim() ||
      (readiness !== 'ready' &&
        readiness !== 'unready' &&
        readiness !== 'unreachable')
    )
      return null;
    checks.push({ service, readiness });
  }
  const pipeline = object(jetstream['pipeline_consumers']);
  return {
    observed_at_unix_ms: observed,
    application_checks: checks,
    jetstream: {
      stream: stream(jetstream['stream']),
      consumer: consumer(jetstream['consumer']),
      pipeline_consumers: {
        inventory_sales: consumer(pipeline?.['inventory_sales']),
        procurement_material_plans: consumer(
          pipeline?.['procurement_material_plans'],
        ),
      },
    },
    article_relay_heartbeat: heartbeat(record?.['article_relay_heartbeat']),
  };
}

// The health contract supplies an observation time, but no expiry. Bound how
// long the shell presents a probe result as current using two polling periods.
const FRESH_FOR_MS = 2 * POLL_MS;

@Injectable({ providedIn: 'root' })
export class ApplicationHealth {
  private readonly api = inject(ArticleApi);
  private readonly result = signal<{
    context: ReturnType<ArticleApi['diagnosticsContext']>;
    state: HealthState;
  } | null>(null);

  readonly allowed = this.api.canReadHealth;
  readonly state = computed<HealthState>(() => {
    if (!this.allowed()) return { kind: 'restricted' };
    const result = this.result();
    return result?.context === this.api.diagnosticsContext()
      ? result.state
      : { kind: 'loading' };
  });
  readonly label = computed<Message>(() => {
    const state = this.state();
    switch (state.kind) {
      case 'restricted':
        return 'shellHealthRestricted';
      case 'loading':
        return 'shellHealthLoading';
      case 'denied':
        return 'shellHealthDenied';
      case 'unavailable':
        return 'shellHealthUnavailable';
      case 'stale':
        return 'shellHealthStale';
      case 'observed': {
        const checks = state.report.application_checks;
        if (!checks.length) return 'shellHealthUnknown';
        return checks.every((check) => check.readiness === 'ready')
          ? 'shellHealthReady'
          : 'shellHealthWarning';
      }
    }
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.allowed()) {
        this.result.set(null);
        return;
      }
      const context = this.api.diagnosticsContext();
      const headers = this.api.bearerHeaders();
      const lifetime = new AbortController();
      const signal = AbortSignal.any([context, lifetime.signal]);
      let expiration: number | undefined;
      let poll: number | undefined;
      const publish = (state: HealthState) =>
        this.result.set({ context, state });
      const refresh = async () => {
        const state = await readHealth(headers, signal);
        if (signal.aborted || context !== this.api.diagnosticsContext()) return;
        window.clearTimeout(expiration);
        publish(state);
        if (state.kind === 'observed') {
          expiration = window.setTimeout(
            () => publish({ kind: 'stale', report: state.report }),
            state.report.observed_at_unix_ms + FRESH_FOR_MS - Date.now(),
          );
        }
        if (state.kind !== 'denied')
          poll = window.setTimeout(() => void refresh(), POLL_MS);
      };
      signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(poll);
          window.clearTimeout(expiration);
          this.result.set(null);
        },
        { once: true },
      );
      void refresh();
      onCleanup(() => lifetime.abort());
    });
  }
}

async function readHealth(
  headers: { Authorization: string },
  signal: AbortSignal,
): Promise<HealthState> {
  try {
    const response = await fetch('/v1/admin/application-health', {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return {
        kind: [401, 403].includes(response.status) ? 'denied' : 'unavailable',
      };
    }
    const report = readObservation(await readBoundedJson(response, 64 * 1024));
    if (report) {
      const age = Date.now() - report.observed_at_unix_ms;
      return {
        kind: age >= FRESH_FOR_MS || age < -POLL_MS ? 'stale' : 'observed',
        report,
      };
    }
  } catch {
    // Transport, timeout and invalid JSON all mean there is no usable report.
  }
  return { kind: 'unavailable' };
}
