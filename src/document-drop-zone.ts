import {
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideCloudUpload, LucideFolderOpen } from '@lucide/angular';
import { uploadAccept } from './document-types';
import type { Message } from './messages';
import { Preferences } from './preferences';

// Files can be dropped anywhere on the zone or chosen with the native picker;
// the picker button keeps the zone fully usable by keyboard.
@Component({
  selector: 'erp-document-drop-zone',
  imports: [LucideCloudUpload, LucideFolderOpen],
  template: `
    <div
      class="drop-zone"
      [class.active]="over()"
      (dragenter)="enter($event)"
      (dragover)="enter($event)"
      (dragleave)="leave($event)"
      (drop)="drop($event)"
    >
      <svg lucideCloudUpload aria-hidden="true"></svg>
      <p [id]="fieldId() + '-hint'">{{ t()(hint()) }}</p>
      <input
        #picker
        class="sr-only"
        type="file"
        tabindex="-1"
        [id]="fieldId()"
        [attr.aria-label]="t()(action())"
        [accept]="accept"
        [multiple]="multiple()"
        [disabled]="disabled()"
        (change)="pick(picker)"
      />
      <button
        type="button"
        [disabled]="disabled()"
        [attr.aria-describedby]="fieldId() + '-hint'"
        (click)="picker.click()"
      >
        <svg lucideFolderOpen aria-hidden="true"></svg>{{ t()(action()) }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-block-end: var(--space-3);
    }

    .drop-zone {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-3);
      padding: var(--space-3);
      border: var(--border-width) dashed var(--edge);
      border-radius: var(--radius-lg);
      background: var(--surface);
    }

    .drop-zone.active {
      border-color: var(--accent);
      background: var(--accent-soft);
    }

    p {
      flex: 1 1 12rem;
      margin: 0;
    }

    svg:first-child {
      flex: none;
      color: var(--accent);
    }
  `,
})
export class DocumentDropZone {
  readonly fieldId = input.required<string>();
  readonly multiple = input(true);
  readonly disabled = input(false);
  readonly hint = input<Message>('documentsDropHint');
  readonly action = input<Message>('documentsChooseFiles');
  readonly files = output<File[]>();
  protected readonly t = inject(Preferences).t;
  protected readonly accept = uploadAccept;
  protected readonly over = signal(false);
  private readonly picker =
    viewChild.required<ElementRef<HTMLInputElement>>('picker');

  protected enter(event: DragEvent) {
    if (this.disabled() || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.over.set(true);
  }

  protected leave(event: DragEvent) {
    const next = event.relatedTarget;
    if (
      !(next instanceof Node) ||
      !(event.currentTarget as Node).contains(next)
    )
      this.over.set(false);
  }

  protected drop(event: DragEvent) {
    this.over.set(false);
    if (this.disabled() || !event.dataTransfer?.files.length) return;
    event.preventDefault();
    this.emit([...event.dataTransfer.files]);
  }

  protected pick(picker: HTMLInputElement) {
    this.emit([...(picker.files ?? [])]);
    picker.value = '';
  }

  private emit(files: File[]) {
    const chosen = this.multiple() ? files : files.slice(0, 1);
    if (chosen.length) this.files.emit(chosen);
  }

  focus() {
    this.picker().nativeElement.focus();
  }
}
