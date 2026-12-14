import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import {
  LucideChevronDown,
  LucideChevronRight,
  LucideListChecks,
} from '@lucide/angular';
import type { Message } from './messages';
import { Preferences } from './preferences';

// Owner-backed state of one task for this record. `open` means the owner
// reports the task as not done yet; absent means nothing is known.
export type TaskState =
  'complete' | 'open' | 'optional' | 'blocked' | 'unavailable';

export interface WorkTask {
  readonly id: string;
  readonly label: string;
  // A fragment on the current page or a route; absent when unavailable.
  readonly fragment?: string;
  readonly route?: readonly string[];
  readonly queryParams?: Params;
  readonly state?: TaskState;
}

const stateText: Record<TaskState, Message> = {
  complete: 'taskComplete',
  open: 'taskOpen',
  optional: 'taskOptional',
  blocked: 'taskBlocked',
  unavailable: 'taskUnavailable',
};

/**
 * Vertical task navigator (erp4us#512): free navigation between the sections
 * of one record, not a wizard. Every state has a text and a marker shape, so
 * colour is never the only signal. It collapses behind one button.
 */
@Component({
  selector: 'erp-task-navigator',
  imports: [
    LucideChevronDown,
    LucideChevronRight,
    LucideListChecks,
    RouterLink,
  ],
  template: `
    <nav [attr.aria-labelledby]="id() + '-heading'">
      <button
        type="button"
        class="toggle"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="id() + '-list'"
        (click)="open.set(!open())"
      >
        <svg lucideListChecks aria-hidden="true"></svg>
        <span [id]="id() + '-heading'">{{ label() }}</span>
        @if (open()) {
          <svg lucideChevronDown aria-hidden="true" class="chevron"></svg>
        } @else {
          <svg lucideChevronRight aria-hidden="true" class="chevron"></svg>
        }
      </button>
      <ol role="list" [id]="id() + '-list'" [hidden]="!open()">
        @for (task of tasks(); track task.id) {
          @let here = task.id === current();
          <li [attr.data-state]="task.state ?? null" [class.here]="here">
            <span class="marker" aria-hidden="true"></span>
            @if (
              task.state !== 'unavailable' && (task.route || task.fragment)
            ) {
              <a
                [routerLink]="task.route ?? []"
                [queryParams]="task.route ? task.queryParams : undefined"
                [queryParamsHandling]="task.route ? null : 'preserve'"
                [fragment]="task.fragment"
                [attr.aria-current]="here ? 'step' : null"
                (click)="reveal(task)"
                >{{ task.label }}</a
              >
            } @else {
              <span [attr.aria-current]="here ? 'step' : null">{{
                task.label
              }}</span>
            }
            @if (task.state) {
              <small class="state">{{ states()[task.state] }}</small>
            }
          </li>
        }
      </ol>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      border: 0;
      background: none;
      padding: 0;
      min-block-size: var(--control);
      font-weight: 600;
      color: inherit;
    }
    .chevron {
      inline-size: 1rem;
      block-size: 1rem;
      color: var(--muted);
    }
    ol {
      list-style: none;
      margin: var(--space-2) 0 0;
      padding: 0;
    }
    li {
      position: relative;
      display: grid;
      grid-template-columns: 1.25rem 1fr;
      column-gap: var(--space-2);
      align-items: center;
      min-block-size: 2.5rem;
    }
    /* Thin rail between markers. */
    li + li::before {
      content: '';
      position: absolute;
      inset-inline-start: calc(0.625rem - var(--border-width) / 2);
      inset-block: -1.25rem 50%;
      border-inline-start: var(--border-width) solid var(--edge-strong);
    }
    .marker {
      position: relative;
      z-index: 1;
      inline-size: 1.25rem;
      block-size: 1.25rem;
      border: var(--border-width) solid var(--edge-strong);
      border-radius: 50%;
      background: var(--surface);
      grid-row: span 2;
    }
    li[data-state='complete'] .marker {
      border-color: var(--accent);
      background: var(--accent);
    }
    li[data-state='complete'] .marker::after {
      content: '';
      position: absolute;
      inset: 0.25rem 0.4rem 0.35rem;
      border: solid var(--on-accent);
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
    li[data-state='optional'] .marker {
      border-style: dashed;
    }
    li[data-state='blocked'] .marker {
      border-color: var(--warning);
      border-radius: var(--radius-sm);
    }
    li[data-state='unavailable'] .marker {
      border: 0;
      background: none;
    }
    li[data-state='unavailable'] .marker::after {
      content: '';
      position: absolute;
      inset: 50% 0.15rem auto;
      border-block-start: 2px solid var(--muted);
    }
    li.here .marker {
      box-shadow: 0 0 0 3px var(--accent-soft);
      border-color: var(--accent);
    }
    li.here:not([data-state='complete']) .marker::before {
      content: '';
      position: absolute;
      inset: 0.25rem;
      border-radius: 50%;
      background: var(--accent);
    }
    li.here a,
    li.here span {
      font-weight: 600;
    }
    .state {
      grid-column: 2;
      color: var(--muted);
      font-size: 0.8rem;
    }
    li[data-state='unavailable'] > span {
      color: var(--muted);
    }
  `,
})
export class TaskNavigator {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly tasks = input.required<readonly WorkTask[]>();
  readonly current = input<string>();
  // Narrow layouts start collapsed; the button reopens the list.
  readonly expanded = input(true);
  protected readonly open = linkedSignal(() => this.expanded());
  private readonly t = inject(Preferences).t;

  // The router does not scroll to fragments; move to the section and its
  // heading so keyboard users continue there.
  protected reveal(task: WorkTask) {
    if (task.route || !task.fragment) return;
    const fragment = task.fragment;
    setTimeout(() => {
      const target = document.getElementById(fragment);
      if (!target) return;
      target.scrollIntoView({ block: 'start' });
      if (!target.hasAttribute('tabindex'))
        target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  }

  protected readonly states = computed(() => {
    const t = this.t();
    return Object.fromEntries(
      Object.entries(stateText).map(([key, message]) => [key, t(message)]),
    ) as Record<TaskState, string>;
  });
}
