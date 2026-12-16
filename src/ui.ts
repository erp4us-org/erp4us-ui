import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  type OnInit,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { DocumentTitle } from './document-title';
import { LayoutPreview } from './layout-preview';
import { CurrentModule } from './navigation';
import { Preferences } from './preferences';
import type { Message } from './messages';

/** One breadcrumb: a translated label, or a record's own text. */
export interface Crumb {
  readonly label?: Message;
  readonly text?: string;
  readonly route: string | readonly string[];
  readonly queryParams?: Params;
  readonly fragment?: string;
}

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
  imports: [RouterLink],
  template: `
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        @if (compact()) {
          <nav class="mb-1 text-sm" [attr.aria-label]="t()('breadcrumbs')">
            <ol class="m-0 flex list-none flex-wrap items-center gap-1 p-0">
              @for (item of fullTrail(); track $index) {
                <li class="text-muted-foreground">
                  <a
                    class="text-muted-foreground hover:text-foreground"
                    [routerLink]="item.route"
                    [queryParams]="item.queryParams"
                    [fragment]="item.fragment"
                    >{{
                      item.text ?? (item.label ? t()(item.label) : '')
                    }}</a><span class="ms-1" aria-hidden="true">›</span>
                </li>
              }
              <li class="font-medium text-foreground" aria-current="page">
                {{ here() }}
              </li>
            </ol>
          </nav>
        } @else if (trail().length) {
          <nav class="mb-1 text-sm" [attr.aria-label]="t()('breadcrumbs')">
            <ol class="m-0 flex list-none flex-wrap gap-1 p-0">
              @for (item of trail(); track $index) {
                <li class="text-muted-foreground">
                  <a
                    class="text-muted-foreground hover:text-foreground"
                    [routerLink]="item.route"
                    [queryParams]="item.queryParams"
                    [fragment]="item.fragment"
                    >{{
                      item.text ?? (item.label ? t()(item.label) : '')
                    }}</a><span aria-hidden="true"> /</span>
                </li>
              }
            </ol>
          </nav>
        }
        <h1 class="m-0 text-xl font-semibold tracking-tight text-foreground">
          {{ title() }}
        </h1>
        @if (description()) {
          <p class="mt-1 max-w-[65ch] text-sm text-muted-foreground">
            {{ description() }}
          </p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
    </div>
  `,
})
/**
 * The one page header: breadcrumb (module first, then the given parents),
 * title, description and the page's actions in one row. The module crumb is
 * added here, so pages pass only the parents below their module.
 */
export class PageHeading implements OnInit {
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly crumbs = input<readonly Crumb[]>([]);
  readonly t = inject(Preferences).t;
  private readonly module = inject(CurrentModule).crumb;
  protected readonly trail = computed<readonly Crumb[]>(() => {
    const module = this.module();
    const parents = this.crumbs().filter(
      (crumb) => !module || crumb.label !== module.label,
    );
    return module ? [module, ...parents] : parents;
  });

  private readonly documentTitle = inject(DocumentTitle);
  private readonly destroyRef = inject(DestroyRef);

  // Layout preview B: the full path from the module through its nav entries
  // and the page's parents to this page, which closes the trail unlinked.
  protected readonly compact = inject(LayoutPreview).compact;
  private readonly routeTrail = inject(CurrentModule).trail;
  protected readonly here = computed(
    () => this.documentTitle.recordLabel() ?? this.title(),
  );
  protected readonly fullTrail = computed<readonly Crumb[]>(() => {
    const t = this.t();
    const text = (crumb: Crumb) =>
      crumb.text ?? (crumb.label ? t(crumb.label) : '');
    // Route entries first; a page crumb with the same name replaces its
    // entry (it may carry the record scope), other page crumbs follow.
    const trail: Crumb[] = [...this.routeTrail()];
    for (const crumb of this.crumbs()) {
      const at = trail.findIndex((item) => text(item) === text(crumb));
      if (at < 0) trail.push(crumb);
      else trail[at] = crumb;
    }
    // The page itself closes the trail, unlinked.
    const own = new Set([this.here(), this.title()]);
    return trail.filter((crumb) => !own.has(text(crumb)));
  });

  // The browser tab follows this header: its title, and on record pages the
  // list page named by the last breadcrumb. Registered once inputs are set.
  ngOnInit(): void {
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
        ? 'border-t py-6'
        : 'rounded-lg border bg-card p-4 text-card-foreground'
    "
  >
    <h2 class="mt-0 mb-3 text-base font-semibold">{{ title() }}</h2>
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
      'grid min-w-0 gap-3 rounded-lg border bg-card p-4 text-card-foreground',
  },
  template: `<h2 class="m-0 text-base font-semibold" [id]="headingId()">
      {{ title() }}
    </h2>
    <ng-content />`,
})
export class ListPanel {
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
  selector: 'section[erpContextPanel]',
  host: { '[attr.aria-labelledby]': 'headingId()' },
  template: `<div class="panel-heading">
      <h2 [id]="headingId()">{{ title() }}</h2>
      <button type="button" (click)="dismissed.emit()">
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
