import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  output,
  signal,
  untracked,
} from '@angular/core';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideCheck,
  LucidePlus,
  LucideSave,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  confirmPartialOrder,
  createPartialOrder,
  partialOrderLimits,
  partialPieces,
  type PartialLineInput,
  type PartialOrder,
} from './partial-order-api';
import type { PartnerReference } from './partner-api';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { fetchSalesJson, salesOrdersRoute } from './sales-api';
import { SalesCustomerSearch } from './sales-customer-search';
import type { WarehouseResult } from './warehouse-api';
import { Feedback } from './ui';

interface Product {
  sku: string;
  revision: string;
  name: string;
}

const failures = {
  denied: 'partialOrderDenied',
  missing: 'partialOrderDisabled',
  conflict: 'partialOrderConflict',
  invalid: 'partialOrderRejected',
  unavailable: 'partialOrderUnavailable',
  failed: 'partialOrderUnverified',
  stale: 'partialOrderUnavailable',
} as const satisfies Record<
  Exclude<WarehouseResult<unknown>['kind'], 'ok'>,
  Message
>;

const productPattern = /^[A-Z0-9-]{1,32}$/;
const revisionPattern = /^[A-Za-z0-9._-]{1,32}$/;

const newLine = () =>
  new FormGroup({
    product: new FormControl<number | null>(null, Validators.required),
    pieces: new FormControl('1', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(partialPieces)],
    }),
  });

@Component({
  selector: 'erp-partial-order-draft',
  imports: [
    HlmInputImports,
    HlmButtonImports,
    Feedback,
    LucideCheck,
    LucidePlus,
    LucideSave,
    LucideTrash2,
    LucideX,
    ReactiveFormsModule,
    RouterLink,
    SalesCustomerSearch,
  ],
  template: `
    <section
      class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] max-w-2xl"
      aria-labelledby="partial-order-title"
    >
      <h2
        class="mt-0 mb-3 text-base font-semibold"
        id="partial-order-title"
        tabindex="-1"
      >
        {{ t()('partialOrderNew') }}
      </h2>
      <p>{{ t()('partialOrderIntro') }}</p>
      @if (!draft()) {
        <erp-sales-customer-search
          fieldId="partial-order-customer-query"
          [disabled]="busy()"
          (selected)="customer.set($event)"
        />
        <p>
          {{ t()('customer') }}:
          @if (customer(); as selected) {
            <strong>{{ selected.code }} · {{ selected.name }}</strong>
          } @else {
            {{ t()('partialOrderNoCustomer') }}
          }
        </p>
        <form [formGroup]="form" (ngSubmit)="save()">
          @for (line of lines.controls; track line; let i = $index) {
            <fieldset class="partial-line" [formGroup]="line">
              <legend>{{ t()('partialOrderLine') }} {{ i + 1 }}</legend>
              <label [for]="'partial-line-product-' + i">{{
                t()('planningProduct')
              }}</label>
              <select
                [id]="'partial-line-product-' + i"
                formControlName="product"
              >
                <option [ngValue]="null" disabled>
                  {{ t()('partialOrderChooseProduct') }}
                </option>
                @for (product of products(); track $index; let p = $index) {
                  <option [ngValue]="p">
                    {{ product.sku }} · {{ product.name }} ({{
                      product.revision
                    }})
                  </option>
                }
              </select>
              <label [for]="'partial-line-pieces-' + i">{{
                t()('partialOrderPieces')
              }}</label>
              <input
                hlmInput
                [id]="'partial-line-pieces-' + i"
                formControlName="pieces"
                inputmode="numeric"
                autocomplete="off"
                maxlength="4"
              />
              @if (lines.length > limits.min) {
                <button
                  hlmBtn
                  variant="outline"
                  type="button"
                  [disabled]="busy()"
                  (click)="removeLine(i)"
                >
                  <svg lucideTrash2 aria-hidden="true"></svg
                  >{{ t()('partialOrderRemoveLine') }} {{ i + 1 }}
                </button>
              }
            </fieldset>
          }
          <div class="mt-3 flex flex-wrap items-center gap-2">
            @if (lines.length < limits.max) {
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="busy()"
                (click)="addLine()"
              >
                <svg lucidePlus aria-hidden="true"></svg
                >{{ t()('partialOrderAddLine') }}
              </button>
            }
            <button
              hlmBtn
              type="submit"
              [disabled]="busy() || !customer() || !products().length"
            >
              <svg lucideSave aria-hidden="true"></svg
              >{{ t()('salesSaveDraft') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="busy()"
              (click)="closed.emit()"
            >
              <svg lucideX aria-hidden="true"></svg
              >{{ t()('partialOrderClose') }}
            </button>
          </div>
        </form>
      } @else if (draft(); as order) {
        <p>
          {{ t()('customer') }}:
          <strong>{{ order.customer.code }} · {{ order.customer.name }}</strong>
        </p>
        <table class="workspace-table partial-lines">
          <caption>
            {{
              t()('partialOrderSavedLines')
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ t()('planningProduct') }}</th>
              <th scope="col">{{ t()('partialOrderPieces') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of order.lines; track line.id) {
              <tr>
                <th scope="row">
                  <span class="technical">{{ line.sku }}</span> ·
                  {{ line.name }} ({{ line.product_revision }})
                </th>
                <td>{{ line.pieces }}</td>
              </tr>
            }
          </tbody>
        </table>
        @if (order.status === 'confirmed') {
          <p role="status">
            {{ t()('partialOrderConfirmed') }}:
            <strong>{{ order.orderNumber }}</strong>
          </p>
        } @else {
          <p role="status">{{ t()('partialOrderSaved') }}</p>
          @if (api.canConfirmSales()) {
            <p id="partial-order-confirm-hint">
              {{ t()('partialOrderConfirmHint') }}
            </p>
            <button
              hlmBtn
              type="button"
              aria-describedby="partial-order-confirm-hint"
              [disabled]="busy()"
              (click)="confirm(order)"
            >
              <svg lucideCheck aria-hidden="true"></svg
              >{{ t()('partialOrderConfirm') }}
            </button>
          } @else {
            <p>{{ t()('partialOrderNoConfirmGrant') }}</p>
          }
        }
        <div class="mt-3 flex flex-wrap items-center gap-2">
          @if (detailQuery(); as query) {
            <a
              [routerLink]="[salesOrdersRoute, order.id]"
              [queryParams]="query"
              >{{ t()('salesOpenOrder') }}</a
            >
          }
          <button
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="busy()"
            (click)="restart()"
          >
            <svg lucidePlus aria-hidden="true"></svg
            >{{ t()('partialOrderNew') }}
          </button>
          <button
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="busy()"
            (click)="closed.emit()"
          >
            <svg lucideX aria-hidden="true"></svg>{{ t()('partialOrderClose') }}
          </button>
        </div>
      }
      <erp-feedback [tone]="feedback().tone" [message]="feedback().message" />
    </section>
  `,
  styles: `
    .partial-line {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
      margin-block: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--edge);
      border-radius: var(--radius-sm);
    }
    .partial-line button {
      justify-self: start;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
  `,
})
export class PartialOrderDraft {
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly limits = partialOrderLimits;
  protected readonly salesOrdersRoute = salesOrdersRoute;
  readonly closed = output<void>();
  protected readonly customer = signal<PartnerReference | null>(null);
  protected readonly products = signal<Product[]>([]);
  protected readonly draft = signal<PartialOrder | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly lines = new FormArray([newLine(), newLine()]);
  protected readonly form = new FormGroup({ lines: this.lines });
  protected readonly detailQuery = computed(() => {
    const scope = recordScopeQuery(this.api.grant());
    return scope ? { ...scope, kind: 'partial-delivery' } : null;
  });
  protected readonly feedback = computed(() => {
    const message = this.message();
    return {
      tone:
        message === 'partialOrderSaving' || message === 'partialOrderConfirming'
          ? ('neutral' as const)
          : ('error' as const),
      message: message ? this.t()(message) : '',
    };
  });
  private lifetime = new AbortController();
  // Reused for exact retries of the same intent.
  private createCommand: { identity: string; id: string } | null = null;
  private confirmCommand: { order: string; id: string } | null = null;

