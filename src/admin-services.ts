import { ActionIcon } from './action-icon';
import { RuntimeV2Panel } from './runtime-v2';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  type Signal,
  type TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  LucideHeartPulse,
  LucideRefreshCw,
  LucideSearchCheck,
  LucideShieldCheck,
} from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { systemRoute } from './administration-routes';
import { RecordLayout } from './record-layout';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { formatInstant } from './values';
import {
  decodeServices,
  type Observation,
  platformObservation,
  type Readiness,
  type ServiceRow,
} from './admin-platform-api';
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
  type LogService,
  serviceLabel,
} from './diagnostics-preview-api';
import { FilterBar } from './filter-bar';
import type { Message } from './messages';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { RuntimeObservation } from './runtime-diagnostics';
import {
  type OperationOutcome,
  type ServiceOperation,
  type ServicePreview,
  type ServiceRelease,
  ServiceReleases,
  type HistoryOperation,
} from './service-releases-api';
import { RecordList, RecordCell } from './record-list';
import {
  type Crumb,
  Feedback,
  ListPanel,
  PageHeading,
  StatusLabel,
} from './ui';

export const adminServicesRoute = '/administration/services';
type Tone = 'neutral' | 'success' | 'warning' | 'error';

const READINESS: Record<Readiness, { label: Message; tone: Tone }> = {
  ready: { label: 'svcReady', tone: 'success' },
  unready: { label: 'svcUnready', tone: 'warning' },
  unavailable: { label: 'svcUnavailable', tone: 'error' },
  unknown: { label: 'svcUnknown', tone: 'neutral' },
};

export interface ServiceView {
  id: string;
  name: string;
  version: string | null;
  health: { label: Message; tone: Tone };
  attention: boolean;
  runtime: Message;
  logs: LogService | null;
  release: ServiceRelease | null;
}

export const OPERATIONS_GUIDE =
  'https://github.com/erp4us-org/erp4us-platform/blob/main/docs/operations.md';

/** The tag of an image reference, e.g. the backend commit. */
export function imageTag(reference: string): string {
  const name = reference.split('@')[0];
  const colon = name.lastIndexOf(':');
  return colon > name.lastIndexOf('/') ? name.slice(colon + 1) : name;
}

export function versionHint(
  row: ServiceView,
  t: (key: Message) => string,
): string {
  const release = row.release;
  if (!release) return '';
  return [
    `${t('svcAvailableVersion')}: ${release.available ? imageTag(release.available) : t('svcNone')}`,
    `${t('svcPreviousVersion')}: ${release.previous ? imageTag(release.previous) : t('svcNone')}`,
  ].join('\n');
}

// Rows come from the owner's service catalog; without it, from the services
// application health reports. The UI never keeps its own list of services.
export function serviceViews(
  catalog: { state: Signal<Observation<ServiceRow[]>> },
  health: ApplicationHealth,
  runtime: RuntimeObservation,
  releases: ServiceReleases,
  canReadLogs: boolean,
  t: (key: Message) => string,
): { source: 'catalog' | 'health' | 'none'; rows: ServiceView[] } {
  const state = catalog.state();
  const runtimeReport = runtime.report();
  const runtimeOf = (id: string): Message =>
    !runtime.allowed()
      ? 'svcNotPermitted'
      : runtimeReport?.state === 'fresh'
        ? (runtimeReport.rows.get(id) ?? 'svcNotObserved')
        : runtimeReport?.state === 'stale'
          ? 'svcStale'
          : runtimeReport?.state === 'denied'
            ? 'svcNotPermitted'
            : 'svcNotObserved';
  const logsOf = (id: string) => (canReadLogs && isLogService(id) ? id : null);
  const installed = (id: string) => {
    const release = releases.release(id);
    return release ? imageTag(release.installed) : null;
  };
  if ((state.kind === 'observed' || state.kind === 'stale') && state.value) {
    return {
      source: 'catalog',
      rows: state.value.map((service) => ({
        id: service.id,
        name: service.displayName,
        version: installed(service.id) ?? service.version,
        health:
          state.kind === 'stale'
            ? { label: 'svcStale', tone: 'neutral' }
            : READINESS[service.readiness],
        attention: service.readiness !== 'ready',
        runtime: runtimeOf(service.id),
        logs: logsOf(service.id),
        release: releases.release(service.id),
      })),
    };
  }
  const observed = health.state();
  if (observed.kind !== 'observed') return { source: 'none', rows: [] };
  return {
    source: 'health',
    rows: observed.report.application_checks.map((check) => {
      const label = checkLabel(check.service) ?? serviceLabel(check.service);
      return {
        id: check.service,
        name: label ? t(label) : check.service,
        version: installed(check.service),
        health: {
          label: READINESS_LABELS[check.readiness],
          tone:
            check.readiness === 'ready'
              ? 'success'
              : check.readiness === 'unready'
                ? 'warning'
                : 'error',
        },
        attention: check.readiness !== 'ready',
        runtime: runtimeOf(check.service),
        logs: logsOf(check.service),
        release: releases.release(check.service),
      };
    }),
  };
}

