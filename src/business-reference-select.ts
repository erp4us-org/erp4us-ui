import { Component, type ElementRef, input, viewChild } from '@angular/core';
import { type FormControl, ReactiveFormsModule } from '@angular/forms';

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
  readonly options = input<
    readonly { id: string; code: string; name?: string }[]
  >([]);
  readonly required = input(false);
  readonly errorId = input<string | null>(null);

  focus() {
    this.field().nativeElement.focus();
  }
}
