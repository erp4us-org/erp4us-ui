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
import { ArticleApi } from './article-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';
import { Preferences } from './preferences';

export interface Build {
  service: string;
  commit: string | null;
  builtAt: string | null;
}

export interface Change {
  group: string;
  text: string;
}

/** What Diagnostics reports in GET /v1/admin/service-releases. */
export interface ReleaseOverview {
  release: string | null;
  availableRelease: string | null;
  builds: Build[];
  differs: string[];
  components: { id: string; version: string }[];
  whatsNew: { release: string; changes: Change[] }[];
}

const RELEASE = /^\d{4}\.\d{1,2}\.\d{1,2}\.\d{1,4}$/;
const ID = /^[a-z][a-z0-9-]{0,62}$/;
const COMMIT = /^[0-9a-f]{40}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const TEXT = /^[^\p{Cc}]{1,300}$/u;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, pattern: RegExp): string | null {
  return typeof value === 'string' && pattern.test(value) ? value : null;
}

function list<T>(value: unknown, read: (item: unknown) => T | null): T[] {
  return Array.isArray(value)
    ? value.slice(0, 100).flatMap((item) => read(item) ?? [])
    : [];
}

export function releaseName(value: unknown): string | null {
  return text(record(value)?.['release'], RELEASE);
}

export function uiBuild(value: unknown): Build | null {
  const body = record(value);
  return body
    ? {
        service: 'ui',
        commit: text(body['git_sha'], COMMIT),
        builtAt: text(body['built_at'], TIME),
      }
    : null;
}

export function releaseOverview(value: unknown): ReleaseOverview | null {
  const body = record(value);
  if (!body || !Array.isArray(body['services'])) return null;
  return {
    release: text(body['release'], RELEASE),
    availableRelease: text(body['available_release'], RELEASE),
    builds: list(body['builds'], (item) => {
      const build = record(item);
      const service = text(build?.['service'], ID);
      return service
        ? {
            service,
            commit: text(build?.['commit'], COMMIT),
            builtAt: text(build?.['built_at'], TIME),
          }
        : null;
    }),
    differs: list(body['services'], (item) => {
      const row = record(item);
      return row?.['differs_from_release'] === true
        ? text(row['service_id'], ID)
        : null;
    }),
    components: list(body['components'], (item) => {
      const component = record(item);
      const id = text(component?.['id'], ID);
      const version = text(component?.['version'], /^[0-9A-Za-z.+-]{1,64}$/);
      return id && version ? { id, version } : null;
    }),
    whatsNew: list(body['whats_new'], (item) => {
      const notes = record(item);
      const release = text(notes?.['release'], RELEASE);
      return release
        ? {
            release,
            changes: list(notes?.['changes'], (entry) => {
              const change = record(entry);
              const group = text(change?.['group'], ID);
              const line = text(change?.['text'], TEXT);
              return group && line ? { group, text: line } : null;
            }),
          }
        : null;
    }),
  };
}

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
  imports: [LucideX, RouterLink],
  template: `
    @if (administrator()) {
      <button
        type="button"
        class="version-trigger"
        aria-haspopup="dialog"
        [title]="t()('buildDetails')"
        (click)="open()"
      >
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
            <th scope="col">{{ t()('versionComponent') }}</th>
            <th scope="col">{{ t()('buildCommit') }}</th>
            <th scope="col">{{ t()('buildTime') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (build of builds(); track build.service) {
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
          @for (component of overview()?.components ?? []; track component.id) {
            <tr>
              <th scope="row">{{ componentName(component.id) }}</th>
              <td colspan="2">{{ component.version }}</td>
            </tr>
          }
        </tbody>
      </table>
      @switch (state()) {
        @case ('loading') {
          <p class="muted note">{{ t()('busy') }}</p>
        }
        @case ('unavailable') {
          <p class="muted note">{{ t()('versionServicesUnavailable') }}</p>
        }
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
  private readonly api = inject(ArticleApi);
  protected readonly administrator = computed(() =>
    this.api.diagnosticsPermissions().includes('platform.services.read'),
  );
  protected readonly overview = signal<ReleaseOverview | null>(null);
  private readonly ui = signal<Build | null>(null);
  private readonly served = signal<string | null>(null);
  protected readonly release = computed(
    () => this.served() ?? this.overview()?.release ?? null,
  );
  protected readonly state = signal<'idle' | 'loading' | 'unavailable'>('idle');
  protected readonly builds = computed(() => [
    this.ui() ?? { service: 'ui', commit: null, builtAt: null },
    ...(this.overview()?.builds ?? []),
  ]);
  protected readonly differs = computed(
    () => new Set(this.overview()?.differs ?? []),
  );
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    void this.read('/release.json', 512).then((body) =>
      this.served.set(releaseName(body)),
    );
  }

  protected open() {
    this.dialog().nativeElement.showModal();
    if (this.state() === 'loading') return;
    this.state.set('loading');
    void Promise.all([
      this.read('/build-info.json', 4096),
      this.read(
        '/v1/admin/service-releases',
        128 * 1024,
        this.api.bearerHeaders(),
      ),
    ]).then(([build, releases]) => {
      this.ui.set(uiBuild(build));
      const overview = releaseOverview(releases);
      if (overview) this.overview.set(overview);
      this.state.set(overview ? 'idle' : 'unavailable');
    });
  }

  private read(
    path: string,
    limit: number,
    headers: Record<string, string> = {},
  ): Promise<unknown> {
    return fetch(path, {
      headers,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
      .then((response) =>
        response.ok &&
        response.headers.get('content-type')?.includes('application/json')
          ? readBoundedJson(response, limit)
          : null,
      )
      .catch(() => null);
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
