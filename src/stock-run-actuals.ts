import { Component, inject, input } from '@angular/core';
import type { BomDetailRecord } from './bom-explorer-api';
import { Preferences } from './preferences';
import type { StockRunActuals } from './stock-run-api';

@Component({
  selector: 'erp-stock-run-actuals',
  styles: `
    @media (max-width: 40rem) {
      .entity-details {
        grid-template-columns: minmax(0, 6rem) minmax(0, 1fr);
      }
    }
  `,
  template: `
    @let batch = actuals();
    <dl class="entity-details">
      <dt>{{ t()('bomRevision') }}</dt>
      <dd>
        {{ bom()?.name }} <bdi>{{ batch.sku }}/{{ batch.revision }}</bdi>
      </dd>
      <dt>{{ t()('bomVersion') }}</dt>
      <dd>{{ batch.bom_version }}</dd>
      <dt>{{ t()('stockRunPlanned') }}</dt>
      <dd>{{ batch.planned_output }}</dd>
      <dt>{{ t()('stockRunGood') }}</dt>
      <dd>{{ batch.good_output }}</dd>
      <dt>{{ t()('stockRunShortfall') }}</dt>
      <dd>{{ batch.unexplained_shortfall }}</dd>
    </dl>
    <h3>{{ t()('stockRunMeasuredInputs') }}</h3>
    <ul>
      @for (input of batch.inputs; track input.sku) {
        <li>
          {{ input.quantity }} EA · {{ inputName(input.sku) }}
          <bdi
            >{{ input.sku }}
            @if (input.revision) {
              / {{ input.revision }}
            }
          </bdi>
          @if (!input.revision) {
            · {{ t()('stockRunUnrevisioned') }}
          }
        </li>
      }
    </ul>
  `,
})
export class StockRunActualsView {
  readonly actuals = input.required<StockRunActuals>();
  readonly bom = input<BomDetailRecord>();
  protected readonly t = inject(Preferences).t;

  protected inputName(sku: string) {
    return this.bom()?.lines.find((line) => line.sku === sku)?.name;
  }
}
