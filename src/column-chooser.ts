import { Component, inject, input, output } from '@angular/core';
import { LucideRotateCcw } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { Preferences } from './preferences';
import type { Message } from './messages';

@Component({
  selector: 'erp-column-chooser',
  imports: [HlmButton, LucideRotateCcw],
  template: `
    @for (column of choices(); track column.id) {
      <label>
        <input
          #check
          type="checkbox"
          [disabled]="loading()"
          [checked]="visible().includes(column.id)"
          (change)="changed.emit({ id: column.id, visible: check.checked })"
        />
        {{ column.label }}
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
      gap: var(--space-3);
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      font-weight: 400;
      cursor: pointer;
    }
    input {
      flex: none;
      inline-size: 1rem;
      block-size: 1rem;
      min-block-size: 0;
      margin: 0;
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
