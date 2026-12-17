import { NgComponentOutlet } from '@angular/common';
import { Component, input, type Type } from '@angular/core';
import { LucideCheck, LucideLock, LucideMinus } from '@lucide/angular';

/** Both process bars use the same symbol. The fill marks the location;
 * the separate badge reflects only the recorded state. */
@Component({
  selector: 'erp-process-marker',
  imports: [LucideCheck, LucideLock, LucideMinus, NgComponentOutlet],
  host: {
    'aria-hidden': 'true',
    '[class.here]': 'here()',
    '[attr.data-state]': 'state() ?? null',
  },
  template: `
    <ng-container *ngComponentOutlet="icon()" />
    @switch (state()) {
      @case ('done') {
        <svg lucideCheck class="badge"></svg>
      }
      @case ('blocked') {
        <svg lucideLock class="badge"></svg>
      }
      @case ('unavailable') {
        <svg lucideMinus class="badge"></svg>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      flex: none;
      display: grid;
      place-items: center;
      inline-size: 1.6rem;
      block-size: 1.6rem;
      border: var(--border-width) solid var(--edge-strong);
      border-radius: 50%;
      background: var(--surface);
      color: var(--muted);
    }
    .badge {
      position: absolute;
      inset-block-end: -0.35rem;
      inset-inline-end: -0.4rem;
      inline-size: 0.75rem;
      block-size: 0.75rem;
      padding: 0.1rem;
      border-radius: 50%;
      border: 2px solid var(--surface);
      box-sizing: content-box;
      stroke-width: 3.5;
      background: var(--muted);
      color: var(--surface);
    }
    :host([data-state='done']) {
      border-color: var(--accent);
      color: var(--accent);
    }
    :host([data-state='done']) .badge {
      background: var(--accent);
      color: var(--on-accent);
    }
    :host([data-state='blocked']) {
      border-color: var(--warning);
      color: var(--warning);
    }
    :host([data-state='blocked']) .badge {
      background: var(--warning);
    }
    :host([data-state='optional']),
    :host([data-state='unavailable']) {
      border-style: dashed;
    }
    :host([data-state='unavailable']) {
      opacity: 0.7;
    }
    :host(.here) {
      border-color: var(--accent);
      background: var(--accent);
      color: var(--on-accent);
    }
    :host(.here) .badge {
      border-color: var(--accent-soft);
    }
  `,
})
export class ProcessMarker {
  readonly icon = input.required<Type<unknown>>();
  readonly here = input(false);
  readonly state = input<
    'done' | 'current' | 'open' | 'optional' | 'blocked' | 'unavailable'
  >();
}
