import {
  Component,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LucideFilter, LucideRotateCcw, LucideX } from '@lucide/angular';
import type { Message } from './messages';
import { Preferences } from './preferences';

export interface ActiveFilter {
  key: string;
  label: string;
}

@Component({
  selector: 'erp-filter-bar',
  // A chip row without chips takes no room (and no grid gap).
  host: { '[class.hidden]': 'chipsOnly() && !active().length' },
  imports: [LucideFilter, LucideRotateCcw, LucideX],
  template: `
    @if (!chipsOnly()) {
      <div class="filter-bar">
        <ng-content select="[primary-filters]" />
        @if (additional()) {
          <details>
            <summary>{{ t()('additionalFilters') }}</summary>
            <ng-content select="[additional-filters]" />
          </details>
        }
        <ng-content select="[list-options]" />
        <div class="actions">
          <button type="submit" [disabled]="disabled()">
            <svg lucideFilter aria-hidden="true"></svg>{{ t()(applyLabel()) }}
          </button>
          <button
            #reset
            type="button"
            [disabled]="disabled()"
            (click)="cleared.emit()"
          >
            <svg lucideRotateCcw aria-hidden="true"></svg
            >{{ t()(clearLabel()) }}
          </button>
        </div>
      </div>
    }
    @if (active().length) {
      <ul
        class="filter-chips"
        role="list"
        [attr.aria-label]="t()('activeFilters')"
      >
        @for (filter of active(); track filter.key) {
          <li>
            <button
              type="button"
              [disabled]="disabled()"
              (click)="remove(filter.key)"
            >
              <svg lucideX aria-hidden="true"></svg>
              <span class="sr-only">{{ t()('removeFilter') }}:</span>
              {{ filter.label }}
            </button>
          </li>
        }
        @if (chipsOnly()) {
          <li>
            <button
              #reset
              type="button"
              class="link"
              [disabled]="disabled()"
              (click)="cleared.emit()"
            >
              {{ t()(clearLabel()) }}
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    details {
      position: relative;
    }

    details[open] {
      flex-basis: 100%;
    }

    .filter-chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      padding: 0;
      margin: var(--space-2) 0 0;
      list-style: none;
    }

    .filter-chips button {
      border-radius: var(--radius-lg);
    }
  `,
})
export class FilterBar {
  protected readonly t = inject(Preferences).t;
  readonly additional = input(false);
  // The central Workspace search owns the query and variables; the page lists what is applied.
  readonly chipsOnly = input(false);
  readonly disabled = input(false);
  readonly applyLabel = input<Message>('applyFilters');
  readonly clearLabel = input<Message>('catalogClear');
  readonly active = input<readonly ActiveFilter[]>([]);
  readonly cleared = output<void>();
  readonly removed = output<string>();
  private readonly reset = viewChild<ElementRef<HTMLButtonElement>>('reset');

  protected remove(key: string) {
    this.reset()?.nativeElement.focus();
    this.removed.emit(key);
  }
}
