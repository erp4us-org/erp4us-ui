import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRefreshCw,
  LucideSearch,
} from '@lucide/angular';
import { decodeServices, platformObservation } from './admin-platform-api';
import { observedTime } from './administration-format';
import { ArticleApi } from './article-api';
import {
  logsV2Grant,
  readLogsV2,
  serviceIdPattern,
  type LogGap,
  type LogRead,
  type LogReportV2,
  type LogSeverity,
  type LogState,
} from './diagnostic-logs-v2-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel } from './ui';

const states = {
  available: 'logsV2StateAvailable',
  pending: 'logsV2StatePending',
  absent: 'logsV2StateAbsent',
  unavailable: 'logsV2StateUnavailable',
  unsupported: 'logsV2StateUnsupported',
  stale: 'logsV2StateStale',
} as const satisfies Record<LogState, Message>;

const gaps = {
  observer_started: 'logsV2GapObserverStarted',
  read_failed: 'logsV2GapReadFailed',
  inventory_unavailable: 'logsV2GapInventoryUnavailable',
  source_changed: 'logsV2GapSourceChanged',
  poll_gap: 'logsV2GapPollGap',
} as const satisfies Record<LogGap, Message>;

const severities = {
  debug: 'logsV2Debug',
  info: 'logsV2Info',
  warning: 'logsV2Warning',
  error: 'logsV2Error',
} as const satisfies Record<LogSeverity, Message>;

const failures = {
  denied: 'logsV2Denied',
  'unknown-service': 'logsV2UnknownService',
  'cursor-gone': 'logsV2CursorGone',
  invalid: 'logsV2Invalid',
  missing: 'logsV2Missing',
  unverified: 'logsV2Unverified',
  unavailable: 'logsV2Unavailable',
} as const satisfies Record<Exclude<LogRead['kind'], 'ok'>, Message>;

