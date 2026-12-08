import { Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { LucideCalculator, LucideCornerDownLeft } from '@lucide/angular';
import { map } from 'rxjs';
import { Preferences } from './preferences';
import {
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
    Section,
    Feedback,
  ],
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

    button {
      max-inline-size: 100%;
      text-align: start;
    }
  `,
})
export class QuoteEntryPreview {
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly units = quoteUnits;
  protected readonly rounding = defaultLineRounding;
  protected readonly currencies = quoteCurrencies;
  protected readonly samplePack = packQuote;
  protected readonly sampleService = serviceQuote;
  protected readonly evidence = packEvidence;
  protected readonly form = inject(FormBuilder).nonNullable.group(emptyQuote);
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
  protected readonly result = computed(() =>
    this.previewRequested()
      ? previewQuote(this.entry(), this.separator())
      : null,
  );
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
    this.form.setValue({
      ...example,
      quantity: example.quantity.replace('.', this.separator()),
      amount: example.amount.replace('.', this.separator()),
      basis: example.basis.replace('.', this.separator()),
    });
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
