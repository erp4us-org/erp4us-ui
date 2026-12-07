import {
  Component,
  computed,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { LucideScrollText } from '@lucide/angular';
import { ApplicationHealth, READINESS_LABELS } from './application-health';
import { ArticleApi } from './article-api';
import {
  isLogService,
  LOG_SERVICES,
  POLL_MS,
  PREVIEW_SERVICES,
  readPreview,
  runtimeReport,
  serviceLabel,
  type LogService,
  type RuntimeReport,
} from './diagnostics-preview-api';
import type { Message } from './messages';
import { Preferences } from './preferences';

const RUNTIME_STATUS: Record<RuntimeReport['state'], Message> = {
  fresh: 'runtimeCurrent',
  stale: 'runtimeStale',
  unavailable: 'runtimeUnavailable',
  denied: 'runtimeDenied',
  unknown: 'runtimeUnknown',
};

@Component({
  selector: 'erp-service-evidence',
  imports: [LucideScrollText],
  template: `
    <section class="card" aria-labelledby="services-title">
      <h2 id="services-title">{{ t()('serviceAdministration') }}</h2>
      <p>{{ t()('runtimeIntro') }}</p>
      <p>
        <span role="status">{{ t()(probeNotice()) }}.</span>
        @if (probeTime(); as time) {
          {{ t()('probeObservedAt') }}:
          <time [attr.datetime]="time.iso">{{ time.label }}</time>
        }
      </p>
      <p>
        <span role="status">{{ t()(runtimeNotice()) }}.</span>
        @if (runtimeTime(); as time) {
          {{ t()('runtimeObservedAt') }}:
          <time [attr.datetime]="time.iso">{{ time.label }}</time>
        }
        @if (runtimeExpiry(); as time) {
          · {{ t()('runtimeExpiresAt') }}:
          <time [attr.datetime]="time.iso">{{ time.label }}</time>
        }
      </p>
      <ul class="services">
        @for (service of services(); track service.id) {
          <li>
            <h3>{{ service.label }}</h3>
            <dl>
              <dt>{{ t()('healthReadiness') }}</dt>
              <dd>{{ t()(service.probe) }}</dd>
              <dt>{{ t()('runtimeState') }}</dt>
              <dd>{{ t()(service.runtime) }}</dd>
            </dl>
            <div class="actions">
              @if (service.diagnostics; as target) {
                <a
                  [attr.href]="'/administration#' + target"
                  (click)="focusDiagnostics($event, target)"
                >
                  {{ t()('serviceDiagnostics') }}: {{ service.label }}
                </a>
              }
              @if (service.logs; as source) {
                <button type="button" (click)="viewLogs.emit(source)">
                  <svg lucideScrollText aria-hidden="true"></svg>
                  {{ t()('serviceLogs') }}: {{ service.label }}
                </button>
              } @else {
                <small>{{ t()(service.logsNotice) }}</small>
              }
            </div>
          </li>
        }
      </ul>
      <section aria-labelledby="lifecycle-title">
        <h3 id="lifecycle-title">{{ t()('serviceLifecycle') }}</h3>
        <dl>
          <dt>{{ t()('serviceDeploymentEvidence') }}</dt>
          <dd>{{ t()('serviceDeploymentUnavailable') }}</dd>
          <dt>{{ t()('serviceRestart') }}</dt>
          <dd>
            <span role="status">{{
              t()(
                hasRestartGrant()
                  ? 'serviceRestartUnavailable'
                  : 'serviceRestartDenied'
              )
            }}</span>
          </dd>
          <dt>{{ t()('serviceSelectiveUpdate') }}</dt>
          <dd>{{ t()('serviceSelectiveUpdateUnavailable') }}</dd>
          <dt>{{ t()('serviceReset') }}</dt>
          <dd>{{ t()('serviceResetUnavailable') }}</dd>
        </dl>
        <div class="actions">
          <a href="https://github.com/erp4us-org/erp4us/issues/154">{{
            t()('serviceLifecycleIssue')
          }}</a>
          @if (hasRestartGrant()) {
            <a href="https://github.com/erp4us-org/erp4us/issues/324">{{
              t()('serviceRestartProofIssue')
            }}</a>
          }
          <a href="https://github.com/erp4us-org/erp4us-platform/issues/74">{{
            t()('servicePlanIssue')
          }}</a>
        </div>
      </section>
    </section>
  `,
  styles: `
    .services {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
      gap: var(--space-4);
      padding: 0;
      list-style: none;
    }
    li {
      min-width: 0;
      border: 1px solid var(--edge);
      border-radius: var(--radius);
      padding: var(--space-4);
      overflow-wrap: anywhere;
    }
  `,
})
export class RuntimeDiagnostics {
  private readonly api = inject(ArticleApi);
  private readonly health = inject(ApplicationHealth);
  private readonly context = this.api.diagnosticsContext();
  private readonly preferences = inject(Preferences);
  private readonly lifetime = new AbortController();
  private readonly requestSignal = AbortSignal.any([
    this.context,
    this.lifetime.signal,
  ]);
  private pollTimer?: number;
  private expiryTimer?: number;
  private readonly report = signal<RuntimeReport | null>(null);

  readonly t = this.preferences.t;
  readonly hasRestartGrant = this.api.hasRestartGrant;
  readonly viewLogs = output<LogService>();
  readonly probeNotice = this.health.label;
  readonly probeTime = computed(() => {
    const state = this.health.state();
    return 'report' in state
      ? this.time(state.report.observed_at_unix_ms)
      : null;
  });
  readonly runtimeTime = computed(() => {
    const report = this.report();
    return report && 'observedAt' in report
      ? this.time(report.observedAt)
      : null;
  });
  readonly runtimeExpiry = computed(() => {
    const report = this.report();
    return report?.state === 'fresh' ? this.time(report.expiresAt) : null;
  });
  readonly runtimeNotice = computed<Message>(() => {
    if (!this.api.canReadRuntime()) return 'runtimeRestricted';
    const report = this.report();
    return report ? RUNTIME_STATUS[report.state] : 'runtimeLoading';
  });
  readonly services = computed(() => {
    const health = this.health.state();
    const runtime = this.report();
    const checks =
      health.kind === 'observed' ? health.report.application_checks : [];
    const relay =
      health.kind === 'observed' && health.report.article_relay_heartbeat;
    const probes = new Map(
      checks.map((check, index) => [check.service, { ...check, index }]),
    );
    const ids = new Set(
      this.api.canReadRuntime() ? Object.keys(PREVIEW_SERVICES) : [],
    );
    for (const id of probes.keys()) ids.add(id);
    if (relay) ids.add('article-relay');
    const canReadLogs = this.api.canReadLogs();
    if (canReadLogs) for (const id of LOG_SERVICES) ids.add(id);

    return Array.from(ids, (id) => {
      const key = serviceLabel(id);
      const probe = probes.get(id);
      return {
        id,
        label: key ? this.t()(key) : id,
        probe: probe
          ? READINESS_LABELS[probe.readiness]
          : health.kind === 'observed'
            ? 'serviceNotObserved'
            : this.probeNotice(),
        runtime: !key
          ? 'serviceNotObserved'
          : runtime?.state === 'fresh'
            ? (runtime.rows.get(id) ?? 'serviceNotObserved')
            : this.runtimeNotice(),
        diagnostics: probe
          ? `probe-${probe.index}`
          : id === 'article-relay' && relay
            ? 'relay-heartbeat'
            : null,
        logs: canReadLogs && isLogService(id) ? id : null,
        logsNotice: isLogService(id) ? 'logsRestricted' : 'logsNoSource',
      } as const;
    });
  });

  constructor() {
    this.requestSignal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(this.pollTimer);
        window.clearTimeout(this.expiryTimer);
        this.report.set(null);
      },
      { once: true },
    );
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    if (this.api.canReadRuntime()) void this.refresh();
  }

  focusDiagnostics(event: MouseEvent, target: string) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    document.getElementById(target)?.focus();
  }

  private time(ms: number) {
    return {
      iso: new Date(ms).toISOString(),
      label: new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }).format(ms),
    };
  }

  private async refresh() {
    const reply = await readPreview(
      '/v1/admin/runtime',
      this.api.bearerHeaders(),
      this.requestSignal,
    );
    if (this.requestSignal.aborted) return;
    const now = Date.now();
    const report: RuntimeReport =
      reply.kind === 'ok'
        ? runtimeReport(reply.body, now)
        : { state: reply.kind === 'denied' ? 'denied' : 'unavailable' };
    window.clearTimeout(this.expiryTimer);
    this.report.set(report);
    if (report.state === 'fresh') {
      this.expiryTimer = window.setTimeout(() => {
        this.report.set({ state: 'stale', observedAt: report.observedAt });
      }, report.expiresAt - now);
    }
    if (reply.kind !== 'denied')
      this.pollTimer = window.setTimeout(() => void this.refresh(), POLL_MS);
  }
}
