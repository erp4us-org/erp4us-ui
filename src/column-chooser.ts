import {
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LucideColumns3Cog } from '@lucide/angular';
import type { Message } from './messages';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-column-chooser',
  imports: [LucideColumns3Cog],
  host: {
    '(document:click)': 'closeOutside($event.target)',
    '(focusout)': 'closeOutside($event.relatedTarget)',
  },
  template: `
    <button
      #trigger
      class="icon-button"
      type="button"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="t()('catalogColumns')"
      [title]="t()('catalogColumns')"
      (click)="open.set(!open())"
      (keydown.escape)="open.set(false)"
    >
      <svg lucideColumns3Cog aria-hidden="true"></svg>
    </button>
    @if (open()) {
      <div
        role="group"
        [attr.aria-label]="t()('catalogColumns')"
        (keydown.escape)="open.set(false); trigger.focus()"
      >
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
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      position: relative;
      margin-inline-start: auto;
    }
    button.icon-button {
      padding: 0;
      color: var(--accent);
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    button.icon-button:is(:hover, [aria-expanded='true']) {
      background: var(--accent);
      color: var(--on-accent);
    }
    div {
      position: absolute;
      inset-block-start: 100%;
      inset-inline-end: 0;
      z-index: 2;
      display: grid;
      gap: var(--space-2);
      inline-size: max-content;
      max-inline-size: min(18rem, 70vw);
      margin-block-start: var(--space-1);
      padding: var(--space-3);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius);
      background: var(--surface);
      box-shadow: var(--elevation);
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);
  readonly choices = input.required<readonly { id: Id; label: Message }[]>();
  readonly visible = input.required<readonly Id[]>();
  readonly changed = output<{ id: Id; visible: boolean }>();
  readonly reset = output<void>();

  protected closeOutside(target: EventTarget | null) {
    if (target instanceof Node && !this.host.nativeElement.contains(target))
      this.open.set(false);
  }
}
