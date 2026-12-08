import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  LucideCalculator,
  LucideCornerDownLeft,
  LucideSave,
  LucideSearch,
} from '@lucide/angular';
import { map } from 'rxjs';
import { ArticleApi } from './article-api';
import { Preferences } from './preferences';
import {
  canonicalQuoteDecimal,
  comparisonBases,
  defaultLineRounding,
  exactText,
  packEvidence,
  packQuote,
  previewQuote,
  priceForBasis,
  quoteCurrencies,
  quoteUnits,
  ratioText,
  serviceQuote,
} from './quote-values';
import type {
  Decimal,
  DecimalSeparator,
  QuoteEntry,
  Ratio,
} from './quote-values';
import { Feedback, Section } from './ui';
import {
  decodeSupplierQuoteTerms,
  supplierQuoteCurrencies,
  supplierQuoteCurrency,
  supplierQuoteId,
  type SupplierQuoteCalculation,
  type SupplierQuoteRounding,
} from './supplier-quote-api';
import {
  SupplierQuoteWorkflow,
  type SupplierQuotePreview,
  type SupplierQuoteReview,
  type SupplierQuoteView,
} from './supplier-quote-workflow';
import { SupplierQuoteReference } from './supplier-quote-reference';
import { formatSupplierQuoteNet } from './supplier-quote-format';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import type { WorkspaceQuoteProposal } from './workspace-quote-proposal';

const emptyQuote: QuoteEntry = {
  quantity: '',
  quantityUnit: '',
  amount: '',
  currency: '',
  basis: '',
  priceUnit: '',
  usePackEvidence: false,
};

