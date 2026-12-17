import { ActionIcon } from './action-icon';
import { HlmButton } from '@spartan-ng/helm/button';
import { RecordList, RecordCell } from './record-list';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ArticleApi } from './article-api';
import {
  LOG_LIMIT,
  POLL_MS,
  PREVIEW_SERVICES,
  logPage,
  logPath,
  logSourceUnknown,
  readPreview,
  type LogRow,
  type LogService,
} from './diagnostics-preview-api';
import type { Message } from './messages';
import { Preferences } from './preferences';

type Load = 'recent' | 'earlier' | 'next';

@Component({
  selector: 'erp-diagnostic-log-window',
  imports: [ActionIcon, HlmButton, RecordList, RecordCell],
  template: `
    <div class="actions">
      @if (live()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          [disabled]="disabled()"
          (click)="refresh()"
        >
          <erp-action-icon action="retry" />
          {{ t()('logsRefresh') }}
        </button>
        <button
          hlmBtn
          variant="outline"
          type="button"
          [disabled]="disabled()"
          (click)="browse()"
        >
          <erp-action-icon action="open" />
          {{ t()('logsBrowse') }}
        </button>
      } @else {
        <button
          hlmBtn
          variant="outline"
          type="button"
          [disabled]="disabled() || !before()"
          (click)="earlier()"
        >
          <erp-action-icon action="back" />
          {{ t()('logsEarlier') }}
        </button>
        <button
          hlmBtn
          variant="outline"
          type="button"
          [disabled]="disabled()"
          (click)="resume()"
        >
          <erp-action-icon action="next" />
          {{ t()('logsResume') }}
        </button>
      }
    </div>
    <p>{{ t()(live() ? 'logsLiveMode' : 'logsHistoryMode') }}</p>
    @if (gap()) {
      <p role="status">{{ t()('logsGap') }}</p>
    }
    @if (status(); as notice) {
      <p role="status">{{ t()(notice) }}</p>
    } @else {
      <erp-record-list
        listId="admin.log-window"
        [pageOnly]="true"
        [caption]="t()('diagnosticLogs')"
        [hideCaption]="true"
        [rows]="visibleRows()"
      >
        <ng-template
          [erpCellOf]="visibleRows()"
          [sortValue]="(row) => row.observedAt"
          erpCell="logsTime"
          [label]="t()('logsTime')"
          let-row
        >
          <time [attr.datetime]="isoTime(row.observedAt)">{{
            observed(row.observedAt)
          }}</time>
        </ng-template>
        <ng-template
          [erpCellOf]="visibleRows()"
          [sortValue]="(row) => t()(labels[row.service])"
          erpCell="healthService"
          [label]="t()('healthService')"
          let-row
        >
          {{ t()(labels[row.service]) }}
        </ng-template>
        <ng-template
          [erpCellOf]="visibleRows()"
          [sortValue]="(row) => t()(row.severity)"
          erpCell="logsSeverity"
          [label]="t()('logsSeverity')"
          let-row
        >
          {{ t()(row.severity) }}
        </ng-template>
        <ng-template
          [erpCellOf]="visibleRows()"
          [sortValue]="(row) => t()(row.code)"
          erpCell="logsEvent"
          [label]="t()('logsEvent')"
          let-row
        >
          {{ t()(row.code) }}
        </ng-template>
      </erp-record-list>
    }
  `,
})
class DiagnosticLogWindow {
  private readonly api = inject(ArticleApi);
  private readonly context = this.api.diagnosticsContext();
  private readonly preferences = inject(Preferences);
  private readonly lifetime = new AbortController();
  private readonly requestSignal = AbortSignal.any([
    this.context,
    this.lifetime.signal,
  ]);
  private timer?: number;
  private after: string | null = null;
  private readonly pending = signal(false);
  private readonly state = signal<
    'loading' | 'unavailable' | 'unknown' | 'denied' | 'available'
  >('loading');
  readonly t = this.preferences.t;
  readonly labels = PREVIEW_SERVICES;
  readonly service = input<LogService | null>(null);
  readonly live = signal(true);
  readonly before = signal<string | null>(null);
  private readonly rows = signal<LogRow[]>([]);
  readonly visibleRows = computed(() => {
    const service = this.service();
    return service
      ? this.rows().filter((row) => row.service === service)
      : this.rows();
  });
  readonly gap = signal(false);
  readonly disabled = computed(
    () => this.pending() || this.state() === 'denied',
  );
  readonly status = computed<Message | null>(() => {
    if (this.state() === 'loading') return 'busy';
    if (this.state() === 'denied') return 'logsDenied';
    if (this.state() === 'unknown') return 'logsUnknown';
    if (this.state() === 'unavailable') return 'logsUnavailable';
    if (this.visibleRows().length) return null;
    return this.service() ? 'logsFilteredEmpty' : 'logsEmpty';
  });

