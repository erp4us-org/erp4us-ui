import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  Injectable,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideCalendar, LucideChevronRight } from '@lucide/angular';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmCollapsibleImports } from '@spartan-ng/helm/collapsible';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmItemImports } from '@spartan-ng/helm/item';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import type { OwnerRead } from './owner-client';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { recordTitle } from './record-texts';
import { Feedback } from './ui';
import { Values } from './values';
import {
  readTasks,
  releaseTask,
  saveAbsence,
  takeOverTask,
  taskIcon,
  taskLink,
  taskSources,
  type Absence,
  type TaskList,
  type TaskSource,
  type WorkTask,
} from './workspace-tasks-api';

const today = () => new Date().toISOString().slice(0, 10);

export const personInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** One read of the caller's tasks per scope, shared by the start page, the
 * account menu and the Today counts. Registry's workspace serves it, so it
 * follows the same runtime switch as the saved list preferences. */
@Injectable({ providedIn: 'root' })
export class WorkspaceTasksFeed {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly attempt = signal(0);
  readonly enabled = computed(
    () => !!this.identity.available()?.workspacePreferences,
  );
  private readonly scope = computed(() => {
    if (!this.enabled() || !this.api.freshCredential()) return null;
    const query = recordScopeQuery(this.api.grant());
    return query
      ? { query, key: JSON.stringify([this.api.scopedContext(), query]) }
      : null;
  });
  private readonly state = signal<{
    key: string | null;
    attempt: number;
    read: OwnerRead<TaskList> | null;
  }>({ key: null, attempt: -1, read: null });

  /** The last answer for this scope; kept while a refresh runs. */
  readonly read = computed(() => {
    const state = this.state();
    return state.key && state.key === this.scope()?.key ? state.read : null;
  });
  readonly list = computed(() => {
    const read = this.read();
    return read?.kind === 'ok' ? read.value : null;
  });
  readonly loading = computed(
    () =>
      !!this.scope() &&
      (this.state().attempt !== this.attempt() || !this.read()),
  );
  readonly shared = computed(() => this.list()?.shared ?? false);
  readonly me = computed(() => this.list()?.me ?? null);
  /** Sources this list covers completely: Today leaves their counts out. */
  readonly covered = computed((): ReadonlySet<TaskSource> => {
    const list = this.list();
    return new Set(
      list ? taskSources.filter((s) => !list.incomplete.includes(s)) : [],
    );
  });
  readonly scopeQuery = computed(() => this.scope()?.query ?? null);

