import { Component, input } from '@angular/core';
import { RouterLink, type Params } from '@angular/router';

export interface PageSectionLink {
  readonly fragment: string;
  readonly label: string;
}

@Component({
  selector: 'erp-page-tabs',
  imports: [RouterLink],
  template: `
    <nav [attr.aria-label]="label()">
      @for (section of sections(); track section.fragment) {
        <a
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
  styles: `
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
  `,
})
export class PageTabs {
  readonly label = input.required<string>();
  readonly route = input.required<readonly string[]>();
  readonly queryParams = input<Params>();
  readonly sections = input.required<readonly PageSectionLink[]>();
  readonly current = input<string | null>(null);
}
