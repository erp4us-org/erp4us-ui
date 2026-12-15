import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import {
  FormArray,
  FormControl,
  FormGroup,
  FormRecord,
  ReactiveFormsModule,
} from '@angular/forms';
import {
  LucideBan,
  LucidePencilLine,
  LucidePlus,
  LucideSave,
  LucideTrash2,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  cancelSalesOrder,
  changeSalesOrder,
  salesOrderCancelGrant,
  salesOrderChangeGrant,
  type OrderChange,
  type OrderCommandResult,
  type OrderLineChange,
} from './sales-order-command-api';
import {
  fetchSalesJson,
  isServiceHours,
  maxSalesOrderLines,
  type LineUnit,
} from './sales-api';
import {
  canonicalPercent,
  canonicalUnitPrice,
  isQuotationPieces,
  isQuotationRevision,
  isQuotationSku,
  type QuotationLineInput,
} from './sales-quotation-api';
import { Feedback } from './ui';

export type ActionOrder = {
  id: string;
  revision: number;
  status: 'draft' | 'confirmed';
  deliveryDate: string | null;
  lines: {
    id: string;
    sku: string;
    name: string | null;
    pieces: string;
    // Hours of a service line, else whole EA.
    unit: LineUnit;
  }[];
};

const failures = {
  denied: 'salesOrderCommandDenied',
  missing: 'salesOrderMissing',
  stale: 'salesOrderCommandStale',
  refused: 'salesOrderCommandRefused',
  invalid: 'salesOrderCommandInvalid',
  unavailable: 'salesOrderCommandUnknown',
} as const satisfies Record<
  Exclude<OrderCommandResult['kind'], 'saved'>,
  Message
>;
const piecesPattern = /^(?:[1-9]\d{0,2}|1000)$/;
type Product = {
  sku: string;
  revision: string;
  name: string;
  price_eur: string | null;
};
const newLine = () =>
  new FormGroup({
    product: new FormControl('', { nonNullable: true }),
    pieces: new FormControl('', { nonNullable: true }),
    price: new FormControl('', { nonNullable: true }),
    discount: new FormControl('', { nonNullable: true }),
  });
const maxReason = 500;

