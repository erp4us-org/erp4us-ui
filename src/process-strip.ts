import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  type Type,
} from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import {
  LucideCheck,
  LucideChevronDown,
  LucideLock,
  LucideMinus,
} from '@lucide/angular';
import type { Message } from './messages';
import { Preferences } from './preferences';

// Owner-reported progress of one stage for this record. Absent means the page
// has no owner evidence; a visit never marks a stage as done.
export type StageState = 'done' | 'current' | 'blocked' | 'unavailable';

export interface ProcessStage {
  readonly id: string;
  readonly label: string;
  readonly icon: Type<unknown>;
  // Absent when the stage has no destination for this record.
  readonly route?: readonly string[];
  readonly queryParams?: Params;
  readonly state?: StageState;
  // A short qualifier under the label, e.g. "Reduced".
  readonly note?: string;
}

export interface ProcessParent {
  readonly label: string;
  readonly route: readonly string[];
  readonly queryParams?: Params;
}

let strips = 0;

const stateText: Record<StageState, Message> = {
  done: 'processStageDone',
  current: 'processStageCurrent',
  blocked: 'processStageBlocked',
  unavailable: 'processStageUnavailable',
};

/**
 * Horizontal bar = the coarse business flow (quotation, order, purchase,
 * receipt, shipment): where in the company's flow this record stands; a step
 * links to its related record when that link is known. The vertical
 * erp-task-navigator holds the work steps within the page (erp4us-ui#401).
 *
 * Compact horizontal process navigator (erp4us#512): icon nodes on a thin
 * line, the location label in full and the others as tooltips and accessible
 * names. The location (`current`) and the owner's recorded state are separate.
 */
