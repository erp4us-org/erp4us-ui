import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { ArticleApi } from './article-api';
import {
  type Lifecycle,
  lifecycleLabels,
  lifecycles,
  type StandardKind,
  standardKinds,
  standardLabels,
} from './article-pim';
import { readBoundedJson } from './bounded-json';
import { Preferences } from './preferences';
import { RecordList, RecordCell } from './record-list';
import { Feedback } from './ui';

interface Snapshot {
  lifecycle: Lifecycle;
  standardKind: StandardKind;
  preferred: boolean;
}
interface HistoryEntry {
  revision: number;
  kind: 'lifecycle' | 'policy';
  before: Snapshot;
  after: Snapshot;
  reason: string | null;
  preferenceCleared: boolean;
  actor: string;
  at: string;
}

function snapshot(value: unknown): Snapshot | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const lifecycle = lifecycles.find((item) => item === record['lifecycle']);
  const standardKind = standardKinds.find(
    (item) => item === record['standard_kind'],
  );
  return lifecycle && standardKind && typeof record['preferred'] === 'boolean'
    ? { lifecycle, standardKind, preferred: record['preferred'] }
    : null;
}

function entry(value: unknown): HistoryEntry | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const before = snapshot(record['before']);
  const after = snapshot(record['after']);
  const revision = record['article_revision'];
  const kind = record['kind'];
  if (
    !before ||
    !after ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    (kind !== 'lifecycle' && kind !== 'policy') ||
    typeof record['actor'] !== 'string' ||
    typeof record['at'] !== 'string' ||
    !Number.isFinite(Date.parse(record['at']))
  )
    return null;
  return {
    revision,
    kind,
    before,
    after,
    reason:
      typeof record['reason'] === 'string'
        ? record['reason'].slice(0, 500)
        : null,
    preferenceCleared: record['preference_cleared'] === true,
    actor: record['actor'],
    at: record['at'],
  };
}

// Lifecycle and policy changes of one Article, newest first, from Master Data.
@Component({
  selector: 'erp-article-history',
  imports: [ActionIcon, Feedback, RecordList, RecordCell],
  template: `
    <section class="card" aria-labelledby="article-history-title">
      <h2 id="article-history-title">{{ t()('articleHistory') }}</h2>
      <p class="muted">{{ t()('articleHistoryIntro') }}</p>
      @if (state() === 'loading') {
        <erp-feedback [message]="t()('busy')" />
      } @else if (state() === 'denied') {
        <erp-feedback [message]="t()('svcNotPermittedRead')" />
      } @else if (state() === 'unavailable') {
        <erp-feedback tone="error" [message]="t()('svcReadUnavailable')" />
      } @else if (!entries().length) {
        <p>{{ t()('articleHistoryEmpty') }}</p>
      } @else {
        <erp-record-list
          listId="article-history"
          [pageOnly]="next() !== null"
          [caption]="t()('articleHistory')"
          [hideCaption]="true"
          [rows]="entries()"
          key="revision"
        >
          <ng-template
            [erpCellOf]="entries()"
            [sortValue]="(item) => item.at"
            erpCell="articleHistoryWhen"
            [label]="t()('articleHistoryWhen')"
            let-item
            ><time [attr.datetime]="item.at">{{
              when(item.at)
            }}</time></ng-template
          >
          <ng-template
            [erpCellOf]="entries()"
            [sortValue]="(item) => item.revision"
            erpCell="revision"
            [label]="t()('revision')"
            let-item
            numeric
            >{{ item.revision }}</ng-template
          >
          <ng-template
            [erpCellOf]="entries()"
            [sortValue]="(item) => changes(item).join(' ')"
            erpCell="articleHistoryChange"
            [label]="t()('articleHistoryChange')"
            let-item
          >
            @for (change of changes(item); track change) {
              <div>{{ change }}</div>
            }
          </ng-template>
          <ng-template
            [erpCellOf]="entries()"
            [sortValue]="(item) => item.reason"
            erpCell="articleHistoryReason"
            [label]="t()('articleHistoryReason')"
            let-item
            ><span [class.muted]="!item.reason">{{
              item.reason ?? '—'
            }}</span></ng-template
          >
        </erp-record-list>
        @if (next() !== null) {
          <button type="button" (click)="more()">
            <erp-action-icon action="history" />
            {{ t()('articleHistoryMore') }}
          </button>
        }
      }
    </section>
  `,
  styles: `
    .card {
      display: grid;
      gap: var(--space-3);
    }
    h2 {
      margin: 0;
    }
    .muted {
      color: var(--muted);
    }
  `,
})
export class ArticleHistory {
  readonly articleId = input.required<string>();
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  private readonly api = inject(ArticleApi);
  protected readonly entries = signal<HistoryEntry[]>([]);
  protected readonly next = signal<number | null>(null);
  protected readonly state = signal<
    'loading' | 'ready' | 'denied' | 'unavailable'
  >('loading');
  private lifetime?: AbortController;
  private readonly request = computed(() => ({
    id: this.articleId(),
    context: this.api.scopedContext(),
  }));

