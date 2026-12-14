import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  formatCount,
  observedTime,
  ADMINISTRATION_DETAILS_STYLE,
} from './administration-format';
import { heartbeatStatus } from './administration-messaging';
import {
  ApplicationHealth,
  checkLabel,
  READINESS_LABELS,
  type Readiness,
} from './application-health';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RuntimeObservation } from './runtime-diagnostics';
import { TableScroll } from './table-scroll';
import { Feedback, StatusLabel } from './ui';
import { workspaceModelsGrant } from './workspace-models-api';

type Tone = 'neutral' | 'success' | 'warning' | 'error';
interface Tile {
  readonly id: string;
  readonly title: Message;
  readonly status: Message;
  readonly tone: Tone;
  readonly counts: readonly { label: Message; value: number }[];
  readonly link: { fragment: string; label: Message } | null;
}

const PENDING_AREAS: readonly {
  fragment: string;
  label: Message;
  requirement: string;
}[] = [
  { fragment: 'users', label: 'adminUsers', requirement: 'erp4us #389' },
  {
    fragment: 'organizations',
    label: 'adminOrganizations',
    requirement: 'erp4us #191',
  },
  { fragment: 'mongodb', label: 'adminMongo', requirement: 'erp4us #391' },
  {
    fragment: 'interfaces',
    label: 'adminInterfaces',
    requirement: 'erp4us #390',
  },
  {
    fragment: 'maintenance',
    label: 'adminMaintenance',
    requirement: 'erp4us #154',
  },
];

@Component({
  selector: 'erp-administration-overview',
  imports: [Feedback, RouterLink, StatusLabel, TableScroll],
  template: `
    <section class="card" aria-labelledby="system-state-title">
      <h2 id="system-state-title">{{ t()('adminSystemState') }}</h2>
      <p>{{ t()('adminSystemStateIntro') }}</p>
      <ul class="tiles">
        @for (tile of tiles(); track tile.id) {
          <li>
            <h3>{{ t()(tile.title) }}</h3>
            @if (tile.tone === 'neutral') {
              <p class="note">{{ t()(tile.status) }}</p>
            } @else {
              <p>
                <erp-status-label [tone]="tile.tone">{{
                  t()(tile.status)
                }}</erp-status-label>
              </p>
            }
            @if (tile.counts.length) {
              <dl class="entity-details">
                @for (item of tile.counts; track item.label) {
                  <dt>{{ t()(item.label) }}</dt>
                  <dd>{{ count(item.value) }}</dd>
                }
              </dl>
            }
            @if (tile.link; as link) {
              <a routerLink="/administration" [fragment]="link.fragment">{{
                t()(link.label)
              }}</a>
            }
          </li>
        }
      </ul>
    </section>
    @if (health.allowed()) {
      <section class="card" aria-labelledby="application-health">
        <h2 id="application-health" tabindex="-1">
          {{ t()('applicationHealth') }}
        </h2>
        <p>{{ t()('healthIntro') }}</p>
        <erp-feedback [message]="notice()" />
        @if (observed(); as time) {
          <p>
            {{ t()('healthObservedAt') }}:
            <time [attr.datetime]="time.iso">{{ time.label }}</time>
          </p>
        }
        @if (current(); as latest) {
          <erp-table-scroll labelledBy="application-health">
            <table class="workspace-table" aria-labelledby="application-health">
              <thead>
                <tr>
                  <th scope="col">{{ t()('healthService') }}</th>
                  <th scope="col">{{ t()('healthReadiness') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of latest.application_checks; track row.service) {
                  <tr>
                    <th scope="row" [id]="'probe-' + $index" tabindex="-1">
                      {{ serviceName(row.service) }}
                    </th>
                    <td>
                      <erp-status-label [tone]="readinessTone(row.readiness)">{{
                        t()(readinessLabels[row.readiness])
                      }}</erp-status-label>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
      </section>
    }
    <section class="card" aria-labelledby="pending-areas-title">
      <h2 id="pending-areas-title">{{ t()('adminPendingAreas') }}</h2>
      <p>{{ t()('adminPendingAreasIntro') }}</p>
      <ul class="pending">
        @for (area of pendingAreas; track area.fragment) {
          <li>
            <a routerLink="/administration" [fragment]="area.fragment">{{
              t()(area.label)
            }}</a>
            <span>{{ area.requirement }}</span>
          </li>
        }
      </ul>
    </section>
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
      .tiles {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
        gap: var(--space-4);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .tiles > li {
        display: grid;
        align-content: start;
        gap: var(--space-2);
        min-inline-size: 0;
        border: var(--border-width) solid var(--edge);
        border-radius: var(--radius);
        padding: var(--space-4);
        overflow-wrap: anywhere;
      }
      .tiles :is(h3, p, dl) {
        margin: 0;
      }
      .note {
        color: var(--muted);
      }
      .pending {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding-inline-start: var(--space-4);
      }
      .pending span {
        margin-inline-start: var(--space-2);
        color: var(--muted);
      }
    `,
  ],
})
export class AdministrationOverview {
  readonly health = inject(ApplicationHealth);
  private readonly api = inject(ArticleApi);
  private readonly runtime = inject(RuntimeObservation);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly readinessLabels = READINESS_LABELS;
  readonly pendingAreas = PENDING_AREAS;
  readonly current = computed(() => {
    const state = this.health.state();
    return state.kind === 'observed' ? state.report : null;
  });
  readonly observed = computed(() => {
    const state = this.health.state();
    return 'report' in state
      ? observedTime(
          this.preferences.locale(),
          state.report.observed_at_unix_ms,
        )
      : null;
  });
  readonly notice = computed(() => {
    const kind = this.health.state().kind;
    return kind === 'observed' || kind === 'restricted'
      ? ''
      : this.t()(this.health.label());
  });
  readonly tiles = computed<readonly Tile[]>(() => [
    this.checksTile(),
    this.runtimeTile(),
    this.messagingTile(),
    {
      id: 'logs',
      title: 'adminLogs',
      status: this.api.canReadLogs() ? 'adminAvailable' : 'logsRestricted',
      tone: 'neutral',
      counts: [],
      link: { fragment: 'logs', label: 'adminOpenLogs' },
    },
    this.modelsTile(),
  ]);

