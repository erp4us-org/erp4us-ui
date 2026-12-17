import { Component, computed, inject, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { Preferences } from './preferences';

const sizes = [10, 20, 25, 50] as const;
export type PageSize = (typeof sizes)[number];

// Keep focus on the button even at the end of a list. The list owns its cursors.
@Component({
  selector: 'erp-page-stepper',
  imports: [
    HlmButton,
    HlmNativeSelectImports,
    LucideChevronLeft,
    LucideChevronRight,
  ],
  template: `
    <button
      hlmBtn
      variant="outline"
      size="icon-sm"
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
      hlmBtn
      variant="outline"
      size="icon-sm"
      type="button"
      [title]="nextLabel() || t()('catalogNext')"
      [attr.aria-label]="nextLabel() || t()('catalogNext')"
      [attr.aria-disabled]="!hasNext() || busy()"
      (click)="hasNext() && !busy() && next.emit()"
    >
      <svg lucideChevronRight aria-hidden="true"></svg>
    </button>
    @if (resizable()) {
      <label>
        {{ t()('perPage') }}
        <hlm-native-select
          selectClass="text-[inherit] min-h-(--control)"
          [value]="pageSize().toString()"
          [disabled]="busy()"
          (valueChange)="resize($event)"
        >
          @for (option of sizes; track option) {
            <option hlmNativeSelectOption [value]="option">
              {{ option }}
            </option>
          }
        </hlm-native-select>
      </label>
    }
  `,
  styles: `
    :host {
      display: flex;
      inline-size: 100%;
      min-inline-size: 0;
      border-block-start: var(--border-width) solid var(--edge);
      padding-block-start: var(--space-2);
      font-size: 0.875rem;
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
      font-size: inherit;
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
  readonly resizable = input(true);
  readonly pageSizeChange = output<PageSize>();
  readonly totalPages = input<number | null>(null);
  readonly complete = input.required<boolean>();
  readonly hasNext = input.required<boolean>();
  readonly nextLabel = input<string>();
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

  protected resize(value: string | null | undefined) {
    const size = sizes.find((option) => String(option) === value);
    if (size) this.pageSizeChange.emit(size);
  }
}
