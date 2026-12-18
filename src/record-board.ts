import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
  type Type,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import {
  LucideCalendar,
  LucideChevronLeft,
  LucideChevronRight,
  LucideColumns3,
  LucideList,
  LucideOctagonExclamationPoint,
  LucideTriangleExclamationPoint,
} from '@lucide/angular';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmHoverCardImports } from '@spartan-ng/helm/hover-card';
import { HlmProgressImports } from '@spartan-ng/helm/progress';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { Preferences } from './preferences';
import { TimelinePeek } from './record-timeline';
import type { StageSeverity } from './record-file-api';
import { Values } from './values';

export interface BoardColumnView {
  readonly id: string;
  readonly label: string;
  readonly icon: Type<unknown>;
  readonly count: number;
}

export interface BoardCardView {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly stage: string;
  readonly severity: StageSeverity;
  /** The most severe reason, short, as a badge. */
  readonly badge?: string;
  /** The full reasons, for the list and assistive technology. */
  readonly reasons: readonly string[];
  /** A plain status line when there is no badge. */
  readonly status?: string;
  readonly progress?: {
    readonly done: number;
    readonly total: number;
    readonly label?: string;
  };
  /** ISO date. */
  readonly due?: string;
  readonly assignee?: string;
  readonly route: readonly string[];
  readonly queryParams?: Params;
  /** The record's timeline or file path: its latest entries in a hover card. */
  readonly timeline?: string;
}

export type BoardView = 'board' | 'list';
type Concern = Exclude<StageSeverity, 'ok'>;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * Where records stand in their process (record-stage-v1): one column per
 * stage the owner reports, in its order and with its count; empty columns
 * collapse. Cards and rows open the record's file. "At risk" and "blocked"
 * chips narrow the view. A hover card shows a card's latest timeline
 * entries, read when it opens. Knows no area:
 * adapters pass columns, cards and icons.
 */