// Change (delivery date, quantities, removed lines) or cancel a draft or
// confirmed order. Sales decides whether the order may still change; the
// page reads the order again after every saved command.
@Component({
  selector: 'erp-sales-order-actions',
  imports: [
    HlmTextareaImports,
    HlmInputImports,
    HlmButtonImports,
    Feedback,
    LucideBan,
    LucidePencilLine,
    LucidePlus,
    LucideSave,
    LucideTrash2,
    ReactiveFormsModule,
  ],
  template: `
    <div class="mt-3 flex flex-wrap items-center gap-2">
      @if (canChange()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-expanded]="mode() === 'change'"
          aria-controls="sales-order-change"
          [disabled]="busy()"
          (click)="open('change')"
        >
          <svg lucidePencilLine aria-hidden="true"></svg
          >{{ t()('salesOrderChange') }}
        </button>
      }
      @if (canCancel()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-expanded]="mode() === 'cancel'"
          aria-controls="sales-order-cancel"
          [disabled]="busy()"
          (click)="open('cancel')"
        >
          <svg lucideBan aria-hidden="true"></svg>{{ t()('salesOrderCancel') }}
        </button>
      }
    </div>
    @if (mode() === 'change') {
      <form
        id="sales-order-change"
        class="command"
        aria-labelledby="sales-order-change-title"
        (submit)="$event.preventDefault(); saveChange()"
      >
        <h3 id="sales-order-change-title">{{ t()('salesOrderChange') }}</h3>
        <p id="sales-order-change-help">{{ t()('salesOrderChangeHelp') }}</p>
        <label>
          {{ t()('salesDeliveryDate') }}
          <input
            hlmInput
            type="date"
            [formControl]="deliveryDate"
            [min]="today()"
          />
        </label>
        <fieldset>
          <legend>{{ t()('salesOrderLines') }}</legend>
          @for (line of order().lines; track line.id; let i = $index) {
            <div class="line">
              <label>
                {{ line.name ?? line.sku }} ·
                <span class="font-mono text-muted-foreground">{{
                  line.sku
                }}</span>
                <input
                  hlmInput
                  [attr.inputmode]="line.unit === 'H' ? 'decimal' : 'numeric'"
                  autocomplete="off"
                  maxlength="7"
                  [formControl]="quantities.controls[line.id]"
                  [attr.aria-label]="
                    t()(line.unit === 'H' ? 'serviceHours' : 'planningPieces') +
                    ' · ' +
                    (line.name ?? line.sku)
                  "
                />
              </label>
              @if (order().lines.length > 1) {
                <label class="remove">
                  <input
                    type="checkbox"
                    [formControl]="removed.controls[line.id]"
                  />
                  {{ t()('salesOrderRemoveLine') }}
                </label>
              }
            </div>
          }
          @for (added of added.controls; track added; let i = $index) {
            @let id = 'sales-order-new-line-' + i;
            <fieldset class="new-line" [formGroup]="added">
              <legend>{{ t()('salesOrderNewLine') }} {{ i + 1 }}</legend>
              <label [for]="id + '-product'">{{
                t()('planningProduct')
              }}</label>
              <select [id]="id + '-product'" formControlName="product">
                <option value="">{{ t()('quotationChooseProduct') }}</option>
                @for (
                  item of products();
                  track item.sku + '@' + item.revision
                ) {
                  <option [value]="item.sku + '@' + item.revision">
                    {{ item.sku }} · {{ item.name }} ({{ item.revision }})
                    @if (item.price_eur) {
                      · EUR {{ item.price_eur }}
                    }
                  </option>
                }
              </select>
              <label [for]="id + '-pieces'">{{ t()('planningPieces') }}</label>
              <input
                hlmInput
                [id]="id + '-pieces'"
                formControlName="pieces"
                inputmode="numeric"
                autocomplete="off"
              />
              <label [for]="id + '-price'">{{
                t()('quotationUnitPriceInput')
              }}</label>
              <input
                hlmInput
                [id]="id + '-price'"
                formControlName="price"
                inputmode="decimal"
                autocomplete="off"
                aria-describedby="sales-order-new-line-help"
              />
              <label [for]="id + '-discount'">{{
                t()('quotationLineDiscountInput')
              }}</label>
              <input
                hlmInput
                [id]="id + '-discount'"
                formControlName="discount"
                inputmode="decimal"
                autocomplete="off"
              />
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="busy()"
                (click)="removeNew(i)"
                [attr.aria-label]="
                  t()('quotationRemoveLine') +
                  ' · ' +
                  t()('salesOrderNewLine') +
                  ' ' +
                  (i + 1)
                "
              >
                <svg lucideTrash2 aria-hidden="true"></svg
                >{{ t()('quotationRemoveLine') }}
              </button>
            </fieldset>
          }
          @if (canAddLines()) {
            <small id="sales-order-new-line-help">{{
              t()('salesOrderNewLineHelp')
            }}</small>
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="
                busy() || order().lines.length + added.length >= maxLines
              "
              (click)="addNew()"
            >
              <svg lucidePlus aria-hidden="true"></svg
              >{{ t()('quotationAddLine') }}
            </button>
          }
        </fieldset>
        <button
          hlmBtn
          type="submit"
          aria-describedby="sales-order-change-help"
          [disabled]="busy()"
        >
          <svg lucideSave aria-hidden="true"></svg
          >{{ t()('salesOrderSaveChange') }}
        </button>
      </form>
    }
    @if (mode() === 'cancel') {
      <form
        id="sales-order-cancel"
        class="command"
        aria-labelledby="sales-order-cancel-title"
        (submit)="$event.preventDefault(); cancel()"
      >
        <h3 id="sales-order-cancel-title">{{ t()('salesOrderCancel') }}</h3>
        <p id="sales-order-cancel-help">{{ t()('salesOrderCancelHelp') }}</p>
        <label>
          {{ t()('salesCancellationReason') }}
          <textarea
            hlmTextarea
            rows="3"
            [maxlength]="maxReason"
            [formControl]="reason"
          ></textarea>
        </label>
        <button
          hlmBtn
          variant="destructive"
          type="submit"
          aria-describedby="sales-order-cancel-help"
          [disabled]="busy()"
        >
          <svg lucideBan aria-hidden="true"></svg
          >{{ t()('salesOrderConfirmCancel') }}
        </button>
      </form>
    }
    <erp-feedback
      [tone]="message() === 'busy' ? 'neutral' : 'error'"
      [message]="message() ? t()(message()!) : ''"
    />
    @if (message() === 'salesOrderCommandStale') {
      <button hlmBtn variant="outline" type="button" (click)="saved.emit()">
        {{ t()('salesRetryOrder') }}
      </button>
    }
  `,
  styles: `
    .command {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      margin-block-start: var(--space-3);
    }
    .command label {
      display: grid;
      gap: var(--space-1);
    }
    fieldset {
      display: grid;
      gap: var(--space-2);
      border: 1px solid var(--edge);
      border-radius: var(--radius-sm);
      padding: var(--space-2) var(--space-3);
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: var(--space-3);
    }
    .line .remove {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }
    textarea {
      inline-size: min(100%, 40rem);
    }
  `,
})
export class SalesOrderActions {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  readonly order = input.required<ActionOrder>();
  /** A command was saved, or the order is stale: read it again. */
  readonly saved = output();
  protected readonly maxReason = maxReason;
  protected readonly maxLines = maxSalesOrderLines;
  // New lines need the product catalog the quotation editor uses.
  protected readonly canAddLines = this.api.canPlan;
  protected readonly products = signal<Product[]>([]);
  protected readonly added = new FormArray<ReturnType<typeof newLine>>([]);
  private catalog: AbortController | null = null;
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  protected readonly canChange = computed(() =>
    this.permissions().includes(salesOrderChangeGrant),
  );
  protected readonly canCancel = computed(() =>
    this.permissions().includes(salesOrderCancelGrant),
  );
  protected readonly mode = signal<'change' | 'cancel' | null>(null);
  protected readonly message = signal<Message | null>(null);
  protected readonly busy = computed(() => this.message() === 'busy');
  protected readonly deliveryDate = new FormControl('', { nonNullable: true });
  protected readonly quantities = new FormRecord<FormControl<string>>({});
  protected readonly removed = new FormRecord<FormControl<boolean>>({});
  protected readonly reason = new FormControl('', { nonNullable: true });
  // The local calendar date; Sales checks "not in the past" itself.
  protected readonly today = signal(
    new Date().toLocaleDateString('sv-SE'),
  ).asReadonly();
  private lifetime = new AbortController();
  // Reused for a retry of the same command at the same revision.
  private retry: { key: string; id: string } | null = null;

