import { ActionIcon } from './action-icon';
import {
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Message } from './messages';
import { LucideListFilter, LucideX } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { Preferences } from './preferences';

export interface ActiveFilter {
  key: string;
  label: string;
}

export interface ListFacet {
  readonly key: string;
  readonly label: string;
  readonly options: readonly { value: string; label: string; count?: number }[];
  readonly range?: {
    min: string;
    max: string;
    valid: (min: string, max: string) => boolean;
  };
}

@Component({
  selector: 'erp-filter-bar',
  styleUrl: './filter-bar-compact.css',
  imports: [ActionIcon, HlmButton, HlmInput, LucideListFilter, LucideX],
  // A chip row without chips takes no room (and no grid gap).
  host: {
    '[class.hidden]': 'chipsOnly() && !active().length && !facets().length',
    '[class.faceted]': 'facets().length > 0',
  },
  template: `
    @if (facets().length) {
      <svg lucideListFilter aria-hidden="true"></svg>
      @for (facet of facets(); track facet.key) {
        @if (facet.range; as range) {
          <details #bounds class="bounds" (toggle)="invalid.set(null)">
            <summary #trigger>{{ facet.label }}</summary>
            <form
              (submit)="
                $event.preventDefault();
                applyRange(facet, minimum.value, maximum.value, bounds, trigger)
              "
            >
              <label
                >{{ t()('classifiedMinimum')
                }}<input
                  #minimum
                  hlmInput
                  inputmode="decimal"
                  [value]="range.min"
                  maxlength="24"
                  required
                  (input)="invalid.set(null)"
              /></label>
              <label
                >{{ t()('classifiedMaximum')
                }}<input
                  #maximum
                  hlmInput
                  inputmode="decimal"
                  [value]="range.max"
                  maxlength="24"
                  required
                  (input)="invalid.set(null)"
              /></label>
              <button hlmBtn type="submit" [disabled]="disabled()">
                <erp-action-icon action="filter" />{{ t()('applyFilters') }}
              </button>
              @if (invalid() === facet.key) {
                <span role="alert">{{ t()('classifiedInvalidInterval') }}</span>
              }
            </form>
          </details>
        } @else {
          <select
            #choice
            [disabled]="disabled()"
            [attr.aria-label]="facet.label"
            (change)="choose(facet.key, choice)"
          >
            <option value="">{{ facet.label }}</option>
            @for (item of facet.options; track item.value) {
              <option [value]="item.value">
                {{ item.label
                }}{{ item.count == null ? '' : ' (' + item.count + ')' }}
              </option>
            }
          </select>
        }
      }
    }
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
          <button
            hlmBtn
            variant="outline"
            type="submit"
            [disabled]="disabled()"
          >
            <erp-action-icon action="filter" />
            {{ t()(applyLabel()) }}
          </button>
          <button
            #reset
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="disabled()"
            (click)="cleared.emit()"
          >
            <erp-action-icon action="reset" />
            {{ t()(clearLabel()) }}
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
              hlmBtn
              variant="secondary"
              type="button"
              [disabled]="disabled()"
              (click)="remove(filter.key)"
            >
              <span class="sr-only">{{ t()('removeFilter') }}:</span>
              {{ filter.label }}
              @if (facets().length) {
                <svg lucideX aria-hidden="true"></svg>
              }
            </button>
          </li>
        }
        @if (chipsOnly()) {
          <li>
            <button
              #reset
              hlmBtn
              variant="link"
              type="button"
              class="link"
              [disabled]="disabled()"
              (click)="clearChips()"
            >
              <erp-action-icon action="reset" />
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
    :host(.hidden) {
      display: none;
    }
    :host(.faceted) {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      color: var(--muted);
      min-inline-size: 0;
    }
    :host(.faceted) select {
      field-sizing: content;
      inline-size: auto;
      max-inline-size: 100%;
      font-size: 0.85rem;
      cursor: pointer;
    }
    :host(.faceted) .filter-chips {
      margin: 0;
    }
    :host(.faceted) .filter-chips button:not(.link) {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--accent);
      background: var(--accent-soft);
      border-color: var(--accent);
      font-size: 0.85rem;
    }

    details {
      position: relative;
    }

    details[open] {
      flex-basis: 100%;
    }
    .bounds summary {
      padding: var(--space-1) var(--space-2);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      font-size: 0.85rem;
      color: var(--ink);
      cursor: pointer;
    }
    .bounds form {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-2);
      padding-block: var(--space-2);
    }
    .bounds input {
      display: block;
      inline-size: 10ch;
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
  readonly facets = input<readonly ListFacet[]>([]);
  readonly chosen = output<{ key: string; value: string }>();
  readonly ranged = output<{ key: string; min: string; max: string }>();
  protected readonly invalid = signal<string | null>(null);
  protected applyRange(
    facet: ListFacet,
    min: string,
    max: string,
    bounds: HTMLDetailsElement,
    trigger: HTMLElement,
  ) {
    if (!facet.range?.valid(min, max)) {
      this.invalid.set(facet.key);
      return;
    }
    bounds.open = false;
    trigger.focus();
    this.ranged.emit({ key: facet.key, min, max });
  }
  readonly cleared = output<void>();
  readonly removed = output<string>();
  private readonly reset = viewChild<ElementRef<HTMLButtonElement>>('reset');
  private readonly choice = viewChild<ElementRef<HTMLSelectElement>>('choice');

  protected clearChips() {
    this.choice()?.nativeElement.focus();
    this.cleared.emit();
  }

  protected choose(key: string, select: HTMLSelectElement) {
    if (select.value) this.chosen.emit({ key, value: select.value });
    select.value = '';
  }

  protected remove(key: string) {
    if (this.active().length === 1 && this.choice())
      this.choice()?.nativeElement.focus();
    else this.reset()?.nativeElement.focus();
    this.removed.emit(key);
  }
}