@Component({
  selector: 'erp-board',
  imports: [
    HlmAvatarImports,
    HlmBadge,
    HlmCardImports,
    HlmHoverCardImports,
    HlmProgressImports,
    HlmTableImports,
    HlmToggleGroupImports,
    LucideCalendar,
    LucideChevronLeft,
    LucideChevronRight,
    HlmButton,
    LucideColumns3,
    LucideList,
    LucideOctagonExclamationPoint,
    LucideTriangleExclamationPoint,
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
    TimelinePeek,
  ],
  template: `
    <div class="mb-(--section-gap) flex flex-wrap items-center gap-3">
      <ng-content select="[filters]" />
      <div
        hlmToggleGroup
        type="multiple"
        variant="outline"
        size="sm"
        [spacing]="2"
        role="group"
        class="ms-auto"
        [attr.aria-label]="t()('recordShowOnly')"
        [value]="concerns()"
        (valueChange)="concerns.set($any($event) ?? [])"
      >
        <button
          hlmToggleGroupItem
          type="button"
          value="at_risk"
          class="gap-1.5 data-[state=on]:border-warning data-[state=on]:bg-warning/10"
        >
          <svg
            lucideTriangleExclamationPoint
            class="text-warning"
            aria-hidden="true"
          ></svg>
          {{ count('recordAtRisk', summary().atRisk) }}
        </button>
        <button
          hlmToggleGroupItem
          type="button"
          value="blocked"
          class="gap-1.5 data-[state=on]:border-destructive data-[state=on]:bg-destructive/10"
        >
          <svg
            lucideOctagonExclamationPoint
            class="text-destructive"
            aria-hidden="true"
          ></svg>
          {{ count('recordBlocked', summary().blocked) }}
        </button>
      </div>
      @if (view() === 'board' && (overflow().start || overflow().end)) {
        <div
          class="flex gap-1"
          role="group"
          [attr.aria-label]="t()('recordBoardScroll')"
        >
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="icon-sm"
            [disabled]="!overflow().start"
            [attr.aria-label]="t()('recordBoardScrollBack')"
            (click)="scrollBy(-1)"
          >
            <svg lucideChevronLeft aria-hidden="true"></svg>
          </button>
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="icon-sm"
            [disabled]="!overflow().end"
            [attr.aria-label]="t()('recordBoardScrollOn')"
            (click)="scrollBy(1)"
          >
            <svg lucideChevronRight aria-hidden="true"></svg>
          </button>
        </div>
      }
      <div
        hlmToggleGroup
        type="single"
        variant="outline"
        size="sm"
        role="group"
        [attr.aria-label]="t()('recordBoardView')"
        [nullable]="false"
        [value]="view()"
        (valueChange)="view.set($any($event))"
      >
        <button
          hlmToggleGroupItem
          type="button"
          value="board"
          class="gap-1.5 px-3! data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          <svg lucideColumns3 aria-hidden="true"></svg>
          {{ t()('recordBoardBoard') }}
        </button>
        <button
          hlmToggleGroupItem
          type="button"
          value="list"
          class="gap-1.5 px-3! data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          <svg lucideList aria-hidden="true"></svg>
          {{ t()('recordBoardList') }}
        </button>
      </div>
    </div>
    <ng-template #avatar let-name>
      <span hlmAvatar size="sm" [attr.title]="name">
        <span
          hlmAvatarFallback
          class="bg-primary/10 text-xs font-semibold text-primary"
          [attr.aria-label]="t()('recordAssignee') + ': ' + name"
          >{{ initials(name) }}</span
        >
      </span>
    </ng-template>
    <ng-template #dueDate let-card>
      @if (card.due) {
        <span
          class="inline-flex items-center gap-1.5 text-sm"
          [class.text-destructive]="overdue(card)"
        >
          <svg lucideCalendar class="size-4" aria-hidden="true"></svg>
          <span class="sr-only">{{ t()('recordDue') }}:</span>
          <time class="whitespace-nowrap" [attr.datetime]="card.due">{{
            format().date(card.due)
          }}</time>
          @if (overdue(card)) {
            <span class="sr-only">({{ t()('recordOverdue') }})</span>
          }
        </span>
      }
    </ng-template>
    @if (view() === 'board') {
      <div
        class="scroller"
        [class.more-start]="overflow().start"
        [class.more-end]="overflow().end"
      >
        <div
          #columnsList
          class="columns"
          role="list"
          tabindex="0"
          [attr.aria-label]="label()"
          (scroll)="measure()"
        >
          @for (column of columns(); track column.id) {
            @let cards = byStage().get(column.id) ?? [];
            <section
              role="listitem"
              class="column"
              [class.collapsed]="column.count === 0 && cards.length === 0"
              [attr.aria-labelledby]="ids + column.id"
            >
              <h2 class="column-head" [id]="ids + column.id">
                <ng-container *ngComponentOutlet="column.icon" />
                <span class="label">{{ column.label }}</span>
                <span hlmBadge variant="secondary" class="tabular-nums">{{
                  column.count
                }}</span>
              </h2>
              @if (cards.length) {
                <ul class="m-0 grid list-none gap-2.5 p-0">
                  @for (card of cards; track card.id) {
                    <li>
                      <hlm-hover-card>
                        <a
                          hlmHoverCardTrigger
                          [showDelay]="400"
                          [hideDelay]="150"
                          hlmCard
                          size="sm"
                          class="card"
                          [attr.data-severity]="card.severity"
                          [routerLink]="card.route"
                          [queryParams]="card.queryParams"
                        >
                          <div class="grid gap-0.5 px-3">
                            <span class="text-xs text-muted-foreground">{{
                              card.number
                            }}</span>
                            <span class="font-semibold text-foreground">{{
                              card.title
                            }}</span>
                            @if (card.subtitle) {
                              <span class="text-sm text-muted-foreground">{{
                                card.subtitle
                              }}</span>
                            }
                            @if (card.badge) {
                              <span
                                hlmBadge
                                class="mt-1.5 h-auto min-h-6 rounded-md px-2 py-0.5 text-sm whitespace-normal"
                                [class]="
                                  card.severity === 'blocked'
                                    ? 'bg-destructive/10 text-destructive'
                                    : 'bg-warning/15 text-warning'
                                "
                              >
                                @if (card.severity === 'blocked') {
                                  <svg
                                    lucideOctagonExclamationPoint
                                    aria-hidden="true"
                                  ></svg>
                                } @else {
                                  <svg
                                    lucideTriangleExclamationPoint
                                    aria-hidden="true"
                                  ></svg>
                                }
                                {{ card.badge }}
                              </span>
                              <span class="sr-only">{{
                                card.reasons.join(' · ')
                              }}</span>
                            } @else if (card.status) {
                              <span class="mt-1 text-sm">{{
                                card.status
                              }}</span>
                            }
                            @if (card.progress; as progress) {
                              <span
                                class="mt-1 flex items-center gap-2 text-sm"
                              >
                                @if (progress.label) {
                                  <span>{{ progress.label }}</span>
                                }
                                <span class="tabular-nums text-primary">{{
                                  progress.done + '/' + progress.total
                                }}</span>
                              </span>
                              <hlm-progress
                                class="h-1.5 rounded-full bg-muted"
                                [value]="(progress.done / progress.total) * 100"
                                [attr.aria-label]="t()('recordProgress')"
                              >
                                <hlm-progress-indicator
                                  class="rounded-full bg-primary"
                                />
                              </hlm-progress>
                            }
                          </div>
                          @if (card.due || card.assignee) {
                            <div
                              class="mx-3 flex items-center justify-between gap-2 border-t pt-2"
                            >
                              <ng-container
                                *ngTemplateOutlet="
                                  dueDate;
                                  context: { $implicit: card }
                                "
                              />
                              @if (card.assignee) {
                                <ng-container
                                  *ngTemplateOutlet="
                                    avatar;
                                    context: { $implicit: card.assignee }
                                  "
                                />
                              }
                            </div>
                          }
                        </a>
                        @if (card.timeline; as path) {
                          <hlm-hover-card-content
                            *hlmHoverCardPortal
                            class="w-96"
                          >
                            <erp-timeline-peek [path]="path" />
                          </hlm-hover-card-content>
                        }
                      </hlm-hover-card>
                    </li>
                  }
                </ul>
              } @else if (column.count > 0) {
                <p class="m-0 px-1 text-sm text-muted-foreground">
                  {{ t()('recordBoardEmpty') }}
                </p>
              } @else {
                <span class="sr-only">{{ t()('recordBoardEmptyColumn') }}</span>
              }
            </section>
          }
        </div>
      </div>
    } @else {
      <div hlmTableContainer>
        <table hlmTable>
          <caption class="sr-only">
            {{
              label()
            }}
          </caption>
          <thead hlmTHead>
            <tr hlmTr>
              <th hlmTh scope="col">{{ t()('recordNumber') }}</th>
              <th hlmTh scope="col">{{ t()('recordName') }}</th>
              <th hlmTh scope="col">{{ t()('recordStage') }}</th>
              <th hlmTh scope="col">{{ t()('recordStatus') }}</th>
              <th hlmTh scope="col">{{ t()('recordProgress') }}</th>
              <th hlmTh scope="col">{{ t()('recordDue') }}</th>
              <th hlmTh scope="col">{{ t()('recordAssignee') }}</th>
            </tr>
          </thead>
          <tbody hlmTBody>
            @for (card of visible(); track card.id) {
              <tr hlmTr [attr.data-severity]="card.severity">
                <th hlmTd scope="row" class="font-normal">
                  <a
                    class="whitespace-nowrap"
                    [routerLink]="card.route"
                    [queryParams]="card.queryParams"
                    >{{ card.number }}</a
                  >
                </th>
                <td hlmTd>
                  <span class="font-semibold">{{ card.title }}</span>
                  @if (card.subtitle) {
                    <span class="block text-muted-foreground">{{
                      card.subtitle
                    }}</span>
                  }
                </td>
                <td hlmTd>{{ stageLabel(card.stage) }}</td>
                <td hlmTd class="whitespace-normal">
                  @if (card.reasons.length) {
                    <span
                      [class]="
                        card.severity === 'blocked'
                          ? 'text-destructive'
                          : 'text-warning'
                      "
                      >{{ card.reasons.join(' · ') }}</span
                    >
                  } @else {
                    {{ card.status ?? t()('recordStateOk') }}
                  }
                </td>
                <td hlmTd class="tabular-nums">
                  @if (card.progress; as progress) {
                    {{ progressText(progress) }}
                  }
                </td>
                <td hlmTd>
                  <ng-container
                    *ngTemplateOutlet="dueDate; context: { $implicit: card }"
                  />
                </td>
                <td hlmTd>
                  @if (card.assignee; as name) {
                    <span class="inline-flex items-center gap-2">
                      <ng-container
                        *ngTemplateOutlet="avatar; context: { $implicit: name }"
                      />
                      {{ name }}
                    </span>
                  } @else {
                    <span class="text-muted-foreground">{{
                      t()('recordNoAssignee')
                    }}</span>
                  }
                </td>
              </tr>
            } @empty {
              <tr hlmTr>
                <td hlmTd colspan="7" class="text-muted-foreground">
                  {{ t()('recordBoardEmpty') }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    /* Columns keep a readable width; when they do not fit, the board
       scrolls sideways with a visible scrollbar and a fade at the cut edge. */
    .scroller {
      position: relative;
    }
    .scroller::before,
    .scroller::after {
      content: '';
      position: absolute;
      inset-block: 0 var(--space-3);
      inline-size: 3rem;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.15s;
      z-index: 1;
    }
    .scroller::before {
      inset-inline-start: 0;
      background: linear-gradient(to right, var(--bg), transparent);
    }
    .scroller::after {
      inset-inline-end: 0;
      background: linear-gradient(to left, var(--bg), transparent);
    }
    .scroller.more-start::before,
    .scroller.more-end::after {
      opacity: 1;
    }
    .columns {
      display: flex;
      gap: var(--space-2);
      align-items: stretch;
      overflow-x: auto;
      padding-block-end: var(--space-2);
      min-block-size: 24rem;
      scrollbar-width: thin;
      scrollbar-color: var(--edge-strong) transparent;
    }
    .column {
      flex: 1 0 13rem;
      max-inline-size: 20rem;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      padding: var(--space-3);
      border-radius: var(--radius);
      background: color-mix(in srgb, var(--muted) 9%, var(--bg));
      hyphens: auto;
    }
    .column.collapsed {
      flex: 0 0 2.5rem;
      padding-inline: var(--space-1);
      align-items: center;
    }
    .column-head {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
    }
    .column-head :is(svg) {
      inline-size: 1.25rem;
      block-size: 1.25rem;
      color: var(--accent);
      flex: none;
    }
    .column.collapsed .column-head {
      flex-direction: column;
    }
    .column.collapsed .label {
      writing-mode: vertical-rl;
      font-weight: 500;
      color: var(--muted);
    }
    .card {
      display: grid;
      gap: var(--space-2);
      color: inherit;
      text-decoration: none;
      transition: border-color 0.15s;
    }
    .card:hover {
      border-color: var(--accent);
    }
    .card:focus-visible {
      outline: 2px solid var(--focus, var(--accent));
      outline-offset: 2px;
    }
    .card[data-severity='blocked'] {
      box-shadow: 0 0 0 2px var(--accent);
    }
  `,
})
export class RecordBoard {
  readonly label = input.required<string>();
  readonly columns = input.required<readonly BoardColumnView[]>();
  readonly cards = input.required<readonly BoardCardView[]>();
  readonly summary = input.required<{
    readonly atRisk: number;
    readonly blocked: number;
  }>();
  readonly view = model<BoardView>('board');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('columnsList');
  /** Whether columns are cut off at either edge. */
  protected readonly overflow = signal({ start: false, end: false });
  protected readonly concerns = signal<Concern[]>([]);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly initials = initials;
  protected readonly ids = `board-${++boards}-`;
  private readonly today = new Date().toISOString().slice(0, 10);

