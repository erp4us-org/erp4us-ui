import { ReleaseUpdate } from './release-update';
import { MaintenanceControl } from './maintenance';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { AdminDatabases, AdminNats } from './admin-data';
import { AdminServices } from './admin-services';
import { ADMINISTRATION_DETAILS_STYLE } from './administration-format';
import {
  AdministrationRoles,
  AdministrationUsers,
} from './administration-access';
import { AdministrationOrganizations } from './administration-identity';
import { AdministrationMessaging } from './administration-messaging';
import {
  AdministrationOverview,
  ApplicationChecks,
} from './administration-overview';
import { ArticleApi } from './article-api';
import { DiagnosticLogs } from './diagnostic-logs';
import { DiagnosticLogsV2 } from './diagnostic-logs-v2';
import type { LogService } from './diagnostics-preview-api';
import { Preferences } from './preferences';
import { RuntimeObservation } from './runtime-diagnostics';
import { administrationRoute } from './administration-routes';
import { type Crumb, PageHeading } from './ui';

const crumbs: readonly Crumb[] = [
  { label: 'administration', route: administrationRoute },
];

@Component({
  imports: [AdministrationUsers, PageHeading],
  template: `
    <erp-page-heading
      [title]="t()('adminUsers')"
      [description]="t()('adminUsersIntro')"
      [crumbs]="crumbs"
    />
    <erp-administration-users />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--content-gap);
    }
  `,
})
export class AdministrationUsersPage {
  readonly t = inject(Preferences).t;
  readonly crumbs = crumbs;
}

@Component({
  imports: [AdministrationRoles, PageHeading],
  template: `
    <erp-page-heading
      [title]="t()('adminRoles')"
      [description]="t()('adminRolesIntro')"
      [crumbs]="crumbs"
    />
    <erp-administration-roles />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--content-gap);
    }
  `,
})
export class AdministrationRolesPage {
  readonly t = inject(Preferences).t;
  readonly crumbs = crumbs;
}

@Component({
  imports: [AdministrationOrganizations, PageHeading],
  template: `
    <erp-page-heading
      [title]="t()('adminOrganizations')"
      [description]="t()('adminCompaniesIntro')"
      [crumbs]="crumbs"
    />
    <erp-administration-organizations />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--content-gap);
    }
  `,
})
export class AdministrationCompaniesPage {
  readonly t = inject(Preferences).t;
  readonly crumbs = crumbs;
}

/** System: a short summary (checks, updates, the release update) for the
 * administrator; services, logs, database and messaging stay behind one
 * Technical details disclosure at the bottom. */
