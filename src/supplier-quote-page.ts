import { Component, computed, inject } from '@angular/core';
import { BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { QuoteEntryPreview } from './quote-entry-preview';
import { Feedback, PageHeading } from './ui';

@Component({
  imports: [Feedback, PageHeading, QuoteEntryPreview],
  template: `
    <erp-page-heading [title]="t()('supplierQuoteTitle')" />
    @if (enabled()) {
      <erp-quote-entry-preview [authorized]="true" />
    } @else {
      <erp-feedback [message]="t()('supplierQuoteDisabled')" />
    }
  `,
})
export class SupplierQuotePage {
  private readonly identity = inject(BrowserIdentity);
  protected readonly enabled = computed(
    () => this.identity.available()?.supplierQuoteDrafts === true,
  );
  protected readonly t = inject(Preferences).t;
}
