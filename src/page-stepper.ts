import { Component, computed, inject, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { Preferences } from './preferences';

const sizes = [10, 20, 25, 50] as const;
export type PageSize = (typeof sizes)[number];

// Keep focus on the button even at the end of a list. The list owns its cursors.
@Component({
  selector: 'erp-page-stepper',
  imports: [LucideChevronLeft, LucideChevronRight],
  template: `
    <button
      type="button"
      [title]="t()('catalogPrevious')"
      [attr.aria-label]="t()('catalogPrevious')"
      [attr.aria-disabled]="!hasPrevious()"
      (click)="hasPrevious() && previous.emit()"
    >
      <svg lucideChevronLeft aria-hidden="true"></svg>
    </button>
    <span aria-current="page" aria-live="polite">
      {{ t()('catalogPage') }} {{ page() }}
      @if (pages(); as total) {
        {{ t()('pageOf') }} {{ total }}
      }
    </span>
    <button
      type="button"
      [title]="t()('catalogNext')"
      [attr.aria-label]="t()('catalogNext')"
      [attr.aria-disabled]="!hasNext() || busy()"
      (click)="hasNext() && !busy() && next.emit()"
    >
      <svg lucideChevronRight aria-hidden="true"></svg>
    </button>
    <label>
      {{ t()('perPage') }}
      <select #size (change)="resize(size.value)">
        @for (option of sizes; track option) {
          <option [selected]="option === pageSize()" [value]="option">
            {{ option }}
          </option>
        }
      </select>
    </label>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-2);
      font-variant-numeric: tabular-nums;
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0 0 0 auto;
      font-weight: 400;
    }
    select {
      inline-size: auto;
      padding-inline: var(--space-2);
    }
    button {
      min-inline-size: var(--control);
      padding: 0;
    }
    button[aria-disabled='true'] {
      color: var(--muted);
      border-color: var(--edge);
      cursor: default;
    }
  `,
})
export class PageStepper {
  protected readonly t = inject(Preferences).t;
  protected readonly sizes = sizes;
  readonly page = input.required<number>();
  readonly pageSize = input.required<PageSize>();
  readonly pageSizeChange = output<PageSize>();
  readonly totalPages = input<number | null>(null);
  readonly complete = input.required<boolean>();
  readonly hasNext = input.required<boolean>();
  // A continuation alone says nothing about the number of remaining pages.
  protected readonly pages = computed(
    () =>
      this.totalPages() ??
      (this.complete() && !this.hasNext() ? this.page() : null),
  );
  readonly busy = input(false);
  protected readonly hasPrevious = computed(
    () => this.page() > 1 && !this.busy(),
  );
  readonly previous = output<void>();
  readonly next = output<void>();

  protected resize(value: string) {
    const size = sizes.find((option) => String(option) === value);
    if (size) this.pageSizeChange.emit(size);
  }
}
