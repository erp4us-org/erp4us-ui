import { identityDirectoryGrant } from './identity-directory-api';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  forwardRef,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideCpu } from '@lucide/angular';
import { version } from '../package.json';
import { AdminDatabases, AdminNats } from './admin-data';
import { AdminServices } from './admin-services';
import { ShownAdministrationArea } from './administration-directory';
import { ADMINISTRATION_DETAILS_STYLE } from './administration-format';
import { AdministrationGaps, OWNER_GAPS } from './administration-gaps';
import {
  AdministrationOrganizations,
  AdministrationUsers,
} from './administration-identity';
import { AdministrationMessaging } from './administration-messaging';
import { AdministrationOverview } from './administration-overview';
import { ApplicationHealth } from './application-health';
import { ArticleApi } from './article-api';
import { DiagnosticLogs } from './diagnostic-logs';
import { DiagnosticLogsV2 } from './diagnostic-logs-v2';
import type { LogService } from './diagnostics-preview-api';
import type { Message } from './messages';
import { ModelCapabilityStatus } from './model-capability-status';
import { PageTabs } from './page-tabs';
import { Preferences } from './preferences';
import { RuntimeObservation, ServiceLifecycle } from './runtime-diagnostics';
import { PageHeading, StatusLabel } from './ui';
import {
  workspaceModelsGrant,
  workspaceModelsRoute,
} from './workspace-models-api';

export const administrationRoute = '/administration';

const AREAS = [
  { fragment: 'overview', label: 'adminOverview' },
  { fragment: 'users', label: 'adminUsers' },
  { fragment: 'organizations', label: 'adminOrganizations' },
  { fragment: 'services', label: 'adminServices' },
  { fragment: 'models', label: 'adminModels' },
  { fragment: 'mongodb', label: 'adminMongo' },
  { fragment: 'messaging', label: 'adminMessaging' },
  { fragment: 'interfaces', label: 'adminInterfaces' },
  { fragment: 'logs', label: 'adminLogs' },
  { fragment: 'maintenance', label: 'adminMaintenance' },
] as const satisfies readonly { fragment: string; label: Message }[];
export type AdministrationArea = (typeof AREAS)[number]['fragment'];

// Evidence anchors inside an area keep working as direct links.
const ANCHORS: Readonly<Record<string, AdministrationArea>> = {
  'application-health': 'overview',
  'relay-heartbeat': 'messaging',
};

export function administrationArea(
  fragment: string | null,
): AdministrationArea {
  const area = AREAS.find((candidate) => candidate.fragment === fragment);
  if (area) return area.fragment;
  if (fragment?.startsWith('probe-')) return 'overview';
  return (fragment && ANCHORS[fragment]) || 'overview';
}