  constructor() {
    this.requestSignal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(this.timer);
        this.clearWindow();
        this.gap.set(false);
        this.state.set('loading');
      },
      { once: true },
    );
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    this.refresh();
  }

  observed(ms: number) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(ms);
  }

  isoTime(ms: number) {
    return new Date(ms).toISOString();
  }

  refresh() {
    if (this.live()) void this.load(this.after === null ? 'recent' : 'next');
  }
  earlier() {
    if (!this.live() && this.before() !== null) void this.load('earlier');
  }
  browse() {
    this.changeMode(false);
  }
  resume() {
    this.changeMode(true);
  }

  private changeMode(live: boolean) {
    if (this.disabled() || this.live() === live) return;
    this.live.set(live);
    this.clearWindow();
    void this.load('recent');
  }

  private clearWindow() {
    this.rows.set([]);
    this.before.set(null);
    this.after = null;
  }

  private async load(kind: Load) {
    const signal = this.requestSignal;
    if (this.disabled() || signal.aborted) return;
    const cursor =
      kind === 'earlier' ? this.before() : kind === 'next' ? this.after : null;
    const headers = this.api.bearerHeaders();
    window.clearTimeout(this.timer);
    this.pending.set(true);
    if (kind !== 'next') this.state.set('loading');
    try {
      let reply = await readPreview(logPath(cursor), headers, signal);
      if (signal.aborted) return;
      if (cursor !== null && reply.kind === 'gap') {
        this.clearWindow();
        this.gap.set(true);
        this.state.set('loading');
        kind = 'recent';
        reply = await readPreview(logPath(null), headers, signal);
        if (signal.aborted) return;
      }
      const page = reply.kind === 'ok' ? logPage(reply.body) : null;
      if (!page) {
        this.gap.set(
          reply.kind !== 'denied' && (this.gap() || this.after !== null),
        );
        this.clearWindow();
        this.state.set(
          reply.kind === 'denied'
            ? 'denied'
            : reply.kind === 'ok' && logSourceUnknown(reply.body)
              ? 'unknown'
              : 'unavailable',
        );
        return;
      }
      if (page.gap) this.gap.set(true);
      const previous = kind === 'next' && !page.gap ? this.rows() : [];
      // Store only the newest bounded window, not a second copy for history.
      this.rows.set([
        ...previous.slice(
          Math.max(0, previous.length + page.rows.length - LOG_LIMIT),
        ),
        ...page.rows,
      ]);
      this.before.set(page.before);
      this.after = page.after;
      this.state.set('available');
    } finally {
      if (!signal.aborted) {
        this.pending.set(false);
        if (this.live() && this.state() !== 'denied')
          this.timer = window.setTimeout(() => this.refresh(), POLL_MS);
      }
    }
  }
}

@Component({
  selector: 'erp-diagnostic-logs',
  imports: [ActionIcon, HlmButton, DiagnosticLogWindow],
  template: `
    <section class="card" aria-labelledby="logs-title">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="m-0" #heading id="logs-title" tabindex="-1">
          {{ t()('diagnosticLogs') }}
        </h2>
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-expanded]="open()"
          aria-controls="diagnostic-log-window"
          (click)="toggle()"
        >
          <erp-action-icon action="history" />
          {{ t()(open() ? 'logsHide' : 'logsShow') }}
        </button>
      </div>
      <div id="diagnostic-log-window">
        @if (open()) {
          @if (service(); as source) {
            <p>{{ t()('logsFiltered') }}: {{ t()(labels[source]) }}</p>
            <button hlmBtn variant="outline" type="button" (click)="show(null)">
              <erp-action-icon action="filter" />
              {{ t()('logsAllSources') }}
            </button>
          }
          <erp-diagnostic-log-window [service]="service()" />
        }
      </div>
    </section>
  `,
  styles: [
    `
      erp-diagnostic-log-window {
        display: block;
        margin-block-start: 1rem;
      }
    `,
  ],
})
export class DiagnosticLogs {
  readonly t = inject(Preferences).t;
  readonly labels = PREVIEW_SERVICES;
  readonly open = signal(false);
  readonly service = signal<LogService | null>(null);
  private readonly heading =
    viewChild.required<ElementRef<HTMLElement>>('heading');

  show(service: LogService | null) {
    this.service.set(service);
    this.open.set(true);
    this.heading().nativeElement.focus();
  }

  toggle() {
    this.service.set(null);
    this.open.update((open) => !open);
  }
}
