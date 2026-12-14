import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { LucideSave, LucideX } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import type { PartnerReference } from './partner-api';
import { Preferences } from './preferences';
import { SalesCustomerSearch } from './sales-customer-search';
import { fetchSalesJson } from './sales-api';
import {
  isQuotationPieces,
  isQuotationRevision,
  isQuotationSku,
  type QuotationOffer,
  type QuotationOfferInput,
} from './sales-quotation-api';
import { Feedback } from './ui';

interface Product {
  sku: string;
  revision: string;
  name: string;
  price_eur: string;
}

// The actor chooses the customer, the released product revision and the
// quantity. Sales resolves the customer profile and the price itself.
@Component({
  selector: 'erp-quotation-offer-form',
  imports: [
    Feedback,
    LucideSave,
    LucideX,
    ReactiveFormsModule,
    SalesCustomerSearch,
  ],
  template: `
    <form class="card form-width" [formGroup]="form" (ngSubmit)="submit()">
      <h2 [id]="headingId()">{{ title() }}</h2>
      <erp-sales-customer-search
        [fieldId]="headingId() + '-customer-query'"
        [disabled]="busy()"
        (selected)="customer.set($event)"
      />
      <p>
        <strong>{{ t()('customer') }}:</strong>&ngsp;
        @if (customer(); as chosen) {
          <bdi>{{ chosen.code }}</bdi> · <bdi>{{ chosen.name }}</bdi>
        } @else {
          {{ t()('quotationChooseCustomer') }}
        }
      </p>
      <label [for]="headingId() + '-product'">{{
        t()('planningProduct')
      }}</label>
      <select [id]="headingId() + '-product'" formControlName="product">
        <option value="">{{ t()('quotationChooseProduct') }}</option>
        @for (item of products(); track item.sku + '@' + item.revision) {
          <option [value]="item.sku + '@' + item.revision">
            {{ item.sku }} · {{ item.name }} ({{ item.revision }}) · EUR
            {{ item.price_eur }}
          </option>
        }
      </select>
      <label [for]="headingId() + '-pieces'">{{ t()('planningPieces') }}</label>
      <input
        [id]="headingId() + '-pieces'"
        formControlName="pieces"
        inputmode="numeric"
        autocomplete="off"
        [attr.aria-describedby]="headingId() + '-pieces-help'"
      />
      <small [id]="headingId() + '-pieces-help'">{{
        t()('quotationPiecesHelp')
      }}</small>
      <p>{{ t()('quotationPriceByOwner') }}</p>
      <div class="actions">
        <button type="submit" class="primary" [disabled]="busy()">
          <svg lucideSave aria-hidden="true"></svg>{{ submitLabel() }}
        </button>
        <button type="button" (click)="cancelled.emit()" [disabled]="busy()">
          <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
        </button>
      </div>
      <erp-feedback
        [tone]="message() === 'busy' ? 'neutral' : 'error'"
        [message]="message() ? t()(message()!) : ''"
      />
    </form>
  `,
})
export class QuotationOfferForm {
  readonly headingId = input.required<string>();
  readonly title = input.required<string>();
  readonly submitLabel = input.required<string>();
  readonly initial = input<QuotationOffer | null>(null);
  readonly busy = input(false);
  readonly status = input<Message | null>(null);
  readonly submitted = output<QuotationOfferInput>();
  readonly cancelled = output<void>();
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly customer = signal<Pick<
    PartnerReference,
    'id' | 'code' | 'name'
  > | null>(null);
  protected readonly products = signal<Product[]>([]);
  private readonly local = signal<Message | null>(null);
  protected readonly message = computed(() => this.local() ?? this.status());
  protected readonly form = new FormGroup({
    product: new FormControl('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    pieces: new FormControl('', {
      nonNullable: true,
      validators: Validators.required,
    }),
  });

  constructor() {
    effect(() => {
      const offer = this.initial();
      untracked(() => {
        this.customer.set(offer?.customer ?? null);
        this.form.reset({
          product: offer
            ? `${offer.lines[0].sku}@${offer.lines[0].product_revision}`
            : '',
          pieces: offer?.lines[0].pieces ?? '',
        });
      });
    });
    effect((onCleanup) => {
      this.api.scopedContext();
      if (!this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      fetchSalesJson<Product[]>(
        '/v1/manufacturing/products',
        headers,
        controller.signal,
      ).then(
        (products) => {
          if (!controller.signal.aborted)
            this.products.set(
              Array.isArray(products) ? products.slice(0, 500) : [],
            );
        },
        () => {
          if (!controller.signal.aborted) this.local.set('unavailable');
        },
      );
    });
    this.form.valueChanges.subscribe(() => this.local.set(null));
  }

  protected submit() {
    const customer = this.customer();
    const { product, pieces } = this.form.getRawValue();
    const [sku = '', revision = ''] = product.split('@');
    if (!customer) {
      this.local.set('quotationChooseCustomer');
      return;
    }
    if (
      !isQuotationSku(sku) ||
      !isQuotationRevision(revision) ||
      !isQuotationPieces(pieces.trim())
    ) {
      this.local.set('quotationInvalid');
      return;
    }
    this.local.set(null);
    this.submitted.emit({
      customer_id: customer.id,
      sku,
      product_revision: revision,
      pieces: pieces.trim(),
    });
  }
}
