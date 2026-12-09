import { Component, computed, inject, input } from '@angular/core';
import { Preferences } from './preferences';
import type { SupplierQuoteEvidence } from './supplier-quote-api';
import { formatSupplierQuoteNet } from './supplier-quote-format';

@Component({
  selector: 'erp-supplier-quote-evidence',
  templateUrl: './supplier-quote-evidence.html',
  styles: `
    dd {
      overflow-wrap: anywhere;
    }

    dd + dt {
      margin-block-start: var(--space-3);
    }
  `,
})
export class SupplierQuoteEvidenceDetails {
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly evidence = input.required<SupplierQuoteEvidence>();
  readonly savedId = input<string | null>(null);
  readonly pendingId = input<string | null>(null);
  private readonly separator = computed(() =>
    this.preferences.locale() === 'de' ? ',' : '.',
  );

  protected localize(value: string) {
    return value.replace('.', this.separator());
  }

  protected formatOwnerNet(calculation: SupplierQuoteEvidence) {
    return formatSupplierQuoteNet(calculation, this.separator(), this.t());
  }
}