@Component({
  imports: [
    AdminDatabases,
    AdminNats,
    AdminServices,
    AdministrationGaps,
    AdministrationMessaging,
    AdministrationOrganizations,
    AdministrationOverview,
    AdministrationUsers,
    DiagnosticLogs,
    DiagnosticLogsV2,
    LucideCpu,
    ModelCapabilityStatus,
    PageHeading,
    PageTabs,
    RouterLink,
    ServiceLifecycle,
    StatusLabel,
  ],
  providers: [
    RuntimeObservation,
    {
      provide: ShownAdministrationArea,
      useExisting: forwardRef(() => Administration),
    },
  ],
  template: `
    <erp-page-heading
      [title]="t()('administration')"
      [description]="t()('adminIntro')"
    />
    @if (!hasAccess()) {
      <p>{{ t()('platformGrantRequired') }}</p>
    } @else {
      <erp-page-tabs
        [label]="t()('adminAreas')"
        [route]="route"
        [sections]="tabs()"
        [current]="area()"
      />
      @for (context of [api.diagnosticsContext()]; track context) {
        <section
          id="overview"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminOverview')"
          [hidden]="area() !== 'overview'"
        >
          <erp-administration-overview />
        </section>
        <section
          id="users"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminUsers')"
          [hidden]="area() !== 'users'"
        >
          <erp-administration-users />
        </section>
        <section
          id="organizations"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminOrganizations')"
          [hidden]="area() !== 'organizations'"
        >
          <erp-administration-organizations />
        </section>
        <section
          id="services"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminServices')"
          [hidden]="area() !== 'services'"
        >
          @if (api.diagnosticsPermissions().length) {
            <erp-admin-services
              [active]="area() === 'services'"
              (viewLogs)="openLogs($event)"
            />
          } @else {
            <p class="card">{{ t()('platformGrantRequired') }}</p>
          }
          <erp-administration-gaps
            headingId="services-gaps-title"
            [gaps]="gaps.services"
          />
        </section>
        <section
          id="models"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminModels')"
          [hidden]="area() !== 'models'"
        >
          <section class="card" aria-labelledby="model-administration-title">
            <h2 id="model-administration-title">
              {{ t()('adminModelAdministration') }}
            </h2>
            @if (canManageModels()) {
              <p>{{ t()('aiModelsOperatorEntry') }}</p>
              <p>
                <a class="button" [routerLink]="workspaceModelsRoute">
                  <svg lucideCpu aria-hidden="true"></svg
                  >{{ t()('adminOpenModelWorkspace') }}
                </a>
              </p>
            } @else {
              <p>{{ t()('adminModelAdministrationDenied') }}</p>
            }
          </section>
          @if (health.allowed()) {
            <erp-model-capability-status />
          }
          <erp-administration-gaps
            headingId="models-gaps-title"
            [gaps]="gaps.models"
          />
        </section>
        <section
          id="mongodb"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminMongo')"
          [hidden]="area() !== 'mongodb'"
        >
          <erp-admin-databases [active]="area() === 'mongodb'" />
          <section
            class="card"
            aria-labelledby="database-evidence-title"
            [hidden]="canRead('platform.database.read')"
          >
            <h2 id="database-evidence-title">
              {{ t()('adminDatabaseEvidence') }}
            </h2>
            <p>{{ t()('adminDatabaseEvidenceIntro') }}</p>
            <dl class="entity-details">
              <dt>{{ t()('adminMasterDataDatabase') }}</dt>
              <dd>
                @if (masterDataReadiness(); as readiness) {
                  <erp-status-label [tone]="readiness.tone">{{
                    t()(readiness.label)
                  }}</erp-status-label>
                } @else {
                  {{ t()(health.label()) }}
                }
              </dd>
              <dt>{{ t()('adminOtherDatabases') }}</dt>
              <dd>{{ t()('adminNotObserved') }}</dd>
            </dl>
          </section>
          <erp-administration-gaps
            headingId="mongodb-gaps-title"
            [gaps]="gaps.mongodb"
          />
        </section>
        <section
          id="messaging"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminMessaging')"
          [hidden]="area() !== 'messaging'"
        >
          <erp-admin-nats [active]="area() === 'messaging'" />
          <erp-administration-messaging />
        </section>
        <section
          id="interfaces"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminInterfaces')"
          [hidden]="area() !== 'interfaces'"
        >
          <erp-administration-gaps
            headingId="interfaces-gaps-title"
            [gaps]="gaps.interfaces"
          />
        </section>
        <section
          id="logs"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminLogs')"
          [hidden]="area() !== 'logs'"
        >
          @if (api.canReadLogs()) {
            <erp-diagnostic-logs />
            <erp-diagnostic-logs-v2 />
          } @else {
            <p class="card">{{ t()('logsRestricted') }}</p>
          }
          <erp-administration-gaps
            headingId="logs-gaps-title"
            [gaps]="gaps.logs"
          />
        </section>
        <section
          id="maintenance"
          class="area"
          tabindex="-1"
          [attr.aria-label]="t()('adminMaintenance')"
          [hidden]="area() !== 'maintenance'"
        >
          <section class="card" aria-labelledby="version-title">
            <h2 id="version-title">{{ t()('adminVersions') }}</h2>
            <dl class="entity-details">
              <dt>{{ t()('shellUiVersion') }}</dt>
              <dd>{{ version }}</dd>
              <dt>{{ t()('adminServiceVersions') }}</dt>
              <dd>{{ t()('adminServiceVersionsUnavailable') }}</dd>
            </dl>
          </section>
          <erp-service-lifecycle />
          <erp-administration-gaps
            headingId="maintenance-gaps-title"
            [gaps]="gaps.maintenance"
          />
        </section>
      }
    }
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      .area:not([hidden]) {
        display: grid;
        gap: var(--content-gap);
      }
      .area:focus {
        outline: none;
      }
      .area > p.card {
        margin: 0;
      }
    `,
  ],
})
export class Administration {
  readonly api = inject(ArticleApi);
  readonly health = inject(ApplicationHealth);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment, {
    requireSync: true,
  });
  private readonly logs = viewChild(DiagnosticLogs);
  // A new request object per navigation; scope changes must not move focus.
  private readonly focusRequest = linkedSignal(() => ({
    target: this.fragment(),
  }));
  private handledFocus: object | null = null;
  private pendingLogs: LogService | null | undefined;

  readonly t = inject(Preferences).t;
  readonly route = [administrationRoute];
  readonly version = version;
  readonly gaps = OWNER_GAPS;
  readonly workspaceModelsRoute = workspaceModelsRoute;
  readonly area = computed(() => administrationArea(this.fragment()));
  readonly tabs = computed(() =>
    AREAS.map(({ fragment, label }) => ({ fragment, label: this.t()(label) })),
  );
  canRead(permission: string) {
    return this.api.platformPermissions().includes(permission);
  }
  readonly canManageModels = computed(
    () =>
      this.api.signedIn() &&
      (this.api.grant()?.permissions.includes(workspaceModelsGrant) ?? false),
  );
  private readonly verified = computed(
    () =>
      this.api.grants().length > 0 || this.api.platformPermissions().length > 0,
  );
  // Directory administrators may lack platform permissions (erp4us#616).
  private readonly canReadDirectory = computed(
    () =>
      this.api.signedIn() &&
      (this.api.grant()?.permissions.includes(identityDirectoryGrant) ?? false),
  );
  readonly hasAccess = computed(
    () =>
      this.api.diagnosticsPermissions().length > 0 ||
      this.canManageModels() ||
      this.canReadDirectory(),
  );
  readonly masterDataReadiness = computed(() => {
    const state = this.health.state();
    if (state.kind !== 'observed') return null;
    const check = state.report.application_checks.find(
      (row) => row.service === 'master-data',
    );
    if (!check) return { label: 'adminNotObserved', tone: 'neutral' } as const;
    return {
      label: (
        {
          ready: 'adminDatabaseReachable',
          unready: 'adminDatabaseUnready',
          unreachable: 'healthUnreachable',
        } as const
      )[check.readiness],
      tone:
        check.readiness === 'ready'
          ? ('success' as const)
          : check.readiness === 'unready'
            ? ('warning' as const)
            : ('error' as const),
    };
  });

  constructor() {
    afterRenderEffect(() => {
      const request = this.focusRequest();
      if (request === this.handledFocus || !request.target) return;
      // Wait for the verified session, but never move focus later because a
      // scope change grants access.
      if (!this.verified()) return;
      this.handledFocus = request;
      if (!this.hasAccess()) return;
      const pending = this.pendingLogs;
      this.pendingLogs = undefined;
      const logs = this.logs();
      if (request.target === 'logs' && pending !== undefined && logs) {
        logs.show(pending);
        return;
      }
      const host = this.host.nativeElement;
      // Evidence anchors appear only after a current owner read; fall back to their area.
      const element =
        host.querySelector<HTMLElement>(`#${CSS.escape(request.target)}`) ??
        host.querySelector<HTMLElement>(
          `#${administrationArea(request.target)}`,
        );
      if (!element) return;
      element.focus({ preventScroll: true });
      const top = element.getBoundingClientRect().top;
      if (!element.classList.contains('area'))
        element.scrollIntoView({ block: 'center' });
      else if (top < 0 || top > window.innerHeight * 0.6)
        // Wrapped tabs can push the selected area below a narrow viewport.
        element.scrollIntoView({ block: 'start' });
    });
  }

  openLogs(source: LogService) {
    this.pendingLogs = source;
    void this.router.navigate(this.route, { fragment: 'logs' });
  }
}