@Component({
  selector: 'erp-admin-services',
  imports: [
    ActionIcon,
    FilterBar,
    Feedback,
    ListPanel,
    RuntimeV2Panel,
    ReactiveFormsModule,
    RouterLink,
    StatusLabel,
    RecordList,
    RecordCell,
  ],
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      .observed {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
        color: var(--muted);
        font-size: 0.85rem;
      }
      .observed button {
        min-block-size: 0;
        padding: var(--space-1);
        border-color: transparent;
        background: transparent;
      }
      .unknown {
        color: var(--muted);
      }
      .row-actions {
        display: flex;
        gap: var(--space-2);
        white-space: nowrap;
      }
      .row-actions button {
        min-block-size: 0;
        padding: var(--space-1) var(--space-2);
      }
      .version {
        font-family: var(--font-mono);
        font-size: 0.85rem;
      }
    `,
  ],
  template: `
    <section
      erpListPanel
      headingId="admin-services-title"
      [title]="t()('adminServices')"
    >
      <div class="observed">
        <span role="status">{{ observedLabel() }}</span>
        <button type="button" class="tertiary" (click)="refresh()">
          <erp-action-icon action="retry" />
          {{ t()('svcRefresh') }}
        </button>
      </div>
      <ng-template #searchFilters>
        <div>
          <label for="svc-state">{{ t()('svcFilterState') }}</label>
          <select id="svc-state" [formControl]="stateFilter">
            <option value="">{{ t()('svcFilterAll') }}</option>
            <option value="attention">{{ t()('svcFilterAttention') }}</option>
            <option value="ready">{{ t()('svcReady') }}</option>
          </select>
        </div>
        <div>
          <label for="svc-updates">{{ t()('svcUpdate') }}</label>
          <select id="svc-updates" [formControl]="updateFilter">
            <option value="">{{ t()('svcFilterAll') }}</option>
            <option value="available">{{ t()('svcFilterUpdates') }}</option>
          </select>
        </div>
      </ng-template>
      <erp-filter-bar
        [chipsOnly]="true"
        [active]="chips()"
        [facets]="facets()"
        (chosen)="chooseFacet($event)"
        (cleared)="clear()"
        (removed)="remove($event)"
      />
      @if (notice(); as message) {
        <erp-feedback [message]="t()(message)" />
      }
      @if (hostAgentMissing()) {
        <p class="agent" role="status">
          {{ t()('svcHostAgent') }}
          <a [href]="operationsGuide" target="_blank" rel="noopener">{{
            t()('svcOperationsGuide')
          }}</a>
        </p>
      }
      @if (rows().length) {
        <erp-record-list
          listId="admin.services"
          [caption]="t()('adminServices')"
          [hideCaption]="true"
          [rows]="rows()"
          key="id"
        >
          <ng-template
            [erpCellOf]="rows()"
            [sortValue]="(row) => row.name"
            erpCell="svcName"
            [label]="t()('svcName')"
            let-row
            ><a [routerLink]="[servicesRoute, row.id]">{{
              row.name
            }}</a></ng-template
          >
          <ng-template
            [erpCellOf]="rows()"
            [sortValue]="(row) => row.version"
            erpCell="svcVersion"
            [label]="t()('svcVersion')"
            let-row
            ><span [class.unknown]="!row.version">
              @if (row.version; as version) {
                <span class="version" [title]="versionHint(row)">{{
                  version
                }}</span>
              } @else {
                {{ t()('svcUnknown') }}
              }
            </span></ng-template
          >
          <ng-template
            [erpCellOf]="rows()"
            [sortValue]="
              (row) => (row.release ? +row.release.updateAvailable : null)
            "
            erpCell="svcUpdate"
            [label]="t()('svcUpdate')"
            let-row
            ><span [class.unknown]="!row.release">
              @if (row.release; as release) {
                @if (release.updateAvailable) {
                  <erp-status-label tone="warning">{{
                    t()('svcUpdateAvailable')
                  }}</erp-status-label>
                } @else {
                  {{ t()('svcUpToDate') }}
                }
              } @else if (releasesObserved()) {
                {{ t()('svcWithInstallation') }}
              } @else {
                {{ t()('svcUnknown') }}
              }
            </span></ng-template
          >
          <ng-template
            [erpCellOf]="rows()"
            [sortValue]="(row) => t()(row.health.label)"
            erpCell="svcHealth"
            [label]="t()('svcHealth')"
            let-row
            ><erp-status-label [tone]="row.health.tone">{{
              t()(row.health.label)
            }}</erp-status-label></ng-template
          >
          <ng-template
            [erpCellOf]="rows()"
            [sortValue]="(row) => t()(row.runtime)"
            erpCell="svcRuntime"
            [label]="t()('svcRuntime')"
            let-row
            >{{ t()(row.runtime) }}</ng-template
          >
          <ng-template
            [erpCellOf]="rows()"
            erpCell="svcActions"
            [label]="t()('svcActions')"
            let-row
            hiddenLabel
            ><div class="row-actions">
              <a [routerLink]="[servicesRoute, row.id]">{{
                t()('svcDetails')
              }}</a>
              @if (row.logs; as source) {
                <button
                  type="button"
                  class="tertiary"
                  (click)="viewLogs.emit(source)"
                >
                  <erp-action-icon action="history" />
                  {{ t()('svcLogs') }}
                </button>
              }
            </div></ng-template
          >
        </erp-record-list>
      }
    </section>
    <erp-runtime-v2 />
  `,
})
export class AdminServices {
  readonly active = input(true);
  readonly viewLogs = output<LogService>();
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  private readonly api = inject(ArticleApi);
  private readonly health = inject(ApplicationHealth);
  private readonly runtime = inject(RuntimeObservation);
  protected readonly servicesRoute = adminServicesRoute;
  private readonly releases = inject(ServiceReleases);
  protected readonly operationsGuide = OPERATIONS_GUIDE;
  protected readonly hostAgentMissing = computed(
    () => this.releases.state().kind === 'host_unavailable',
  );
  protected readonly releasesObserved = computed(
    () => this.releases.state().kind === 'observed',
  );
  protected versionHint(row: ServiceView) {
    return versionHint(row, this.t());
  }
  private readonly catalog = platformObservation(
    '/v1/admin/services',
    'platform.services.read',
    decodeServices,
    this.active,
  );
  private readonly query = signal('');
  protected readonly stateFilter = new FormControl<'' | 'attention' | 'ready'>(
    '',
    { nonNullable: true },
  );
  protected readonly updateFilter = new FormControl<'' | 'available'>('', {
    nonNullable: true,
  });
  private readonly applied = signal<{
    state: '' | 'attention' | 'ready';
    updates: '' | 'available';
  }>({ state: '', updates: '' });
  private readonly all = computed(() =>
    serviceViews(
      this.catalog,
      this.health,
      this.runtime,
      this.releases,
      this.api.canReadLogs(),
      this.t(),
    ),
  );
  protected readonly source = computed(() => this.all().source);
  protected readonly facets = computed(() => {
    const t = this.t();
    const rows = this.all().rows;
    return [
      {
        key: 'state',
        label: t('svcFilterState'),
        options: [
          { value: 'attention', label: t('svcFilterAttention') },
          { value: 'ready', label: t('svcReady') },
        ],
      },
      ...(rows.some((row) => row.release?.updateAvailable)
        ? [
            {
              key: 'updates',
              label: t('svcUpdate'),
              options: [{ value: 'available', label: t('svcFilterUpdates') }],
            },
          ]
        : []),
    ];
  });
  protected chooseFacet({ key, value }: { key: string; value: string }) {
    if (key === 'state' && (value === 'attention' || value === 'ready')) {
      this.stateFilter.setValue(value);
      this.applied.update((current) => ({ ...current, state: value }));
    } else if (key === 'updates' && value === 'available') {
      this.updateFilter.setValue(value);
      this.applied.update((current) => ({ ...current, updates: value }));
    }
  }
  protected readonly rows = computed(() => {
    const query = this.query().toLocaleLowerCase();
    const { state, updates } = this.applied();
    return this.all().rows.filter(
      (row) =>
        (!query ||
          row.name.toLocaleLowerCase().includes(query) ||
          row.id.includes(query)) &&
        (state !== 'attention' || row.attention) &&
        (state !== 'ready' || !row.attention) &&
        (updates !== 'available' || !!row.release?.updateAvailable),
    );
  });
  protected readonly notice = computed<Message | null>(() => {
    const state = this.catalog.state();
    if (this.all().rows.length && !this.rows().length) return 'svcNoMatch';
    if (state.kind === 'loading') return 'busy';
    if (this.source() === 'health')
      return state.kind === 'denied' || state.kind === 'restricted'
        ? 'svcCatalogNotPermitted'
        : 'svcCatalogUnavailable';
    if (this.source() === 'none')
      return state.kind === 'denied' || state.kind === 'restricted'
        ? 'svcCatalogNotPermitted'
        : 'svcCatalogUnavailable';
    return null;
  });
  protected readonly observedLabel = computed(() => {
    const state = this.catalog.state();
    if (state.kind === 'observed' || state.kind === 'stale') {
      const time = observedTime(this.locale(), state.observedAt).label;
      return `${this.t()(state.kind === 'stale' ? 'svcStaleSince' : 'svcObservedAt')} ${time}`;
    }
    return this.t()('svcAutoRefresh');
  });
  protected readonly chips = computed(() => {
    const t = this.t();
    const { state, updates } = this.applied();
    return [
      ...(this.query() ? [{ key: 'q', label: `“${this.query()}”` }] : []),
      ...(state
        ? [
            {
              key: 'state',
              label: `${t('svcFilterState')}: ${t(state === 'ready' ? 'svcReady' : 'svcFilterAttention')}`,
            },
          ]
        : []),
      ...(updates ? [{ key: 'updates', label: t('svcFilterUpdates') }] : []),
    ];
  });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  private readonly pageSearchContext: PageSearchContext = {
    label: 'adminServices',
    placeholder: 'searchPlaceholderServices',
    url: 'shared',
    query: this.query,
    filters: this.searchFilters,
    search: (text) => {
      this.query.set(text.slice(0, 80));
      this.applied.set({
        state: this.stateFilter.value,
        updates: this.updateFilter.value,
      });
    },
    clear: () => this.clear(),
  };

  constructor() {
    const pageSearch = inject(PageSearch);
    effect(() => {
      if (this.active()) pageSearch.claim(this.pageSearchContext);
      else pageSearch.release(this.pageSearchContext);
    });
    inject(DestroyRef).onDestroy(() =>
      pageSearch.release(this.pageSearchContext),
    );
  }

  protected refresh() {
    this.catalog.refresh();
  }

  protected clear() {
    this.query.set('');
    this.stateFilter.reset();
    this.updateFilter.reset();
    this.applied.set({ state: '', updates: '' });
  }

  protected remove(key: string) {
    if (key === 'q') this.query.set('');
    if (key === 'state') {
      this.stateFilter.reset();
      this.applied.update((value) => ({ ...value, state: '' }));
    }
    if (key === 'updates') {
      this.updateFilter.reset();
      this.applied.update((value) => ({ ...value, updates: '' }));
    }
  }
}

type Step = 'check' | 'confirm' | 'update' | 'healthy';
type Flow =
  | { step: 'check'; outcome: OperationOutcome | null }
  | { step: 'previewing'; operation: ServiceOperation }
  | { step: 'confirm'; preview: ServicePreview; operation: ServiceOperation }
  | { step: 'update'; operation: ServiceOperation }
  | { step: 'healthy'; outcome: OperationOutcome };

const OUTCOMES: Record<OperationOutcome, Message> = {
  updated: 'svcOutcomeUpdated',
  restarted: 'svcOutcomeRestarted',
  rolled_back: 'svcOutcomeRolledBack',
  recovery_required: 'svcOutcomeRecovery',
  host_unavailable: 'svcHostAgent',
  state_changed: 'svcOutcomeStateChanged',
  preview_gone: 'svcOutcomePreviewGone',
  no_change: 'svcOutcomeNoChange',
  insufficient_space: 'relOutcomeSpace',
  denied: 'svcOutcomeDenied',
  failed: 'svcOutcomeFailed',
};
const OPERATION_LABELS: Record<HistoryOperation, Message> = {
  update: 'svcOpUpdate',
  rollback: 'svcOpRollback',
  restart: 'svcOpRestart',
  release_update: 'relOpUpdate',
};

@Component({
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    PageHeading,
    RecordLayout,
    RouterLink,
    StatusLabel,
    RecordList,
    RecordCell,
    TaskNavigator,
  ],
  providers: [RuntimeObservation],
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      .card {
        display: grid;
        align-content: start;
        gap: var(--space-3);
      }
      .card h2 {
        margin: 0;
        font-size: 1.05rem;
      }
      .card p {
        margin: 0;
      }
      .muted {
        color: var(--muted);
      }
      .version {
        font-family: var(--font-mono);
        font-size: 0.85rem;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
      }
    `,
  ],
  template: `
    <erp-page-heading [title]="service()?.name ?? id()" [crumbs]="crumbs">
      @if (service()?.logs) {
        <a class="button" [routerLink]="systemRoute" fragment="logs"
          ><erp-action-icon action="history" />{{ t()('svcLogs') }}</a
        >
      }
    </erp-page-heading>
    @if (notice(); as message) {
      <erp-feedback [message]="t()(message)" />
    }
    <erp-record-layout>
      @if (canOperate()) {
        <erp-task-navigator
          aside
          id="service-steps"
          [label]="t()('svcSteps')"
          [tasks]="tasks()"
          [current]="step()"
          [expanded]="wide"
        />
      }
      <section class="card" aria-labelledby="svc-overview">
        <h2 id="svc-overview">{{ t()('svcOverview') }}</h2>
        <dl class="entity-details">
          <dt>{{ t()('svcHealth') }}</dt>
          <dd>
            @if (service(); as row) {
              <erp-status-label [tone]="row.health.tone">{{
                t()(row.health.label)
              }}</erp-status-label>
            } @else {
              <span class="muted">{{ t()('svcUnknown') }}</span>
            }
          </dd>
          <dt>{{ t()('svcRuntime') }}</dt>
          <dd>{{ service() ? t()(service()!.runtime) : '—' }}</dd>
          <dt>{{ t()('svcVersion') }}</dt>
          <dd>
            @if (service()?.version; as version) {
              <span class="version">{{ version }}</span>
            } @else {
              <span class="muted">{{ t()('svcUnknown') }}</span>
            }
          </dd>
          @if (release(); as release) {
            <dt>{{ t()('svcAvailableVersion') }}</dt>
            <dd class="version">
              {{ release.available ? tag(release.available) : t()('svcNone') }}
            </dd>
            <dt>{{ t()('svcPreviousVersion') }}</dt>
            <dd class="version">
              {{ release.previous ? tag(release.previous) : t()('svcNone') }}
            </dd>
          } @else if (releasesObserved()) {
            <dt>{{ t()('svcUpdate') }}</dt>
            <dd>{{ t()('svcWithInstallation') }}</dd>
          }
          <dt>{{ t()('svcObservation') }}</dt>
          <dd>{{ observed() }}</dd>
        </dl>
      </section>
      @if (canOperate()) {
        <section class="card" aria-labelledby="svc-lifecycle">
          <h2 id="svc-lifecycle">{{ t()('svcLifecycle') }}</h2>
          @if (hostAgentMissing()) {
            <p role="status">
              {{ t()('svcHostAgent') }}
              <a [href]="operationsGuide" target="_blank" rel="noopener">{{
                t()('svcOperationsGuide')
              }}</a>
            </p>
          } @else {
            @switch (flow().step) {
              @case ('confirm') {
                @if (confirming(); as current) {
                  <dl class="entity-details">
                    @if (current.preview.change; as change) {
                      <dt>{{ t()('svcFrom') }}</dt>
                      <dd class="version">{{ tag(change.from) }}</dd>
                      <dt>{{ t()('svcTo') }}</dt>
                      <dd class="version">{{ tag(change.to) }}</dd>
                    }
                    <dt>{{ t()('svcRuntime') }}</dt>
                    <dd>
                      {{
                        t()(
                          current.preview.running ? 'svcRunning' : 'svcStopped'
                        )
                      }}
                    </dd>
                  </dl>
                  <p>
                    {{
                      t()(
                        current.operation === 'restart'
                          ? 'svcConfirmRestart'
                          : 'svcConfirmUpdate'
                      )
                    }}
                    {{ t()('svcConfirmUntil') }}
                  </p>
                  <div class="actions">
                    <button hlmBtn type="button" (click)="confirm()">
                      <erp-action-icon action="confirm" />
                      {{ t()('svcConfirm') }}
                    </button>
                    <button
                      hlmBtn
                      variant="outline"
                      type="button"
                      (click)="cancel()"
                    >
                      <erp-action-icon action="cancel" />
                      {{ t()('svcCancel') }}
                    </button>
                  </div>
                }
              }
              @case ('update') {
                <p role="status">{{ t()('svcWorking') }}</p>
              }
              @case ('previewing') {
                <p role="status">{{ t()('busy') }}</p>
              }
              @default {
                @if (outcome(); as result) {
                  <erp-feedback
                    [tone]="outcomeTone(result)"
                    [message]="t()(outcomeText[result])"
                  />
                }
                <div class="actions">
                  @if (canUpdate() && release()?.updateAvailable) {
                    <button hlmBtn type="button" (click)="check('update')">
                      <erp-action-icon action="upload" />
                      {{ t()('svcActionUpdate') }}
                    </button>
                  }
                  @if (canUpdate() && release()?.previous) {
                    <button
                      hlmBtn
                      variant="outline"
                      type="button"
                      (click)="check('rollback')"
                    >
                      <erp-action-icon action="undo" />
                      {{ t()('svcActionRollback') }}
                    </button>
                  }
                  @if (canRestart() && release()) {
                    <button
                      hlmBtn
                      variant="outline"
                      type="button"
                      (click)="check('restart')"
                    >
                      <erp-action-icon action="retry" />
                      {{ t()('svcActionRestart') }}
                    </button>
                  }
                </div>
              }
            }
          }
        </section>
      }
      @if (history(); as entries) {
        <section class="card" aria-labelledby="svc-history">
          <h2 id="svc-history">{{ t()('svcHistory') }}</h2>
          @if (entries.length) {
            <erp-record-list
              listId="admin.history"
              [caption]="t()('svcHistory')"
              [hideCaption]="true"
              [rows]="entries"
            >
              <ng-template
                [erpCellOf]="entries"
                [sortValue]="(entry) => entry.iso"
                erpCell="svcHistoryWhen"
                [label]="t()('svcHistoryWhen')"
                let-entry
                ><time [attr.datetime]="entry.iso">{{
                  entry.when
                }}</time></ng-template
              >
              <ng-template
                [erpCellOf]="entries"
                [sortValue]="(entry) => entry.what"
                erpCell="svcHistoryWhat"
                [label]="t()('svcHistoryWhat')"
                let-entry
                >{{ entry.what }}</ng-template
              >
              <ng-template
                [erpCellOf]="entries"
                [sortValue]="(entry) => entry.by"
                erpCell="svcHistoryBy"
                [label]="t()('svcHistoryBy')"
                let-entry
                >{{ entry.by }}</ng-template
              >
              <ng-template
                [erpCellOf]="entries"
                [sortValue]="(entry) => entry.result"
                erpCell="svcHistoryResult"
                [label]="t()('svcHistoryResult')"
                let-entry
                >{{ entry.result }}</ng-template
              >
            </erp-record-list>
          } @else {
            <p class="muted">{{ t()('svcHistoryEmpty') }}</p>
          }
        </section>
      }
    </erp-record-layout>
  `,
})
export class AdminServiceDetail {
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  protected readonly api = inject(ArticleApi);
  private readonly health = inject(ApplicationHealth);
  private readonly runtime = inject(RuntimeObservation);
  private readonly releases = inject(ServiceReleases);
  protected readonly systemRoute = systemRoute;
  protected readonly operationsGuide = OPERATIONS_GUIDE;
  protected readonly outcomeText = OUTCOMES;
  protected readonly wide =
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true;
  protected readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => params.get('id') ?? ''),
    ),
    { requireSync: true },
  );
  private readonly catalog = platformObservation(
    '/v1/admin/services',
    'platform.services.read',
    decodeServices,
    signal(true),
  );
  protected readonly crumbs: Crumb[] = [
    { label: 'administration', route: '/administration' },
    { label: 'adminSystem', route: systemRoute },
  ];
  private readonly views = computed(() =>
    serviceViews(
      this.catalog,
      this.health,
      this.runtime,
      this.releases,
      this.api.canReadLogs(),
      this.t(),
    ),
  );
  protected readonly service = computed(() =>
    this.views().rows.find((row) => row.id === this.id()),
  );
  protected readonly release = computed(() => this.releases.release(this.id()));
  protected readonly releasesObserved = computed(
    () => this.releases.state().kind === 'observed',
  );
  protected readonly hostAgentMissing = computed(
    () => this.releases.state().kind === 'host_unavailable',
  );
  protected readonly canUpdate = this.releases.canUpdate;
  protected readonly canRestart = this.releases.canRestart;
  protected readonly canOperate = computed(
    () =>
      (this.canUpdate() || this.canRestart()) &&
      (this.hostAgentMissing() || !!this.release()),
  );
  protected readonly flow = signal<Flow>({ step: 'check', outcome: null });
  protected readonly confirming = computed(() => {
    const flow = this.flow();
    return flow.step === 'confirm' ? flow : null;
  });
  protected readonly outcome = computed(() => {
    const flow = this.flow();
    return flow.step === 'check' || flow.step === 'healthy'
      ? flow.outcome
      : null;
  });
  protected readonly step = computed((): Step => {
    const step = this.flow().step;
    return step === 'previewing' ? 'check' : step;
  });
  protected readonly tasks = computed((): WorkTask[] => {
    const t = this.t();
    const order: Step[] = ['check', 'confirm', 'update', 'healthy'];
    const at = order.indexOf(this.step());
    const outcome = this.outcome();
    const failed =
      outcome !== null && outcome !== 'updated' && outcome !== 'restarted';
    const state = (index: number) =>
      index < at ? 'done' : failed && index === at ? 'blocked' : 'open';
    const prepare = t('svcPhasePrepare');
    const update = t('svcPhaseUpdate');
    return [
      {
        id: 'check',
        phase: prepare,
        label: t('svcStepCheck'),
        icon: LucideSearchCheck,
      },
      {
        id: 'confirm',
        phase: prepare,
        label: t('svcStepConfirm'),
        icon: LucideShieldCheck,
      },
      {
        id: 'update',
        phase: update,
        label: t('svcStepUpdate'),
        icon: LucideRefreshCw,
      },
      {
        id: 'healthy',
        phase: update,
        label: t('svcStepHealthy'),
        icon: LucideHeartPulse,
      },
    ].map((task, index) => ({
      ...task,
      state:
        index === 3 && at === 3 && !failed ? ('done' as const) : state(index),
    }));
  });
  protected readonly history = computed(() => {
    const state = this.releases.state();
    if (state.kind !== 'observed') return null;
    const t = this.t();
    const actor = this.api.actorId();
    return state.history
      .filter((entry) => entry.serviceId === this.id())
      .map((entry) => {
        const iso = new Date(entry.at).toISOString();
        const change = entry.change
          ? ` · ${imageTag(entry.change.from)} → ${imageTag(entry.change.to)}`
          : '';
        const known = (
          ['updated', 'restarted', 'rolled_back', 'recovery_required'] as const
        ).find((outcome) => outcome === entry.outcome);
        return {
          iso,
          when: formatInstant(this.locale(), iso),
          what: `${t(OPERATION_LABELS[entry.operation])}${change}`,
          by: entry.actorId === actor ? t('svcByYou') : t('svcByOther'),
          result: known ? t(OUTCOMES[known]) : entry.outcome,
        };
      });
  });
  protected readonly notice = computed<Message | null>(() => {
    const views = this.views();
    const state = this.catalog.state();
    if (state.kind === 'loading') return 'busy';
    if (!this.service())
      return views.source === 'none' ? 'svcCatalogUnavailable' : 'svcNotFound';
    return views.source === 'health' ? 'svcCatalogUnavailable' : null;
  });
  protected readonly observed = computed(() => {
    const state = this.catalog.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? `${this.t()(state.kind === 'stale' ? 'svcStaleSince' : 'svcObservedAt')} ${observedTime(this.locale(), state.observedAt).label}`
      : this.t()('svcAutoRefresh');
  });

  constructor() {
    // Another service starts at its first step.
    effect(() => {
      this.id();
      untracked(() => this.flow.set({ step: 'check', outcome: null }));
    });
  }

  protected tag(reference: string) {
    return imageTag(reference);
  }

  protected outcomeTone(outcome: OperationOutcome) {
    return outcome === 'updated' || outcome === 'restarted'
      ? ('success' as const)
      : outcome === 'no_change'
        ? ('neutral' as const)
        : ('error' as const);
  }

  protected async check(operation: ServiceOperation) {
    this.flow.set({ step: 'previewing', operation });
    const preview = await this.releases.preview(this.id(), operation);
    if (typeof preview === 'string')
      this.flow.set({ step: 'check', outcome: preview });
    else this.flow.set({ step: 'confirm', preview, operation });
  }

  protected async confirm() {
    const current = this.confirming();
    if (!current) return;
    if (Date.now() > current.preview.expiresAt) {
      this.flow.set({ step: 'check', outcome: 'preview_gone' });
      return;
    }
    this.flow.set({ step: 'update', operation: current.operation });
    const outcome = await this.releases.execute(current.preview);
    this.flow.set(
      outcome === 'updated' || outcome === 'restarted'
        ? { step: 'healthy', outcome }
        : { step: 'check', outcome },
    );
  }

  protected cancel() {
    this.flow.set({ step: 'check', outcome: null });
  }
}
