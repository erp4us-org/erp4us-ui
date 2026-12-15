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
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RuntimeObservation } from './runtime-diagnostics';
import { TableScroll } from './table-scroll';
import { Feedback, StatusLabel } from './ui';
import { ServiceReleases } from './service-releases-api';
import { systemRoute } from './administration-routes';

type Tone = 'neutral' | 'success' | 'warning' | 'error';
interface Tile {
  readonly id: string;
  readonly title: Message;
  readonly status: Message;
  readonly tone: Tone;
  readonly counts: readonly { label: Message; value: number }[];
  readonly link: { fragment: string; label: Message } | null;
}

@Component({
  selector: 'erp-administration-overview',
  imports: [RouterLink, StatusLabel],
  template: `
    <section class="card" aria-labelledby="system-state-title">
      <h2 id="system-state-title">{{ t()('adminSystemState') }}</h2>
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
              <a [routerLink]="systemRoute" [fragment]="link.fragment">{{
                t()(link.label)
              }}</a>
            }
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
    `,
  ],
})
export class AdministrationOverview {
  readonly health = inject(ApplicationHealth);
  private readonly runtime = inject(RuntimeObservation);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly systemRoute = systemRoute;
  private readonly releases = inject(ServiceReleases);
  readonly tiles = computed<readonly Tile[]>(() => [
    // Only what this account may see; no tile only says access is missing.
    ...(this.health.allowed() ? [this.checksTile()] : []),
    ...(this.releases.allowed() ? [this.updatesTile()] : []),
    ...(this.runtime.allowed() ? [this.runtimeTile()] : []),
    ...(this.health.allowed() ? [this.messagingTile()] : []),
  ]);

  count(value: number) {
    return formatCount(this.preferences.locale(), value);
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
    const state = this.health.state();
    const report = state.kind === 'observed' ? state.report : null;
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

  private updatesTile(): Tile {
    const state = this.releases.state();
    const rows = state.kind === 'observed' ? [...state.services.values()] : [];
    const open = rows.filter((row) => row.updateAvailable).length;
    return {
      id: 'updates',
      title: 'adminUpdatesSummary',
      status:
        state.kind === 'observed'
          ? open
            ? 'adminUpdatesSome'
            : 'adminUpdatesNone'
          : state.kind === 'host_unavailable'
            ? 'adminUpdatesAgent'
            : state.kind === 'loading'
              ? 'busy'
              : 'svcReleasesUnavailable',
      tone:
        state.kind === 'observed'
          ? open
            ? 'warning'
            : 'success'
          : state.kind === 'host_unavailable'
            ? 'warning'
            : 'neutral',
      counts: open ? [{ label: 'svcUpdateAvailable', value: open }] : [],
      link: { fragment: 'services', label: 'adminOpenServices' },
    };
  }
}

/** Readiness of each application check, for Diagnostics. */
@Component({
  selector: 'erp-application-checks',
  imports: [Feedback, StatusLabel, TableScroll],
  template: `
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
  `,
  styles: [ADMINISTRATION_DETAILS_STYLE],
})
export class ApplicationChecks {
  readonly health = inject(ApplicationHealth);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly readinessLabels = READINESS_LABELS;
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
}
