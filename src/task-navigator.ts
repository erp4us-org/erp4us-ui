import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  type Type,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { LucideCheck, LucideLock, LucideMinus } from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { Message } from './messages';
import { LayoutPreview } from './layout-preview';
import { Preferences } from './preferences';
import { Values } from './values';

// Owner-backed state of one step for this record, as on the process bar.
// `open` means the owner reports it as not done yet; absent means unknown.
export type TaskState =
  'done' | 'open' | 'optional' | 'blocked' | 'unavailable';

// A command the page runs when the step is the current one.
export interface StepAction {
  readonly id: string;
  readonly label: string;
  // Text only: icons belong to the step, not to its commands.
  // The step's main command is filled; alternatives are outlined.
  readonly primary?: boolean;
  readonly disabled?: boolean;
}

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
  // Offered only at the current step; the page handles `(act)`.
  readonly actions?: readonly StepAction[];
  // Who recorded a done step and when (an owner instant, shown local).
  readonly done?: { readonly at: string; readonly by?: string } | null;
  // The business phase the step belongs to, e.g. the process bar's
  // "Quotation". Layout preview B folds finished phases into one line.
  readonly phase?: string;
}

// One row of the list: a step, or (layout preview B) a finished phase.
type Row =
  | { readonly kind: 'task'; readonly id: string; readonly task: WorkTask }
  | {
      readonly kind: 'phase';
      readonly id: string;
      readonly label: string;
      readonly tasks: readonly WorkTask[];
    };

const stateText: Record<TaskState, Message> = {
  done: 'taskComplete',
  open: 'taskOpen',
  optional: 'taskOptional',
  blocked: 'taskBlocked',
  unavailable: 'taskUnavailable',
};

/**
 * Vertical bar = the detail process within one page: the work steps of this
 * record (e.g. create, issue, customer decision, order draft) with icons,
 * state and the current step's commands. The horizontal erp-process-strip is
 * the coarse business flow around the record. Both are generic: pages pass
 * steps and the current position. Pages with one work step show no bar.
 * Content projected into the navigator is the current step's open panel
 * (e.g. a confirmation form). On a phone it collapses to "Step 2 of 4: …".
 */
