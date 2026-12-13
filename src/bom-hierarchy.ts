import { Component, forwardRef, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LucidePanelRightOpen } from '@lucide/angular';
import type { GrossNode } from './bom-analysis-api';
import { Preferences } from './preferences';

export interface BomNodeSelection {
  node: GrossNode;
  trigger: HTMLButtonElement;
}

@Component({
  selector: 'erp-bom-hierarchy',
  imports: [
    forwardRef(() => BomHierarchy),
    LucidePanelRightOpen,
    NgTemplateOutlet,
  ],
  template: `
    <ul>
      @for (node of nodes(); track node.path) {
        <li>
          <ng-template #inspect>
            <button
              type="button"
              #trigger
              (click)="selected.emit({ node, trigger })"
            >
              <svg lucidePanelRightOpen aria-hidden="true"></svg>
              {{ t()('bomInspect') }} <bdi>{{ node.sku }}</bdi>
            </button>
          </ng-template>
          @if (node.children.length) {
            <details>
              <summary>
                {{ node.sku }}/{{ node.revision }} · {{ node.name }} ·
                {{ node.quantity }} {{ node.unit }}
              </summary>
              <ng-container [ngTemplateOutlet]="inspect" />
              <erp-bom-hierarchy
                [nodes]="node.children"
                (selected)="selected.emit($event)"
              />
            </details>
          } @else {
            <span
              >{{ node.sku }} · {{ node.name }} · {{ node.quantity }}
              {{ node.unit }}</span
            >
            <ng-container [ngTemplateOutlet]="inspect" />
          }
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      list-style: none;
      padding-inline-start: var(--space-2);
    }
    li {
      border-inline-start: var(--border-width) solid var(--edge);
      padding: var(--space-1) var(--space-2);
    }
    summary {
      cursor: pointer;
      min-block-size: var(--control);
    }
    button {
      margin: var(--space-1);
    }
  `,
})
export class BomHierarchy {
  readonly nodes = input.required<GrossNode[]>();
  readonly selected = output<BomNodeSelection>();
  protected readonly t = inject(Preferences).t;
}
