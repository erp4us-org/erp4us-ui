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
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { LucideFileText, LucideRotateCw } from '@lucide/angular';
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
import { TableScroll } from './table-scroll';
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
}

// Rows come from the owner's service catalog; without it, from the services
// application health reports. The UI never keeps its own list of services.
export function serviceViews(
  catalog: { state: Signal<Observation<ServiceRow[]>> },
  health: ApplicationHealth,
  runtime: RuntimeObservation,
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
  if ((state.kind === 'observed' || state.kind === 'stale') && state.value) {
    return {
      source: 'catalog',
      rows: state.value.map((service) => ({
        id: service.id,
        name: service.displayName,
        version: service.version,
        health:
          state.kind === 'stale'
            ? { label: 'svcStale', tone: 'neutral' }
            : READINESS[service.readiness],
        attention: service.readiness !== 'ready',
        runtime: runtimeOf(service.id),
        logs: logsOf(service.id),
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
        version: null,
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
      };
    }),
  };
}

@Component({
  selector: 'erp-admin-services',
  imports: [
    FilterBar,
    Feedback,
    ListPanel,
    RuntimeV2Panel,
    LucideFileText,
    LucideRotateCw,
    ReactiveFormsModule,
    RouterLink,
    StatusLabel,
    TableScroll,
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
      td.unknown {
        color: var(--muted);
      }
      .workspace-table td {
        white-space: nowrap;
      }
      td.numeric,
      th.numeric {
        text-align: end;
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
        <button
          type="button"
          [attr.aria-label]="t()('svcRefresh')"
          [title]="t()('svcRefresh')"
          (click)="refresh()"
        >
          <svg lucideRotateCw aria-hidden="true"></svg>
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
        (cleared)="clear()"
        (removed)="remove($event)"
      />
      @if (notice(); as message) {
        <erp-feedback [message]="t()(message)" />
      }
      @if (rows().length) {
        <erp-table-scroll labelledBy="admin-services-title">
          <table class="workspace-table">
            <thead>
              <tr>
                <th scope="col">{{ t()('svcName') }}</th>
                <th scope="col">{{ t()('svcVersion') }}</th>
                <th scope="col">{{ t()('svcUpdate') }}</th>
                <th scope="col">{{ t()('svcHealth') }}</th>
                <th scope="col">{{ t()('svcRuntime') }}</th>
                <th scope="col" class="numeric">{{ t()('svcCpu') }}</th>
                <th scope="col" class="numeric">{{ t()('svcMemory') }}</th>
                <th scope="col" class="numeric">{{ t()('svcUptime') }}</th>
                <th scope="col" class="numeric">{{ t()('svcRestarts') }}</th>
                <th scope="col">
                  <span class="sr-only">{{ t()('svcActions') }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <th scope="row">
                    <a [routerLink]="[servicesRoute, row.id]">{{ row.name }}</a>
                  </th>
                  <td [class.unknown]="!row.version">
                    @if (row.version; as version) {
                      <span class="version">{{ version }}</span>
                    } @else {
                      {{ t()('svcUnknown') }}
                    }
                  </td>
                  <td class="unknown">{{ t()('svcNotReported') }}</td>
                  <td>
                    <erp-status-label [tone]="row.health.tone">{{
                      t()(row.health.label)
                    }}</erp-status-label>
                  </td>
                  <td>{{ t()(row.runtime) }}</td>
                  @for (metric of metrics; track metric) {
                    <td class="numeric unknown">
                      <span aria-hidden="true">—</span
                      ><span class="sr-only">{{ t()('svcNotReported') }}</span>
                    </td>
                  }
                  <td>
                    <div class="row-actions">
                      <a [routerLink]="[servicesRoute, row.id]">{{
                        t()('svcDetails')
                      }}</a>
                      @if (row.logs; as source) {
                        <button
                          type="button"
                          class="tertiary"
                          (click)="viewLogs.emit(source)"
                        >
                          <svg lucideFileText aria-hidden="true"></svg
                          >{{ t()('svcLogs') }}
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </erp-table-scroll>
        @if (source() === 'catalog') {
          <p class="observed">{{ t()('svcMetricsPending') }}</p>
        }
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
  protected readonly metrics = ['cpu', 'memory', 'uptime', 'restarts'];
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
      this.api.canReadLogs(),
      this.t(),
    ),
  );
  protected readonly source = computed(() => this.all().source);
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
        // No owner reports update candidates yet, so none match.
        updates !== 'available',
    );
  });
  protected readonly notice = computed<Message | null>(() => {
    const state = this.catalog.state();
    if (this.all().rows.length && !this.rows().length)
      return this.applied().updates === 'available'
        ? 'svcNoUpdateData'
        : 'svcNoMatch';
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

@Component({
  imports: [Feedback, LucideFileText, PageHeading, RouterLink, StatusLabel],
  providers: [RuntimeObservation],
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
      .sections {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
        gap: var(--content-gap);
      }
      .card {
        display: grid;
        align-content: start;
        gap: var(--space-3);
      }
      .card h2 {
        margin: 0;
        font-size: 1.05rem;
      }
      .muted {
        color: var(--muted);
      }
      code {
        font-family: var(--font-mono);
        font-size: 0.85rem;
      }
    `,
  ],
  template: `
    <erp-page-heading [title]="service()?.name ?? id()" [crumbs]="crumbs">
      @if (service()?.logs; as source) {
        <a class="button" [routerLink]="adminRoute" fragment="logs">
          <svg lucideFileText aria-hidden="true"></svg>{{ t()('svcLogs') }}
        </a>
      }
    </erp-page-heading>
    @if (notice(); as message) {
      <erp-feedback [message]="t()(message)" />
    }
    <div class="sections">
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
          <dd>{{ t()(service()?.runtime ?? 'svcNotObserved') }}</dd>
          <dt>{{ t()('svcObservation') }}</dt>
          <dd class="muted">{{ observed() }}</dd>
        </dl>
      </section>
      <section class="card" aria-labelledby="svc-resources">
        <h2 id="svc-resources">{{ t()('svcResources') }}</h2>
        <dl class="entity-details">
          <dt>{{ t()('svcCpu') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
          <dt>{{ t()('svcMemory') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
          <dt>{{ t()('svcUptime') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
          <dt>{{ t()('svcRestarts') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
        </dl>
        <p class="muted">{{ t()('svcResourcesPending') }}</p>
      </section>
      <section class="card" aria-labelledby="svc-version">
        <h2 id="svc-version">{{ t()('svcVersionBuild') }}</h2>
        <dl class="entity-details">
          <dt>{{ t()('svcVersion') }}</dt>
          <dd [class.muted]="!service()?.version">
            @if (service()?.version; as version) {
              <code>{{ version }}</code>
            } @else {
              {{ t()('svcUnknown') }}
            }
          </dd>
          <dt>{{ t()('svcImage') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
          <dt>{{ t()('svcCommit') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
        </dl>
        <details>
          <summary>{{ t()('svcTechnical') }}</summary>
          <dl class="entity-details">
            <dt>{{ t()('svcId') }}</dt>
            <dd>
              <code>{{ id() }}</code>
            </dd>
          </dl>
        </details>
      </section>
      <section class="card" aria-labelledby="svc-sdk">
        <h2 id="svc-sdk">{{ t()('svcSdk') }}</h2>
        <p class="muted">{{ t()('svcSdkPending') }}</p>
      </section>
      <section class="card" aria-labelledby="svc-interfaces">
        <h2 id="svc-interfaces">{{ t()('svcInterfaces') }}</h2>
        <dl class="entity-details">
          <dt>REST</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
          <dt>NATS</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
        </dl>
      </section>
      <section class="card" aria-labelledby="svc-diagnostics">
        <h2 id="svc-diagnostics">{{ t()('svcDiagnostics') }}</h2>
        @if (service()?.logs) {
          <p>{{ t()('svcLogsAvailable') }}</p>
          <a [routerLink]="adminRoute" fragment="logs">{{ t()('svcLogs') }}</a>
        } @else {
          <p class="muted">{{ t()('svcLogsNone') }}</p>
        }
      </section>
      <section class="card" aria-labelledby="svc-lifecycle">
        <h2 id="svc-lifecycle">{{ t()('svcLifecycle') }}</h2>
        <dl class="entity-details">
          <dt>{{ t()('svcUpdate') }}</dt>
          <dd class="muted">{{ t()('svcNotReported') }}</dd>
          <dt>{{ t()('svcRestart') }}</dt>
          <dd class="muted">
            {{
              t()(api.hasRestartGrant() ? 'svcNotOffered' : 'svcNotPermitted')
            }}
          </dd>
        </dl>
      </section>
    </div>
  `,
})
export class AdminServiceDetail {
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  protected readonly api = inject(ArticleApi);
  private readonly health = inject(ApplicationHealth);
  private readonly runtime = inject(RuntimeObservation);
  protected readonly adminRoute = '/administration';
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
    { label: 'adminServices', route: '/administration', fragment: 'services' },
  ];
  private readonly views = computed(() =>
    serviceViews(
      this.catalog,
      this.health,
      this.runtime,
      this.api.canReadLogs(),
      this.t(),
    ),
  );
  protected readonly service = computed(() =>
    this.views().rows.find((row) => row.id === this.id()),
  );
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
}
