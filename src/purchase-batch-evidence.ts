import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCalendarCheck } from '@lucide/angular';
import { Preferences } from './preferences';
import type { PurchaseBatch } from './purchase-batch-api';
import { supplierConfirmationRoute } from './supplier-confirmation-api';
import { TableScroll } from './table-scroll';

@Component({
  selector: 'erp-purchase-batch-evidence',
  imports: [LucideCalendarCheck, RouterLink, TableScroll],
  template: `
    @let issued = batch();
    <p>
      {{ t()('purchaseBatchId') }}: {{ issued.batch_id }} ·
      {{ t()('purchaseIssuedAt') }}:
      <time [attr.datetime]="issued.issued_at">{{ issued.issued_at }}</time>
    </p>
    <p>
      {{ t()('purchaseIssuedTotal') }}: {{ issued.currency }}
      {{ issued.total }} · {{ t()('purchaseTermsVersion') }}:
      {{ issued.terms_revision }} · {{ t()('purchasePolicyVersion') }}:
      {{ issued.policy_id }} / {{ issued.policy_revision }}
    </p>
    @for (order of issued.purchase_orders; track order.purchase_order_id) {
      @let headingId = 'purchase-order-' + order.purchase_order_id;
      @if (confirmationLinks()) {
        <h4 [id]="headingId">
          {{ order.supplier.code }} · {{ order.supplier.name }}
        </h4>
      } @else {
        <h2 [id]="headingId">
          {{ order.supplier.code }} · {{ order.supplier.name }}
        </h2>
      }
      <p>
        {{ t()('purchaseOrderId') }}: {{ order.purchase_order_id }} ·
        {{ t()('purchaseOrderTotal') }}: {{ issued.currency }} {{ order.total }}
      </p>
      <erp-table-scroll [labelledBy]="headingId">
        <table [attr.aria-labelledby]="headingId">
          <thead>
            <tr>
              <th scope="col">{{ t()('sku') }}</th>
              <th scope="col">{{ t()('purchaseOrderedQuantity') }}</th>
              <th scope="col">{{ t()('purchaseTermsUnitPrice') }}</th>
              <th scope="col">{{ t()('purchaseTermsLineTotal') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of order.lines; track line.purchase_line_id) {
              <tr>
                <th scope="row">
                  {{ line.sku }}
                  @if (line.revision) {
                    · {{ line.revision }}
                  }
                  <small>
                    {{ t()('purchaseLineId') }}: {{ line.purchase_line_id }}
                  </small>
                  @if (confirmationLinks()) {
                    <a
                      class="button"
                      [routerLink]="confirmationRoute"
                      [queryParams]="{
                        plan: issued.plan_id,
                        order: order.purchase_order_id,
                        line: line.purchase_line_id,
                      }"
                      [attr.aria-label]="
                        t()('supplierConfirmationLineEntry') +
                        ': ' +
                        line.sku +
                        (line.revision ? ' · ' + line.revision : '')
                      "
                    >
                      <svg lucideCalendarCheck aria-hidden="true"></svg>
                      {{ t()('supplierConfirmationLineEntry') }}
                    </a>
                  }
                </th>
                <td>{{ line.pieces }} {{ line.unit }}</td>
                <td>{{ issued.currency }} {{ line.unit_price }}</td>
                <td>{{ issued.currency }} {{ line.line_total }}</td>
              </tr>
            }
          </tbody>
        </table>
      </erp-table-scroll>
    }
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: left;
      padding: 0.4rem;
    }
    small {
      display: block;
      font-weight: normal;
    }
  `,
})
export class PurchaseBatchEvidence {
  readonly batch = input.required<PurchaseBatch>();
  readonly confirmationLinks = input(false);
  protected readonly confirmationRoute = supplierConfirmationRoute;
  protected readonly t = inject(Preferences).t;
}
