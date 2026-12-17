import {
  afterRenderEffect,
  Component,
  ElementRef,
  inject,
  input,
  viewChildren,
} from '@angular/core';
import { ActivatedRoute, RouterLink, type Params } from '@angular/router';

export interface PageSectionLink {
  readonly fragment: string;
  readonly label: string;
}

const tabStyles = `
    :host {
      display: block;
      margin-block: var(--section-gap);
    }

    nav {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1);
      border-block-end: var(--border-width) solid var(--edge);
    }

    a {
      display: inline-flex;
      align-items: center;
      min-block-size: var(--control);
      padding-inline: var(--space-3);
      border-block-end: 2px solid transparent;
      color: var(--ink);
      text-decoration: none;
    }

    a:hover,
    a[aria-current] {
      background: var(--accent-soft);
    }

    a[aria-current] {
      border-block-end-color: var(--accent);
      font-weight: 600;
    }

    @media (max-width: 760px) {
      :host {
        min-inline-size: 0;
      }
      nav {
        flex-wrap: nowrap;
        overflow-x: auto;
        scroll-padding-inline: var(--space-1);
      }
      a {
        flex: none;
        min-block-size: 44px;
        white-space: nowrap;
        outline-offset: calc(-1 * var(--focus-width));
      }
    }
`;

@Component({
  selector: 'erp-page-tabs',
  imports: [RouterLink],
  template: `
    <nav [attr.aria-label]="label()">
      @for (section of sections(); track section.fragment) {
        <a
          #link
          [routerLink]="route()"
          [queryParams]="queryParams()"
          [fragment]="section.fragment"
          [attr.aria-current]="
            section.fragment === current() ? 'location' : null
          "
          >{{ section.label }}</a
        >
      }
    </nav>
  `,
  styles: tabStyles,
})
export class PageTabs {
  readonly label = input.required<string>();
  readonly route = input.required<readonly string[]>();
  readonly queryParams = input<Params>();
  readonly sections = input.required<readonly PageSectionLink[]>();
  readonly current = input<string | null>(null);
  private readonly links = viewChildren<ElementRef<HTMLAnchorElement>>('link');

  constructor() {
    // Other pages use these links as anchors and focus the destination itself.
    if (inject(ActivatedRoute).snapshot.data['sectionTabs'] !== true) return;
    let initial = true;
    afterRenderEffect(() => {
      const current = this.current();
      const index = this.sections().findIndex((s) => s.fragment === current);
      const link = this.links()[index]?.nativeElement;
      const strip = link?.parentElement;
      if (!link || !strip) return;
      // Leave the default overview at the record heading. A deep link needs
      // room for the facts above the strip to finish loading on short phones.
      if (strip.scrollWidth > strip.clientWidth && (!initial || index > 0)) {
        link.scrollIntoView({
          block: initial ? 'start' : 'nearest',
          inline: initial ? 'center' : 'nearest',
        });
      }
      initial = false;
    });
  }
}

export interface RecordTab {
  readonly id: string;
  readonly label: string;
  readonly route: readonly string[];
  readonly queryParams?: Params;
}

/** Text tabs for 2–4 views of one record, each on its own route. */
@Component({
  selector: 'erp-record-tabs',
  imports: [RouterLink],
  template: `
    <nav [attr.aria-label]="label()">
      @for (tab of tabs(); track tab.id) {
        <a
          [routerLink]="tab.route"
          [queryParams]="tab.queryParams"
          [attr.aria-current]="tab.id === current() ? 'page' : null"
          >{{ tab.label }}</a
        >
      }
    </nav>
  `,
  styles: tabStyles,
})
export class RecordTabs {
  readonly label = input.required<string>();
  readonly tabs = input.required<readonly RecordTab[]>();
  readonly current = input<string | null>(null);
}
