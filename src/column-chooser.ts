import { Component, inject, input, output } from '@angular/core';
import { LucideRotateCcw } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmLabel } from '@spartan-ng/helm/label';
import { Preferences } from './preferences';
import type { Message } from './messages';

@Component({
  selector: 'erp-column-chooser',
  imports: [HlmButton, HlmCheckbox, HlmLabel, LucideRotateCcw],
  template: `
    @for (column of choices(); track column.id) {
      <label hlmLabel>
        <hlm-checkbox
          [disabled]="loading()"
          [checked]="visible().includes(column.id)"
          (checkedChange)="changed.emit({ id: column.id, visible: $event })"
        />
        <span>{{ column.label }}</span>
      </label>
    }
    <button
      type="button"
      hlmBtn
      variant="ghost"
      [disabled]="loading()"
      (click)="reset.emit()"
    >
      <svg lucideRotateCcw aria-hidden="true"></svg>
      {{ t()('catalogColumnsReset') }}
    </button>
    @if (notice(); as message) {
      <p role="status">{{ t()(message) }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
    label {
      min-block-size: var(--action-height);
      padding: var(--space-1) var(--space-2);
      border-radius: var(--radius-sm);
      font-weight: 400;
      line-height: 1.35;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    label[data-disabled='true'] {
      cursor: not-allowed;
      color: var(--muted);
    }
    label:not([data-disabled='true']):is(:hover, :focus-within) {
      background: var(--accent-soft);
    }
    button {
      margin-block-start: var(--space-2);
    }
  `,
})
export class ColumnChooser<Id extends string> {
  readonly loading = input(false);
  readonly notice = input<Message | null>(null);
  protected readonly t = inject(Preferences).t;
  readonly choices = input.required<readonly { id: Id; label: string }[]>();
  readonly visible = input.required<readonly Id[]>();
  readonly changed = output<{ id: Id; visible: boolean }>();
  readonly reset = output<void>();
}