  count(value: number) {
    return formatCount(this.preferences.locale(), value);
  }
  serviceName(service: string) {
    const label = checkLabel(service);
    return label ? this.t()(label) : service;
  }
  readinessTone(readiness: Readiness): Tone {
    return readiness === 'ready'
      ? 'success'
      : readiness === 'unready'
        ? 'warning'
        : 'error';
  }

  private checksTile(): Tile {
    const state = this.health.state();
    const checks =
      state.kind === 'observed' ? state.report.application_checks : [];
    const tone: Tone =
      state.kind === 'observed'
        ? checks.length && checks.every((check) => check.readiness === 'ready')
          ? 'success'
          : 'warning'
        : state.kind === 'stale'
          ? 'warning'
          : state.kind === 'denied' || state.kind === 'unavailable'
            ? 'error'
            : 'neutral';
    return {
      id: 'checks',
      title: 'adminChecks',
      status: this.health.label(),
      tone,
      counts: checks.length
        ? (Object.keys(READINESS_LABELS) as Readiness[]).map((readiness) => ({
            label: READINESS_LABELS[readiness],
            value: checks.filter((check) => check.readiness === readiness)
              .length,
          }))
        : [],
      link: null,
    };
  }

  private runtimeTile(): Tile {
    const report = this.runtime.report();
    const rows = report?.state === 'fresh' ? [...report.rows.values()] : [];
    const states: Message[] = [
      'runtimeRunning',
      'runtimeExited',
      'runtimeAbsent',
    ];
    const tone: Tone = !report
      ? 'neutral'
      : report.state === 'fresh'
        ? rows.every((row) => row === 'runtimeRunning')
          ? 'success'
          : 'warning'
        : report.state === 'stale'
          ? 'warning'
          : report.state === 'unknown'
            ? 'neutral'
            : 'error';
    return {
      id: 'runtime',
      title: 'adminRuntime',
      status: this.runtime.notice(),
      tone,
      counts: rows.length
        ? states.map((state) => ({
            label: state,
            value: rows.filter((row) => row === state).length,
          }))
        : [],
      link: { fragment: 'services', label: 'adminOpenServices' },
    };
  }

  private messagingTile(): Tile {
    const report = this.current();
    const heartbeat = report
      ? heartbeatStatus(report.article_relay_heartbeat?.state ?? 'unavailable')
      : null;
    return {
      id: 'messaging',
      title: 'relayHeartbeat',
      status: heartbeat?.label ?? this.health.label(),
      tone: heartbeat?.tone ?? 'neutral',
      counts: [],
      link: { fragment: 'messaging', label: 'adminOpenMessaging' },
    };
  }

  private modelsTile(): Tile {
    const manage =
      this.api.signedIn() &&
      (this.api.grant()?.permissions.includes(workspaceModelsGrant) ?? false);
    return {
      id: 'models',
      title: 'adminModels',
      status: manage
        ? 'adminModelsManaged'
        : this.health.allowed()
          ? 'adminModelsStatusOnly'
          : 'adminAccessRequired',
      tone: 'neutral',
      counts: [],
      link: { fragment: 'models', label: 'adminOpenModels' },
    };
  }
}
