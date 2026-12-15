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
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  LucidePackagePlus,
  LucidePlus,
  LucideSave,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import type { PartnerReference } from './partner-api';
import { Preferences } from './preferences';
import { SalesCustomerSearch } from './sales-customer-search';
import { fetchSalesJson, priceBasis } from './sales-api';
import {
  canonicalPercent,
  canonicalUnitPrice,
  findSellableArticle,
  isQuotationPieces,
  isQuotationRevision,
  isQuotationSku,
  maxQuotationLines,
  type QuotationLine,
  type QuotationLineInput,
  type QuotationOffer,
  type QuotationOfferInput,
} from './sales-quotation-api';
import { Feedback } from './ui';

interface Product {
  sku: string;
  // Empty for a Master Data article sold without a product revision.
  revision: string;
  name: string;
  price_eur: string | null;
  // The price basis in EA when it is not 1 (e.g. "100").
  per?: string;
}

type ArticleStatus =
  | 'quotationArticleAdded'
  | 'quotationArticleMissing'
  | 'quotationArticleUnpriced'
  | 'quotationArticleInvalid'
  | 'quotationArticleDenied'
  | 'quotationArticleUnavailable';

type LineForm = FormGroup<{
  product: FormControl<string>;
  pieces: FormControl<string>;
  price: FormControl<string>;
  discount: FormControl<string>;
}>;

const lineForm = (line?: QuotationLine): LineForm =>
  new FormGroup({
    product: new FormControl(
      line ? `${line.sku}@${line.product_revision ?? ''}` : '',
      { nonNullable: true, validators: Validators.required },
    ),
    pieces: new FormControl(line?.pieces ?? '', {
      nonNullable: true,
      validators: Validators.required,
    }),
    // Empty: Sales prices the line from the catalog when it saves. A saved
    // price is shown beside the field, never copied into an override.
    price: new FormControl('', { nonNullable: true }),
    discount: new FormControl(line?.discount_percent ?? '', {
      nonNullable: true,
    }),
  });

