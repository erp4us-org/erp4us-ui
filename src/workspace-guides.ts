import { Component, inject } from '@angular/core';
import { MasterDataGlossary } from './master-data-glossary';
import { Preferences } from './preferences';

// Short, task-first help for the views that had none; terms come from the shared glossary.

@Component({
  selector: 'erp-warehouse-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('warehouseGuidePurpose') }}</p>
    <p>{{ t()('warehouseGuideWork') }}</p>
    <erp-master-data-glossary
      [entries]="['location', 'reservation', 'kanban', 'stockUnit']"
    />
  `,
})
export class WarehouseGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-kanban-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('kanbanGuidePurpose') }}</p>
    <p>{{ t()('kanbanGuideWork') }}</p>
    <erp-master-data-glossary [entries]="['kanban', 'location']" />
  `,
})
export class KanbanGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-bom-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('bomGuidePurpose') }}</p>
    <p>{{ t()('bomGuideWork') }}</p>
    <erp-master-data-glossary
      [entries]="['bom', 'revision', 'effectivity', 'sku']"
    />
  `,
})
export class BomGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-manufacturing-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('manufacturingGuidePurpose') }}</p>
    <p>{{ t()('manufacturingGuideWork') }}</p>
    <erp-master-data-glossary
      [entries]="['grossRequirement', 'bom', 'stockUnit']"
    />
  `,
})
export class ManufacturingGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-purchase-directory-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('purchaseDirectoryGuidePurpose') }}</p>
    <p>{{ t()('purchaseDirectoryGuideWork') }}</p>
    <erp-master-data-glossary
      [entries]="['issuedOrder', 'sku', 'purchaseUnit']"
    />
  `,
})
export class PurchaseDirectoryGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-sales-list-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('salesListGuidePurpose') }}</p>
    <p>{{ t()('salesListGuideWork') }}</p>
    <erp-master-data-glossary
      [entries]="['reservation', 'shortage', 'sku', 'revision']"
    />
  `,
})
export class SalesListGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-stock-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('stockGuidePurpose') }}</p>
    <erp-master-data-glossary [entries]="['location', 'stockUnit']" />
  `,
})
export class StockGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-supplier-prices-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('supplierPricesGuidePurpose') }}</p>
    <p>{{ t()('supplierPricesGuideWork') }}</p>
    <erp-master-data-glossary
      [entries]="['priceBasis', 'quoteCurrency', 'purchaseUnit']"
    />
  `,
})
export class SupplierPricesGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-import-guide',
  template: `<p>{{ t()('importGuidePurpose') }}</p>`,
})
export class ImportGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-reorder-guide',
  template: `<p>{{ t()('reorderGuidePurpose') }}</p>`,
})
export class ReorderGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-documents-guide',
  template: `<p>{{ t()('documentsGuidePurpose') }}</p>
    <p>{{ t()('documentsDirectoryFilterNote') }}</p>`,
})
export class DocumentsGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-administration-guide',
  template: `
    <p>{{ t()('administrationGuidePurpose') }}</p>
    <p>{{ t()('administrationGuideWork') }}</p>
  `,
})
export class AdministrationGuide {
  protected readonly t = inject(Preferences).t;
}
