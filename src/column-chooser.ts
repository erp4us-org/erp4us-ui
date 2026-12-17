import { Component, inject, input, output } from '@angular/core';
import type { Message } from './messages';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-column-chooser',
  template: `
    @for (column of choices(); track column.id) {
      <label>
        <input
          #check
          type="checkbox"
          [checked]="visible().includes(column.id)"
          (change)="changed.emit({ id: column.id, visible: check.checked })"
        />
        {{ t()(column.label) }}
      </label>
    }
    <button type="button" class="tertiary" (click)="reset.emit()">
      {{ t()('catalogColumnsReset') }}
    </button>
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
  protected readonly t = inject(Preferences).t;
  readonly choices = input.required<readonly { id: Id; label: Message }[]>();
  readonly visible = input.required<readonly Id[]>();
  readonly changed = output<{ id: Id; visible: boolean }>();
  readonly reset = output<void>();
}
