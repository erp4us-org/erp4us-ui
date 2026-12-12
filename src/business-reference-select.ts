import {
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { type FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideCheck } from '@lucide/angular';

interface BusinessReference {
  readonly id: string;
  readonly code: string;
  readonly name?: string;
}

@Component({
  selector: 'erp-business-reference-choices',
  imports: [LucideCheck],
  template: `
    @if (options().length) {
      <ul role="list">
        @for (option of options(); track option.id) {
          <li>
            <button
              type="button"
              (click)="selected.emit(option)"
              [disabled]="disabled()"
            >
              <svg lucideCheck aria-hidden="true"></svg>
              <bdi>{{
                option.name ? option.code + ' · ' + option.name : option.code
              }}</bdi>
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      padding: 0;
      list-style: none;
    }
    li,
    button {
      max-inline-size: 100%;
    }
    button {
      overflow-wrap: anywhere;
      text-align: start;
    }
  `,
})
export class BusinessReferenceChoices<T extends BusinessReference> {
  readonly options = input.required<readonly T[]>();
  readonly disabled = input(false);
  readonly selected = output<T>();
}

@Component({
  selector: 'erp-business-reference-select',
  imports: [ReactiveFormsModule],
  template: `
    <label [for]="fieldId()">{{ label() }}</label>
    <select
      #field
      [id]="fieldId()"
      [formControl]="control()"
      [required]="required()"
      [attr.aria-invalid]="errorId() ? 'true' : null"
      [attr.aria-describedby]="errorId()"
    >
      <option value="">{{ placeholder() }}</option>
      @for (option of options(); track option.id) {
        <option [value]="option.id">
          {{ option.name ? option.code + ' · ' + option.name : option.code }}
        </option>
      }
    </select>
  `,
  styles: `
    select {
      max-inline-size: 100%;
    }
  `,
})
export class BusinessReferenceSelect {
  private readonly field =
    viewChild.required<ElementRef<HTMLSelectElement>>('field');
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly control = input.required<FormControl<string>>();
  readonly placeholder = input.required<string>();
  readonly options = input<readonly BusinessReference[]>([]);
  readonly required = input(false);
  readonly errorId = input<string | null>(null);

  focus() {
    this.field().nativeElement.focus();
  }
}