  constructor() {
    effect((onCleanup) => {
      const element = this.scroller()?.nativeElement;
      this.visible();
      if (!element) return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  /** Scrolls the columns by most of one screen, towards the end or start. */
  protected scrollBy(direction: 1 | -1) {
    const element = this.scroller()?.nativeElement;
    if (!element) return;
    const rtl = getComputedStyle(element).direction === 'rtl' ? -1 : 1;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollBy({
      left: direction * rtl * element.clientWidth * 0.8,
      behavior: reduce ? 'auto' : 'smooth',
    });
  }

  protected measure() {
    const element = this.scroller()?.nativeElement;
    if (!element) return;
    const { scrollLeft, scrollWidth, clientWidth } = element;
    const start = Math.abs(scrollLeft) > 1;
    const end = Math.abs(scrollLeft) + clientWidth < scrollWidth - 1;
    const now = this.overflow();
    if (now.start !== start || now.end !== end)
      this.overflow.set({ start, end });
  }

  protected readonly visible = computed(() => {
    const concerns = this.concerns();
    return concerns.length
      ? this.cards().filter((card) =>
          concerns.includes(card.severity as Concern),
        )
      : this.cards();
  });
  protected readonly byStage = computed(() => {
    const groups = new Map<string, BoardCardView[]>();
    for (const card of this.visible())
      groups.set(card.stage, [...(groups.get(card.stage) ?? []), card]);
    return groups;
  });
  protected stageLabel(id: string) {
    return this.columns().find((column) => column.id === id)?.label ?? id;
  }
  protected overdue(card: BoardCardView) {
    return !!card.due && card.due < this.today;
  }
  protected count(message: 'recordAtRisk' | 'recordBlocked', value: number) {
    return this.t()(message).replace('{count}', String(value));
  }
  protected progressText(progress: NonNullable<BoardCardView['progress']>) {
    const fraction = this.t()('recordProgressOf')
      .replace('{done}', String(progress.done))
      .replace('{total}', String(progress.total));
    return progress.label ? `${progress.label} ${fraction}` : fraction;
  }
}

let boards = 0;
