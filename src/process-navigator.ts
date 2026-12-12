import { Component, input, type Type } from '@angular/core';
import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { RouterLink, type Params } from '@angular/router';

export interface ProcessDestination {
  readonly id: string;
  readonly label: string;
  readonly icon: Type<unknown>;
  readonly route: readonly string[];
  readonly queryParams?: Params;
}

@Component({
  selector: 'erp-process-navigator',
  imports: [NgComponentOutlet, NgTemplateOutlet, RouterLink],
  template: `
    <nav
      [attr.aria-label]="label()"
      [class.vertical]="orientation() === 'vertical'"
    >
      <ol role="list">
        @for (step of destinations(); track step.id) {
          <li>
            <ng-template #caption>
              <span aria-hidden="true"
                ><ng-container *ngComponentOutlet="step.icon"
              /></span>
              {{ step.label }}
            </ng-template>
            @if (step.id === current()) {
              <span class="step" aria-current="page">
                <ng-container *ngTemplateOutlet="caption" />
              </span>
            } @else {
              <a
                class="step"
                [routerLink]="step.route"
                [queryParams]="step.queryParams"
              >
                <ng-container *ngTemplateOutlet="caption" />
              </a>
            }
          </li>
        }
      </ol>
    </nav>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--section-gap);
    }
    ol {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      list-style: none;
      gap: var(--space-1) var(--space-2);
      margin: 0;
      padding: 0;
    }
    .vertical ol {
      flex-direction: column;
      align-items: start;
    }
    li,
    .step,
    .step > span {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    nav:not(.vertical) li + li::before {
      content: '';
      inline-size: var(--space-2);
      border-block-start: var(--border-width) solid var(--edge-strong);
    }
    .step {
      min-block-size: var(--control);
      padding-inline: var(--space-2);
      font-size: 0.9rem;
    }
    [aria-current] {
      border-radius: var(--radius-sm);
      background: var(--accent-soft);
      font-weight: 600;
    }
  `,
})
export class ProcessNavigator {
  readonly label = input.required<string>();
  readonly destinations = input.required<readonly ProcessDestination[]>();
  readonly current = input.required<string>();
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
}
