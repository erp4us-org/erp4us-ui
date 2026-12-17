import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  formatBytes,
  formatCount,
  observedTime,
} from './administration-format';
import { ArticleApi } from './article-api';
import { POLL_MS } from './diagnostics-preview-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  readRuntimeV2,
  runtimeV2Grants,
  type Candidate,
  type Measurement,
  type Replica,
  type RuntimeV2,
  type ServiceRuntime,
  type Versions,
} from './runtime-v2-api';
import { RecordList, RecordCell } from './record-list';
import { ListPanel } from './ui';

const notices = {
  fresh: 'runtimeV2Fresh',
  stale: 'runtimeV2Stale',
  unsupported: 'runtimeV2Unsupported',
  unavailable: 'runtimeV2Unavailable',
  denied: 'runtimeV2Denied',
  missing: 'runtimeV2Missing',
  invalid: 'runtimeV2Invalid',
} as const satisfies Record<RuntimeV2['state'], Message>;

const serviceStates = {
  present: 'runtimeV2Present',
  absent: 'runtimeV2Absent',
  unavailable: 'runtimeV2ServiceUnavailable',
  unsupported: 'runtimeV2ServiceUnsupported',
} as const satisfies Record<ServiceRuntime['state'], Message>;

const replicaStates = {
  created: 'runtimeV2Created',
  running: 'runtimeV2Running',
  paused: 'runtimeV2Paused',
  restarting: 'runtimeV2Restarting',
  removing: 'runtimeV2Removing',
  exited: 'runtimeV2Exited',
  dead: 'runtimeV2Dead',
  unsupported: 'runtimeV2ServiceUnsupported',
  unavailable: 'runtimeV2ReplicaUnavailable',
} as const satisfies Record<Replica['state'], Message>;

const versionStates = {
  not_configured: 'runtimeV2VersionsNotConfigured',
  unavailable: 'runtimeV2VersionsUnavailable',
  stale: 'runtimeV2VersionsStale',
} as const satisfies Record<Exclude<Versions['state'], 'available'>, Message>;

const relations = {
  older: 'runtimeV2Older',
  newer: 'runtimeV2Newer',
  same: 'runtimeV2Same',
  version_conflict: 'runtimeV2Conflict',
} as const satisfies Record<
  Extract<Candidate, { state: 'verified' }>['relation'],
  Message
>;

interface Row {
  metrics?: Exclude<Replica, { state: 'unavailable' }>;
  key: string;
  service: string;
  replica: number | null;
  state: Message;
  uptime: string;
  restarts: string;
  cpu: string;
  memory: string;
  image: string;
  digest: string | null;
}

