import { Component, inject } from '@angular/core';
import { MasterDataGlossary } from './master-data-glossary';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-supplier-quote-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('supplierQuoteIntro') }}</p>
    <p>{{ t()('quoteGuideReview') }}</p>
    <p>{{ t()('quoteGuideSave') }}</p>
    <erp-master-data-glossary
      [entries]="['stockUnit', 'purchaseUnit', 'priceBasis', 'quoteCurrency']"
    />
  `,
})
export class SupplierQuoteGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-manual-purchase-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('manualPurchaseGuidePreview') }}</p>
    <p>{{ t()('manualPurchaseGuideSave') }}</p>
  `,
})
export class ManualPurchaseGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-planned-purchase-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <h3>{{ t()('procurementDraft') }}</h3>
    <p>{{ t()('plannedPurchaseGuideDraft') }}</p>
    <h3>{{ t()('budgetApproval') }}</h3>
    <p>{{ t()('plannedPurchaseGuideApproval') }}</p>
    <h3>{{ t()('purchaseIssuance') }}</h3>
    <p>{{ t()('plannedPurchaseGuideIssue') }}</p>
    <h3>{{ t()('receiptTitle') }}</h3>
    <p>{{ t()('plannedPurchaseGuideReceipt') }}</p>
  `,
})
export class PlannedPurchaseGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-purchase-supply-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('purchaseSupplyGuideRead') }}</p>
  `,
})
export class PurchaseSupplyGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-supplier-confirmation-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('supplierConfirmationGuideReview') }}</p>
    <p>{{ t()('supplierConfirmationGuideSave') }}</p>
  `,
})
export class SupplierConfirmationGuide {
  protected readonly t = inject(Preferences).t;
}
