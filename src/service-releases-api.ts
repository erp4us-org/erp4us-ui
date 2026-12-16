import {
  computed,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { ArticleApi } from './article-api';
import { readBoundedJson } from './bounded-json';

// Diagnostics: installed, available and previous image of each service the
// host agent can update, and the agent's latest operations. Previews name the
// deployment from this list; confirmations repeat the preview's target.

export type ServiceOperation = 'update' | 'rollback' | 'restart';

export interface ServiceRelease {
  readonly serviceId: string;
  readonly installed: string;
  readonly available: string | null;
  readonly previous: string | null;
  readonly updateAvailable: boolean;
}

export interface ReleaseHistoryEntry {
  readonly at: number;
  readonly actorId: string;
  readonly serviceId: string;
  readonly operation: ServiceOperation;
  readonly change: { readonly from: string; readonly to: string } | null;
  readonly outcome: string;
}

export type ReleasesState =
  | { kind: 'restricted' }
  | { kind: 'loading' }
  | { kind: 'denied' }
  // The host agent (`erpctl agent`) does not answer on the server.
  | { kind: 'host_unavailable' }
  | { kind: 'unavailable' }
  | {
      kind: 'observed';
      deploymentId: string;
      services: ReadonlyMap<string, ServiceRelease>;
      history: readonly ReleaseHistoryEntry[];
    };

export interface ServicePreview {
  readonly previewId: string;
  readonly target: {
    readonly deployment_id: string;
    readonly service_id: string;
    readonly operation?: 'update' | 'rollback';
  };
  readonly running: boolean;
  readonly change: { readonly from: string; readonly to: string } | null;
  readonly expiresAt: number;
}

export type OperationOutcome =
  | 'updated'
  | 'restarted'
  | 'rolled_back'
  | 'recovery_required'
  | 'host_unavailable'
  | 'state_changed'
  | 'preview_gone'
  | 'no_change'
  | 'denied'
  | 'failed';

const OPERATIONS: readonly ServiceOperation[] = [
  'update',
  'rollback',
  'restart',
];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const serviceId = /^[a-z][a-z0-9-]{0,62}$/;
const image = /^[A-Za-z0-9.:/@_-]{1,256}$/;
const POLL_MS = 30_000;
// An update pulls an image and waits for the service to report healthy.
const EXECUTE_TIMEOUT_MS = 10 * 60_000;

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const imageRef = (value: unknown): string | null =>
  typeof value === 'string' && image.test(value) ? value : null;
const change = (value: unknown) => {
  const item = record(value);
  const from = imageRef(item?.['from']);
  const to = imageRef(item?.['to']);
  return from && to ? { from, to } : null;
};

export function decodeReleases(
  value: unknown,
): Extract<ReleasesState, { kind: 'observed' }> | null {
  const body = record(value);
  const deploymentId = body?.['deployment_id'];
  const rows = body?.['services'];
  if (typeof deploymentId !== 'string' || !uuid.test(deploymentId)) return null;
  if (!Array.isArray(rows) || rows.length > 32) return null;
  const services = new Map<string, ServiceRelease>();
  for (const row of rows) {
    const item = record(row);
    const id = item?.['service_id'];
    const installed = imageRef(item?.['installed']);
    if (typeof id !== 'string' || !serviceId.test(id) || !installed)
      return null;
    services.set(id, {
      serviceId: id,
      installed,
      available: imageRef(item?.['available']),
      previous: imageRef(item?.['previous']),
      updateAvailable: item?.['update_available'] === true,
    });
  }
  const history: ReleaseHistoryEntry[] = [];
  const entries = Array.isArray(body?.['history'])
    ? (body['history'] as unknown[]).slice(0, 50)
    : [];
  for (const entry of entries) {
    const item = record(entry);
    const at = item?.['at_unix_ms'];
    const actor = item?.['actor_id'];
    const id = item?.['service_id'];
    const operation = OPERATIONS.find((op) => op === item?.['operation']);
    const outcome = item?.['outcome'];
    if (
      typeof at !== 'number' ||
      !Number.isSafeInteger(at) ||
      typeof actor !== 'string' ||
      typeof id !== 'string' ||
      !serviceId.test(id) ||
      !operation ||
      typeof outcome !== 'string'
    )
      continue;
    history.push({
      at,
      actorId: actor.toLowerCase(),
      serviceId: id,
      operation,
      change: change(item?.['change']),
      outcome: outcome.slice(0, 40),
    });
  }
  return { kind: 'observed', deploymentId, services, history };
}

/** One shared read of the service releases; also tells the System banner
 * which operation runs from this workspace right now. */
@Injectable({ providedIn: 'root' })
export class ServiceReleases {
  private readonly api = inject(ArticleApi);
  private readonly result = signal<ReleasesState>({ kind: 'loading' });
  private readonly tick = signal(0);
  readonly allowed = computed(() =>
    this.api.platformPermissions().includes('platform.services.read'),
  );
  readonly canUpdate = computed(() =>
    this.api.platformPermissions().includes('platform.service.update'),
  );
  readonly canRestart = computed(() =>
    this.api.platformPermissions().includes('platform.service.restart'),
  );
  readonly state = computed<ReleasesState>(() =>
    this.allowed() ? this.result() : { kind: 'restricted' },
  );
  /** The operation this workspace is waiting for, if any. */
  readonly running = signal<{
    serviceId: string;
    operation: ServiceOperation;
  } | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.tick();
      if (!this.allowed()) return;
      const context = this.api.diagnosticsContext();
      const lifetime = new AbortController();
      const signal = AbortSignal.any([context, lifetime.signal]);
      let poll: number | undefined;
      const refresh = async () => {
        const next = await this.read(
          untracked(() => this.api.bearerHeaders()),
          signal,
        );
        if (signal.aborted) return;
        this.result.set(next);
        if (next.kind !== 'denied')
          poll = window.setTimeout(() => void refresh(), POLL_MS);
      };
      signal.addEventListener('abort', () => window.clearTimeout(poll), {
        once: true,
      });
      void refresh();
      onCleanup(() => lifetime.abort());
    });
  }

  refresh() {
    this.tick.update((value) => value + 1);
  }

  release(id: string): ServiceRelease | null {
    const state = this.state();
    return state.kind === 'observed' ? (state.services.get(id) ?? null) : null;
  }

  async preview(
    service: string,
    operation: ServiceOperation,
  ): Promise<ServicePreview | OperationOutcome> {
    const state = untracked(() => this.state());
    if (state.kind === 'host_unavailable') return 'host_unavailable';
    if (state.kind !== 'observed') return 'failed';
    const body =
      operation === 'restart'
        ? { deployment_id: state.deploymentId, service_id: service }
        : { deployment_id: state.deploymentId, service_id: service, operation };
    const path =
      operation === 'restart'
        ? '/v1/admin/service-restarts:preview'
        : '/v1/admin/service-updates:preview';
    const response = await this.post(path, body, AbortSignal.timeout(15_000));
    if (typeof response === 'string') return response;
    const preview = record(response.body);
    const target = record(preview?.['target']);
    const snapshot = record(preview?.['snapshot']);
    const previewId = preview?.['preview_id'];
    const expires = preview?.['expires_at_unix_ms'];
    if (
      response.status !== 200 ||
      typeof previewId !== 'string' ||
      !uuid.test(previewId) ||
      target?.['deployment_id'] !== state.deploymentId ||
      target?.['service_id'] !== service ||
      typeof expires !== 'number'
    )
      return outcomeOf(response.status, response.body);
    return {
      previewId,
      target: {
        deployment_id: state.deploymentId,
        service_id: service,
        ...(operation === 'restart' ? {} : { operation }),
      },
      running: snapshot?.['state'] === 'running',
      change: change(snapshot?.['change']),
      expiresAt: expires,
    };
  }

  /** Confirms a preview and waits for the outcome. A lost answer repeats the
   * identical confirmation, which returns the same outcome. */
  async execute(preview: ServicePreview): Promise<OperationOutcome> {
    const restart = !preview.target.operation;
    const path = restart
      ? '/v1/admin/service-restarts:execute'
      : '/v1/admin/service-updates:execute';
    const body = {
      preview_id: preview.previewId,
      target: preview.target,
      ...(restart ? { confirm_restart: true } : { confirm_update: true }),
    };
    this.running.set({
      serviceId: preview.target.service_id,
      operation: preview.target.operation ?? 'restart',
    });
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const response = await this.post(
          path,
          body,
          AbortSignal.timeout(EXECUTE_TIMEOUT_MS),
        );
        if (response === 'failed') continue;
        if (typeof response === 'string') return response;
        return outcomeOf(response.status, response.body);
      }
      return 'failed';
    } finally {
      this.running.set(null);
      this.refresh();
    }
  }

  private async post(
    path: string,
    body: unknown,
    signal: AbortSignal,
  ): Promise<{ status: number; body: unknown } | 'denied' | 'failed'> {
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: {
          ...this.api.bearerHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.any([this.api.diagnosticsContext(), signal]),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
      });
      if (response.status === 401) return 'denied';
      const parsed = await readBoundedJson(response, 16 * 1024).catch(
        () => null,
      );
      return { status: response.status, body: parsed };
    } catch {
      return 'failed';
    }
  }

  private async read(
    headers: Record<string, string>,
    signal: AbortSignal,
  ): Promise<ReleasesState> {
    try {
      const response = await fetch('/v1/admin/service-releases', {
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
      });
      if ([401, 403].includes(response.status)) {
        await response.body?.cancel();
        return { kind: 'denied' };
      }
      const body = await readBoundedJson(response, 128 * 1024).catch(
        () => null,
      );
      if (response.status === 503)
        return record(body)?.['reason'] === 'host_unavailable'
          ? { kind: 'host_unavailable' }
          : { kind: 'unavailable' };
      if (response.status === 200)
        return decodeReleases(body) ?? { kind: 'unavailable' };
    } catch {
      // A lost answer leaves no usable observation.
    }
    return { kind: 'unavailable' };
  }
}

function outcomeOf(status: number, value: unknown): OperationOutcome {
  const body = record(value);
  const state = body?.['state'];
  const reason = body?.['reason'];
  if (state === 'updated' || state === 'restarted') return state;
  if (state === 'rolled_back' || state === 'recovery_required') return state;
  if (
    reason === 'host_unavailable' ||
    reason === 'state_changed' ||
    reason === 'preview_gone' ||
    reason === 'no_change'
  )
    return reason;
  if (status === 410) return 'preview_gone';
  if (status === 403) return 'denied';
  return 'failed';
}
