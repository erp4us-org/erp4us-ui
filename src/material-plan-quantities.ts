import { Component, computed, inject, input } from '@angular/core';
import type { MaterialPlan } from './material-plan-api';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';

@Component({
  selector: 'erp-material-plan-quantities',
  imports: [TableScroll],
  template: `
    @for (group of groups(); track group.label) {
      <erp-table-scroll [labelledBy]="group.label">
        <table>
          <caption [id]="group.label">
            {{
              t()(group.label)
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ t()('sku') }}</th>
              <th scope="col">{{ t()('reservationRequested') }}</th>
              <th scope="col">{{ t()('reservationReserved') }}</th>
              <th scope="col">{{ t()(group.uncovered) }}</th>
            </tr>
          </thead>
          <tbody>
            @for (
              row of group.rows;
              track row.sku + '/' + (row.revision ?? '')
            ) {
              <tr>
                <th scope="row">
                  {{ row.sku }}
                  @if (row.revision) {
                    · {{ row.revision }}
                  }
                </th>
                <td>{{ row.requested }} EA</td>
                <td>{{ row.reserved }} EA</td>
                <td>{{ row.uncovered }} EA</td>
              </tr>
            }
          </tbody>
        </table>
      </erp-table-scroll>
    }
  `,
  styles: `
    table {
      width: 100%;
      border-collapse: collapse;
      margin-block-end: 1rem;
    }
    th,
    td,
    caption {
      text-align: start;
      padding: 0.4rem;
    }
  `,
})
export class MaterialPlanQuantities {
  readonly plan = input.required<MaterialPlan>();
  protected readonly t = inject(Preferences).t;
  protected readonly groups = computed(
    () =>
      [
        {
          label: 'materialProduction',
          uncovered: 'materialToMake',
          rows: this.plan().production,
        },
        {
          label: 'materialPurchasing',
          uncovered: 'materialToBuy',
          rows: this.plan().materials,
        },
      ] as const,
  );
}
