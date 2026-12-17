import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { RouterLink } from '@angular/router';
import { ArticleApi, salesOrderRead } from './article-api';
import type { Message } from './messages';
import {
  listOrderPurchaseOrders,
  orderPurchasingGrants,
  type OrderPurchaseOrder,
} from './order-purchasing-api';
import { goodsReceiptGrants, goodsReceiptRoute } from './goods-receipt-route';
import { Preferences } from './preferences';
import { status, Values } from './values';
import { recordScopeQuery } from './record-links';
import { salesOrdersRoute } from './sales-api';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { Feedback, StatusLabel } from './ui';

// Purchase orders raised for Sales orders (erp4us#660) and for stock
// (erp4us#720), optionally only the overdue ones: issued, past the expected
// date and not fully received.
@Component({
  selector: 'erp-order-purchase-list',
  imports: [
    HlmButtonImports,
    Feedback,
    RecordCell,
    RecordList,
    RouterLink,
    StatusLabel,
  ],
  template: `
    @if (message() === 'busy') {
      <erp-record-list
        [caption]="caption()"
        [hideCaption]="true"
        [columns]="columns()"
        [rows]="null"
        [key]="orderKey"
      />
    } @else if (items(); as list) {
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
          [caption]="caption()"
          [hideCaption]="true"
          [columns]="columns()"
          [rows]="list"
          [key]="orderKey"
        >
          <ng-template [erpCellOf]="list" erpCell="state" let-order>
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
          <ng-template [erpCellOf]="list" erpCell="sales" let-order>
            @if (!order.salesOrderId) {
              {{ t()('orderPurchaseListForStock') }}
            } @else if (salesScope(); as scope) {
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
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="!cursors().length"
            (click)="previous()"
          >
            {{ t()('purchaseDirectoryPrevious') }}
          </button>
          <button
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="!next()"
            (click)="forward()"
          >
            {{ t()('purchaseDirectoryNext') }}
          </button>
        </div>
      }
    } @else if (message(); as notice) {
      <erp-feedback tone="error" [message]="t()(notice)" />
      @if (notice === 'orderPurchasingUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="reload()">
          {{ t()('orderPurchaseListRetry') }}
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
  `,
})
export class OrderPurchaseList {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly salesOrdersRoute = salesOrdersRoute;
  /** Only issued orders past their expected date and not fully received. */
  readonly overdue = input(false);
  /** The list's name, the heading it is shown under. */
  readonly caption = input.required<string>();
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
    // A new filter starts again at the first page.
    effect(() => {
      this.overdue();
      untracked(() => {
        this.cursors.set([]);
        this.after.set(undefined);
      });
    });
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
      const held = this.api.grant()?.permissions ?? [];
      const receipts = goodsReceiptGrants.every((grant) =>
        held.includes(grant),
      );
      const scope = recordScopeQuery(this.api.grant());
      return [
        {
          key: 'number',
          label: t('orderPurchaseListOrder'),
          header: true,
          value: (order) => order.number ?? t('orderPurchasingDraft'),
          // Issued orders open their goods receipt (ordered and received).
          link: (order) =>
            receipts && order.number && order.state !== 'cancelled'
              ? {
                  route: [goodsReceiptRoute, order.id],
                  queryParams: scope ?? undefined,
                }
              : null,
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
