import { NgComponentOutlet } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  type Type,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import {
  LucideCheck,
  LucideChevronDown,
  LucideListChecks,
  LucideLock,
  LucideMinus,
} from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { Message } from './messages';
import { Preferences } from './preferences';

// Owner-backed state of one step for this record, as on the process bar.
// `open` means the owner reports it as not done yet; absent means unknown.
export type TaskState =
  'done' | 'open' | 'optional' | 'blocked' | 'unavailable';

export interface WorkTask {
  readonly id: string;
  readonly label: string;
  // The step's icon; matching steps use the process bar's icon.
  readonly icon: Type<unknown>;
  // A fragment on the current page or a route; absent when unavailable.
  readonly fragment?: string;
  readonly route?: readonly string[];
  readonly queryParams?: Params;
  readonly state?: TaskState;
}

const stateText: Record<TaskState, Message> = {
  done: 'taskComplete',
  open: 'taskOpen',
  optional: 'taskOptional',
  blocked: 'taskBlocked',
  unavailable: 'taskUnavailable',
};

/**
 * Vertical step navigator (erp4us#512), the upright sibling of
 * erp-process-strip: pages pass the steps and the current position. Icons
 * and badges carry the state the way the process bar does; the words stay
 * for screen readers, and only "optional" is also written out.
 */
@Component({
  selector: 'erp-task-navigator',
  imports: [
    LucideCheck,
    LucideChevronDown,
    LucideListChecks,
    LucideLock,
    LucideMinus,
    HlmButtonImports,
    NgComponentOutlet,
    RouterLink,
  ],
  template: `
    <nav [attr.aria-labelledby]="id() + '-heading'">
      <button
        hlmBtn
        variant="ghost"
        size="sm"
        type="button"
        class="-ms-2 font-semibold"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="id() + '-list'"
        (click)="open.set(!open())"
      >
        <svg lucideListChecks aria-hidden="true"></svg>
        <span [id]="id() + '-heading'">{{ label() }}</span>
        <svg
          lucideChevronDown
          aria-hidden="true"
          class="text-muted-foreground transition-transform"
          [class.-rotate-90]="!open()"
        ></svg>
      </button>
      <ol
        role="list"
        class="m-0 mt-1 grid list-none gap-2 p-0"
        [id]="id() + '-list'"
        [hidden]="!open()"
      >
        @for (task of tasks(); track task.id) {
          @let here = task.id === current();
          @let state = task.state;
          <li
            class="relative grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-2 not-first:before:absolute not-first:before:start-3.5 not-first:before:-top-2 not-first:before:h-2 not-first:before:border-s not-first:before:border-muted-foreground/40"
          >
            <span
              aria-hidden="true"
              class="relative z-1 grid size-7 place-items-center rounded-full border bg-card text-muted-foreground [&>svg:first-child]:size-4"
              [class]="here ? here_ : state ? marks[state] : ''"
            >
              <ng-container *ngComponentOutlet="task.icon" />
              @switch (state) {
                @case ('done') {
                  <svg lucideCheck [class]="badge"></svg>
                }
                @case ('blocked') {
                  <svg lucideLock [class]="badge"></svg>
                }
                @case ('unavailable') {
                  <svg lucideMinus [class]="badge"></svg>
                }
              }
            </span>
            <span class="min-w-0 text-sm" [class.font-semibold]="here">
              @if (state !== 'unavailable' && (task.route || task.fragment)) {
                <a
                  [class.text-primary]="here"
                  [routerLink]="task.route ?? []"
                  [queryParams]="task.route ? task.queryParams : undefined"
                  [queryParamsHandling]="task.route ? null : 'preserve'"
                  [fragment]="task.fragment"
                  [attr.aria-current]="here ? 'step' : null"
                  (click)="reveal(task)"
                  >{{ task.label }}</a
                >
              } @else {
                <span
                  class="text-muted-foreground"
                  [attr.aria-current]="here ? 'step' : null"
                  >{{ task.label }}</span
                >
              }
              @if (state) {
                <span
                  [class]="
                    state === 'optional'
                      ? 'ms-1 text-xs text-muted-foreground'
                      : 'sr-only'
                  "
                >
                  {{ states()[state] }}</span
                >
              }
            </span>
          </li>
        }
      </ol>
    </nav>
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

  protected readonly here_ =
    'border-primary bg-primary text-primary-foreground';
  protected readonly marks: Record<TaskState, string> = {
    done: 'border-primary text-primary',
    open: '',
    optional: 'border-dashed',
    blocked: 'border-warning',
    unavailable: 'border-dashed opacity-70',
  };
  protected readonly badge =
    'absolute -end-1 -bottom-1 size-3 rounded-full border border-current bg-card p-px';
  protected readonly states = computed(() => {
    const t = this.t();
    return Object.fromEntries(
      Object.entries(stateText).map(([key, message]) => [key, t(message)]),
    ) as Record<TaskState, string>;
  });
}
