import { ActionIcon } from './action-icon';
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
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { FilterBar } from './filter-bar';
import { Metric } from './metric';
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
import { RecordList, RecordCell } from './record-list';
import { Feedback, ListPanel, StatusLabel } from './ui';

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
const levels = ['error', 'warning', 'info', 'debug'] as const;
const tones = {
  error: 'error',
  warning: 'warning',
  info: 'info',
  debug: 'neutral',
} as const;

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
    ActionIcon,
    Feedback,
    FilterBar,
    HlmButton,
    HlmLabelImports,
    HlmNativeSelectImports,
    Metric,
    StatusLabel,
    ListPanel,
    ReactiveFormsModule,
    RecordList,
    RecordCell,
  ],
  template: `
    <section
      erpListPanel
      headingId="logs-v2-title"
      aria-labelledby="logs-v2-title"
      [title]="t()('logsV2')"
    >
      <form class="logs-v2-form" (submit)="$event.preventDefault(); read()">
        <label hlmLabel for="logs-v2-service">{{ t()('logsV2Service') }}</label>
        <hlm-native-select
          selectId="logs-v2-service"
          class="min-w-0 max-w-full"
          selectClass="max-[761px]:min-h-[44px]"
          [formControl]="service"
          (valueChange)="reset()"
        >
          <option hlmNativeSelectOption value="">
            {{ t()('logsV2Choose') }}
          </option>
          @for (row of catalog(); track row.id) {
            <option hlmNativeSelectOption [value]="row.id">
              {{ row.displayName }}
            </option>
          }
        </hlm-native-select>
        <button hlmBtn type="submit" [disabled]="busy()">
          <erp-action-icon action="history" />
          {{ t()('logsV2Read') }}
        </button>
      </form>
      @if (!catalog().length) {
        <p>{{ t()('logsV2NoServices') }}</p>
      }
      <erp-feedback [tone]="feedback().tone" [message]="feedback().message" />
      @if (report(); as current) {
        <p role="status" class="text-muted-foreground">
          {{ serviceName(current.id) }} · {{ t()(states[current.state]) }}
          @if (times().through; as through) {
            {{ t()('logsV2Through') }}
            <time [attr.datetime]="through.iso">{{ through.label }}</time>
          }
        </p>
        @if (current.gap) {
          <p class="text-warning">
            {{ t()('logsV2Gap') }}: {{ t()(gaps[current.gap]) }}
          </p>
        }
        @if (current.page; as page) {
          @if (page.gapBefore) {
            <p>{{ t()('logsV2Boundary') }}</p>
          }
          @if (page.records.length) {
            <div role="group" aria-labelledby="event-counts">
              <h3 id="event-counts" class="mt-0 mb-2 text-sm font-medium">
                {{ t()('logsV2Page') }} · {{ page.records.length }}
              </h3>
              <div class="levels">
                @for (item of counts(); track item.level) {
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    class="h-auto min-w-0 whitespace-normal p-3"
                    [attr.aria-pressed]="level() === item.level"
                    [disabled]="!item.count"
                    (click)="
                      level.set(level() === item.level ? null : item.level)
                    "
                  >
                    <erp-metric
                      [label]="t()(severities[item.level])"
                      [tone]="tones[item.level]"
                      [value]="item.count"
                      [total]="page.records.length"
                    />
                  </button>
                }
              </div>
            </div>
            <erp-filter-bar
              [chipsOnly]="true"
              [active]="chips()"
              (removed)="level.set(null)"
              (cleared)="level.set(null)"
            />
            <erp-record-list
              listId="admin.logs"
              [pageOnly]="true"
              [hideCaption]="true"
              [caption]="t()('logsV2Caption')"
              [rows]="rows()"
            >
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => row.observedAt"
                erpCell="logsV2Time"
                [label]="t()('logsV2Time')"
                let-row
                ><time [attr.datetime]="row.time.iso">{{
                  row.time.label
                }}</time></ng-template
              >
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => row.replica"
                erpCell="logsV2Replica"
                [label]="t()('logsV2Replica')"
                let-row
                >{{ row.replica }}</ng-template
              >
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => levels.indexOf(row.severity)"
                erpCell="logsV2Severity"
                [label]="t()('logsV2Severity')"
                let-row
                ><erp-status-label
                  [tone]="
                    row.severity === 'error' || row.severity === 'warning'
                      ? row.severity
                      : 'neutral'
                  "
                  >{{ t()(severities[row.severity]) }}</erp-status-label
                ></ng-template
              >
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => row.code"
                erpCell="logsV2Code"
                [label]="t()('logsV2Code')"
                let-row
                ><span class="technical">{{ row.code }}</span></ng-template
              >
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => row.correlationId"
                erpCell="logsV2Correlation"
                [label]="t()('logsV2Correlation')"
                let-row
                ><span class="technical">{{
                  row.correlationId ?? ''
                }}</span></ng-template
              >
            </erp-record-list>
          } @else {
            <p>{{ t()('logsV2Empty') }}</p>
          }
          <div class="logs-v2-pages">
            @if (times().started; as started) {
              <span class="me-auto text-muted-foreground"
                >{{ t()('logsV2StartedAt') }}
                <time [attr.datetime]="started.iso">{{
                  started.label
                }}</time></span
              >
            }
            @if (page.before; as before) {
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="busy()"
                (click)="load(current.id, before)"
              >
                <erp-action-icon action="back" />
                {{ t()('logsV2Earlier') }}
              </button>
            }
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="busy()"
              (click)="load(current.id, page.after)"
            >
              <erp-action-icon action="next" />
              {{ t()('logsV2Newer') }}
            </button>
          </div>
        } @else {
          <button
            hlmBtn
            variant="outline"
            class="justify-self-start"
            type="button"
            [disabled]="busy()"
            (click)="load(current.id, null)"
          >
            <erp-action-icon action="retry" />
            {{ t()('logsV2Refresh') }}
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
    .levels {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--space-2);
    }
    .levels button[aria-pressed='true'] {
      background: var(--accent-soft);
      border-color: var(--accent);
    }
    .levels button:disabled {
      opacity: 1;
    }
    .technical,
    time {
      font-variant-numeric: tabular-nums;
    }
    .technical {
      font-family: var(--font-mono);
      overflow-wrap: anywhere;
    }
    section {
      container-type: inline-size;
    }
    @container (max-width: 34rem) {
      .levels {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      button {
        min-block-size: 44px;
      }
    }
    .logs-v2-pages {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      border-block-start: 1px solid var(--edge);
      padding-block-start: var(--space-2);
      font-size: 0.875rem;
    }
    .logs-v2-pages button {
      font-size: inherit;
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
  protected readonly levels = levels;
  protected readonly tones = tones;
  protected readonly level = signal<LogSeverity | null>(null);
  protected readonly counts = computed(() => {
    const records = this.report()?.page?.records ?? [];
    return levels.map((level) => ({
      level,
      count: records.filter((record) => record.severity === level).length,
    }));
  });
  protected readonly chips = computed(() => {
    const level = this.level();
    return level ? [{ key: level, label: this.t()(severities[level]) }] : [];
  });
  protected readonly service = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(serviceIdPattern)],
  });
  // The services to choose from; the owner still decides.
  private readonly services = platformObservation(
    '/v1/admin/services',
    'platform.services.read',
    decodeServices,
    signal(true),
  );
  protected readonly catalog = computed(() => {
    const state = this.services.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? state.value
      : [];
  });
  protected serviceName(id: string) {
    return this.catalog().find((row) => row.id === id)?.displayName ?? id;
  }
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
    const level = this.level();
    const format = new Intl.DateTimeFormat(locale, {
      dateStyle: 'short',
      timeStyle: 'medium',
    });
    return (this.report()?.page?.records ?? [])
      .filter((record) => !level || level === record.severity)
      .map((record) => ({
        ...record,
        time: {
          iso: new Date(record.observedAt).toISOString(),
          label: format.format(record.observedAt),
        },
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
    this.level.set(null);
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

  protected reset() {
    this.level.set(null);
    this.request?.abort();
    this.request = null;
    window.clearTimeout(this.expiry);
    this.report.set(null);
    this.notice.set(null);
    this.busy.set(false);
  }
}
