import { Component, inject, input, output } from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { LucideX } from '@lucide/angular';
import { Preferences } from './preferences';
import type { Message } from './messages';

export interface Crumb {
  readonly label: Message;
  readonly route: string;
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
    <div class="page-heading">
      <div>
        @if (crumbs().length) {
          <nav class="crumbs" [attr.aria-label]="t()('breadcrumbs')">
            <ol>
              @for (item of crumbs(); track $index) {
                <li>
                  <a
                    [routerLink]="item.route"
                    [queryParams]="item.queryParams"
                    [fragment]="item.fragment"
                    >{{ t()(item.label) }}</a><span aria-hidden="true"> /</span>
                </li>
              }
            </ol>
          </nav>
        }
        <h1>{{ title() }}</h1>
        @if (description()) {
          <p>{{ description() }}</p>
        }
      </div>
      <div class="actions"><ng-content /></div>
    </div>
  `,
})
export class PageHeading {
  readonly title = input.required<string>();
  readonly description = input<string>();
  readonly crumbs = input<readonly Crumb[]>([]);
  readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-section',
  template: `<section
    [class.card]="!divided()"
    [class.record-section]="divided()"
  >
    <h2>{{ title() }}</h2>
    <ng-content />
  </section>`,
})
export class Section {
  readonly title = input.required<string>();
  readonly divided = input(false);
}

@Component({
  selector: 'section[erpListPanel]',
  host: { class: 'card' },
  template: `<h2 [id]="headingId()">{{ title() }}</h2>
    <ng-content />`,
  styles: `
    :host {
      display: grid;
      gap: var(--section-gap);
      min-inline-size: 0;
    }

    h2 {
      margin: 0;
    }
  `,
})
export class ListPanel {
  readonly headingId = input.required<string>();
  readonly title = input.required<string>();
}

@Component({
  selector: 'erp-status-label',
  host: { '[attr.data-tone]': 'tone()' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: inline-block;
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
      background: var(--nav);
      padding: 0 var(--space-2);
      font-size: 0.9em;
      font-weight: 600;
    }
    :host([data-tone='success']) {
      color: var(--success);
    }
    :host([data-tone='warning']) {
      color: var(--warning);
    }
    :host([data-tone='error']) {
      color: var(--error);
    }
  `,
})
export class StatusLabel {
  readonly tone = input<'neutral' | 'success' | 'warning' | 'error'>('neutral');
}

@Component({
  selector: 'section[erpContextPanel]',
  imports: [LucideX],
  host: { '[attr.aria-labelledby]': 'headingId()' },
  template: `<div class="panel-heading">
      <h2 [id]="headingId()">{{ title() }}</h2>
      <button type="button" (click)="dismissed.emit()">
        <svg lucideX aria-hidden="true"></svg>{{ closeLabel() }}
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
  template: `<div role="status" class="feedback" [class]="tone()">
    @if (message()) {
      {{ message() }}
    }
  </div>`,
})
export class Feedback {
  readonly message = input('');
  readonly tone = input<'neutral' | 'success' | 'error'>('neutral');
}
