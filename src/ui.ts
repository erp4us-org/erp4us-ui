import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  type OnInit,
  type TemplateRef,
} from '@angular/core';
import type { Params } from '@angular/router';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { PageCrumbs, type Crumb } from './breadcrumb-bar';
import { DocumentTitle } from './document-title';
import type { Message } from './messages';
import { Preferences } from './preferences';

export type { Crumb } from './breadcrumb-bar';

// The service owns filtering, ordering and page boundaries. Do not fetch a full collection to paginate it.
export interface ListQuery<Column extends string, Filters> {
  readonly limit: number;
  readonly cursor?: string;
  readonly order?: {
    readonly column: Column;
    readonly direction: 'asc' | 'desc';
  };
  readonly filters: Filters;
}
export interface ListPage<Row> {
  readonly rows: readonly Row[];
  readonly nextCursor?: string;
}

@Component({
  selector: 'erp-page-heading',
  template: `
    <div
      class="flex flex-wrap items-center justify-between gap-(--section-gap) has-[a,button]:mb-(--section-gap)"
      [class]="
        visibleTitle() || subtitle()
          ? 'mb-(--section-gap) min-h-(--control)'
          : ''
      "
    >
      <div class="min-w-0" [class.sr-only]="!visibleTitle() && !subtitle()">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1
            [class.sr-only]="!visibleTitle()"
            [class.text-2xl]="forceTitle()"
            class="m-0 text-xl font-semibold tracking-tight text-foreground"
          >
            {{ title() }}
          </h1>
          <!-- A record's state next to its name, e.g. a status badge. -->
          <ng-content select="[headingStatus]" />
        </div>
        @if (subtitle()) {
          <p class="mt-1 max-w-[65ch] text-sm text-muted-foreground">
            {{ subtitle() }}
          </p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <ng-content />
      </div>
    </div>
  `,
})
/**
 * The page header shows record facts and actions. Its description belongs
 * in the existing help panel, where the route provides one.
 * Its parents (`crumbs`, below the module) go to the breadcrumb bar fixed
 * below the shell header, which adds the module and its nav entries.
 */
export class PageHeading implements OnInit {
  readonly showTitle = input(true);
  /** Prints the title even where the breadcrumb ends with it (record files). */
  readonly forceTitle = input(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly description = input<string>();
  readonly settings = input<TemplateRef<unknown>>();
  readonly settingsLabel = input<Message>('pageSettings');
  readonly crumbs = input<readonly Crumb[]>([]);
  readonly t = inject(Preferences).t;

  private readonly documentTitle = inject(DocumentTitle);
  private readonly pageCrumbs = inject(PageCrumbs);
  // Keep the semantic heading, but only print information the path lacks.
  protected readonly visibleTitle = computed(
    () =>
      this.showTitle() &&
      (this.forceTitle() || this.title() !== this.pageCrumbs.currentLabel()),
  );
  private readonly destroyRef = inject(DestroyRef);

  // The browser tab and the breadcrumb bar follow this header: its title,
  // and on record pages the list page named by the last breadcrumb.
  // Registered once inputs are set.
  ngOnInit(): void {
    this.pageCrumbs.register(
      {
        title: this.title,
        crumbs: this.crumbs,
        description: this.description,
        settings: this.settings,
        settingsLabel: this.settingsLabel,
      },
      this.destroyRef,
    );
    this.documentTitle.page(
      {
        title: this.title,
        parent: computed(() => {
          const crumb = this.crumbs().at(-1);
          return (
            crumb?.text ?? (crumb?.label ? this.t()(crumb.label) : undefined)
          );
        }),
      },
      this.destroyRef,
    );
  }
}

@Component({
  selector: 'erp-section',
  template: `<section
    class="min-w-0"
    [class]="
      divided()
        ? 'border-t py-(--content-gap)'
        : 'rounded-lg border bg-card px-4 py-(--section-gap) text-card-foreground'
    "
  >
    <h2 class="mt-0 mb-(--section-gap) text-base font-semibold">
      {{ title() }}
    </h2>
    <ng-content />
  </section>`,
})
export class Section {
  readonly title = input.required<string>();
  readonly divided = input(false);
}

@Component({
  selector: 'section[erpListPanel]',
  host: {
    class:
      'grid min-w-0 gap-(--section-gap) rounded-lg border bg-card px-4 py-(--section-gap) text-card-foreground',
  },
  template: `@if (showTitle() && title() !== currentLabel()) {
      <h2 class="m-0 text-base font-semibold" [id]="headingId()">
        {{ title() }}
      </h2>
    } @else {
      <span class="sr-only" [id]="headingId()">{{ title() }}</span>
    }
    <ng-content />`,
})
export class ListPanel {
  protected readonly currentLabel = inject(PageCrumbs).currentLabel;
  readonly showTitle = input(true);
  readonly headingId = input.required<string>();
  readonly title = input.required<string>();
}

// A status word as a badge; the tone colours the word, never the meaning alone.
@Component({
  selector: 'erp-status-label',
  imports: [HlmBadge],
  host: { '[attr.data-tone]': 'tone()' },
  template: `<span hlmBadge variant="outline" class="bg-muted"
    ><ng-content
  /></span>`,
  styles: `
    :host([data-tone='success']) span {
      color: var(--success);
    }
    :host([data-tone='warning']) span {
      color: var(--warning);
    }
    :host([data-tone='error']) span {
      color: var(--error);
    }
  `,
})
export class StatusLabel {
  readonly tone = input<'neutral' | 'success' | 'warning' | 'error'>('neutral');
}

@Component({
  imports: [ActionIcon],
  selector: 'section[erpContextPanel]',
  host: { '[attr.aria-labelledby]': 'headingId()' },
  template: `<div class="panel-heading">
      <h2 [id]="headingId()">{{ title() }}</h2>
      <button type="button" (click)="dismissed.emit()">
        <erp-action-icon action="cancel" />
        {{ closeLabel() }}
      </button>
    </div>
    <ng-content />`,
  styles: `
    .panel-heading > button {
      flex-shrink: 0;
    }
  `,
})
export class ContextPanel {
  readonly headingId = input.required<string>();
  readonly title = input.required<string>();
  readonly closeLabel = input.required<string>();
  readonly dismissed = output<void>();
}

@Component({
  selector: 'erp-feedback',
  // Empty, it leaves the layout flow (no gap) but stays in the a11y tree.
  host: { '[class.absolute]': '!message()' },
  template: `<div
    role="status"
    class="rounded-sm text-sm not-empty:my-3 not-empty:border-s-3 not-empty:bg-card not-empty:px-3 not-empty:py-2"
    [class]="tones[tone()]"
  >
    @if (message()) {
      {{ message() }}
    }
  </div>`,
})
export class Feedback {
  protected readonly tones = {
    // An empty status stays in the page so screen readers hear later news.
    neutral: 'border-info',
    success: 'border-success text-success',
    error: 'border-destructive text-destructive',
  } as const;
  readonly message = input('');
  readonly tone = input<'neutral' | 'success' | 'error'>('neutral');
}

/** A parent record link (as the process bar used to show it) as a crumb. */
export function parentCrumbs(
  parent:
    | {
        readonly label: string;
        readonly route: readonly string[];
        readonly queryParams?: Params;
      }
    | undefined,
): readonly Crumb[] {
  return parent
    ? [
        {
          text: parent.label,
          route: parent.route,
          queryParams: parent.queryParams,
        },
      ]
    : [];
}
