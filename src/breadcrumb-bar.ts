import {
  Component,
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
  type Signal,
  type TemplateRef,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { DocumentTitle } from './document-title';
import type { Message } from './messages';
import { CurrentModule } from './navigation';
import { Preferences } from './preferences';

/** One breadcrumb: a translated label, or a record's own text. */
export interface Crumb {
  readonly label?: Message;
  readonly text?: string;
  readonly route: string | readonly string[];
  readonly queryParams?: Params;
  readonly fragment?: string;
}

/** The current page's heading and contextual help in the shell. */
export interface PageCrumbSource {
  readonly title: Signal<string>;
  readonly crumbs: Signal<readonly Crumb[]>;
  readonly description: Signal<string | undefined>;
  readonly settings: Signal<TemplateRef<unknown> | undefined>;
  readonly settingsLabel: Signal<Message>;
}

/** The page headers on screen; the newest one feeds the breadcrumb bar. */
@Injectable({ providedIn: 'root' })
export class PageCrumbs {
  private readonly pages = signal<readonly PageCrumbSource[]>([]);
  readonly current = computed(() => this.pages().at(-1));
  private readonly documentTitle = inject(DocumentTitle);
  readonly currentLabel = computed(
    () =>
      this.documentTitle.recordLabel() ??
      this.current()?.title() ??
      this.documentTitle.routeTitle(),
  );

  /** Registers a page header until `destroyRef` ends. */
  register(source: PageCrumbSource, destroyRef = inject(DestroyRef)): void {
    this.pages.update((pages) => [...pages, source]);
    destroyRef.onDestroy(() =>
      this.pages.update((pages) => pages.filter((item) => item !== source)),
    );
  }
}

/**
 * The slim bar fixed below the header with the full path to this page, e.g.
 * `Sales › Quotations › SQ-00000002`. It starts with the module and its nav
 * entries down to the active one; the page header's own parents replace a
 * same-named entry (they may carry the record scope) or follow it. The
 * record's label, else the page title, closes the trail unlinked.
 */
@Component({
  selector: 'erp-breadcrumb-bar',
  imports: [RouterLink],
  host: { '[hidden]': '!here()' },
  template: `
    <nav [attr.aria-label]="t()('breadcrumbs')">
      <ol role="list">
        @for (item of trail(); track $index) {
          <li>
            <a
              [routerLink]="item.route"
              [queryParams]="item.queryParams"
              [fragment]="item.fragment"
              >{{ text(item) }}</a><span class="separator" aria-hidden="true"
              >›</span
            >
          </li>
        }
        <li class="here" aria-current="page">{{ here() }}</li>
      </ol>
    </nav>
  `,
  styles: `
    :host {
      display: block;
      background: var(--surface);
      font-size: 0.9rem;
      line-height: 1.2;
    }
    nav {
      display: flex;
      align-items: center;
      min-block-size: 30px;
      padding-inline: var(--shell-inline);
    }
    ol {
      display: flex;
      align-items: center;
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      list-style: none;
      white-space: nowrap;
    }
    li {
      display: flex;
      align-items: center;
      min-inline-size: 0;
      flex: 0 1 auto;
      color: var(--muted);
    }
    a {
      display: inline-flex;
      align-items: center;
      min-block-size: 1.5rem;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--muted);
      text-decoration: none;
      border-radius: var(--radius-sm);
    }
    a:hover {
      color: var(--ink);
      text-decoration: underline;
    }
    .separator {
      flex: none;
      padding-inline: 0.4rem;
    }
    .here {
      flex-shrink: 0.2;
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--ink);
      font-weight: 600;
    }
  `,
})
export class BreadcrumbBar {
  protected readonly t = inject(Preferences).t;
  private readonly routeTrail = inject(CurrentModule).trail;
  private readonly crumbs = inject(PageCrumbs);
  private readonly page = this.crumbs.current;

  protected text(crumb: Crumb): string {
    return crumb.text ?? (crumb.label ? this.t()(crumb.label) : '');
  }

  private readonly path = computed<readonly Crumb[]>(() => {
    const trail: Crumb[] = [...this.routeTrail()];
    for (const crumb of this.page()?.crumbs() ?? []) {
      const name = this.text(crumb);
      const at = trail.findIndex((item) => this.text(item) === name);
      if (at < 0) trail.push(crumb);
      else trail[at] = crumb;
    }
    return trail;
  });

  /** This page: its record, its header's title, else the route's title or
   * the last route entry. */
  protected readonly here = computed(() => {
    const last = this.path().at(-1);
    return this.crumbs.currentLabel() ?? (last ? this.text(last) : undefined);
  });

  protected readonly trail = computed<readonly Crumb[]>(() => {
    const own = new Set([this.here(), this.page()?.title()]);
    return this.path().filter((crumb) => !own.has(this.text(crumb)));
  });
}
