import {
  Component,
  computed,
  effect,
  inject,
  Injectable,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideScrollText } from '@lucide/angular';
import {
  ADMINISTRATION_DETAILS_STYLE,
  observedTime,
} from './administration-format';
import {
  ApplicationHealth,
  checkLabel,
  READINESS_LABELS,
} from './application-health';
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

// One runtime observation per administration view, shared by its summaries.
// A scope or credential transition aborts the read and discards the report.
@Injectable()
export class RuntimeObservation {
  private readonly api = inject(ArticleApi);
  readonly allowed = this.api.canReadRuntime;
  readonly report = signal<RuntimeReport | null>(null);
  readonly notice = computed<Message>(() => {
    if (!this.allowed()) return 'runtimeRestricted';
    const report = this.report();
    return report ? RUNTIME_STATUS[report.state] : 'runtimeLoading';
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.allowed()) return;
      const lifetime = new AbortController();
      const signal = AbortSignal.any([
        this.api.diagnosticsContext(),
        lifetime.signal,
      ]);
      let poll: number | undefined;
      let expiry: number | undefined;
      const refresh = async () => {
        const reply = await readPreview(
          '/v1/admin/runtime',
          untracked(() => this.api.bearerHeaders()),
          signal,
        );
        if (signal.aborted) return;
        const now = Date.now();
        const report: RuntimeReport =
          reply.kind === 'ok'
            ? runtimeReport(reply.body, now)
            : { state: reply.kind === 'denied' ? 'denied' : 'unavailable' };
        window.clearTimeout(expiry);
        this.report.set(report);
        if (report.state === 'fresh') {
          expiry = window.setTimeout(() => {
            this.report.set({ state: 'stale', observedAt: report.observedAt });
          }, report.expiresAt - now);
        }
        if (reply.kind !== 'denied')
          poll = window.setTimeout(() => void refresh(), POLL_MS);
      };
      signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(poll);
          window.clearTimeout(expiry);
          this.report.set(null);
        },
        { once: true },
      );
      untracked(() => void refresh());
      onCleanup(() => lifetime.abort());
    });
  }
}

@Component({
  selector: 'erp-service-evidence',
  imports: [LucideScrollText, RouterLink],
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
        <span role="status">{{ t()(runtime.notice()) }}.</span>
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
                <a routerLink="/administration" [fragment]="target">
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
  private readonly preferences = inject(Preferences);
  readonly runtime = inject(RuntimeObservation);

  readonly t = this.preferences.t;
  readonly viewLogs = output<LogService>();
  readonly probeNotice = this.health.label;
  readonly probeTime = computed(() => {
    const state = this.health.state();
    return 'report' in state
      ? observedTime(
          this.preferences.locale(),
          state.report.observed_at_unix_ms,
        )
      : null;
  });
  readonly runtimeTime = computed(() => {
    const report = this.runtime.report();
    return report && 'observedAt' in report
      ? observedTime(this.preferences.locale(), report.observedAt)
      : null;
  });
  readonly runtimeExpiry = computed(() => {
    const report = this.runtime.report();
    return report?.state === 'fresh'
      ? observedTime(this.preferences.locale(), report.expiresAt)
      : null;
  });
  readonly services = computed(() => {
    const health = this.health.state();
    const runtime = this.runtime.report();
    const checks =
      health.kind === 'observed' ? health.report.application_checks : [];
    const relay =
      health.kind === 'observed' && health.report.article_relay_heartbeat;
    const probes = new Map(
      checks.map((check, index) => [check.service, { ...check, index }]),
    );
    const ids = new Set(
      this.runtime.allowed() ? Object.keys(PREVIEW_SERVICES) : [],
    );
    for (const id of probes.keys()) ids.add(id);
    if (relay) ids.add('article-relay');
    const canReadLogs = this.api.canReadLogs();
    if (canReadLogs) for (const id of LOG_SERVICES) ids.add(id);

    return Array.from(ids, (id) => {
      const key = serviceLabel(id);
      const label = checkLabel(id);
      const probe = probes.get(id);
      return {
        id,
        label: label ? this.t()(label) : id,
        probe: probe
          ? READINESS_LABELS[probe.readiness]
          : health.kind === 'observed'
            ? 'serviceNotObserved'
            : this.probeNotice(),
        runtime: !key
          ? 'serviceNotObserved'
          : runtime?.state === 'fresh'
            ? (runtime.rows.get(id) ?? 'serviceNotObserved')
            : this.runtime.notice(),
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
}

@Component({
  selector: 'erp-service-lifecycle',
  styles: [ADMINISTRATION_DETAILS_STYLE],
  template: `
    <section class="card" aria-labelledby="lifecycle-title">
      <h2 id="lifecycle-title">{{ t()('serviceLifecycle') }}</h2>
      <dl class="entity-details">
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
  `,
})
export class ServiceLifecycle {
  readonly t = inject(Preferences).t;
  readonly hasRestartGrant = inject(ArticleApi).hasRestartGrant;
}
