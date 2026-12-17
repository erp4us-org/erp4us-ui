import { Component, computed, inject, input } from '@angular/core';
import type { MaterialPlan } from './material-plan-api';
import { Preferences } from './preferences';
import { RecordList, RecordCell } from './record-list';

@Component({
  selector: 'erp-material-plan-quantities',
  imports: [RecordList, RecordCell],
  template: `
    @for (group of groups(); track group.label) {
      <erp-record-list [caption]="t()(group.label)" [rows]="group.rows">
        <ng-template
          [erpCellOf]="group.rows"
          [sortValue]="(row) => row.sku"
          erpCell="sku"
          [label]="t()('sku')"
          let-row
        >
          {{ row.sku }}
          @if (row.revision) {
            · {{ row.revision }}
          }
        </ng-template>
        <ng-template
          [erpCellOf]="group.rows"
          [sortValue]="(row) => +row.requested"
          erpCell="reservationRequested"
          [label]="t()('reservationRequested')"
          let-row
          numeric
        >
          {{ row.requested }} EA
        </ng-template>
        <ng-template
          [erpCellOf]="group.rows"
          [sortValue]="(row) => +row.reserved"
          erpCell="reservationReserved"
          [label]="t()('reservationReserved')"
          let-row
          numeric
        >
          {{ row.reserved }} EA
        </ng-template>
        <ng-template
          [erpCellOf]="group.rows"
          [sortValue]="(row) => +row.uncovered"
          erpCell="uncovered"
          [label]="t()(group.uncovered)"
          let-row
          numeric
        >
          {{ row.uncovered }} EA
        </ng-template>
      </erp-record-list>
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
