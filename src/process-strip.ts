import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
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
import { LayoutPreview } from './layout-preview';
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
  host: { '[class.compact]': 'compact()' },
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
      container-type: inline-size;
    }
    nav {
      display: grid;
      gap: var(--space-2);
    }
    .parent {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      justify-self: start;
      font-size: 0.85rem;
    }
    .parent svg {
      inline-size: 1rem;
      block-size: 1rem;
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
    ol {
      display: flex;
      align-items: flex-start;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      position: relative;
      flex: 1 1 0;
      min-inline-size: 0;
      display: flex;
      justify-content: center;
    }
    /* Thin connector from the previous node's centre to this one. */
    li + li::before {
      content: '';
      position: absolute;
      inset-block-start: 1rem;
      inset-inline: -50% 50%;
      border-block-start: var(--border-width) solid var(--edge-strong);
      z-index: 0;
    }
    .node {
      position: relative;
      z-index: 1;
      display: grid;
      justify-items: center;
      gap: var(--space-1);
      color: inherit;
      text-decoration: none;
      border-radius: var(--radius-sm);
      padding-inline: var(--space-1);
    }
    a.node:hover .dot {
      border-color: var(--accent);
    }
    .dot {
      position: relative;
      display: grid;
      place-items: center;
      inline-size: 2rem;
      block-size: 2rem;
      border: var(--border-width) solid var(--edge-strong);
      border-radius: 50%;
      background: var(--surface);
      color: var(--muted);
    }
    .dot > :first-child {
      inline-size: 1rem;
      block-size: 1rem;
    }
    .badge {
      position: absolute;
      inset-block-end: -0.2rem;
      inset-inline-end: -0.3rem;
      inline-size: 0.85rem;
      block-size: 0.85rem;
      border-radius: 50%;
      background: var(--surface);
      border: var(--border-width) solid currentColor;
      padding: 1px;
    }
    li[data-state='done'] .dot {
      border-color: var(--accent);
      color: var(--accent);
    }
    li[data-state='blocked'] .dot {
      border-color: var(--warning);
    }
    li[data-state='unavailable'] .dot {
      border-style: dashed;
      opacity: 0.7;
    }
    li.here .dot {
      border-color: var(--accent);
      background: var(--accent);
      color: var(--on-accent);
    }
    .caption {
      font-size: 0.8rem;
      text-align: center;
      overflow-wrap: anywhere;
      max-inline-size: 10rem;
    }
    li.here .caption {
      font-weight: 600;
      color: var(--accent);
    }
    /* Narrow: the bar collapses to "Step 2 of 4" and opens as a list. */
    @container (max-width: 34rem) {
      .steps-toggle {
        display: inline-flex;
      }
      ol.collapsed {
        display: none;
      }
      /* Opened on a phone: one step per row with its name. */
      ol {
        flex-direction: column;
        gap: var(--space-3);
        padding: var(--space-3);
        border: var(--border-width) solid var(--edge);
        border-radius: var(--radius);
        background: var(--surface);
      }
      li {
        justify-content: flex-start;
      }
      li + li::before {
        inset-block: calc(-1 * var(--space-3)) 100%;
        inset-inline: calc(var(--space-1) + 1rem) auto;
        border-block-start: 0;
        border-inline-start: var(--border-width) solid var(--edge-strong);
      }
      .node {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }
      .caption {
        text-align: start;
        max-inline-size: none;
      }
    }
    /* Layout preview B: one slim row of small icons with their names. */
    @container (min-width: 34rem) {
      :host(.compact) ol {
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-1);
        min-block-size: 2.75rem;
        padding: var(--space-1) var(--space-2);
        border: var(--border-width) solid var(--edge);
        border-radius: var(--radius);
        background: var(--surface);
      }
      :host(.compact) li {
        flex: 0 1 auto;
        align-items: center;
        gap: var(--space-1);
      }
      :host(.compact) li + li::before {
        position: static;
        flex: none;
        inline-size: 1.25rem;
      }
      :host(.compact) .node {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.2rem 0.6rem 0.2rem 0.2rem;
        border-radius: 999px;
      }
      :host(.compact) li.here .node {
        background: var(--accent-soft);
      }
      :host(.compact) .dot {
        inline-size: 1.6rem;
        block-size: 1.6rem;
      }
      :host(.compact) .dot > :first-child {
        inline-size: 0.85rem;
        block-size: 0.85rem;
      }
      :host(.compact) .badge {
        inline-size: 0.7rem;
        block-size: 0.7rem;
      }
      :host(.compact) .caption {
        max-inline-size: none;
        text-align: start;
        white-space: nowrap;
      }
      :host(.compact) .caption > span {
        display: inline;
        margin-inline-start: var(--space-1);
      }
    }
  `,
})
export class ProcessStrip {
  readonly label = input.required<string>();
  readonly stages = input.required<readonly ProcessStage[]>();
  readonly current = input.required<string>();
  readonly parent = input<ProcessParent>();
  protected readonly t = inject(Preferences).t;
  protected readonly compact = inject(LayoutPreview).compact;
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