// The actor chooses the customer and the lines: released product revisions,
// quantities and optional prices and discounts. Sales resolves the customer
// profile and catalog prices and computes every amount itself.
@Component({
  selector: 'erp-quotation-offer-form',
  imports: [
    Feedback,
    LucidePackagePlus,
    LucidePlus,
    LucideSave,
    LucideTrash2,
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
      <div formArrayName="lines" class="lines">
        @for (line of lines.controls; track line; let i = $index) {
          @let id = headingId() + '-line-' + i;
          <fieldset [formGroupName]="i">
            <legend>{{ t()('quotationLine') }} {{ i + 1 }}</legend>
            <label [for]="id + '-product'">{{ t()('planningProduct') }}</label>
            <select [id]="id + '-product'" formControlName="product">
              <option value="">{{ t()('quotationChooseProduct') }}</option>
              @for (item of options(); track item.sku + '@' + item.revision) {
                <option [value]="item.sku + '@' + item.revision">
                  {{ item.sku }} · {{ item.name
                  }}{{ item.revision ? ' (' + item.revision + ')' : '' }}
                  @if (item.price_eur) {
                    · EUR {{ item.price_eur }}{{ priceBasis(item.per ?? '1') }}
                  }
                </option>
              }
            </select>
            <label [for]="id + '-pieces'">{{ t()('planningPieces') }}</label>
            <input
              [id]="id + '-pieces'"
              formControlName="pieces"
              inputmode="numeric"
              autocomplete="off"
              [attr.aria-describedby]="headingId() + '-pieces-help'"
            />
            <label [for]="id + '-price'">{{
              t()('quotationUnitPriceInput')
            }}</label>
            <input
              [id]="id + '-price'"
              formControlName="price"
              inputmode="decimal"
              autocomplete="off"
              [attr.aria-describedby]="
                headingId() +
                '-price-help' +
                (savedPrice(i) ? ' ' + id + '-saved' : '')
              "
            />
            @if (savedPrice(i); as price) {
              <small [id]="id + '-saved'"
                >{{ t()('quotationSavedPrice') }}: EUR {{ price }}</small
              >
            }
            <label [for]="id + '-discount'">{{
              t()('quotationLineDiscountInput')
            }}</label>
            <input
              [id]="id + '-discount'"
              formControlName="discount"
              inputmode="decimal"
              autocomplete="off"
              [attr.aria-describedby]="headingId() + '-discount-help'"
            />
            @if (lines.length > 1) {
              <div class="actions">
                <button
                  type="button"
                  (click)="removeLine(i)"
                  [disabled]="busy()"
                  [attr.aria-label]="t()('quotationRemoveLine') + ' ' + (i + 1)"
                >
                  <svg lucideTrash2 aria-hidden="true"></svg
                  >{{ t()('quotationRemoveLine') }}
                </button>
              </div>
            }
          </fieldset>
        }
      </div>
      <small [id]="headingId() + '-pieces-help'">{{
        t()('quotationPiecesHelp')
      }}</small>
      <small [id]="headingId() + '-price-help'">{{
        t()('quotationUnitPriceHelp')
      }}</small>
      <div class="actions">
        <button
          type="button"
          (click)="addLine()"
          [disabled]="busy() || lines.length >= maxLines"
          [attr.aria-describedby]="
            lines.length >= maxLines ? headingId() + '-line-limit' : null
          "
        >
          <svg lucidePlus aria-hidden="true"></svg>{{ t()('quotationAddLine') }}
        </button>
      </div>
      @if (lines.length >= maxLines) {
        <small [id]="headingId() + '-line-limit'">{{
          t()('quotationLineLimit')
        }}</small>
      }
      <fieldset class="article">
        <legend>{{ t()('quotationArticleHeading') }}</legend>
        <small [id]="headingId() + '-article-help'">{{
          t()('quotationArticleHelp')
        }}</small>
        <label [for]="headingId() + '-article-sku'">{{
          t()('quotationArticleSku')
        }}</label>
        <input
          [id]="headingId() + '-article-sku'"
          [formControl]="articleSku"
          autocomplete="off"
          spellcheck="false"
          [attr.aria-describedby]="headingId() + '-article-help'"
          (keydown.enter)="$event.preventDefault(); addArticle()"
        />
        <div class="actions">
          <button
            type="button"
            (click)="addArticle()"
            [disabled]="busy() || looking() || lines.length >= maxLines"
          >
            <svg lucidePackagePlus aria-hidden="true"></svg
            >{{ t()('quotationArticleAdd') }}
          </button>
        </div>
        <erp-feedback
          [tone]="
            articleStatus() === 'quotationArticleAdded' ? 'success' : 'error'
          "
          [message]="articleStatus() ? t()(articleStatus()!) : ''"
        />
      </fieldset>
      <label [for]="headingId() + '-document-discount'">{{
        t()('quotationDocumentDiscountInput')
      }}</label>
      <input
        [id]="headingId() + '-document-discount'"
        formControlName="discount"
        inputmode="decimal"
        autocomplete="off"
        [attr.aria-describedby]="headingId() + '-discount-help'"
      />
      <small [id]="headingId() + '-discount-help'">{{
        t()('quotationDiscountHelp')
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
  styles: `
    .lines {
      display: grid;
      gap: var(--space-3);
    }
    fieldset {
      display: grid;
      /* Long product names must not widen the form beyond a phone screen. */
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-2);
      margin: 0;
      padding: var(--space-3);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
      min-inline-size: 0;
    }
    legend {
      padding-inline: var(--space-1);
      font-weight: 600;
    }
    select {
      max-inline-size: 100%;
    }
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
  protected readonly maxLines = maxQuotationLines;
  protected readonly customer = signal<Pick<
    PartnerReference,
    'id' | 'code' | 'name'
  > | null>(null);
  protected readonly products = signal<Product[]>([]);
  // Master Data articles the actor added by SKU in this form.
  private readonly articles = signal<Product[]>([]);
  protected readonly articleSku = new FormControl('', { nonNullable: true });
  protected readonly looking = signal(false);
  protected readonly articleStatus = signal<ArticleStatus | null>(null);
  protected readonly priceBasis = priceBasis;
  private articleLookup: AbortController | null = null;
  // Saved lines stay selectable even when the catalog no longer lists them.
  protected readonly options = computed(() => {
    const catalog = [...this.products(), ...this.articles()];
    const known = new Set(
      catalog.map((item) => `${item.sku}@${item.revision}`),
    );
    const saved = new Map<string, Product>();
    for (const line of this.initial()?.lines ?? []) {
      const key = `${line.sku}@${line.product_revision ?? ''}`;
      if (!known.has(key))
        saved.set(key, {
          sku: line.sku,
          // Empty for a Master Data article without a product revision.
          revision: line.product_revision ?? '',
          name: line.name,
          price_eur: null,
        });
    }
    return [...catalog, ...saved.values()];
  });
  private readonly local = signal<Message | null>(null);
  protected readonly message = computed(() => this.local() ?? this.status());
  // Saved prices per line position, for reference while editing.
  private readonly saved = signal<string[]>([]);
  protected readonly lines = new FormArray<LineForm>([lineForm()]);
  protected readonly form = new FormGroup({
    lines: this.lines,
    discount: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    effect(() => {
      const offer = this.initial();
      untracked(() => {
        this.customer.set(offer?.customer ?? null);
        this.lines.clear();
        for (const line of offer?.lines ?? [undefined])
          this.lines.push(lineForm(line));
        this.saved.set(
          offer?.lines.map(
            (line) => line.unit_price + priceBasis(line.price_per),
          ) ?? [],
        );
        this.form.controls.discount.reset(offer?.discount?.percent ?? '');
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

  // Finds a Master Data article by its exact SKU and adds it as a line
  // without a product revision; Sales prices it from Master Data.
  protected async addArticle() {
    const sku = this.articleSku.value.trim();
    this.articleStatus.set(null);
    if (!sku) {
      this.articleStatus.set('quotationArticleInvalid');
      return;
    }
    this.articleLookup?.abort();
    const controller = new AbortController();
    this.articleLookup = controller;
    this.looking.set(true);
    const found = await findSellableArticle(
      sku,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.looking.set(false);
    if (found.kind !== 'found') {
      this.articleStatus.set(
        (
          {
            invalid: 'quotationArticleInvalid',
            missing: 'quotationArticleMissing',
            unpriced: 'quotationArticleUnpriced',
            denied: 'quotationArticleDenied',
            unavailable: 'quotationArticleUnavailable',
          } as const
        )[found.kind],
      );
      return;
    }
    const { article } = found;
    this.articles.update((items) => [
      ...items.filter((item) => item.sku !== article.sku),
      {
        sku: article.sku,
        revision: '',
        name: article.name,
        price_eur: article.price,
        per: article.per,
      },
    ]);
    const value = `${article.sku}@`;
    const empty = this.lines.controls.find(
      (line) => line.controls.product.value === '',
    );
    if (empty) empty.controls.product.setValue(value);
    else if (this.lines.length < maxQuotationLines) {
      const line = lineForm();
      line.controls.product.setValue(value);
      this.lines.push(line);
    }
    this.articleSku.reset('');
    this.articleStatus.set('quotationArticleAdded');
  }

  protected savedPrice(index: number) {
    return this.saved()[index] ?? null;
  }

  protected addLine() {
    if (this.lines.length >= maxQuotationLines) return;
    this.lines.push(lineForm());
  }

  protected removeLine(index: number) {
    if (this.lines.length <= 1) return;
    this.lines.removeAt(index);
    this.saved.update((prices) => prices.filter((_, at) => at !== index));
  }

  protected submit() {
    const customer = this.customer();
    if (!customer) {
      this.local.set('quotationChooseCustomer');
      return;
    }
    const lines: QuotationLineInput[] = [];
    for (const value of this.lines.getRawValue()) {
      const line = this.line(value);
      if (!line) {
        this.local.set('quotationInvalid');
        return;
      }
      lines.push(line);
    }
    const discount = this.form.controls.discount.value.trim();
    const percent = discount ? canonicalPercent(discount) : null;
    if (!lines.length || (discount && percent === null)) {
      this.local.set('quotationInvalid');
      return;
    }
    this.local.set(null);
    this.submitted.emit({
      customer_id: customer.id,
      lines,
      ...(percent !== null ? { discount_percent: percent } : {}),
    });
  }

  private line(value: {
    product: string;
    pieces: string;
    price: string;
    discount: string;
  }): QuotationLineInput | null {
    const [sku = '', revision = ''] = value.product.split('@');
    const pieces = value.pieces.trim();
    const priceText = value.price.trim();
    const discountText = value.discount.trim();
    const price = priceText ? canonicalUnitPrice(priceText) : null;
    const discount = discountText ? canonicalPercent(discountText) : null;
    if (
      !isQuotationSku(sku) ||
      (revision !== '' && !isQuotationRevision(revision)) ||
      !isQuotationPieces(pieces) ||
      (priceText && price === null) ||
      (discountText && discount === null)
    )
      return null;
    return {
      sku,
      // A saved line without a product revision keeps naming the article.
      ...(revision ? { product_revision: revision } : {}),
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
    };
  }
}