  constructor() {
    effect((cleanup) => {
      const scope = this.scope();
      const attempt = this.attempt();
      if (!scope || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      const headers = untracked(() => this.api.requestHeaders());
      void readTasks({ headers, signal: controller.signal }).then((read) => {
        if (controller.signal.aborted) return;
        this.state.set({ key: scope.key, attempt, read });
      });
    });
  }

  reload() {
    this.attempt.update((n) => n + 1);
  }

  call() {
    return {
      headers: this.api.requestHeaders(),
      signal: AbortSignal.timeout(15000),
    };
  }
}

/** "Abwesend bis …" for oneself (account menu) or, by an administrator, for
 * a member (user administration). The day is optional. */
@Component({
  selector: 'erp-absence-dialog',
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmDialogImports,
    HlmInputImports,
    HlmLabelImports,
    ReactiveFormsModule,
  ],
  template: `
    <hlm-dialog #dialog (closed)="notice.set(null)">
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        class="sm:max-w-md"
        [closeLabel]="t()('shellClose')"
      >
        <hlm-dialog-header>
          <h2 hlmDialogTitle>
            {{
              person()
                ? t()('absenceTitleFor').replace('{name}', person()!.name)
                : t()('absenceTitle')
            }}
          </h2>
          <p hlmDialogDescription>
            {{
              person()
                ? t()('absenceHelpFor').replace('{name}', person()!.name)
                : t()('absenceHelp')
            }}
          </p>
        </hlm-dialog-header>
        <form
          id="absence-form"
          class="grid gap-1.5"
          (submit)="$event.preventDefault(); save(true, ctx)"
        >
          <label hlmLabel for="absence-until">{{ t()('absenceUntil') }}</label>
          <input
            hlmInput
            id="absence-until"
            type="date"
            class="sm:max-w-48"
            aria-describedby="absence-until-hint"
            [min]="first"
            [formControl]="until"
          />
          <small id="absence-until-hint" class="text-muted-foreground">{{
            t()('absenceUntilHint')
          }}</small>
        </form>
        <erp-feedback tone="error" [message]="notice() ? t()(notice()!) : ''" />
        <hlm-dialog-footer>
          <button hlmBtn variant="outline" type="button" (click)="ctx.close()">
            {{ t()('absenceCancel') }}
          </button>
          @if (current()?.absent) {
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="busy()"
              (click)="save(false, ctx)"
            >
              <erp-action-icon action="undo" />
              {{ t()(person() ? 'absenceBackFor' : 'absenceBack') }}
            </button>
          }
          <button hlmBtn type="submit" form="absence-form" [disabled]="busy()">
            <erp-action-icon action="absent" />
            {{ t()('absenceSet') }}
          </button>
        </hlm-dialog-footer>
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class AbsenceDialog {
  private readonly api = inject(ArticleApi);
  readonly t = inject(Preferences).t;
  private readonly dialog = viewChild<HlmDialog>('dialog');
  readonly saved = output<{ userId: string | null; absence: Absence }>();
  readonly person = signal<{ id: string; name: string } | null>(null);
  readonly current = signal<Absence | null>(null);
  readonly busy = signal(false);
  readonly notice = signal<Message | null>(null);
  readonly until = new FormControl('', { nonNullable: true });
  first = today();

  /** `person` null: oneself. */
  open(
    current: Absence | null,
    person: { id: string; name: string } | null = null,
  ) {
    this.first = today();
    this.person.set(person);
    this.current.set(current);
    this.until.setValue(current?.absent ? (current.until ?? '') : '');
    this.notice.set(null);
    this.dialog()?.open();
  }

  async save(absent: boolean, ctx: { close: () => void }) {
    const until = this.until.value;
    if (absent && until && until < today()) {
      this.notice.set('absenceInvalid');
      return;
    }
    this.busy.set(true);
    this.notice.set(null);
    const person = this.person();
    const result = await saveAbsence(
      absent ? { absent, until: until || null } : { absent },
      {
        headers: this.api.requestHeaders(),
        signal: AbortSignal.timeout(15000),
      },
      person?.id,
    );
    this.busy.set(false);
    if (result.kind !== 'ok') {
      this.notice.set(
        result.kind === 'invalid' ? 'absenceInvalid' : 'absenceFailed',
      );
      return;
    }
    this.saved.emit({ userId: person?.id ?? null, absence: result.value });
    ctx.close();
  }
}

/** The account menu entry: only where someone else works the same area. */
@Component({
  selector: 'erp-absence-entry',
  imports: [ActionIcon, AbsenceDialog, HlmButtonImports],
  template: `
    @let me = feed.me();
    @if (me && (feed.shared() || me.absent)) {
      <button
        hlmBtn
        variant="outline"
        size="sm"
        type="button"
        class="mb-3 w-full justify-start"
        (click)="opened.emit(); dialog.open(me)"
      >
        <erp-action-icon action="absent" />
        {{ label(me) }}
      </button>
    }
    <erp-absence-dialog #dialog (saved)="feed.reload()" />
  `,
})
export class AbsenceEntry {
  protected readonly feed = inject(WorkspaceTasksFeed);
  private readonly t = inject(Preferences).t;
  private readonly format = inject(Values).format;
  readonly opened = output();

  label(me: Absence) {
    if (!me.absent) return this.t()('absenceMenu');
    return me.until
      ? this.t()('absenceMenuUntil').replace(
          '{date}',
          this.format().date(me.until),
        )
      : this.t()('absenceMenuOpen');
  }
}

type Mode = 'mine' | 'unowned' | 'others';

/** "Meine Aufgaben" on the start page. With one person in an area there is
 * nothing to take over: everything is simply mine. */
@Component({
  selector: 'erp-workspace-tasks',
  imports: [
    ActionIcon,
    Feedback,
    HlmAvatarImports,
    HlmBadge,
    HlmButtonImports,
    HlmCard,
    HlmCollapsibleImports,
    HlmItemImports,
    LucideCalendar,
    LucideChevronRight,
    NgTemplateOutlet,
    RouterLink,
  ],
  template: `
    @if (feed.enabled() && feed.scopeQuery()) {
      @let list = feed.list();
      <section aria-labelledby="tasks-mine-title" class="grid gap-2">
        <h2
          id="tasks-mine-title"
          class="flex items-center gap-2 text-lg font-semibold"
        >
          {{ t()('tasksMine') }}
          @if (list?.mine?.length) {
            <span hlmBadge variant="secondary">{{ list!.mine.length }}</span>
          }
        </h2>
        @if (list) {
          @if (list.me.absent) {
            <erp-feedback [message]="absentText(list.me)" />
          }
          @if (list.mine.length) {
            <ng-container
              *ngTemplateOutlet="
                rows;
                context: { $implicit: list.mine, mode: 'mine' }
              "
            />
          } @else {
            <p class="m-0 text-sm text-muted-foreground">
              {{ t()('tasksNothing') }}
            </p>
          }
        } @else if (feed.loading()) {
          <erp-feedback [message]="t()('busy')" />
        } @else if (feed.read()?.kind === 'unavailable') {
          <erp-feedback tone="error" [message]="t()('tasksFailed')" />
          <button
            hlmBtn
            variant="outline"
            size="sm"
            type="button"
            class="justify-self-start"
            (click)="feed.reload()"
          >
            <erp-action-icon action="retry" />{{ t()('tasksRetry') }}
          </button>
        }
      </section>
      @if (list?.shared) {
        <section aria-labelledby="tasks-unowned-title" class="grid gap-2">
          <h2
            id="tasks-unowned-title"
            class="flex items-center gap-2 text-lg font-semibold"
          >
            {{ t()('tasksUnowned') }}
            @if (list!.unowned.length) {
              <span hlmBadge variant="secondary">{{
                list!.unowned.length
              }}</span>
            }
          </h2>
          @if (list!.unowned.length) {
            <ng-container
              *ngTemplateOutlet="
                rows;
                context: { $implicit: list!.unowned, mode: 'unowned' }
              "
            />
          } @else {
            <p class="m-0 text-sm text-muted-foreground">
              {{ t()('tasksUnownedNothing') }}
            </p>
          }
          @if (list!.others.length) {
            <div hlmCollapsible class="grid gap-2">
              <button
                hlmCollapsibleTrigger
                class="group/others flex w-fit cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent p-0 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <svg
                  lucideChevronRight
                  aria-hidden="true"
                  class="size-4 transition-transform group-aria-expanded/others:rotate-90 motion-reduce:transition-none"
                ></svg>
                {{ t()('tasksOthers') }}
                <span hlmBadge variant="outline">{{
                  list!.others.length
                }}</span>
              </button>
              <hlm-collapsible-content>
                <ng-container
                  *ngTemplateOutlet="
                    rows;
                    context: { $implicit: list!.others, mode: 'others' }
                  "
                />
              </hlm-collapsible-content>
            </div>
          }
        </section>
      }
      @if (list && incomplete(); as sources) {
        <p class="m-0 text-sm text-muted-foreground">
          {{ t()('tasksIncomplete').replace('{sources}', sources) }}
        </p>
      }
      <erp-feedback
        [tone]="notice() === 'tasksActionFailed' ? 'error' : 'neutral'"
        [message]="notice() ? t()(notice()!) : ''"
      />
    }

    <ng-template #rows let-tasks let-mode="mode">
      <ul hlmCard hlmItemGroup class="gap-0 overflow-hidden border p-0 ring-0">
        @for (task of visible(tasks, mode); track task.id) {
          <li class="flex flex-col">
            @if (!$first) {
              <hlm-item-separator />
            }
            <div class="flex items-center gap-1 pe-2">
              @if (link(task); as target) {
                <a
                  hlmItem
                  size="sm"
                  class="min-w-0 flex-1 flex-nowrap rounded-none px-3 py-2 text-foreground no-underline"
                  [routerLink]="target.route"
                  [queryParams]="target.queryParams"
                >
                  <ng-container
                    *ngTemplateOutlet="
                      row;
                      context: { $implicit: task, mode: mode }
                    "
                  />
                </a>
              } @else {
                <div
                  hlmItem
                  size="sm"
                  class="min-w-0 flex-1 flex-nowrap rounded-none px-3 py-2"
                >
                  <ng-container
                    *ngTemplateOutlet="
                      row;
                      context: { $implicit: task, mode: mode }
                    "
                  />
                </div>
              }
              @if (mode === 'unowned') {
                <button
                  hlmBtn
                  variant="outline"
                  size="sm"
                  type="button"
                  [disabled]="busy() === task.id"
                  [attr.aria-label]="
                    t()('tasksTakeOverFor').replace('{title}', title(task))
                  "
                  (click)="takeOver(task)"
                >
                  <erp-action-icon action="takeOver" />
                  {{ t()('tasksTakeOver') }}
                </button>
              } @else if (mode === 'mine' && task.shared && task.takenOverBy) {
                @let releaseLabel =
                  t()('tasksReleaseFor').replace('{title}', title(task));
                <button
                  hlmBtn
                  variant="ghost"
                  size="icon-sm"
                  type="button"
                  [disabled]="busy() === task.id"
                  [title]="t()('tasksRelease')"
                  [attr.aria-label]="releaseLabel"
                  (click)="release(task)"
                >
                  <erp-action-icon action="undo" />
                </button>
              }
            </div>
          </li>
        }
      </ul>
      @if (asTasks(tasks).length > limit && !all().has(mode)) {
        <button
          hlmBtn
          variant="link"
          size="sm"
          type="button"
          class="justify-self-start px-0"
          (click)="showAll(mode)"
        >
          {{
            t()('tasksShowAll').replace('{count}', '' + asTasks(tasks).length)
          }}
        </button>
      }
    </ng-template>

    <ng-template #row let-task let-mode="mode">
      <span hlmItemMedia
        ><erp-action-icon
          [class]="tones[asTask(task).severity]"
          [action]="icon(asTask(task).kind)"
      /></span>
      <div hlmItemContent class="min-w-0 gap-0.5">
        <span hlmItemTitle class="block font-medium [overflow-wrap:anywhere]">
          @if (severityLabel(asTask(task)); as label) {
            <span class="sr-only">{{ t()(label) }}:</span>
          }
          <bdi>{{ title(asTask(task)) }}</bdi>
        </span>
        <span
          class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground"
        >
          @if (asTask(task).detail; as detail) {
            <bdi class="min-w-0 [overflow-wrap:anywhere]">{{
              text(detail)
            }}</bdi>
          }
          @if (asTask(task).due; as due) {
            <span
              class="inline-flex items-center gap-1 whitespace-nowrap"
              [class.text-destructive]="due < day"
            >
              <svg lucideCalendar class="size-3.5" aria-hidden="true"></svg>
              <span class="sr-only">{{ t()('tasksDue') }}:</span>
              <time [attr.datetime]="due">{{ format().date(due) }}</time>
              @if (due < day) {
                <span>({{ t()('tasksOverdue') }})</span>
              }
            </span>
          }
          @if (mode === 'others' && asTask(task).takenOverBy; as person) {
            <span class="inline-flex items-center gap-1.5">
              @if (person.name) {
                <span hlmAvatar size="sm" aria-hidden="true">
                  <span
                    hlmAvatarFallback
                    class="bg-primary/10 text-[0.65rem] font-semibold text-primary"
                    >{{ initials(person.name) }}</span
                  >
                </span>
                {{ t()('tasksTakenOverBy').replace('{name}', person.name) }}
              } @else {
                {{ t()('tasksTakenOver') }}
              }
            </span>
          }
        </span>
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: contents;
      --action-icon-size: 1.15rem;
    }
  `,
})
export class WorkspaceTasks {
  protected readonly feed = inject(WorkspaceTasksFeed);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  protected readonly day = today();
  protected readonly busy = signal<string | null>(null);
  protected readonly notice = signal<Message | null>(null);
  protected readonly icon = taskIcon;
  protected readonly initials = personInitials;
  protected readonly tones = {
    problem: 'text-destructive',
    warning: 'text-warning',
    info: 'text-primary',
  } as const;
  protected severityLabel(task: WorkTask): Message | null {
    return task.severity === 'info' ? null : `tasksSeverity_${task.severity}`;
  }

  protected readonly incomplete = computed(() => {
    const sources = this.feed.list()?.incomplete ?? [];
    return sources
      .map((source) => {
        const key = `tasksSource_${source}` as Message;
        const word = this.t()(key);
        return word === key ? source : word;
      })
      .join(', ');
  });

  /** Long lists show the most pressing first; the rest on request. */
  protected readonly limit = 8;
  protected readonly all = signal(new Set<string>());

  protected visible(tasks: unknown, mode: string) {
    const list = this.asTasks(tasks);
    return this.all().has(mode) ? list : list.slice(0, this.limit);
  }

  protected showAll(mode: string) {
    this.all.update((current) => new Set(current).add(mode));
  }

  // Template contexts are untyped; the rows only ever hold tasks.
  protected asTasks(value: unknown) {
    return value as readonly WorkTask[];
  }
  protected asTask(value: unknown) {
    return value as WorkTask;
  }

  protected title(task: WorkTask) {
    return recordTitle(this.preferences.locale(), task.title);
  }

  protected text(detail: NonNullable<WorkTask['detail']>) {
    return recordTitle(this.preferences.locale(), detail);
  }

  protected link(task: WorkTask) {
    return taskLink(task.record, this.feed.scopeQuery());
  }

  protected absentText(me: Absence) {
    return me.until
      ? this.t()('tasksAbsent').replace('{date}', this.format().date(me.until))
      : this.t()('tasksAbsentOpen');
  }

  protected async takeOver(task: WorkTask) {
    await this.change(task, () => takeOverTask(task.id, this.feed.call()));
  }

  protected async release(task: WorkTask) {
    await this.change(task, () => releaseTask(task.id, this.feed.call()));
  }

  private async change(
    task: WorkTask,
    command: () => Promise<{ kind: string }>,
  ) {
    this.busy.set(task.id);
    this.notice.set(null);
    const result = await command();
    this.busy.set(null);
    if (result.kind !== 'ok')
      this.notice.set(
        result.kind === 'missing' || result.kind === 'conflict'
          ? 'tasksChanged'
          : 'tasksActionFailed',
      );
    // The owner decides the sections; read them again either way.
    this.feed.reload();
  }
}
