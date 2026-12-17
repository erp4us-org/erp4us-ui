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

@Component({
  selector: 'erp-roles-guide',
  template: `
    <p>{{ t()('accessMatrixIntro') }}</p>
    <p>{{ t()('accessDefaultWarning') }}</p>
  `,
})
export class RolesGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-service-guide',
  template: `
    <p>{{ t()('svcCheckIntro') }}</p>
    <h3>{{ t()('svcActionUpdate') }}</h3>
    <p>{{ t()('svcConfirmUpdate') }}</p>
    <h3>{{ t()('svcActionRestart') }}</h3>
    <p>{{ t()('svcConfirmRestart') }}</p>
  `,
})
export class ServiceGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-models-guide',
  template: `
    <h3>{{ t()('aiModelPolicyTitle') }}</h3>
    <p>{{ t()('aiModelPolicyIntro') }}</p>
    <p>{{ t()('modelClassicSearch') }}</p>
    <h3>{{ t()('aiModelsConfiguration') }}</h3>
    <p>{{ t()('aiModelsHostManaged') }}</p>
    <p>{{ t()('modelCapabilitiesIntro') }}</p>
    <h3>{{ t()('aiModelsBudget') }}</h3>
    <p>{{ t()('aiModelsBudgetIntro') }}</p>
  `,
})
export class ModelsGuide {
  protected readonly t = inject(Preferences).t;
}

@Component({
  selector: 'erp-system-guide',
  template: `
    <h3>{{ t()('adminLogs') }}</h3>
    <p>{{ t()('logsV2Intro') }}</p>
    <p>{{ t()('logsIntro') }}</p>
    <h3>{{ t()('adminChecks') }}</h3>
    <p>{{ t()('healthIntro') }}</p>
    <h3>{{ t()('relTitle') }}</h3>
    <p>{{ t()('relHelp') }}</p>
    <p>{{ t()('maintenanceHelp') }}</p>
    <h3>{{ t()('adminMessaging') }}</h3>
    <p>{{ t()('adminMessagingIntro') }}</p>
    <p>{{ t()('natsCountersNote') }}</p>
    <p>{{ t()('relayHeartbeatIntro') }}</p>
  `,
})
export class SystemGuide {
  protected readonly t = inject(Preferences).t;
}
