import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideRefreshCw,
} from '@lucide/angular';
import { ArticleApi, salesOrderRead } from './article-api';
import type { Message } from './messages';
import {
  listOrderPurchaseOrders,
  orderPurchasingGrants,
  type OrderPurchaseOrder,
} from './order-purchasing-api';
import { Preferences } from './preferences';
import { status, Values } from './values';
import { recordScopeQuery } from './record-links';
import { salesOrdersRoute } from './sales-api';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { Feedback, StatusLabel } from './ui';

// Purchase orders raised for Sales orders (erp4us#660), optionally only the
// overdue ones: issued, past the expected date and not fully received.
@Component({
  selector: 'erp-order-purchase-list',
  imports: [
    Feedback,
    LucideChevronLeft,
    LucideChevronRight,
    LucideRefreshCw,
    RecordCell,
    RecordList,
    RouterLink,
    StatusLabel,
  ],
  template: `
    <section class="card" aria-labelledby="order-purchase-list">
      <h2 id="order-purchase-list">{{ t()('orderPurchaseList') }}</h2>
      <p>{{ t()('orderPurchaseListIntro') }}</p>
      <div class="actions">
        <button
          type="button"
          [attr.aria-pressed]="overdue()"
          (click)="toggleOverdue()"
        >
          {{ t()('orderPurchaseListOverdueOnly') }}
        </button>
      </div>
      @if (items(); as list) {
        @if (!list.length) {
          <p>
            {{
              t()(
                overdue()
                  ? 'orderPurchaseListNoOverdue'
                  : 'orderPurchaseListEmpty'
              )
            }}
          </p>
        } @else {
          <erp-record-list
            [caption]="t()('orderPurchaseList')"
            [hideCaption]="true"
            [columns]="columns()"
            [rows]="list"
            [key]="orderKey"
          >
            <ng-template erpCell="state" let-order>
              @let state = purchaseStatus(order.state);
              <erp-status-label [tone]="state.tone">{{
                t()(state.label)
              }}</erp-status-label>
              @if (order.overdue) {
                <erp-status-label tone="error">{{
                  t()('orderPurchasingOverdue')
                }}</erp-status-label>
              }
            </ng-template>
            <ng-template erpCell="sales" let-order>
              @if (salesScope(); as scope) {
                <a
                  [routerLink]="[salesOrdersRoute, order.salesOrderId]"
                  [queryParams]="scope"
                  >{{ t()('orderPurchaseListOpenSalesOrder') }}</a
                >
              } @else {
                <code>{{ order.salesOrderId }}</code>
              }
            </ng-template>
          </erp-record-list>
        }
        @if (cursors().length || next()) {
          <div class="actions">
            <button
              type="button"
              [disabled]="!cursors().length"
              (click)="previous()"
            >
              <svg lucideChevronLeft aria-hidden="true"></svg
              >{{ t()('purchaseDirectoryPrevious') }}
            </button>
            <button type="button" [disabled]="!next()" (click)="forward()">
              <svg lucideChevronRight aria-hidden="true"></svg
              >{{ t()('purchaseDirectoryNext') }}
            </button>
          </div>
        }
      } @else if (message(); as notice) {
        <erp-feedback
          [tone]="notice === 'busy' ? 'neutral' : 'error'"
          [message]="t()(notice)"
        />
        @if (notice === 'orderPurchasingUnavailable') {
          <button type="button" (click)="reload()">
            <svg lucideRefreshCw aria-hidden="true"></svg
            >{{ t()('orderPurchaseListRetry') }}
          </button>
        }
      }
    </section>
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    button[aria-pressed='true'] {
      border-color: var(--accent);
      font-weight: 600;
    }
  `,
})
export class OrderPurchaseList {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly overdue = signal(false);
  // Cursors of the pages before the current one; the owner's cursor ahead.
  protected readonly cursors = signal<(string | undefined)[]>([]);
  private readonly after = signal<string | undefined>(undefined);
  protected readonly next = signal<string | null>(null);
  protected readonly items = signal<OrderPurchaseOrder[] | null>(null);
  protected readonly message = signal<Message | null>(null);
  private readonly attempt = signal(0);
  protected readonly salesScope = computed(() => {
    const grant = this.api.grant();
    return grant?.permissions.includes(salesOrderRead)
      ? recordScopeQuery(grant)
      : null;
  });
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      const overdue = this.overdue();
      const after = this.after();
      this.attempt();
      this.api.scopedContext();
      const allowed =
        this.api.grant()?.permissions.includes(orderPurchasingGrants.read) ??
        false;
      untracked(() => void this.load(allowed, overdue, after));
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private async load(
    allowed: boolean,
    overdue: boolean,
    after: string | undefined,
  ) {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.items.set(null);
    this.next.set(null);
    if (!allowed) {
      this.message.set('orderPurchasingDenied');
      return;
    }
    this.message.set('busy');
    const result = await listOrderPurchaseOrders(
      { overdue, after },
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.items.set(result.value.items);
      this.next.set(result.value.next);
      this.message.set(null);
    } else
      this.message.set(
        result.kind === 'denied'
          ? 'orderPurchasingDenied'
          : 'orderPurchasingUnavailable',
      );
  }

  protected toggleOverdue() {
    this.cursors.set([]);
    this.after.set(undefined);
    this.overdue.update((value) => !value);
  }

  protected forward() {
    const next = this.next();
    if (!next) return;
    this.cursors.update((list) => [...list, this.after()]);
    this.after.set(next);
  }

  protected previous() {
    const list = this.cursors();
    if (!list.length) return;
    this.cursors.set(list.slice(0, -1));
    this.after.set(list.at(-1));
  }

  protected reload() {
    this.attempt.update((value) => value + 1);
  }

  protected readonly purchaseStatus = (state: string) =>
    status('purchaseOrder', state);
  protected readonly orderKey = (order: OrderPurchaseOrder) => order.id;
  private readonly format = inject(Values).format;
  protected readonly columns = computed(
    (): RecordColumn<OrderPurchaseOrder>[] => {
      const t = this.t();
      const format = this.format();
      return [
        {
          key: 'number',
          label: t('orderPurchaseListOrder'),
          header: true,
          value: (order) => order.number ?? t('orderPurchasingDraft'),
        },
        {
          key: 'supplier',
          label: t('orderPurchaseListSupplier'),
          value: (order) => `${order.supplier.name} · ${order.supplier.code}`,
        },
        {
          key: 'expected',
          label: t('orderPurchasingExpected'),
          value: (order) => format.date(order.expectedDate),
        },
        {
          key: 'total',
          label: t('orderPurchasingTotal'),
          numeric: true,
          value: (order) => format.money(order.total, order.currency),
        },
        { key: 'state', label: t('salesOrderStatus') },
        { key: 'sales', label: t('orderPurchaseListSalesOrder') },
      ];
    },
  );
}
