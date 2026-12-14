import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { LucideMoveHorizontal } from '@lucide/angular';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-table-scroll',
  imports: [LucideMoveHorizontal],
  template: `
    @if (overflowing()) {
      <p class="scroll-hint" [id]="labelledBy() + '-scroll-hint'">
        <svg lucideMoveHorizontal aria-hidden="true"></svg>
        {{ t()('tableScrollHint') }}
      </p>
    }
    <div
      #scrollport
      class="scrollport"
      [attr.role]="overflowing() ? 'region' : null"
      [attr.aria-labelledby]="overflowing() ? labelledBy() : null"
      [attr.aria-describedby]="
        overflowing() ? labelledBy() + '-scroll-hint' : null
      "
      [attr.tabindex]="overflowing() ? 0 : null"
      (focusin)="revealFocusedControl($event)"
    >
      <ng-content select="table" />
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .scrollport {
      overflow-x: auto;
      /* Contain absolutely positioned descendants, such as visually hidden
         header text, so they scroll with the table instead of widening the
         page. */
      position: relative;
    }
    .scrollport:focus-visible {
      outline-offset: calc(-1 * var(--focus-width));
    }
    .scroll-hint {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-block-end: var(--space-2);
      font-size: 0.85rem;
    }
  `,
})
export class TableScroll {
  readonly labelledBy = input.required<string>();
  protected readonly t = inject(Preferences).t;
  protected readonly overflowing = signal(false);
  private readonly scrollport =
    viewChild.required<ElementRef<HTMLDivElement>>('scrollport');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const scrollport = this.scrollport().nativeElement;
      const observer = new ResizeObserver(() => {
        this.overflowing.set(scrollport.scrollWidth > scrollport.clientWidth);
      });
      observer.observe(scrollport);
      const table = scrollport.querySelector('table');
      if (table) observer.observe(table);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected revealFocusedControl(event: FocusEvent) {
    // Native focus scrolling can leave a partly visible control clipped.
    if (
      this.overflowing() &&
      event.target instanceof HTMLElement &&
      event.target !== event.currentTarget &&
      event.target.matches(':focus-visible')
    ) {
      event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
}