@Component({
  imports: [
    ActionIcon,
    HlmButton,
    RouterLink,
    AdminDatabases,
    AdminNats,
    AdminServices,
    AdministrationMessaging,
    AdministrationOverview,
    ApplicationChecks,
    DiagnosticLogs,
    DiagnosticLogsV2,
    PageHeading,
    ReleaseUpdate,
    MaintenanceControl,
  ],
  providers: [RuntimeObservation],
  template: `
    <erp-page-heading
      [title]="t()('adminSystem')"
      [description]="t()('adminSystemIntro')"
      [crumbs]="crumbs"
    />
    @if (!hasAccess()) {
      <p class="card">{{ t()('adminSystemDenied') }}</p>
    } @else {
      @for (context of [api.diagnosticsContext()]; track context) {
        <erp-administration-overview />
        <div class="flex flex-wrap gap-2">
          @if (api.canReadLogs() || api.canReadHealth()) {
            <a
              hlmBtn
              variant="outline"
              routerLink="."
              fragment="logs"
              (click)="showSection('logs')"
            >
              <erp-action-icon action="history" />{{ t()('adminLogs') }}
            </a>
          }
          @if (
            api.canReadHealth() ||
            api.canReadRuntime() ||
            api.diagnosticsPermissions().includes('platform.services.read')
          ) {
            <a
              hlmBtn
              variant="outline"
              routerLink="."
              fragment="services"
              (click)="showSection('services')"
            >
              <erp-action-icon action="open" />{{ t()('adminServices') }}
            </a>
          }
          @if (
            api.canReadHealth() ||
            api.diagnosticsPermissions().includes('platform.database.read') ||
            api.diagnosticsPermissions().includes('platform.nats.read')
          ) {
            <a
              hlmBtn
              variant="outline"
              routerLink="."
              fragment="data"
              (click)="showSection('data')"
            >
              <erp-action-icon action="open" />{{ t()('adminData') }}
            </a>
          }
        </div>
        <erp-release-update />
        <erp-maintenance />
        <!-- Services, logs, database and messaging are for the operator:
             one disclosure at the bottom, opened by a direct link. -->
        <details
          class="technical-details"
          [open]="technicalOpen()"
          (toggle)="technicalToggled($event)"
        >
          <summary>{{ t()('adminTechnicalDetails') }}</summary>
          <section
            id="services"
            class="area"
            tabindex="-1"
            [attr.aria-label]="t()('adminServices')"
          >
            <erp-admin-services (viewLogs)="openLogs($event)" />
          </section>
          <section
            id="logs"
            class="area"
            tabindex="-1"
            aria-labelledby="system-logs-title"
          >
            <h2 id="system-logs-title" class="area-title">
              {{ t()('adminLogs') }}
            </h2>
            @if (api.canReadLogs()) {
              <erp-diagnostic-logs-v2 />
              <erp-diagnostic-logs />
            }
            @if (api.canReadHealth()) {
              <erp-application-checks />
            }
          </section>
          <section
            id="data"
            class="area"
            tabindex="-1"
            aria-labelledby="system-data-title"
          >
            <h2 id="system-data-title" class="area-title">
              {{ t()('adminData') }}
            </h2>
            <div id="database" tabindex="-1">
              <erp-admin-databases />
            </div>
            <div id="messaging" class="area" tabindex="-1">
              <erp-admin-nats />
              <erp-administration-messaging />
            </div>
          </section>
        </details>
      }
    }
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host,
      .area {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--content-gap);
      }
      a[hlmBtn] {
        text-decoration: none;
        color: var(--ink);
      }
      .area:focus,
      #database:focus {
        outline: none;
      }
      .area-title {
        margin: var(--space-2) 0 0;
        font-size: 1.15rem;
      }
      .technical-details {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--content-gap);
      }
      .technical-details > summary {
        cursor: pointer;
        font-family: inherit;
        font-size: 1rem;
        font-weight: 600;
      }
      @media (max-width: 760px) {
        a,
        summary {
          min-block-size: 44px;
          align-content: center;
        }
      }
      .technical-details > section {
        margin-block-start: var(--content-gap);
      }
    `,
  ],
})
export class AdministrationSystem {
  readonly api = inject(ArticleApi);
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

  readonly t = inject(Preferences).t;
  readonly crumbs = crumbs;
  // A link to a technical section (e.g. #messaging) opens the disclosure.
  readonly technicalOpen = linkedSignal(() =>
    [
      'services',
      'logs',
      'data',
      'database',
      'messaging',
      'relay-heartbeat',
    ].includes(this.fragment() ?? ''),
  );
  readonly hasAccess = computed(
    () => this.api.diagnosticsPermissions().length > 0,
  );
  private readonly verified = computed(
    () =>
      this.api.grants().length > 0 || this.api.platformPermissions().length > 0,
  );

  constructor() {
    afterRenderEffect(() => {
      const request = this.focusRequest();
      if (request === this.handledFocus || !request.target) return;
      // Wait for the verified session, but never move focus later because a
      // scope change grants access.
      if (!this.verified()) return;
      this.handledFocus = request;
      if (!this.hasAccess()) return;
      const element = this.host.nativeElement.querySelector<HTMLElement>(
        `#${CSS.escape(request.target)}`,
      );
      if (!element) return;
      element.focus({ preventScroll: true });
      element.scrollIntoView({ block: 'start' });
    });
  }

  technicalToggled(event: Event) {
    this.technicalOpen.set((event.target as HTMLDetailsElement).open);
  }

  showSection(target: string) {
    // The router skips a second visit to the current fragment.
    if (this.fragment() !== target) return;
    this.technicalOpen.set(true);
    this.focusRequest.set({ target });
  }

  openLogs(source: LogService) {
    this.technicalOpen.set(true);
    this.logs()?.show(source);
  }
}