  constructor() {
    // A changed session or scope discards the draft state of the old one.
    effect(() => {
      this.api.scopedContext();
      untracked(() => this.reset());
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected addLine() {
    if (this.lines.length < partialOrderLimits.max) this.lines.push(newLine());
  }

  protected removeLine(index: number) {
    if (this.lines.length > partialOrderLimits.min) this.lines.removeAt(index);
  }

  protected async save() {
    const customer = this.customer();
    if (this.busy() || !customer || !this.api.canCreateSalesDraft()) return;
    const products = this.products();
    const lines: PartialLineInput[] = [];
    for (const { product, pieces } of this.lines.getRawValue()) {
      const chosen = product === null ? undefined : products[product];
      if (!chosen || !partialPieces.test(pieces)) {
        this.form.markAllAsTouched();
        this.message.set('partialOrderInvalid');
        return;
      }
      lines.push({
        sku: chosen.sku,
        product_revision: chosen.revision,
        pieces,
      });
    }
    const identity = JSON.stringify({ customer: customer.id, lines });
    if (this.createCommand?.identity !== identity)
      this.createCommand = { identity, id: crypto.randomUUID() };
    const { id } = this.createCommand;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.message.set('partialOrderSaving');
    const result = await createPartialOrder(
      { id, customer_id: customer.id, lines },
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.message.set(null);
      this.draft.set(result.value);
    } else this.message.set(failures[result.kind]);
  }

  protected async confirm(order: PartialOrder) {
    if (this.busy() || order.status !== 'draft' || !this.api.canConfirmSales())
      return;
    if (this.confirmCommand?.order !== order.id)
      this.confirmCommand = { order: order.id, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.message.set('partialOrderConfirming');
    const result = await confirmPartialOrder(
      order,
      this.confirmCommand.id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.message.set(null);
      this.draft.set(result.value);
    } else this.message.set(failures[result.kind]);
  }

  protected restart() {
    this.createCommand = null;
    this.confirmCommand = null;
    this.draft.set(null);
    this.customer.set(null);
    this.message.set(null);
    this.lines.clear();
    this.lines.push(newLine());
    this.lines.push(newLine());
  }

  private reset() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.busy.set(false);
    this.restart();
    this.products.set([]);
    if (this.api.canCreateSalesDraft()) void this.loadProducts();
  }

  private async loadProducts() {
    const signal = this.lifetime.signal;
    try {
      const body = await fetchSalesJson<unknown>(
        '/v1/manufacturing/products',
        this.api.requestHeaders(),
        signal,
      );
      if (signal.aborted) return;
      const products = Array.isArray(body)
        ? body.flatMap((item: unknown) => {
            if (!item || typeof item !== 'object') return [];
            const { sku, revision, name } = item as Record<string, unknown>;
            return typeof sku === 'string' &&
              productPattern.test(sku) &&
              typeof revision === 'string' &&
              revisionPattern.test(revision) &&
              typeof name === 'string'
              ? [{ sku, revision, name }]
              : [];
          })
        : [];
      this.products.set(products);
      if (!products.length) this.message.set('partialOrderNoProducts');
    } catch {
      if (!signal.aborted) this.message.set('partialOrderNoProducts');
    }
  }
}