@Component({
  selector: 'erp-quote-entry-preview',
  imports: [
    ReactiveFormsModule,
    LucideCalculator,
    LucideCornerDownLeft,
    LucideSave,
    LucideSearch,
    Section,
    Feedback,
    SupplierQuoteReference,
  ],
  providers: [SupplierQuoteWorkflow],
  templateUrl: './quote-entry-preview.html',
  styles: `
    :host {
      display: block;
      margin-block-start: var(--space-3);
      overflow-wrap: anywhere;
    }

    .quote-fields {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
      gap: var(--space-2);
    }

    .quote-fields > div {
      min-inline-size: 0;
    }

    .quote-fields input,
    .quote-fields select {
      inline-size: 100%;
    }

    fieldset,
    form > p,
    dd + dt {
      margin-block-start: var(--space-3);
    }

    .quote-entry {
      border: 0;
      margin: 0;
      min-inline-size: 0;
      padding: 0;
    }

    button {
      max-inline-size: 100%;
      text-align: start;
    }
  `,
})
export class QuoteEntryPreview {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  readonly authorized = input(false);
  protected readonly owner = inject(SupplierQuoteWorkflow);
  protected readonly t = this.preferences.t;
  protected readonly units = quoteUnits;
  protected readonly rounding = defaultLineRounding;
  protected readonly currencies = computed(() =>
    this.authorized() ? supplierQuoteCurrencies : quoteCurrencies,
  );
  protected readonly samplePack = packQuote;
  protected readonly sampleService = serviceQuote;
  protected readonly evidence = packEvidence;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    ...emptyQuote,
    quantityUnit: new FormControl('', { nonNullable: true }),
    priceUnit: new FormControl('', { nonNullable: true }),
    articleId: '',
    supplierId: '',
    quoteReference: '',
  });
  protected readonly draftId = new FormControl('', { nonNullable: true });
  protected readonly entry = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  private readonly separator = computed<DecimalSeparator>(() =>
    this.preferences.locale() === 'de' ? ',' : '.',
  );
  private readonly previewRequested = linkedSignal(() => {
    this.entry();
    this.separator();
    return false;
  });
  private readonly reviewContext = computed(() => ({
    entry: this.entry(),
    separator: this.separator(),
    scope: this.api.scopedContext(),
    fresh: this.api.freshCredential(),
  }));
  protected readonly reviewed = linkedSignal<SupplierQuoteReview | null>(() => {
    this.reviewContext();
    return null;
  });
  protected readonly entryInvalid = linkedSignal(() => {
    this.reviewContext();
    return false;
  });
  protected readonly readingInvalid = signal(false);
  protected readonly proposal = linkedSignal<WorkspaceQuoteProposal | null>(
    () => {
      this.api.scopedContext();
      this.api.freshCredential();
      return null;
    },
  );

  constructor() {
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (goal?.kind === 'supplier-quote' && this.authorized())
          this.proposal.set(goal.proposal);
      });
    effect(() => {
      if (!this.authorized()) return;
      this.api.scopedContext();
      this.api.freshCredential();
      const proposal = this.proposal();
      untracked(() =>
        this.form.reset(
          proposal
            ? {
                quantity: this.localize(proposal.quantity?.value ?? ''),
                quantityUnit: proposal.quantity?.unit ?? '',
                amount: this.localize(proposal.amount ?? ''),
                currency: proposal.currency ?? '',
                basis: this.localize(proposal.basis ?? ''),
                priceUnit: proposal.priceUnit ?? '',
              }
            : undefined,
        ),
      );
      this.draftId.reset();
      this.readingInvalid.set(false);
    });
  }
  protected readonly result = computed(() => {
    if (!this.previewRequested()) return null;
    const entry = this.entry();
    return previewQuote(
      {
        ...entry,
        quantityUnit:
          quoteUnits.find((unit) => unit === entry.quantityUnit) ?? '',
        priceUnit: quoteUnits.find((unit) => unit === entry.priceUnit) ?? '',
      },
      this.separator(),
    );
  });
  protected readonly comparison = computed(() => {
    const comparable = this.result()?.comparable;
    return comparable
      ? comparisonBases.map((basis) => ({
          basis,
          amount: this.formatRatio(priceForBasis(comparable, basis)),
        }))
      : [];
  });
  protected format(value: Decimal, fixedScale = false): string {
    return exactText(value, this.separator(), fixedScale);
  }

  protected formatRatio(value: Ratio): string {
    return ratioText(value, this.separator());
  }

  protected load(example: QuoteEntry) {
    this.form.patchValue({
      ...example,
      quantity: example.quantity.replace('.', this.separator()),
      amount: example.amount.replace('.', this.separator()),
      basis: example.basis.replace('.', this.separator()),
    });
  }

  protected localize(value: string) {
    return value.replace('.', this.separator());
  }

  protected formatOwnerNet(
    calculation: SupplierQuoteCalculation<SupplierQuoteRounding>,
  ) {
    return formatSupplierQuoteNet(calculation, this.separator(), this.t());
  }

  protected async review(view: SupplierQuotePreview) {
    const proposal = this.proposal();
    if (proposal && view !== 'half-up-save') return;
    if (this.owner.busy() || this.owner.pending() || !this.owner.canWrite())
      return;
    const context = this.reviewContext();
    const values = context.entry;
    this.reviewed.set(null);
    this.owner.notice.set(null);
    const decimal = (value: string) =>
      canonicalQuoteDecimal(value, context.separator);
    const terms =
      supplierQuoteCurrency(values.currency) &&
      decodeSupplierQuoteTerms({
        article_id: values.articleId.trim(),
        supplier_id: values.supplierId.trim(),
        quote_reference: values.quoteReference,
        quantity: {
          value: decimal(values.quantity),
          unit: values.quantityUnit,
        },
        unit_price: {
          amount: decimal(values.amount),
          currency: values.currency,
          per: { value: decimal(values.basis), unit: values.priceUnit },
        },
      });
    this.entryInvalid.set(!terms);
    if (!terms) return;
    const reviewed = await this.owner.preview(terms, view);
    if (context !== this.reviewContext() || proposal !== this.proposal())
      return;
    if (
      reviewed &&
      proposal?.reportedPackSize &&
      (reviewed.calculation.pack_rule.purchase_unit !==
        proposal.quantity?.unit ||
        reviewed.calculation.pack_rule.stock_per_purchase.value !==
          proposal.reportedPackSize)
    ) {
      this.owner.notice.set('supplierQuoteAssistPackConflict');
      return;
    }
    this.reviewed.set(reviewed);
  }

  protected async save() {
    const review = this.reviewed();
    if (!review || review.view === 'policy-versioned' || this.owner.busy())
      return;
    this.reviewed.set(null);
    await this.owner.save(review);
    const saved = this.owner.saved();
    if (review.view === 'half-up-save' && saved?.id === review.id) {
      this.draftId.setValue(saved.id);
      this.readingInvalid.set(false);
    }
  }

  protected read(id: string, view: SupplierQuoteView) {
    if (this.owner.busy()) return;
    this.readingInvalid.set(!supplierQuoteId(id));
    if (!this.readingInvalid()) {
      this.reviewed.set(null);
      this.entryInvalid.set(false);
      void this.owner.read(id, view);
    }
  }

  protected preview(
    quantityField: HTMLInputElement,
    amountField: HTMLInputElement,
    basisField: HTMLInputElement,
  ) {
    this.previewRequested.set(true);
    const result = this.result();
    if (result?.quantity.status === 'invalid') quantityField.focus();
    else if (result?.amount.status === 'invalid') amountField.focus();
    else if (result?.basis.status === 'invalid') basisField.focus();
  }
}
