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
import { simulatedWorkspace } from './loopback-profile';
import type { Message } from './messages';
import { partnersRoute } from './partner-api';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { salesOrdersRoute } from './sales-api';

// Draft contract: only the synthetic workspace can construct a client.
const path = '/v1/workspace/search-ranking';
const targets = new Map([
  ['/products', 'k01'],
  [partnersRoute, 'k02'],
  [salesOrdersRoute, 'k03'],
  [purchaseDirectoryRoute, 'k04'],
]);
const targetKeys = new Set(targets.values());
export type Cadence = 'off' | 'daily' | 'weekly';
interface Ranking {
  revision: number;
  cadence: Cadence;
  state: 'off' | 'ready' | 'pending' | 'stale' | 'unavailable';
  weights: Map<string, number>;
}

function decode(raw: unknown): Ranking | null {
  if (
    !raw ||
    typeof raw !== 'object' ||
    Object.keys(raw).length !== 4 ||
    !('revision' in raw) ||
    !('cadence' in raw) ||
    !('state' in raw) ||
    !('weights' in raw)
  )
    return null;
  const { revision, cadence, state } = raw;
  if (
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (cadence !== 'off' && cadence !== 'daily' && cadence !== 'weekly') ||
    (state !== 'off' &&
      state !== 'pending' &&
      state !== 'ready' &&
      state !== 'unavailable' &&
      state !== 'stale') ||
    (state === 'off') !== (cadence === 'off') ||
    (revision === 0 && cadence !== 'off') ||
    !Array.isArray(raw.weights) ||
    raw.weights.length > targetKeys.size ||
    (state !== 'ready' && raw.weights.length)
  )
    return null;
  const weights = new Map<string, number>();
  for (const pair of raw.weights) {
    if (
      !pair ||
      typeof pair !== 'object' ||
      Object.keys(pair).length !== 2 ||
      !targetKeys.has(pair.key) ||
      weights.has(pair.key) ||
      !Number.isInteger(pair.weight) ||
      pair.weight < 0 ||
      pair.weight > 100
    )
      return null;
    weights.set(pair.key, pair.weight);
  }
  return { revision, cadence, state, weights };
}

function keyFor(route?: unknown[]) {
  const root = route?.[0];
  return typeof root === 'string' ? targets.get(root) : undefined;
}

class RankingSession {
  readonly value = signal<Ranking | null>(null);
  readonly choice = signal<Cadence>('off');
  readonly busy = signal(false);
  private saving = false;
  readonly error = signal<Message | null>(null);
  readonly controller = new AbortController();
  private readonly weights = computed(() => this.value()?.weights, {
    equal: (a, b) =>
      a === b ||
      (!!a &&
        !!b &&
        a.size === b.size &&
        [...a].every(([key, weight]) => b.get(key) === weight)),
  });

  constructor(
    private readonly api: ArticleApi,
    private readonly scope: ReturnType<ArticleApi['scopedContext']>,
  ) {}

  private current() {
    return (
      !this.controller.signal.aborted &&
      this.api.scopedContext() === this.scope &&
      this.api.credentialStillCurrent()
    );
  }

  weight(route?: unknown[]) {
    return this.weights()?.get(keyFor(route) ?? '') ?? 0;
  }

  choose(value: string | null | undefined) {
    if (value === 'daily' || value === 'weekly' || value === 'off')
      this.choice.set(value);
  }

  private request(method: 'GET' | 'PUT' | 'POST', body?: unknown) {
    return fetch(method === 'POST' ? `${path}/selections` : path, {
      method,
      headers: {
        ...this.api.requestHeaders(),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      mode: 'same-origin',
      redirect: 'error',
      signal: AbortSignal.any([
        this.controller.signal,
        AbortSignal.timeout(5000),
      ]),
    });
  }

  async load(cadence?: Cadence) {
    const revision = this.value()?.revision;
    if (!this.current() || this.busy() || (cadence && revision === undefined))
      return;
    this.busy.set(true);
    this.saving = cadence !== undefined;
    this.error.set(null);
    try {
      const response = await (cadence
        ? this.request('PUT', { expected_revision: revision, cadence })
        : this.request('GET'));
      if (!this.current()) return;
      if (response.status !== 200) {
        this.value.set(null);
        this.error.set(
          response.status === 409
            ? 'rankingConflict'
            : response.status === 403 || response.status === 401
              ? 'rankingDenied'
              : 'rankingFailed',
        );
        return;
      }
      const result = decode(await readBoundedJson(response, 2048));
      if (!this.current()) return;
      if (
        !result ||
        (cadence &&
          (result.cadence !== cadence ||
            result.revision !== Number(revision) + 1))
      )
        throw new Error('Invalid ranking');
      // Reconcile edits on a new revision or explicit recovery, not when
      // a background read only refreshes weights for the same preference.
      if (revision !== result.revision) this.choice.set(result.cadence);
      this.value.set(result);
    } catch {
      if (!this.current()) return;
      this.value.set(null);
      this.error.set('rankingFailed');
    } finally {
      this.saving = false;
      this.busy.set(false);
    }
  }

  async selected(route: unknown[]) {
    const key = keyFor(route);
    const setting = this.value();
    if (
      !key ||
      !setting ||
      setting.cadence === 'off' ||
      !this.current() ||
      this.saving
    )
      return;
    try {
      const response = await this.request('POST', {
        revision: setting.revision,
        key,
      });
      if (response.status !== 204 && this.current() && this.value() === setting)
        void this.load();
    } catch {
      // Best effort only. Never replay a selection or block navigation.
    }
  }
}

@Injectable({ providedIn: 'root' })
export class SearchRanking {
  private readonly api = inject(ArticleApi);
  readonly session = computed(() =>
    simulatedWorkspace && this.api.actorId() && this.api.grant()
      ? new RankingSession(this.api, this.api.scopedContext())
      : null,
  );

  constructor() {
    effect((cleanup) => {
      const session = this.session();
      if (!session) return;
      cleanup(() => session.controller.abort());
      untracked(() => void session.load());
    });
  }
}