@Component({
  selector: 'erp-task-navigator',
  imports: [
    LucideCheck,
    LucideLock,
    LucideMinus,
    HlmButtonImports,
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
  ],
  template: `
    @if (tasks().length > 1) {
      <nav [attr.aria-label]="label()">
        <button
          hlmBtn
          variant="ghost"
          size="sm"
          type="button"
          class="-ms-2 h-auto min-h-8 max-w-full justify-start text-start font-semibold whitespace-normal aria-expanded:bg-transparent @max-4xl:ms-0 @max-4xl:min-h-11 @max-4xl:w-full @max-4xl:justify-between @max-4xl:border @max-4xl:border-border @max-4xl:bg-card @max-4xl:text-[1rem]"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="id() + '-list'"
          (click)="open.set(!open())"
        >
          <span [id]="id() + '-heading'">{{
            open() ? label() : summary()
          }}</span>
          <span class="sr-only">{{ open() ? '' : ' · ' + label() }}</span>
        </button>
        @if (!open() && currentTask(); as task) {
          <ng-container
            *ngTemplateOutlet="work; context: { $implicit: task }"
          />
        }
        <ol
          role="list"
          class="m-0 mt-1 grid list-none gap-2 p-0"
          [id]="id() + '-list'"
          [hidden]="!open()"
        >
          @for (row of rows(); track row.id) {
            <li [class]="rowClass">
              @if (row.kind === 'task') {
                <ng-container
                  *ngTemplateOutlet="step; context: { $implicit: row.task }"
                />
              } @else {
                @let shown = unfolded().has(row.id);
                @let last = row.tasks.at(-1)?.done;
                <span
                  aria-hidden="true"
                  class="relative z-1 grid size-7 place-items-center rounded-full border border-primary bg-card text-primary [&>svg]:size-4"
                >
                  <svg lucideCheck></svg>
                </span>
                <div
                  class="flex min-h-7 min-w-0 flex-col justify-center text-sm"
                >
                  <button
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    type="button"
                    class="-ms-2 h-auto min-h-7 max-w-full justify-start gap-1 px-2 text-start whitespace-normal"
                    [attr.aria-expanded]="shown"
                    [attr.aria-controls]="id() + '-' + row.id"
                    (click)="unfold(row.id)"
                  >
                    <span class="font-semibold">{{ row.label }}</span>
                    <span class="sr-only">· {{ states().done }}</span>
                    <span class="font-normal text-muted-foreground"
                      >· {{ stepCount(row.tasks.length) }}</span
                    >
                  </button>
                  @if (last) {
                    <span class="text-xs text-muted-foreground">
                      <time [attr.datetime]="last.at">{{
                        format().instant(last.at)
                      }}</time>
                      @if (last.by) {
                        · {{ last.by }}
                      }
                    </span>
                  }
                  <ol
                    role="list"
                    class="m-0 mt-2 grid list-none gap-2 p-0"
                    [id]="id() + '-' + row.id"
                    [hidden]="!shown"
                  >
                    @for (task of row.tasks; track task.id) {
                      <li [class]="rowClass">
                        <ng-container
                          *ngTemplateOutlet="step; context: { $implicit: task }"
                        />
                      </li>
                    }
                  </ol>
                </div>
              }
            </li>
          }
        </ol>
      </nav>
    }
    <ng-template #step let-task>
      @let here = task.id === current();
      @let state = stateOf(task);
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
      <div class="flex min-h-7 min-w-0 flex-col justify-center text-sm">
        <span [class.font-semibold]="here">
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
              [class.text-muted-foreground]="state === 'unavailable'"
              [attr.aria-current]="here ? 'step' : null"
              >{{ task.label }}</span
            >
          }
          @if (state) {
            <span
              [class]="
                state === 'optional'
                  ? 'ms-1 text-xs font-normal text-muted-foreground'
                  : 'sr-only'
              "
            >
              {{ states()[state] }}</span
            >
          }
        </span>
        @if (state === 'done' && task.done; as done) {
          <span class="text-xs text-muted-foreground">
            <time [attr.datetime]="done.at">{{
              format().instant(done.at)
            }}</time>
            @if (done.by) {
              · {{ done.by }}
            }
          </span>
        }
        @if (here && open()) {
          <ng-container
            *ngTemplateOutlet="work; context: { $implicit: task }"
          />
        }
      </div>
    </ng-template>
    <ng-template #work let-task>
      @if (task.actions?.length) {
        <div class="mt-2 flex flex-wrap gap-2">
          @for (action of task.actions; track action.id) {
            <button
              hlmBtn
              size="sm"
              type="button"
              [variant]="action.primary ? 'default' : 'outline'"
              [disabled]="action.disabled"
              (click)="act.emit(action.id)"
            >
              {{ action.label }}
            </button>
          }
        </div>
      }
      <div
        class="mt-2 min-w-0 text-sm empty:hidden [&_[data-slot=button]]:h-auto [&_[data-slot=button]]:min-h-8 [&_[data-slot=button]]:text-start [&_[data-slot=button]]:whitespace-normal"
      >
        <ng-content />
      </div>
    </ng-template>
  `,
})
export class TaskNavigator {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly tasks = input.required<readonly WorkTask[]>();
  readonly current = input<string>();
  // Narrow layouts start collapsed; the button reopens the list.
  readonly expanded = input(true);
  readonly act = output<string>();
  protected readonly open = linkedSignal(() => this.expanded());
  private readonly compact = inject(LayoutPreview).compact;
  // Finished phases the user unfolded (layout preview B).
  protected readonly unfolded = signal<ReadonlySet<string>>(new Set());
  protected readonly rowClass =
    'relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2 not-last:after:absolute not-last:after:start-3.5 not-last:after:top-7 not-last:after:-bottom-2 not-last:after:border-s not-last:after:border-muted-foreground/40';
  // Variant A lists every step. Variant B keeps the steps of the current
  // phase in full and folds each finished phase into one line; steps
  // without a phase that are done before the current one fold together.
  protected readonly rows = computed<readonly Row[]>(() => {
    const tasks = this.tasks();
    const single = (task: WorkTask): Row => ({
      kind: 'task',
      id: task.id,
      task,
    });
    if (!this.compact()) return tasks.map(single);
    const at = tasks.findIndex((task) => task.id === this.current());
    const runs: { key: string | undefined; tasks: WorkTask[] }[] = [];
    tasks.forEach((task, index) => {
      const key =
        task.phase ??
        (task.state === 'done' && (at < 0 || index < at) ? '' : undefined);
      const run = runs.at(-1);
      if (run && key !== undefined && run.key === key) run.tasks.push(task);
      else runs.push({ key, tasks: [task] });
    });
    return runs.flatMap(({ key, tasks: run }): Row[] => {
      const finished =
        key !== undefined &&
        run.every(
          (task) => task.state === 'done' && task.id !== this.current(),
        ) &&
        (key !== '' || run.length > 1);
      return finished
        ? [
            {
              kind: 'phase',
              id: `phase-${run[0].id}`,
              label: key || this.t()('taskComplete'),
              tasks: run,
            },
          ]
        : run.map(single);
    });
  });
  private readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly currentTask = computed(() =>
    this.tasks().find((task) => task.id === this.current()),
  );
  // "Step 2 of 4: Issue", or the list's name where no step is current.
  protected readonly summary = computed(() => {
    const tasks = this.tasks();
    const at = tasks.findIndex((task) => task.id === this.current());
    return at < 0
      ? this.label()
      : this.t()('processStepOf')
          .replace('{step}', `${at + 1}`)
          .replace('{count}', `${tasks.length}`)
          .replace('{label}', tasks[at].label);
  });

  // Typed access for the step template, whose context is untyped.
  protected stateOf(task: WorkTask): TaskState | undefined {
    return task.state;
  }

  protected unfold(id: string) {
    this.unfolded.update((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected stepCount(count: number) {
    return count === 1
      ? this.t()('taskPhaseStep')
      : this.t()('taskPhaseSteps').replace('{count}', `${count}`);
  }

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