  constructor() {
    effect(() => {
      const order = this.order();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.retry = null;
        this.catalog = null;
        this.mode.set(null);
        this.message.set(null);
        this.reset(order);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private reset(order: ActionOrder) {
    this.deliveryDate.setValue(order.deliveryDate ?? '');
    for (const name of Object.keys(this.quantities.controls)) {
      this.quantities.removeControl(name);
      this.removed.removeControl(name);
    }
    for (const line of order.lines) {
      this.quantities.addControl(
        line.id,
        new FormControl(line.pieces, { nonNullable: true }),
      );
      this.removed.addControl(
        line.id,
        new FormControl(false, { nonNullable: true }),
      );
    }
    this.reason.setValue('');
    this.added.clear();
  }

  protected addNew() {
    if (this.order().lines.length + this.added.length >= maxSalesOrderLines)
      return;
    this.added.push(newLine());
    if (this.catalog) return;
    // Read the catalog once per order view, when the first line is added.
    const controller = new AbortController();
    this.catalog = controller;
    const lifetime = this.lifetime.signal;
    lifetime.addEventListener('abort', () => controller.abort());
    fetchSalesJson<Product[]>(
      '/v1/manufacturing/products',
      this.api.requestHeaders(),
      controller.signal,
    ).then(
      (products) => {
        if (!controller.signal.aborted)
          this.products.set(
            Array.isArray(products) ? products.slice(0, 500) : [],
          );
      },
      () => {
        if (!controller.signal.aborted) {
          this.catalog = null;
          this.message.set('unavailable');
        }
      },
    );
  }

  protected removeNew(index: number) {
    this.added.removeAt(index);
  }

  private newLines(): QuotationLineInput[] | null {
    const lines: QuotationLineInput[] = [];
    for (const value of this.added.getRawValue()) {
      const [sku = '', revision = ''] = value.product.split('@');
      const pieces = value.pieces.trim();
      const priceText = value.price.trim();
      const discountText = value.discount.trim();
      const price = priceText ? canonicalUnitPrice(priceText) : null;
      const discount = discountText ? canonicalPercent(discountText) : null;
      if (
        !isQuotationSku(sku) ||
        !isQuotationRevision(revision) ||
        !isQuotationPieces(pieces) ||
        (priceText && price === null) ||
        (discountText && discount === null)
      )
        return null;
      lines.push({
        sku,
        product_revision: revision,
        quantity: { value: pieces, unit: 'EA' },
        ...(price !== null
          ? {
              unit_price: {
                amount: price,
                currency: 'EUR' as const,
                per: { value: '1' as const, unit: 'EA' as const },
              },
            }
          : {}),
        ...(discount !== null ? { discount_percent: discount } : {}),
      });
    }
    return lines;
  }

  protected open(mode: 'change' | 'cancel') {
    this.mode.update((current) => (current === mode ? null : mode));
    this.message.set(null);
  }

  private commandId(key: string) {
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    return this.retry.id;
  }

  protected async saveChange() {
    if (this.busy()) return;
    const order = this.order();
    const date = this.deliveryDate.value;
    const removed = this.removed.getRawValue();
    const quantities = this.quantities.getRawValue();
    const kept = order.lines
      .filter((line) => !removed[line.id])
      .map((line) => ({
        id: line.id,
        pieces: (quantities[line.id] ?? '').trim(),
        unit: line.unit,
      }));
    const added = this.newLines();
    if (!added) {
      this.message.set('salesOrderNewLineInvalid');
      return;
    }
    const linesChanged =
      added.length > 0 ||
      kept.length !== order.lines.length ||
      kept.some(
        (line) =>
          line.pieces !==
          order.lines.find((saved) => saved.id === line.id)?.pieces,
      );
    // Sales takes the whole line set, so every kept line must be in range
    // once lines are sent; a date-only change leaves the lines untouched.
    const count = kept.length + added.length;
    if (
      (linesChanged &&
        (count === 0 ||
          count > maxSalesOrderLines ||
          !kept.every((line) =>
            line.unit === 'H'
              ? isServiceHours(line.pieces)
              : piecesPattern.test(line.pieces),
          ))) ||
      (date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(date))
    ) {
      this.message.set('salesOrderChangeInvalid');
      return;
    }
    const change: OrderChange = {
      ...(date && date !== order.deliveryDate ? { deliveryDate: date } : {}),
      ...(linesChanged
        ? { lines: [...kept, ...added] as OrderLineChange[] }
        : {}),
    };
    if (!change.deliveryDate && !change.lines) {
      this.message.set('salesOrderChangeNothing');
      return;
    }
    const id = this.commandId(
      JSON.stringify(['change', order.id, order.revision, change]),
    );
    await this.send(() =>
      changeSalesOrder(
        order,
        id,
        change,
        this.api.requestHeaders(),
        this.lifetime.signal,
      ),
    );
  }

  protected async cancel() {
    if (this.busy()) return;
    const order = this.order();
    const reason = this.reason.value.trim();
    if (!reason || reason.length > maxReason) {
      this.message.set('salesOrderCancelReasonRequired');
      return;
    }
    const id = this.commandId(
      JSON.stringify(['cancel', order.id, order.revision, reason]),
    );
    await this.send(() =>
      cancelSalesOrder(
        order,
        id,
        reason,
        this.api.requestHeaders(),
        this.lifetime.signal,
      ),
    );
  }

  private async send(command: () => Promise<OrderCommandResult>) {
    const signal = this.lifetime.signal;
    this.message.set('busy');
    const result = await command();
    if (signal.aborted) return;
    if (result.kind === 'saved') {
      this.retry = null;
      this.message.set(null);
      this.mode.set(null);
      this.saved.emit();
      return;
    }
    // A stale or refused command is final for this revision.
    if (result.kind !== 'unavailable') this.retry = null;
    this.message.set(failures[result.kind]);
  }
}