  constructor() {
    effect((onCleanup) => {
      this.request();
      this.entries.set([]);
      this.next.set(null);
      this.lifetime = new AbortController();
      const lifetime = this.lifetime;
      onCleanup(() => lifetime.abort());
      void this.read(null, lifetime);
    });
  }

  protected more() {
    const before = this.next();
    if (before !== null && this.lifetime) void this.read(before, this.lifetime);
  }

  private async read(before: number | null, lifetime: AbortController) {
    this.state.set('loading');
    const query = new URLSearchParams({ limit: '20' });
    if (before !== null) query.set('before_revision', String(before));
    try {
      const response = await fetch(
        `/v1/articles/${encodeURIComponent(this.articleId())}/management-history?${query}`,
        {
          headers: this.api.requestHeaders(),
          signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(6000)]),
          cache: 'no-store',
          redirect: 'error',
        },
      );
      if (lifetime.signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        this.state.set('denied');
        return;
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        this.state.set('unavailable');
        return;
      }
      const body = (await readBoundedJson(response, 128 * 1024)) as {
        items?: unknown;
        next_before_revision?: unknown;
      } | null;
      if (lifetime.signal.aborted) return;
      const items = Array.isArray(body?.items) ? body.items.map(entry) : null;
      if (!items || items.some((item) => !item)) {
        this.state.set('unavailable');
        return;
      }
      this.entries.update((current) => [
        ...current,
        ...(items as HistoryEntry[]),
      ]);
      const nextBefore = body?.next_before_revision;
      this.next.set(
        typeof nextBefore === 'number' && Number.isSafeInteger(nextBefore)
          ? nextBefore
          : null,
      );
      this.state.set('ready');
    } catch {
      if (!lifetime.signal.aborted) this.state.set('unavailable');
    }
  }

  protected when(at: string) {
    return new Intl.DateTimeFormat(this.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(at));
  }

  protected changes(item: HistoryEntry) {
    const t = this.t();
    const lines: string[] = [];
    if (item.before.lifecycle !== item.after.lifecycle)
      lines.push(
        `${t('pimLifecycle')}: ${t(lifecycleLabels[item.before.lifecycle])} → ${t(lifecycleLabels[item.after.lifecycle])}`,
      );
    if (item.before.standardKind !== item.after.standardKind)
      lines.push(
        `${t('pimStandardKind')}: ${t(standardLabels[item.before.standardKind])} → ${t(standardLabels[item.after.standardKind])}`,
      );
    if (
      item.before.preferred !== item.after.preferred ||
      item.preferenceCleared
    )
      lines.push(
        `${t('pimPreferred')}: ${t(item.before.preferred ? 'pimPreferredYes' : 'pimPreferredNo')} → ${t(item.after.preferred ? 'pimPreferredYes' : 'pimPreferredNo')}`,
      );
    return lines.length ? lines : [t('articleHistoryPolicy')];
  }
}
