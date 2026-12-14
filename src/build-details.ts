import {
  Component,
  ElementRef,
  inject,
  signal,
  VERSION,
  viewChild,
} from '@angular/core';
import { LucideX } from '@lucide/angular';
import { version } from '../package.json';
import { readBoundedJson } from './bounded-json';
import { Preferences } from './preferences';

export interface BuildInfo {
  version: string | null;
  gitSha: string | null;
  gitDirty: boolean | null;
  builtAt: string | null;
}

export function buildInfo(value: unknown): BuildInfo | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const text = (key: string, pattern: RegExp) =>
    typeof record[key] === 'string' && pattern.test(record[key])
      ? record[key]
      : null;
  return {
    version: text('version', /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/),
    gitSha: text('git_sha', /^[0-9a-f]{40}$/),
    gitDirty:
      typeof record['git_dirty'] === 'boolean' ? record['git_dirty'] : null,
    builtAt: text('built_at', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
  };
}

let dialogCount = 0;

// UI version, ERP4US release and build identity are separate facts.
@Component({
  selector: 'erp-build-details',
  imports: [LucideX],
  template: `
    <button
      type="button"
      class="version-trigger"
      aria-haspopup="dialog"
      [title]="t()('buildDetails')"
      (click)="open()"
    >
      {{ t()('shellUiVersion') }} <b>{{ uiVersion }}</b>
    </button>
    <dialog
      #dialog
      class="build-dialog"
      [attr.aria-labelledby]="titleId"
      (click)="closeOnBackdrop($event, dialog)"
    >
      <div class="dialog-head">
        <h2 [id]="titleId">{{ t()('buildDetails') }}</h2>
        <button
          type="button"
          class="icon"
          [attr.aria-label]="t()('shellClose')"
          (click)="dialog.close()"
        >
          <svg lucideX aria-hidden="true"></svg>
        </button>
      </div>
      <dl>
        <dt>{{ t()('buildUiVersion') }}</dt>
        <dd>{{ uiVersion }}</dd>
        <dt>{{ t()('buildProductVersion') }}</dt>
        <dd class="muted">{{ t()('buildNotReported') }}</dd>
        <dt>{{ t()('buildCommit') }}</dt>
        @if (info(); as build) {
          <dd>
            @if (build.gitSha; as sha) {
              <code [title]="sha">{{ sha.slice(0, 12) }}</code>
              @if (build.gitDirty) {
                <span class="muted"> · {{ t()('buildLocalChanges') }}</span>
              }
              <details>
                <summary>{{ t()('buildFullCommit') }}</summary>
                <code class="full">{{ sha }}</code>
              </details>
            } @else {
              <span class="muted">{{ t()('buildUnknown') }}</span>
            }
          </dd>
          <dt>{{ t()('buildTime') }}</dt>
          <dd [class.muted]="!build.builtAt">
            {{
              build.builtAt
                ? formatTime(build.builtAt)
                : t()('buildNotRecorded')
            }}
          </dd>
          @if (build.version && build.version !== uiVersion) {
            <dt>{{ t()('buildArtifactVersion') }}</dt>
            <dd>{{ build.version }}</dd>
          }
        } @else {
          <dd class="muted">
            {{ t()(state() === 'loading' ? 'busy' : 'buildUnknown') }}
          </dd>
        }
        <dt>{{ t()('buildFramework') }}</dt>
        <dd>Angular {{ angular }}</dd>
      </dl>
      <p class="muted note">{{ t()('buildNote') }}</p>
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
      inline-size: min(30rem, calc(100vw - 2rem));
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

    .icon {
      border-color: transparent;
      background: transparent;
    }

    dl {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: var(--space-2) var(--space-4);
      margin: 0;
    }

    dt {
      color: var(--muted);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    code {
      font-family: var(--font-mono);
    }

    .full {
      font-size: 0.8rem;
    }

    .muted {
      color: var(--muted);
    }

    .note {
      margin-block-start: var(--space-4);
      font-size: 0.85rem;
    }
  `,
})
export class BuildDetails {
  protected readonly titleId = `build-details-${++dialogCount}`;
  protected readonly t = inject(Preferences).t;
  private readonly preferences = inject(Preferences);
  protected readonly uiVersion = version;
  protected readonly angular = VERSION.full;
  protected readonly info = signal<BuildInfo | null>(null);
  protected readonly state = signal<'idle' | 'loading' | 'unknown'>('idle');
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected open() {
    this.dialog().nativeElement.showModal();
    if (this.info() || this.state() === 'loading') return;
    this.state.set('loading');
    void fetch('/build-info.json', {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
      .then(async (response) =>
        response.ok ? buildInfo(await readBoundedJson(response, 4096)) : null,
      )
      .catch(() => null)
      .then((info) => {
        this.info.set(info);
        this.state.set(info ? 'idle' : 'unknown');
      });
  }

  // Returns nothing: a false handler result would cancel every click inside.
  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement) {
    if (event.target === dialog) dialog.close();
  }

  protected formatTime(value: string) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }
}
