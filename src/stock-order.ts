import { ActionIcon } from './action-icon';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  createStockPurchaseOrder,
  orderPurchasingGrants as grants,
  type OrderPurchaseOrder,
  type StockOrderLine,
} from './order-purchasing-api';
import type { PartnerReference } from './partner-api';
import { Preferences } from './preferences';
import { SalesCustomerSearch } from './sales-customer-search';
import { StockPurchaseOrders } from './stock-purchase-orders';
import { Feedback, ListPanel, PageHeading } from './ui';

type Supplier = Pick<PartnerReference, 'id' | 'code' | 'name'>;
const newLine = () =>
  new FormGroup({
    kind: new FormControl<'article' | 'text'>('article', { nonNullable: true }),
    item: new FormControl('', { nonNullable: true }),
    quantity: new FormControl('', { nonNullable: true }),
    price: new FormControl('', { nonNullable: true }),
  });
const textPattern = /^\S(?:[^\x00-\x1f\x7f]*\S)?$/;

// A purchase order for stock without a Sales order (erp4us#721): exactly
// the stated lines, drafted on an explicit command and issued separately.
@Component({
  imports: [
    ActionIcon,
    HlmButtonImports,
    HlmInputImports,
    Feedback,
    ListPanel,
    PageHeading,
    ReactiveFormsModule,
    SalesCustomerSearch,
    StockPurchaseOrders,
  ],
  template: `
    <erp-page-heading
      [title]="t()('stockOrderNew')"
      [description]="t()('stockOrderNewIntro')"
    />
    @if (!canDraft()) {
      <erp-feedback tone="error" [message]="t()('stockOrderDenied')" />
    } @else {
      <form
        class="grid max-w-3xl gap-4"
        [formGroup]="form"
        (ngSubmit)="create()"
      >
        <fieldset class="grid gap-2">
          <legend class="font-semibold">
            {{ t()('stockOrderSupplier') }}
          </legend>
          <p class="m-0">
            @if (supplier(); as chosen) {
              <bdi>{{ chosen.code }}</bdi> · <bdi>{{ chosen.name }}</bdi>
            } @else {
              {{ t()('stockOrderSupplierChoose') }}
            }
          </p>
          <erp-sales-customer-search
            fieldId="stock-order-supplier"
            role="supplier"
            [disabled]="busy()"
            (selected)="supplier.set($event)"
          />
        </fieldset>
        <fieldset class="grid gap-3" formArrayName="lines">
          <legend class="font-semibold">{{ t()('stockOrderLines') }}</legend>
          <small id="stock-order-price-help">{{
            t()('stockOrderPriceHelp')
          }}</small>
          @for (line of lines.controls; track line; let index = $index) {
            <div
              class="line grid gap-2 rounded-sm border p-3"
              [formGroupName]="index"
            >
              <label>
                {{ t()('stockOrderLineKind') }}
                <select formControlName="kind">
                  <option value="article">
                    {{ t()('stockOrderLineArticle') }}
                  </option>
                  <option value="text">{{ t()('stockOrderLineText') }}</option>
                </select>
              </label>
              <label>
                {{
                  t()(
                    line.controls.kind.value === 'text'
                      ? 'stockOrderText'
                      : 'stockOrderSku'
                  )
                }}
                <input
                  hlmInput
                  formControlName="item"
                  autocomplete="off"
                  [attr.maxlength]="
                    line.controls.kind.value === 'text' ? 200 : 32
                  "
                />
              </label>
              <label>
                {{ t()('stockOrderQuantity') }}
                <input
                  hlmInput
                  formControlName="quantity"
                  inputmode="numeric"
                  autocomplete="off"
                />
              </label>
              <label>
                {{ t()('stockOrderPrice') }}
                <input
                  hlmInput
                  formControlName="price"
                  inputmode="decimal"
                  autocomplete="off"
                  aria-describedby="stock-order-price-help"
                />
              </label>
              @if (lines.length > 1) {
                <div>
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    [disabled]="busy()"
                    (click)="lines.removeAt(index)"
                  >
                    <erp-action-icon action="remove" />
                    {{ t()('stockOrderRemoveLine') }}
                  </button>
                </div>
              }
            </div>
          }
          @if (lines.length < 50) {
            <div>
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="busy()"
                (click)="lines.push(newLine())"
              >
                <erp-action-icon action="create" />
                {{ t()('stockOrderAddLine') }}
              </button>
            </div>
          }
        </fieldset>
        <div>
          <button hlmBtn type="submit" [disabled]="busy()">
            <erp-action-icon action="create" />
            {{ t()('stockOrderCreate') }}
          </button>
        </div>
      </form>
    }
    <erp-feedback
      [tone]="
        message() === 'busy' || message() === 'stockOrderCreated'
          ? 'neutral'
          : 'error'
      "
      [message]="message() ? t()(message()!) : ''"
    />
    @if (created().length) {
      <section
        erpListPanel
        class="mt-4"
        headingId="stock-order-created"
        aria-labelledby="stock-order-created"
        [title]="t()('stockOrders')"
      >
        <erp-stock-purchase-orders [(orders)]="created" />
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .line {
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      align-items: end;
    }
    label {
      display: grid;
      gap: var(--space-1);
    }
  `,
})
export class StockOrder {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly newLine = newLine;
  protected readonly form = new FormGroup({
    lines: new FormArray([newLine()]),
  });
  protected readonly lines = this.form.controls.lines;
  protected readonly supplier = signal<Supplier | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly created = signal<OrderPurchaseOrder[]>([]);
  protected readonly canDraft = computed(() => {
    const held = this.api.grant()?.permissions ?? [];
    return [grants.draft, grants.article, grants.partner].every((name) =>
      held.includes(name),
    );
  });
  private readonly lifetime = new AbortController();
  // Reused only to repeat the same command after an unconfirmed answer.
  private retry: { key: string; id: string } | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private stated(): StockOrderLine[] | null {
    const lines = this.lines.getRawValue().map((line) => {
      const item = line.item.trim();
      const quantity = line.quantity.trim();
      const price = line.price.trim().replace(',', '.');
      if (
        !/^[1-9]\d{0,8}$/.test(quantity) ||
        (price && !/^(?:0|[1-9]\d{0,17})(?:\.\d{1,3})?$/.test(price))
      )
        return null;
      if (line.kind === 'text')
        return item.length <= 200 && textPattern.test(item) && price
          ? { text: item, quantity, unitPrice: price }
          : null;
      const sku = item.toUpperCase();
      return /^[A-Z0-9-]{1,32}$/.test(sku)
        ? { sku, quantity, ...(price ? { unitPrice: price } : {}) }
        : null;
    });
    return lines.every((line) => line !== null) ? lines : null;
  }

  protected async create() {
    if (this.busy()) return;
    const supplier = this.supplier();
    const lines = this.stated();
    if (!supplier || !lines) {
      this.message.set('stockOrderInvalid');
      return;
    }
    const supplierId = supplier.id.toLowerCase();
    const key = JSON.stringify([supplierId, lines]);
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.message.set('busy');
    const result = await createStockPurchaseOrder(
      this.retry.id,
      supplierId,
      lines,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.message.set('orderPurchasingUnknown');
      return;
    }
    this.retry = null;
    if (result.kind === 'ok') {
      const draft = result.value;
      this.created.update((list) => [
        draft,
        ...list.filter((entry) => entry.id !== draft.id),
      ]);
      this.lines.clear();
      this.lines.push(newLine());
      this.message.set('stockOrderCreated');
      return;
    }
    this.message.set(
      result.kind === 'denied'
        ? 'stockOrderDenied'
        : result.kind === 'missing'
          ? 'orderPurchasingInvalid'
          : 'stockOrderRefused',
    );
  }
}
