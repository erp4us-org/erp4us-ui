import { Component, inject, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type { PimFilters } from './article-catalog-api';
import { lifecycleLabels, lifecycles, type Lifecycle } from './article-pim';
import { Preferences } from './preferences';

export function pimFilterForm() {
  return new FormGroup({
    lifecycle: new FormControl<Lifecycle | ''>('', { nonNullable: true }),
    preferred: new FormControl<'' | 'yes' | 'no'>('', { nonNullable: true }),
  });
}

export function selectedPimFilters(
  form: ReturnType<typeof pimFilterForm>,
): PimFilters | null {
  const { lifecycle, preferred } = form.getRawValue();
  return lifecycle || preferred
    ? {
        lifecycle: lifecycle || undefined,
        preferred: preferred ? preferred === 'yes' : undefined,
      }
    : null;
}

@Component({
  selector: 'erp-article-pim-filters',
  imports: [ReactiveFormsModule],
  template: `
    <div [formGroup]="form()" class="filter-bar">
      @if (field() !== 'preferred') {
        <div>
          <label for="catalog-pim-lifecycle">{{ t()('pimLifecycle') }}</label>
          <select id="catalog-pim-lifecycle" formControlName="lifecycle">
            <option value="">{{ t()('pimAny') }}</option>
            @for (lifecycle of lifecycles; track lifecycle) {
              <option [value]="lifecycle">{{ t()(labels[lifecycle]) }}</option>
            }
          </select>
        </div>
      }
      @if (field() !== 'lifecycle') {
        <div>
          <label for="catalog-pim-preferred">{{ t()('pimPreferred') }}</label>
          <select id="catalog-pim-preferred" formControlName="preferred">
            <option value="">{{ t()('pimAny') }}</option>
            <option value="yes">{{ t()('classificationTrue') }}</option>
            <option value="no">{{ t()('classificationFalse') }}</option>
          </select>
        </div>
      }
    </div>
  `,
})
export class ArticlePimFilters {
  readonly form = input.required<ReturnType<typeof pimFilterForm>>();
  readonly field = input<'lifecycle' | 'preferred'>();
  protected readonly t = inject(Preferences).t;
  protected readonly lifecycles = lifecycles;
  protected readonly labels = lifecycleLabels;
}