@Component({
  selector: 'erp-diagnostic-logs-v2',
  imports: [
    Feedback,
    ListPanel,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRefreshCw,
    LucideSearch,
    ReactiveFormsModule,
    TableScroll,
  ],
  template: `
    <section
      erpListPanel
      headingId="logs-v2-title"
      aria-labelledby="logs-v2-title"
      [title]="t()('logsV2')"
    >
      <p>{{ t()('logsV2Intro') }}</p>
      <form class="logs-v2-form" (submit)="$event.preventDefault(); read()">
        <label for="logs-v2-service">{{ t()('logsV2Service') }}</label>
        <input
          id="logs-v2-service"
          class="technical"
          [formControl]="service"
          maxlength="63"
          autocomplete="off"
          spellcheck="false"
          list="logs-v2-services"
          aria-describedby="logs-v2-service-hint"
        />
        <datalist id="logs-v2-services">
          @for (id of catalog(); track id) {
            <option [value]="id"></option>
          }
        </datalist>
        <small id="logs-v2-service-hint">{{ t()('logsV2ServiceHint') }}</small>
        <button type="submit" [disabled]="busy()">
          <svg lucideSearch aria-hidden="true"></svg>{{ t()('logsV2Read') }}
        </button>
      </form>
      <erp-feedback [tone]="feedback().tone" [message]="feedback().message" />
      @if (report(); as current) {
        <p role="status">
          <span class="technical">{{ current.id }}</span>
          · {{ t()(states[current.state]) }}
        </p>
        <dl class="entity-details">
          @if (times().started; as started) {
            <dt>{{ t()('logsV2StartedAt') }}</dt>
            <dd>
              <time [attr.datetime]="started.iso">{{ started.label }}</time>
            </dd>
          }
          @if (times().through; as through) {
            <dt>{{ t()('logsV2Through') }}</dt>
            <dd>
              <time [attr.datetime]="through.iso">{{ through.label }}</time>
            </dd>
          }
          @if (current.gap) {
            <dt>{{ t()('logsV2Gap') }}</dt>
            <dd>{{ t()(gaps[current.gap]) }}</dd>
          }
        </dl>
        @if (current.page; as page) {
          @if (page.gapBefore) {
            <p>{{ t()('logsV2Boundary') }}</p>
          }
          @if (page.records.length) {
            <erp-table-scroll labelledBy="logs-v2-caption">
              <table class="workspace-table logs-v2">
                <caption id="logs-v2-caption">
                  {{
                    t()('logsV2Caption')
                  }}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{{ t()('logsV2Time') }}</th>
                    <th scope="col">{{ t()('logsV2Replica') }}</th>
                    <th scope="col">{{ t()('logsV2Severity') }}</th>
                    <th scope="col">{{ t()('logsV2Code') }}</th>
                    <th scope="col">{{ t()('logsV2Correlation') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows(); track $index) {
                    <tr [class]="'severity-' + row.severity">
                      <td>
                        <time [attr.datetime]="row.time.iso">{{
                          row.time.label
                        }}</time>
                      </td>
                      <td>{{ row.replica }}</td>
                      <td>{{ t()(severities[row.severity]) }}</td>
                      <th scope="row" class="technical">{{ row.code }}</th>
                      <td class="technical">{{ row.correlationId ?? '' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </erp-table-scroll>
          } @else {
            <p>{{ t()('logsV2Empty') }}</p>
          }
          <div class="logs-v2-pages">
            @if (page.before; as before) {
              <button
                type="button"
                [disabled]="busy()"
                (click)="load(current.id, before)"
              >
                <svg lucideArrowLeft aria-hidden="true"></svg
                >{{ t()('logsV2Earlier') }}
              </button>
            }
            <button
              type="button"
              [disabled]="busy()"
              (click)="load(current.id, page.after)"
            >
              <svg lucideArrowRight aria-hidden="true"></svg
              >{{ t()('logsV2Newer') }}
            </button>
          </div>
        } @else {
          <button
            type="button"
            [disabled]="busy()"
            (click)="load(current.id, null)"
          >
            <svg lucideRefreshCw aria-hidden="true"></svg
            >{{ t()('logsV2Refresh') }}
          </button>
        }
      }
    </section>
  `,
  styles: `
    .logs-v2-form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .logs-v2-form small {
      flex-basis: 100%;
      color: var(--muted);
    }
    .logs-v2 {
      overflow-wrap: normal;
    }
    .logs-v2 :is(th, td) {
      white-space: nowrap;
    }
    .logs-v2-pages {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
  `,
})
export class DiagnosticLogsV2 {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly states = states;
  protected readonly gaps = gaps;
  protected readonly severities = severities;
  protected readonly service = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(serviceIdPattern)],
  });
  // Optional suggestions from the services read; the owner still decides.
  private readonly services = platformObservation(
    '/v1/admin/services',
    'platform.services.read',
    decodeServices,
    signal(true),
  );
  protected readonly catalog = computed(() => {
    const state = this.services.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? state.value.map((row) => row.id)
      : [];
  });
  protected readonly report = signal<LogReportV2 | null>(null);
  protected readonly notice = signal<Message | null>(null);
  protected readonly busy = signal(false);
  protected readonly feedback = computed(() => {
    const notice = this.notice();
    if (this.busy())
      return { tone: 'neutral' as const, message: this.t()('logsV2Loading') };
    return {
      tone:
        notice && notice !== 'logsV2CursorGone' && notice !== 'logsV2Expired'
          ? ('error' as const)
          : ('neutral' as const),
      message: notice ? this.t()(notice) : '',
    };
  });
  protected readonly times = computed(() => {
    const report = this.report();
    const locale = this.preferences.locale();
    const at = (ms: number | null | undefined) =>
      ms === null || ms === undefined ? null : observedTime(locale, ms);
    return { started: at(report?.startedAt), through: at(report?.through) };
  });
  protected readonly rows = computed(() => {
    const locale = this.preferences.locale();
    return (this.report()?.page?.records ?? []).map((record) => ({
      ...record,
      time: observedTime(locale, record.observedAt),
    }));
  });
  private request: AbortController | null = null;
  private expiry: number | undefined;

  constructor() {
    // A changed session or scope discards everything read under the old one.
    effect(() => {
      const context = this.api.diagnosticsContext();
      untracked(() => this.reset());
      context.addEventListener('abort', () => this.reset(), { once: true });
    });
    inject(DestroyRef).onDestroy(() => this.reset());
  }

  protected read() {
    this.service.markAsTouched();
    const id = this.service.value.trim();
    if (!serviceIdPattern.test(id)) {
      this.notice.set('logsV2Invalid');
      return;
    }
    void this.load(id, null);
  }

  protected async load(service: string, cursor: string | null) {
    if (!this.api.diagnosticsPermissions().includes(logsV2Grant)) return;
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    const signal = AbortSignal.any([
      this.api.diagnosticsContext(),
      request.signal,
    ]);
    this.busy.set(true);
    this.notice.set(null);
    let result = await readLogsV2(
      service,
      cursor,
      this.api.bearerHeaders(),
      signal,
    );
    let notice: Message | null = null;
    if (result.kind === 'cursor-gone' && !signal.aborted) {
      // The position cannot continue: restart at the newest page, say so.
      notice = 'logsV2CursorGone';
      result = await readLogsV2(
        service,
        null,
        this.api.bearerHeaders(),
        signal,
      );
    }
    if (signal.aborted) return;
    this.busy.set(false);
    window.clearTimeout(this.expiry);
    if (result.kind !== 'ok') {
      this.report.set(null);
      this.notice.set(failures[result.kind]);
      return;
    }
    this.notice.set(notice);
    this.report.set(result.report);
    const expiresAt = result.report.expiresAt;
    if (expiresAt !== null)
      this.expiry = window.setTimeout(
        () => {
          this.report.set(null);
          this.notice.set('logsV2Expired');
        },
        Math.max(0, expiresAt - Date.now()),
      );
  }

  private reset() {
    this.request?.abort();
    this.request = null;
    window.clearTimeout(this.expiry);
    this.report.set(null);
    this.notice.set(null);
    this.busy.set(false);
  }
}
