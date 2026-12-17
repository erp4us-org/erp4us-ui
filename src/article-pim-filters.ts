import { Component, inject, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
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
  imports: [HlmLabel, HlmNativeSelectImports, ReactiveFormsModule],
  template: `
    <div [formGroup]="form()" class="filter-bar">
      @if (field() !== 'preferred') {
        <div class="grid">
          <label hlmLabel for="catalog-pim-lifecycle">{{
            t()('pimLifecycle')
          }}</label>
          <hlm-native-select
            selectId="catalog-pim-lifecycle"
            class="min-w-0 max-w-full"
            selectClass="min-h-(--control) max-[761px]:min-h-[44px]"
            formControlName="lifecycle"
          >
            <option hlmNativeSelectOption value="">{{ t()('pimAny') }}</option>
            @for (lifecycle of lifecycles; track lifecycle) {
              <option hlmNativeSelectOption [value]="lifecycle">
                {{ t()(labels[lifecycle]) }}
              </option>
            }
          </hlm-native-select>
        </div>
      }
      @if (field() !== 'lifecycle') {
        <div class="grid">
          <label hlmLabel for="catalog-pim-preferred">{{
            t()('pimPreferred')
          }}</label>
          <hlm-native-select
            selectId="catalog-pim-preferred"
            class="min-w-0 max-w-full"
            selectClass="min-h-(--control) max-[761px]:min-h-[44px]"
            formControlName="preferred"
          >
            <option hlmNativeSelectOption value="">{{ t()('pimAny') }}</option>
            <option hlmNativeSelectOption value="yes">
              {{ t()('classificationTrue') }}
            </option>
            <option hlmNativeSelectOption value="no">
              {{ t()('classificationFalse') }}
            </option>
          </hlm-native-select>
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
