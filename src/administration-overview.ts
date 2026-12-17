import { Component, computed, inject } from '@angular/core';
import { HlmCard } from '@spartan-ng/helm/card';
import {
  observedTime,
  ADMINISTRATION_DETAILS_STYLE,
} from './administration-format';
import {
  ApplicationHealth,
  checkLabel,
  READINESS_LABELS,
  type Readiness,
} from './application-health';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RecordList, RecordCell } from './record-list';
import { Feedback, StatusLabel } from './ui';
import { pendingUpdates, ServiceReleases } from './service-releases-api';
import { Metric } from './metric';

type Tone = 'neutral' | 'success' | 'warning' | 'error';
interface Tile {
  readonly id: string;
  readonly title: Message;
  readonly status: Message;
  /** Fills `{release}` in the status. */
  readonly release?: string;
  readonly tone: Tone;
  readonly counts: readonly { label: Message; value: number; tone: Tone }[];
  readonly total?: number;
}

@Component({
  selector: 'erp-administration-overview',
  imports: [HlmCard, Metric, StatusLabel],
  template: `
    @if (tiles().length) {
      <section aria-labelledby="system-state-title">
        <h2 class="sr-only" id="system-state-title">
          {{ t()('adminSystemState') }}
        </h2>
        <ul class="tiles">
          @for (tile of tiles(); track tile.id) {
            <li
              hlmCard
              class="border px-4 ring-0"
              [class.checks]="tile.id === 'checks'"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3>{{ t()(tile.title) }}</h3>
                @if (tile.tone === 'neutral') {
                  <p class="note">{{ status(tile) }}</p>
                } @else {
                  <p>
                    <erp-status-label [tone]="tile.tone">{{
                      status(tile)
                    }}</erp-status-label>
                  </p>
                }
              </div>
              @if (tile.counts.length) {
                <div class="metrics">
                  @for (item of tile.counts; track item.label) {
                    <erp-metric
                      [label]="t()(item.label)"
                      [value]="item.value"
                      [total]="tile.total"
                      [tone]="item.tone"
                    />
                  }
                </div>
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host:empty {
        display: none;
      }
      .tiles {
        display: flex;
        flex-wrap: wrap;
        gap: var(--content-gap);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .tiles > li {
        flex: 1 1 19rem;
        display: grid;
        align-content: start;
        gap: var(--space-3);
        min-inline-size: 0;
        overflow-wrap: anywhere;
      }
      .tiles > li.checks {
        flex: 2 1 29rem;
      }
      .metrics {
        display: grid;
        grid-auto-columns: minmax(0, 1fr);
        grid-auto-flow: column;
        align-items: end;
        gap: var(--space-3);
        padding-block-start: var(--space-3);
        border-block-start: 1px solid var(--edge);
      }
      .tiles :is(h3, p) {
        margin: 0;
      }
      h3 {
        font-size: 1rem;
        font-weight: 600;
      }
      .note {
        color: var(--muted);
      }
    `,
  ],
})
export class AdministrationOverview {
  readonly health = inject(ApplicationHealth);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  private readonly releases = inject(ServiceReleases);
  readonly tiles = computed<readonly Tile[]>(() => [
    // Only what this account may see; no tile only says access is missing.
    // Containers and messaging live under Technical details below.
    ...(this.health.allowed() ? [this.checksTile()] : []),
    ...(this.releases.allowed() ? [this.updatesTile()] : []),
  ]);

  status(tile: Tile) {
    return this.t()(tile.status).replace('{release}', tile.release ?? '');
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
            tone:
              readiness === 'ready'
                ? 'success'
                : readiness === 'unready'
                  ? 'error'
                  : 'warning',
          }))
        : [],
      total: checks.length,
    };
  }

  private updatesTile(): Tile {
    const state = this.releases.state();
    const pending = pendingUpdates(state);
    const open = pending?.services ?? 0;
    const newer = pending?.release ?? null;
    return {
      id: 'updates',
      title: 'adminUpdatesSummary',
      ...(newer ? { release: newer } : {}),
      status:
        state.kind === 'observed'
          ? newer
            ? 'adminUpdatesRelease'
            : open
              ? 'adminUpdatesSome'
              : 'adminUpdatesNone'
          : state.kind === 'host_unavailable'
            ? 'adminUpdatesAgent'
            : state.kind === 'loading'
              ? 'busy'
              : 'svcReleasesUnavailable',
      tone:
        state.kind === 'observed'
          ? newer || open
            ? 'warning'
            : 'success'
          : state.kind === 'host_unavailable'
            ? 'warning'
            : 'neutral',
      counts: pending
        ? [{ label: 'adminServicesWithUpdates', value: open, tone: 'warning' }]
        : [],
      total: state.kind === 'observed' ? state.services.size : undefined,
    };
  }
}

/** Readiness of each application check, for Diagnostics. */
@Component({
  selector: 'erp-application-checks',
  imports: [Feedback, StatusLabel, RecordList, RecordCell],
  template: `
    @if (health.allowed()) {
      <section class="card" aria-labelledby="application-health">
        <h2 id="application-health" tabindex="-1">
          {{ t()('applicationHealth') }}
        </h2>
        <erp-feedback [message]="notice()" />
        @if (observed(); as time) {
          <p>
            {{ t()('healthObservedAt') }}:
            <time [attr.datetime]="time.iso">{{ time.label }}</time>
          </p>
        }
        @if (current(); as latest) {
          <erp-record-list
            key="service"
            listId="admin.health"
            [caption]="t()('applicationHealth')"
            [hideCaption]="true"
            [rows]="latest.application_checks"
          >
            <ng-template
              [erpCellOf]="latest.application_checks"
              [sortValue]="(row) => serviceName(row.service)"
              erpCell="healthService"
              [label]="t()('healthService')"
              let-row
              let-i="index"
            >
              <span [id]="'probe-' + i" tabindex="-1">{{
                serviceName(row.service)
              }}</span>
            </ng-template>
            <ng-template
              [erpCellOf]="latest.application_checks"
              [sortValue]="(row) => t()(readinessLabels[row.readiness])"
              erpCell="healthReadiness"
              [label]="t()('healthReadiness')"
              let-row
            >
              <erp-status-label [tone]="readinessTone(row.readiness)">{{
                t()(readinessLabels[row.readiness])
              }}</erp-status-label>
            </ng-template>
          </erp-record-list>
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