@Component({
  selector: 'erp-process-strip',
  imports: [
    LucideCheck,
    LucideChevronDown,
    LucideLock,
    LucideMinus,
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
  ],
  host: {
    '[class.sticky]': 'sticky()',
    '[class.open]': 'expanded()',
  },
  template: `
    <nav [attr.aria-label]="label()">
      @if (parent(); as up) {
        <a
          class="parent"
          [routerLink]="up.route"
          [queryParams]="up.queryParams"
        >
          {{ up.label }}
        </a>
      }
      <!-- On a phone the bar collapses to "Business flow: Order". -->
      <button
        type="button"
        class="steps-toggle"
        [attr.aria-expanded]="expanded()"
        [attr.aria-controls]="listId"
        [attr.aria-label]="summary() + ' · ' + t()('processShowSteps')"
        (click)="expanded.set(!expanded())"
      >
        <span>{{ summary() }}</span>
        <svg lucideChevronDown aria-hidden="true"></svg>
      </button>
      <ol role="list" [id]="listId" [class.collapsed]="!expanded()">
        @for (stage of stages(); track stage.id) {
          @let here = stage.id === current();
          <li [class.here]="here" [attr.data-state]="stage.state ?? null">
            @if (stage.route && !here && stage.state !== 'unavailable') {
              <a
                class="node"
                [routerLink]="stage.route"
                [queryParams]="stage.queryParams"
                [attr.title]="accessibleName(stage)"
              >
                <ng-container
                  *ngTemplateOutlet="node; context: { $implicit: stage }"
                />
              </a>
            } @else {
              <span
                class="node"
                [attr.aria-current]="here ? 'step' : null"
                [attr.title]="accessibleName(stage)"
              >
                <ng-container
                  *ngTemplateOutlet="node; context: { $implicit: stage }"
                />
              </span>
            }
          </li>
        }
      </ol>
    </nav>
    <ng-template #node let-stage>
      <span class="dot" aria-hidden="true">
        <ng-container *ngComponentOutlet="stage.icon" />
        @switch (stage.state) {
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
      </span>
      <span class="caption"
        >{{ stage.label }}
        @if (stage.note) {
          <span class="block text-xs font-normal text-muted-foreground">{{
            stage.note
          }}</span>
        }
      </span>
      @if (stateName(stage); as state) {
        <span class="sr-only"> · {{ state }}</span>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--section-gap);
      container-type: inline-size scroll-state;
    }
    /* On a record page the bar stays below the breadcrumb bar while the
       body scrolls; the shell keeps anchors and focus clear of it. */
    :host(.sticky) {
      position: sticky;
      inset-block-start: 0;
      z-index: 5;
      padding-block: var(--space-2);
      margin-block-start: calc(-1 * var(--space-2));
      background: var(--bg);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
    }
    @container scroll-state(stuck: top) {
      ol {
        box-shadow: var(--elevation);
      }
    }
    .parent {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.85rem;
      white-space: nowrap;
    }
    .steps-toggle {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      inline-size: 100%;
      text-align: start;
    }
    .steps-toggle svg {
      flex: none;
      inline-size: 1rem;
      block-size: 1rem;
      transition: transform 0.15s;
    }
    .steps-toggle[aria-expanded='true'] svg {
      transform: rotate(180deg);
    }
    /* One slim row: small icons with their names, about 40 px high. */
    ol {
      flex: 1 1 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1);
      min-block-size: 40px;
      margin: 0;
      padding: 0.2rem var(--space-2);
      list-style: none;
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      background: var(--surface);
    }
    li {
      position: relative;
      flex: 0 1 auto;
      min-inline-size: 0;
      display: flex;
      align-items: center;
      gap: var(--space-1);
    }
    /* Thin connector between two steps. */
    li + li::before {
      content: '';
      flex: none;
      inline-size: 1.25rem;
      border-block-start: var(--border-width) solid var(--edge-strong);
    }
    .node {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.15rem 0.6rem 0.15rem 0.15rem;
      color: inherit;
      text-decoration: none;
      border-radius: 999px;
    }
    a.node:hover .dot {
      border-color: var(--accent);
    }
    a.node:hover .caption {
      text-decoration: underline;
    }
    li.here .node {
      background: var(--accent-soft);
    }
    .dot {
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
    .dot > :first-child {
      inline-size: 0.85rem;
      block-size: 0.85rem;
    }
    /* The owner's state as a filled mark on the icon: check, lock, dash. */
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
    }
    li[data-state='done'] .dot {
      border-color: var(--accent);
      color: var(--accent);
    }
    li[data-state='done'] .badge {
      background: var(--accent);
      color: var(--on-accent);
    }
    li[data-state='blocked'] .dot {
      border-color: var(--warning);
      color: var(--warning);
    }
    li[data-state='blocked'] .badge {
      background: var(--warning);
      color: var(--surface);
    }
    li[data-state='unavailable'] .dot {
      border-style: dashed;
      opacity: 0.7;
    }
    li[data-state='unavailable'] .badge {
      background: var(--muted);
      color: var(--surface);
    }
    li.here .dot {
      border-color: var(--accent);
      background: var(--accent);
      color: var(--on-accent);
    }
    li.here .badge {
      border-color: var(--accent-soft);
    }
    .caption {
      font-size: 0.8rem;
      white-space: nowrap;
    }
    .caption > span {
      display: inline;
      margin-inline-start: var(--space-1);
    }
    li.here .caption {
      font-weight: 600;
      color: var(--accent);
    }
    /* Narrow: the bar collapses to "Business flow: Order" and opens as a
       list with one step per row. */
    @container (max-width: 34rem) {
      nav {
        display: grid;
        gap: var(--space-2);
      }
      .parent {
        justify-self: start;
      }
      .steps-toggle {
        display: inline-flex;
      }
      ol.collapsed {
        display: none;
      }
      ol {
        flex-direction: column;
        align-items: stretch;
        gap: var(--space-3);
        padding: var(--space-3);
      }
      li + li::before {
        position: absolute;
        inset-block: calc(-1 * var(--space-3)) 100%;
        inset-inline-start: calc(0.15rem + 0.8rem);
        inline-size: 0;
        border-block-start: 0;
        border-inline-start: var(--border-width) solid var(--edge-strong);
      }
      .caption {
        white-space: normal;
      }
    }
    /* An opened list on a phone scrolls away with the page. */
    @media (max-width: 760px) {
      :host(.sticky.open) {
        position: static;
      }
    }
  `,
})
export class ProcessStrip {
  readonly label = input.required<string>();
  readonly stages = input.required<readonly ProcessStage[]>();
  readonly current = input.required<string>();
  readonly parent = input<ProcessParent>();
  // Stays in place below the breadcrumb bar; off where the bar is part of
  // a card or a list rather than the record page's header.
  readonly sticky = input(true);
  protected readonly t = inject(Preferences).t;
  protected readonly listId = `process-steps-${++strips}`;
  protected readonly expanded = signal(false);
  // "Business flow: Order", or the bar's name where no step is the location.
  protected readonly summary = computed(() => {
    const stages = this.stages();
    const at = stages.findIndex((stage) => stage.id === this.current());
    return at < 0
      ? this.label()
      : this.t()('processFlowAt').replace('{label}', stages[at].label);
  });
  constructor() {
    // The shell keeps anchors and focused elements clear of a sticky bar
    // with scroll padding of the bar's height.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const root = document.documentElement.style;
    const property = '--sticky-process-height';
    let observer: ResizeObserver | undefined;
    afterNextRender(() => {
      if (!this.sticky()) return;
      observer = new ResizeObserver(() =>
        root.setProperty(
          property,
          getComputedStyle(host).position === 'sticky'
            ? `${host.offsetHeight}px`
            : '0px',
        ),
      );
      observer.observe(host);
    });
    inject(DestroyRef).onDestroy(() => {
      if (!observer) return;
      observer.disconnect();
      root.removeProperty(property);
    });
  }

  private readonly texts = computed(() => {
    const t = this.t();
    return {
      here: t('processStageHere'),
      states: Object.fromEntries(
        Object.entries(stateText).map(([key, message]) => [key, t(message)]),
      ) as Record<StageState, string>,
    };
  });

  protected stateName(stage: ProcessStage) {
    return stage.state ? this.texts().states[stage.state] : null;
  }

  protected accessibleName(stage: ProcessStage) {
    const { here, states } = this.texts();
    return [
      stage.label,
      stage.note ?? null,
      stage.id === this.current() ? here : null,
      stage.state ? states[stage.state] : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
}