@Component({
  selector: 'erp-runtime-v2',
  imports: [ListPanel, RecordList, RecordCell],
  // Shown only to accounts that may read it and while the installation
  // reports it; a refusal or an absent report leaves no placeholder.
  template: `
    @if (allowed() && !hidden()) {
      <section
        erpListPanel
        headingId="runtime-v2-title"
        aria-labelledby="runtime-v2-title"
        [title]="t()('runtimeV2')"
      >
        <p>{{ t()('runtimeV2Intro') }}</p>
        <p>
          <span role="status">{{ t()(notice()) }}</span>
          @if (times(); as time) {
            {{ t()('runtimeObservedAt') }}:
            <time [attr.datetime]="time.observed.iso">{{
              time.observed.label
            }}</time>
            · {{ t()('runtimeExpiresAt') }}:
            <time [attr.datetime]="time.expires.iso">{{
              time.expires.label
            }}</time>
          }
        </p>
        @if (rows().length) {
          <erp-record-list
            listId="admin.runtime"
            [caption]="t()('runtimeV2Caption')"
            [rows]="rows()"
            key="key"
          >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.service"
              erpCell="runtimeV2Service"
              [label]="t()('runtimeV2Service')"
              let-row
              ><span class="technical">{{ row.service }}</span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.replica"
              erpCell="runtimeV2Replica"
              [label]="t()('runtimeV2Replica')"
              let-row
              >{{ row.replica ?? '' }}</ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => t()(row.state)"
              erpCell="runtimeV2State"
              [label]="t()('runtimeV2State')"
              let-row
              >{{ t()(row.state) }}</ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.metrics?.uptimeMs"
              erpCell="runtimeV2Uptime"
              [label]="t()('runtimeV2Uptime')"
              let-row
              numeric
              >{{ row.uptime }}</ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.metrics?.restarts?.value"
              erpCell="runtimeV2Restarts"
              [label]="t()('runtimeV2Restarts')"
              let-row
              numeric
              >{{ row.restarts }}</ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.metrics?.cpuPercent?.value"
              erpCell="runtimeV2Cpu"
              [label]="t()('runtimeV2Cpu')"
              let-row
              numeric
              >{{ row.cpu }}</ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.image"
              erpCell="runtimeV2Image"
              [label]="t()('runtimeV2Image')"
              let-row
              ><span class="technical" [attr.title]="row.digest">
                {{ row.image }}
              </span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.metrics?.memoryBytes?.value"
              erpCell="runtimeV2Memory"
              [label]="t()('runtimeV2Memory')"
              let-row
              numeric
              >{{ row.memory }}</ng-template
            >
          </erp-record-list>
        }
        @if (versions(); as release) {
          <h3>{{ t()('runtimeV2Versions') }}</h3>
          <p>{{ t()('runtimeV2VersionsNote') }}</p>
          <dl class="entity-details">
            @if (release.state === 'available') {
              <dt>{{ t()('runtimeV2Installed') }}</dt>
              <dd>
                <span class="technical">{{ release.installed.version }}</span>
                <small class="technical">{{
                  release.installed.manifest.slice(0, 12)
                }}</small>
              </dd>
              <dt>{{ t()('runtimeV2Candidate') }}</dt>
              <dd>
                @if (release.candidate.state === 'verified') {
                  <span class="technical">{{ release.candidate.version }}</span>
                  · {{ t()(relations[release.candidate.relation]) }}
                } @else {
                  {{ t()(versionStates[release.candidate.state]) }}
                }
              </dd>
            } @else {
              <dt>{{ t()('runtimeV2Installed') }}</dt>
              <dd>{{ t()(versionStates[release.state]) }}</dd>
            }
          </dl>
        }
      </section>
    }
  `,
  styles: `
    dd small {
      margin-inline-start: var(--space-2);
    }
  `,
})
export class RuntimeV2Panel {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly relations = relations;
  protected readonly versionStates = versionStates;
  protected readonly allowed = computed(() =>
    runtimeV2Grants.every((grant) =>
      this.api.diagnosticsPermissions().includes(grant),
    ),
  );
  protected readonly report = signal<RuntimeV2 | null>(null);
  protected readonly hidden = computed(() => {
    const state = this.report()?.state;
    return state === 'denied' || state === 'missing';
  });
  protected readonly notice = computed<Message>(() => {
    const report = this.report();
    return report ? notices[report.state] : 'runtimeV2Loading';
  });
  protected readonly times = computed(() => {
    const report = this.report();
    if (report?.state !== 'fresh') return null;
    const locale = this.preferences.locale();
    return {
      observed: observedTime(locale, report.observedAt),
      expires: observedTime(locale, report.expiresAt),
    };
  });
  protected readonly versions = computed(() => {
    const report = this.report();
    return report?.state === 'fresh' ? report.versions : null;
  });
  protected readonly rows = computed<Row[]>(() => {
    const report = this.report();
    if (report?.state !== 'fresh') return [];
    return report.services.flatMap((service) =>
      service.replicas.length
        ? service.replicas.map((replica) => this.row(service, replica))
        : [
            {
              key: service.id,
              service: service.id,
              replica: null,
              state: serviceStates[service.state],
              uptime: '',
              restarts: '',
              cpu: '',
              memory: '',
              image: '',
              digest: null,
            },
          ],
    );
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
        const report = await readRuntimeV2(
          untracked(() => this.api.bearerHeaders()),
          signal,
        );
        if (signal.aborted) return;
        window.clearTimeout(expiry);
        this.report.set(report);
        if (report.state === 'fresh')
          // Discard the values once the observation expires.
          expiry = window.setTimeout(
            () =>
              this.report.set({
                state: 'stale',
                observedAt: report.observedAt,
              }),
            Math.max(0, report.expiresAt - Date.now()),
          );
        if (report.state !== 'denied' && report.state !== 'missing')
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

  private measured<T>(value: Measurement<T>, format: (value: T) => string) {
    return value.state === 'available'
      ? format(value.value)
      : this.t()('runtimeV2NotMeasured');
  }

  private row(service: ServiceRuntime, replica: Replica): Row {
    const key = `${service.id}/${replica.replica}`;
    if (replica.state === 'unavailable')
      return {
        key,
        service: service.id,
        replica: replica.replica,
        state: replicaStates.unavailable,
        uptime: '',
        restarts: '',
        cpu: '',
        memory: '',
        image: '',
        digest: null,
      };
    const locale = this.preferences.locale();
    const memory = this.measured(replica.memoryBytes, (bytes) =>
      formatBytes(locale, bytes),
    );
    const limit =
      replica.memoryLimitBytes.state === 'available'
        ? ` / ${formatBytes(locale, replica.memoryLimitBytes.value)}`
        : '';
    return {
      key,
      service: service.id,
      replica: replica.replica,
      state: replicaStates[replica.state],
      metrics: replica,
      uptime: replica.uptimeMs === null ? '' : this.duration(replica.uptimeMs),
      restarts: this.measured(replica.restarts, (value) =>
        formatCount(locale, value),
      ),
      cpu: this.measured(
        replica.cpuPercent,
        (value) =>
          `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} %`,
      ),
      memory: memory + limit,
      image: replica.imageTag ?? replica.image ?? '',
      digest: replica.imageDigest,
    };
  }

  private duration(ms: number) {
    const minutes = Math.floor(ms / 60000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const format = (value: number, unit: 'day' | 'hour' | 'minute') =>
      new Intl.NumberFormat(this.preferences.locale(), {
        style: 'unit',
        unit,
        unitDisplay: 'narrow',
      }).format(value);
    return days
      ? `${format(days, 'day')} ${format(hours, 'hour')}`
      : hours
        ? `${format(hours, 'hour')} ${format(minutes % 60, 'minute')}`
        : format(minutes % 60, 'minute');
  }
}
