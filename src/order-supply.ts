import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import { readSavedMaterialPlan } from './material-plan-api';
import type { Message } from './messages';
import { readLineReservation, type LineReservation } from './order-supply-api';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { salesOrdersRoute } from './sales-api';
import { Feedback, StatusLabel } from './ui';

type Reservation =
  | { kind: 'found'; reservation: LineReservation }
  | { kind: 'loading' | 'missing' | 'denied' | 'unavailable' };
type Plan =
  | { kind: 'found'; short: number; total: number }
  | { kind: 'loading' | 'missing' | 'denied' | 'unavailable' | 'hidden' };

/**
 * Goal 1 order overview (#300): what is reserved for the order line and
 * which materials are still short, from Inventory's own reads. It links to
 * the line status page, which holds the plan, purchase hand-off and receipts.
 */
@Component({
  selector: 'erp-order-supply',
  imports: [Feedback, RouterLink, StatusLabel],
  template: `
    <section
      class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
      aria-labelledby="order-supply-heading"
    >
      <h2 class="mt-0 mb-3 text-base font-semibold" id="order-supply-heading">
        {{ t()('supplyTitle') }}
      </h2>
      @let state = reservation();
      @switch (state.kind) {
        @case ('loading') {
          <erp-feedback [message]="t()('busy')" />
        }
        @case ('missing') {
          <p>{{ t()('supplyNoReservation') }}</p>
        }
        @case ('denied') {
          <erp-feedback [message]="t()('reservationDenied')" />
        }
        @case ('unavailable') {
          <erp-feedback tone="error" [message]="t()('supplyUnavailable')" />
        }
        @case ('found') {
          @if (state.kind === 'found') {
            @let row = state.reservation;
            @let sold = quantities(row);
            <p class="summary">
              @if (fulfilled(row)) {
                <erp-status-label tone="success">{{
                  t()('supplyFulfilled')
                }}</erp-status-label>
              } @else if (row.outstanding === '0') {
                <erp-status-label tone="success">{{
                  t()('supplyReserved')
                }}</erp-status-label>
              } @else {
                <erp-status-label tone="warning"
                  >{{ number(row.outstanding) }} {{ row.unit }}
                  {{ t()('supplyMissing') }}</erp-status-label
                >
              }
            </p>
            <dl class="figures">
              @if (sold) {
                <div>
                  <dt>{{ t()('supplyOrdered') }}</dt>
                  <dd>{{ number(sold.ordered) }} {{ row.unit }}</dd>
                </div>
                @if (sold.shipped !== null) {
                  <div>
                    <dt>{{ t()('supplyShipped') }}</dt>
                    <dd>{{ number(sold.shipped) }} {{ row.unit }}</dd>
                  </div>
                }
              }
              <!-- Inventory lowers its requested quantity with every
                   shipment: it is the need still open, not the order. -->
              <div>
                <dt>{{ t()('supplyRequested') }}</dt>
                <dd>{{ number(row.requested) }} {{ row.unit }}</dd>
              </div>
              @if (!fulfilled(row)) {
                <div>
                  <dt>{{ t()('supplyReservedPieces') }}</dt>
                  <dd>{{ number(row.reserved) }} {{ row.unit }}</dd>
                </div>
                <div>
                  <dt>{{ t()('supplyOutstanding') }}</dt>
                  <dd>{{ number(row.outstanding) }} {{ row.unit }}</dd>
                </div>
              }
            </dl>
          }
        }
      }
      @let materials = plan();
      @switch (materials.kind) {
        @case ('found') {
          @if (materials.kind === 'found') {
            <p>
              @if (materials.short) {
                <erp-status-label tone="warning"
                  >{{ materials.short }} / {{ materials.total }}
                  {{ t()('supplyMaterialsShort') }}</erp-status-label
                >
              } @else {
                <erp-status-label tone="success">{{
                  t()('supplyMaterialsCovered')
                }}</erp-status-label>
              }
            </p>
          }
        }
        @case ('missing') {
          <p>{{ t()('supplyNoPlan') }}</p>
        }
        @case ('unavailable') {
          <erp-feedback tone="error" [message]="t()('supplyPlanUnavailable')" />
        }
      }
      @if (state.kind !== 'denied' && state.kind !== 'loading') {
        <p class="next-step">
          <a [routerLink]="lineStatus()" [queryParams]="scope()">{{
            t()('supplyOpenLine')
          }}</a>
        </p>
      }
    </section>
  `,
  styles: `
    .summary {
      margin-block: 0 var(--space-3);
    }
    .figures {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3) var(--space-6, 2rem);
      margin: 0 0 var(--space-3);
    }
    .figures dt {
      color: var(--muted);
      font-size: 0.9rem;
    }
    .figures dd {
      margin: 0;
      font-weight: 600;
    }
    .next-step {
      margin-block: var(--space-3) 0;
    }
    .next-step a {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 600;
    }
  `,
})
export class OrderSupply {
  readonly orderId = input.required<string>();
  readonly lineId = input.required<string>();
  /** Sales' ordered and shipped quantities of the line: the fallback for
   * an Inventory before inventory-v1 1.21, which reports only the need
   * that is still open. */
  readonly delivery = input<{
    ordered: string;
    shipped: string | null;
    open: string | null;
  } | null>(null);
  // Inventory's own ordered and shipped quantities (inventory-v1 1.21).
  protected quantities(row: LineReservation) {
    return row.ordered !== null && row.shipped !== null
      ? { ordered: row.ordered, shipped: row.shipped, open: row.requested }
      : this.delivery();
  }
  protected fulfilled(row: LineReservation) {
    const line = this.quantities(row);
    return (
      !!line && line.open === '0' && !!line.shipped && line.shipped !== '0'
    );
  }
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly scope = computed(() => recordScopeQuery(this.api.grant()));
  protected readonly lineStatus = computed(() => [
    salesOrdersRoute,
    this.orderId(),
    'reservations',
    this.lineId(),
  ]);
  protected readonly reservation = signal<Reservation>({ kind: 'loading' });
  protected readonly plan = signal<Plan>({ kind: 'hidden' });
  private readonly format = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );

  constructor() {
    effect((onCleanup) => {
      const order = this.orderId();
      const line = this.lineId();
      this.api.scopedContext();
      const canPlan = this.api.canReadMaterialPlan();
      this.reservation.set({ kind: 'loading' });
      this.plan.set({ kind: canPlan ? 'loading' : 'hidden' });
      if (!this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { signal: abort } = controller;
      const headers = this.api.requestHeaders();
      void readLineReservation(order, line, headers, abort).then((result) => {
        if (!abort.aborted) this.reservation.set(result);
      });
      if (canPlan)
        void readSavedMaterialPlan({ order, line }, headers, abort).then(
          (result) => {
            if (abort.aborted) return;
            this.plan.set(
              result.kind === 'found'
                ? {
                    kind: 'found',
                    total: result.plan.materials.length,
                    short: result.plan.materials.filter(
                      (row) => row.uncovered !== '0',
                    ).length,
                  }
                : {
                    kind: result.kind === 'stale' ? 'unavailable' : result.kind,
                  },
            );
          },
        );
    });
  }

  protected number(value: string) {
    return this.format().format(Number(value));
  }
}
