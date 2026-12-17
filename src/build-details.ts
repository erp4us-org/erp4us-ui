import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideX } from '@lucide/angular';
import { systemRoute } from './administration-routes';
import { InstalledRelease, readMetadata } from './installed-release';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { SortHeading, TableSort } from './table-sort';
import { uiBuild, type Build } from './release-overview';
import { ServiceReleases } from './service-releases-api';

const NAMES: Record<string, Message> = {
  ui: 'versionWorkspaceUi',
  diagnostics: 'versionDiagnostics',
  'master-data': 'masterData',
  registry: 'versionRegistry',
  documents: 'versionDocuments',
  sales: 'versionSales',
  procurement: 'versionProcurement',
  inventory: 'versionInventory',
  manufacturing: 'manufacturing',
  backend: 'versionBackend',
};

const COMPONENTS: Record<string, string> = {
  keycloak: 'Keycloak',
  mongodb: 'MongoDB',
  nats: 'NATS',
};

let dialogCount = 0;

// The footer names the running release; administrators open its builds and news.
@Component({
  selector: 'erp-build-details',
  imports: [ActionIcon, LucideX, RouterLink, SortHeading],
  template: `
    @if (administrator()) {
      <button
        type="button"
        class="version-trigger"
        aria-haspopup="dialog"
        [title]="t()('buildDetails')"
        (click)="open()"
      >
        <erp-action-icon action="info" />
        @if (release(); as name) {
          {{ t()('versionRelease') }} <b>{{ name }}</b>
        } @else {
          {{ t()('buildDetails') }}
        }
      </button>
    } @else if (release(); as name) {
      <span
        >{{ t()('versionRelease') }} <b>{{ name }}</b></span
      >
    }
    <dialog
      #dialog
      class="build-dialog"
      [attr.aria-labelledby]="titleId"
      (click)="closeOnBackdrop($event, dialog)"
    >
      <div class="dialog-head">
        <h2 [id]="titleId">
          @if (release(); as name) {
            {{ t()('versionRelease') }} {{ name }}
          } @else {
            {{ t()('buildDetails') }}
          }
        </h2>
        <button
          type="button"
          class="icon"
          [attr.aria-label]="t()('shellClose')"
          (click)="dialog.close()"
        >
          <svg lucideX aria-hidden="true"></svg>
        </button>
      </div>
      @if (overview()?.availableRelease; as newer) {
        <p class="update">
          {{ t()('versionUpdateAvailable') }} <b>{{ newer }}</b> ·
          <a [routerLink]="systemRoute" (click)="dialog.close()">{{
            t()('versionOpenSystem')
          }}</a>
        </p>
      }
      <table>
        <thead>
          <tr>
            <th scope="col" [attr.aria-sort]="order.direction('name')">
              <erp-sort-heading [order]="order" column="name">{{
                t()('versionComponent')
              }}</erp-sort-heading>
            </th>
            <th scope="col" [attr.aria-sort]="order.direction('commit')">
              <erp-sort-heading [order]="order" column="commit">{{
                t()('buildCommit')
              }}</erp-sort-heading>
            </th>
            <th scope="col" [attr.aria-sort]="order.direction('time')">
              <erp-sort-heading [order]="order" column="time">{{
                t()('buildTime')
              }}</erp-sort-heading>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (build of orderedBuilds(); track build.service) {
            <tr>
              <th scope="row">
                {{ name(build.service) }}
                @if (differs().has(build.service)) {
                  <span class="differs">{{ t()('versionDiffers') }}</span>
                }
              </th>
              <td>
                @if (build.commit; as sha) {
                  <code [title]="sha">{{ sha.slice(0, 7) }}</code>
                } @else {
                  <span class="muted">{{ t()('buildUnknown') }}</span>
                }
              </td>
              <td [class.muted]="!build.builtAt">
                {{ build.builtAt ? date(build.builtAt) : t()('buildUnknown') }}
              </td>
            </tr>
          }
          @for (component of orderedComponents(); track component.id) {
            <tr>
              <th scope="row">{{ componentName(component.id) }}</th>
              <td colspan="2">{{ component.version }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (notice(); as text) {
        <p class="muted note">{{ t()(text) }}</p>
      }
      @if (overview()?.whatsNew?.length) {
        <h3>{{ t()('versionWhatsNew') }}</h3>
        @for (notes of overview()!.whatsNew; track notes.release) {
          <h4>{{ t()('versionRelease') }} {{ notes.release }}</h4>
          @if (notes.changes.length) {
            <ul>
              @for (change of notes.changes; track $index) {
                <li>
                  <span class="group">{{ name(change.group) }}</span>
                  {{ change.text }}
                </li>
              }
            </ul>
          } @else {
            <p class="muted">{{ t()('versionNoChanges') }}</p>
          }
        }
      }
    </dialog>
  `,
  styles: `
    .version-trigger {
      min-block-size: 0;
      padding: 0;
      border: 0;
      color: inherit;
      background: transparent;
      font: inherit;
      font-weight: 400;
      text-decoration: underline dotted;
      text-underline-offset: 0.2em;
      cursor: pointer;
    }

    .build-dialog {
      inline-size: min(34rem, calc(100vw - 2rem));
      max-block-size: calc(100dvh - 2rem);
      padding: var(--space-5);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-lg);
      color: var(--ink);
      background: var(--surface);
      box-shadow: var(--elevation);
    }

    .build-dialog::backdrop {
      background: rgb(17 21 27 / 35%);
    }

    .dialog-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-block-end: var(--space-3);
    }

    h2 {
      margin: 0;
      font-size: 1.1rem;
    }

    h3 {
      margin: var(--space-5) 0 var(--space-2);
      font-size: 1rem;
    }

    h4 {
      margin: var(--space-3) 0 var(--space-1);
      font-size: 0.9rem;
    }

    .icon {
      border-color: transparent;
      background: transparent;
    }

    .update {
      margin: 0 0 var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      background: var(--accent-soft);
    }

    table {
      inline-size: 100%;
      border-collapse: collapse;
    }

    th,
    td {
      padding: var(--space-1) var(--space-2) var(--space-1) 0;
      text-align: start;
      vertical-align: top;
      overflow-wrap: anywhere;
    }

    thead th,
    tbody th {
      font-weight: 400;
    }

    thead th {
      color: var(--muted);
      font-size: 0.85rem;
    }

    tbody tr + tr {
      border-block-start: var(--border-width) solid var(--edge);
    }

    code {
      font-family: var(--font-mono);
    }

    .differs {
      display: inline-block;
      margin-inline-start: var(--space-1);
      padding: 0 var(--space-1);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
      border-color: var(--warning);
      font-size: 0.8rem;
    }

    ul {
      margin: 0;
      padding-inline-start: var(--space-4);
    }

    .group {
      color: var(--muted);
    }

    .group::after {
      content: ':';
    }

    .muted {
      color: var(--muted);
    }

    .note {
      margin-block: var(--space-3) 0;
      font-size: 0.85rem;
    }
  `,
})
export class BuildDetails {
  protected readonly titleId = `build-details-${++dialogCount}`;
  protected readonly systemRoute = systemRoute;
  protected readonly t = inject(Preferences).t;
  private readonly preferences = inject(Preferences);
  // The same observation System shows: one request, one permission, one
  // answer for the whole workspace.
  private readonly releases = inject(ServiceReleases);
  protected readonly administrator = this.releases.allowed;
  protected readonly order = new TableSort();
  protected readonly orderedBuilds = computed(() =>
    this.order.rows(this.builds(), (build, key) =>
      key === 'name'
        ? this.name(build.service)
        : key === 'commit'
          ? build.commit
          : build.builtAt,
    ),
  );
  protected readonly orderedComponents = computed(() =>
    this.order.rows(this.overview()?.components ?? [], (item, key) =>
      key === 'name'
        ? this.componentName(item.id)
        : key === 'commit'
          ? item.version
          : null,
    ),
  );
  protected readonly overview = computed(() => {
    const state = this.releases.state();
    return state.kind === 'observed' ? state.overview : null;
  });
  /** Why no service builds are listed; nothing while they are. */
  protected readonly notice = computed<Message | null>(() => {
    const kind = this.releases.state().kind;
    return kind === 'loading'
      ? 'busy'
      : kind === 'host_unavailable'
        ? 'versionBuildsHostAgent'
        : kind === 'observed' && this.overview()
          ? null
          : 'versionBuildsNotReported';
  });
  private readonly ui = signal<Build | null>(null);
  protected readonly release = inject(InstalledRelease).name;
  protected readonly builds = computed(() => [
    this.ui() ?? { service: 'ui', commit: null, builtAt: null },
    ...(this.overview()?.builds ?? []),
  ]);
  protected readonly differs = computed(
    () => new Set(this.overview()?.differs ?? []),
  );
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected open() {
    this.dialog().nativeElement.showModal();
    // A missed answer is asked again now rather than at the next poll.
    if (!['loading', 'observed'].includes(this.releases.state().kind))
      this.releases.refresh();
    void readMetadata('/build-info.json', 4096).then((build) =>
      this.ui.set(uiBuild(build)),
    );
  }

  // Returns nothing: a false handler result would cancel every click inside.
  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement) {
    if (event.target === dialog) dialog.close();
  }

  protected name(id: string) {
    const key = NAMES[id];
    return key ? this.t()(key) : id;
  }

  protected componentName(id: string) {
    return COMPONENTS[id] ?? id;
  }

  protected date(value: string) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
    }).format(new Date(value));
  }
}
