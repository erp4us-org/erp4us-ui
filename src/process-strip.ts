import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, type Type } from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import {
  LucideArrowUpLeft,
  LucideCheck,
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
}

export interface ProcessParent {
  readonly label: string;
  readonly route: readonly string[];
  readonly queryParams?: Params;
}

const stateText: Record<StageState, Message> = {
  done: 'processStageDone',
  current: 'processStageCurrent',
  blocked: 'processStageBlocked',
  unavailable: 'processStageUnavailable',
};

/**
 * Compact horizontal process navigator (erp4us#512): icon nodes on a thin
 * line, the location label in full and the others as tooltips and accessible
 * names. The location (`current`) and the owner's recorded state are separate.
 */
@Component({
  selector: 'erp-process-strip',
  imports: [
    LucideArrowUpLeft,
    LucideCheck,
    LucideLock,
    LucideMinus,
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
  ],
  template: `
    <nav [attr.aria-label]="label()">
      @if (parent(); as up) {
        <a
          class="parent"
          [routerLink]="up.route"
          [queryParams]="up.queryParams"
        >
          <svg lucideArrowUpLeft aria-hidden="true"></svg>{{ up.label }}
        </a>
      }
      <ol role="list">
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
      <span class="caption">{{ stage.label }}</span>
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
      gap: var(--space-1);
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
    /* Narrow: only the location keeps a visible caption; the others stay
       named for assistive technology and in their tooltip. */
    @container (max-width: 34rem) {
      li:not(.here) .caption {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }
  `,
})
export class ProcessStrip {
  readonly label = input.required<string>();
  readonly stages = input.required<readonly ProcessStage[]>();
  readonly current = input.required<string>();
  readonly parent = input<ProcessParent>();
  private readonly t = inject(Preferences).t;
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
      stage.id === this.current() ? here : null,
      stage.state ? states[stage.state] : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
}
