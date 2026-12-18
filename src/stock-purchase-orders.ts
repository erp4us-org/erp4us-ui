import { PriceBreakNote } from './price-break-note';
import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  model,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  issueOrderPurchaseOrder,
  orderPurchasePdfPath,
  orderPurchasingGrants as grants,
  type OrderPurchaseOrder,
  orderedVersions,
} from './order-purchasing-api';
import { Preferences } from './preferences';
import { Feedback, StatusLabel } from './ui';
import { RecordMail } from './record-mail';
import { statuses, Values } from './values';

// Purchase orders for stock just drafted on this page, with their lines and
// the explicit Issue command. Every figure is Procurement's answer.
@Component({
  selector: 'erp-stock-purchase-orders',
  imports: [
    ActionIcon,
    HlmButtonImports,
    Feedback,
    PriceBreakNote,
    RecordMail,
    StatusLabel,
  ],
  template: `
    <ul class="orders">
      @for (order of orders(); track order.id) {
        <li>
          <p class="m-0">
            <strong>{{ order.number ?? t()('orderPurchasingDraft') }}</strong>
            · <bdi>{{ order.supplier.name }}</bdi> ·
            <erp-status-label [tone]="purchaseStatus[order.state].tone">{{
              t()(purchaseStatus[order.state].label)
            }}</erp-status-label>
            · {{ t()('orderPurchasingExpected') }}
            {{ format().date(order.expectedDate) }} ·
            {{ format().money(order.total, order.currency) }}
          </p>
          <ul class="lines">
            @for (line of order.lines; track $index) {
              <li>
                {{ format().quantity(line.quantity, 'EA') }} ×
                @if (line.sku) {
                  {{ line.sku }} ·
                  @if (line.version; as version) {
                    {{ version.label }} ·
                  }
                }
                {{ line.name }}
                @if (line.supplierArticleNumber; as number) {
                  ({{ t()('orderPurchasingSupplierNumber') }}
                  <bdi>{{ number }}</bdi>)
                }
                ·
                {{
                  format().unitPrice(
                    line.unitPrice,
                    line.pricePer,
                    'EA',
                    order.currency
                  )
                }}
                <erp-price-break-note
                  [from]="line.priceBreakFrom"
                  [cheaper]="line.cheaperBreak"
                  [quantity]="line.quantity"
                  [net]="line.net"
                  [currency]="order.currency"
                />
              </li>
            }
          </ul>
          @if (order.number && order.state !== 'draft') {
            <erp-record-mail
              [record]="{ kind: 'order-purchase-order', id: order.id }"
              [number]="order.number"
              [partnerId]="order.supplier.id"
              [pdfPath]="pdfPath(order)"
              [sendable]="order.state !== 'cancelled'"
              [articleVersions]="orderedVersions(order.lines)"
              audience="supplier"
            />
          }
          @if (order.state === 'draft' && canIssue()) {
            <button
              hlmBtn
              variant="outline"
              type="button"
              aria-describedby="stock-orders-issue-help"
              [disabled]="busy()"
              (click)="issue(order)"
            >
              <erp-action-icon action="publish" />
              {{ t()('orderPurchasingIssue') }}
            </button>
          }
        </li>
      }
    </ul>
    @if (canIssue() && hasDraft()) {
      <p id="stock-orders-issue-help" class="text-sm text-muted-foreground">
        {{ t()('orderPurchasingIssueHelp') }}
      </p>
    }
    <erp-feedback
      [tone]="message() === 'stockOrderIssued' ? 'neutral' : 'error'"
      [message]="message() ? t()(message()!) : ''"
    />
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    .orders {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding-inline-start: var(--space-4);
    }
    .lines {
      margin-block: var(--space-1) var(--space-2);
      padding-inline-start: var(--space-4);
    }
  `,
})
export class StockPurchaseOrders {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly orderedVersions = orderedVersions;
  protected readonly purchaseStatus = statuses.purchaseOrder;
  protected readonly pdfPath = orderPurchasePdfPath;
  readonly orders = model.required<OrderPurchaseOrder[]>();
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly canIssue = computed(() => {
    const held = this.api.grant()?.permissions ?? [];
    return held.includes(grants.read) && held.includes(grants.issue);
  });
  protected readonly hasDraft = computed(() =>
    this.orders().some((order) => order.state === 'draft'),
  );
  private readonly lifetime = new AbortController();
  // Reused only to repeat the same command after an unconfirmed answer.
  private retry: { key: string; id: string } | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected async issue(order: OrderPurchaseOrder) {
    if (this.busy()) return;
    const key = `${order.id}:${order.revision}`;
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.message.set(null);
    const result = await issueOrderPurchaseOrder(
      order,
      this.retry.id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.retry = null;
      this.orders.update((list) =>
        list.map((entry) => (entry.id === order.id ? result.value : entry)),
      );
      this.message.set('stockOrderIssued');
      return;
    }
    if (result.kind !== 'unknown') this.retry = null;
    this.message.set(
      result.kind === 'conflict'
        ? 'orderPurchasingStale'
        : result.kind === 'denied'
          ? 'orderPurchasingWriteDenied'
          : result.kind === 'unknown'
            ? 'orderPurchasingUnknown'
            : 'orderPurchasingInvalid',
    );
  }
}
