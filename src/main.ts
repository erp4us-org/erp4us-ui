import {
  administrationRedirect,
  companiesRoute,
  rolesRoute,
  systemRoute,
  usersRoute,
} from './administration-routes';
import { usersManageGrant } from './access-api';
import { companyProfileRead, companyProfileRoute } from './company-profile-api';
import {
  importGrants,
  importRoute,
  stockCorrectionGrants,
  stockImportRoute,
} from './master-data-import-api';
import { stockCorrectionRoute } from './stock-correction-api';
import { identityDirectoryGrant } from './identity-directory-api';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideBrnButtonConfig } from '@spartan-ng/helm/button';
import {
  provideRouter,
  Router,
  TitleStrategy,
  type Routes,
} from '@angular/router';
import { PageTitleStrategy } from './document-title';
import { inject } from '@angular/core';
import {
  LucideActivity,
  LucideDatabase,
  LucideClipboardList,
  LucideFactory,
  LucideLayoutDashboard,
  LucideShoppingCart,
  LucideWallet,
  LucideFiles,
  LucideWarehouse,
} from '@lucide/angular';
import { Shell } from './shell';
import { Workspace, WorkspaceAccess } from './workspace';
import { ArticleSearch } from './article-search';
import { ManualPurchase } from './manual-purchase';
import { SupplierConfirmation } from './supplier-confirmation';
import { supplierConfirmationRoute } from './supplier-confirmation-api';
import { supplierPricesRoute } from './supplier-prices-api';
import { bomRevisionRoute } from './bom-revision-api';
import { bomExplorerRoute } from './bom-explorer-api';
import { stockRunGrants, stockRunsRoute } from './stock-run-api';
import { supplierQuoteRoute } from './supplier-quote-api';
import { issuedPurchaseRoute } from './purchase-batch-api';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { inboundMailRoute, mailGrants, mailRoute } from './mail-api';
import {
  orderPurchasingGrants,
  reorderRoute,
  stockOrderRoute,
} from './order-purchasing-api';
import { documentGrants, documentsRoute } from './documents-api';
import {
  classificationRead,
  isLoopback,
  platformDiagnosticsPermissions,
  purchaseOrderRead,
  salesOrderRead,
} from './article-api';
import {
  classificationAttributePath,
  classificationAttributesRoute,
  classificationRevisionPath,
  classificationRoute,
  createAttributeRoute,
  createClassRoute,
} from './article-classification-api';
import { authCallbackPath, supportsBrowserSignIn } from './browser-identity';
import {
  Products,
  ProductRegistration,
  ProductDetail,
  ClassifiedProductGuide,
  ProductGuide,
  confirmLeave,
} from './products';
import { SHELL_REGISTRATION, type ShellRegistration } from './navigation';
import { Manufacturing } from './manufacturing';
import { SignInCallback } from './sign-in-callback';
import { Partners } from './partners';
import { partnersRoute, partnerRead } from './partner-api';
import { PartnerDetail } from './partner-detail';
import { PartnerGuide } from './master-data-glossary';
import { ClassificationGuide } from './classification-guide';
import {
  ManualPurchaseGuide,
  PlannedPurchaseGuide,
  PurchaseSupplyGuide,
  SupplierConfirmationGuide,
  SupplierQuoteGuide,
} from './purchasing-guide';
import { SalesOrders } from './sales-orders';
import { SalesQuotationGuide, SalesQuotations } from './sales-quotations';
import { SalesInvoiceGuide, SalesInvoices } from './sales-invoices';
import { OpenItems, OpenItemsGuide } from './open-items';
import {
  exportGrants,
  openItemGrants,
  openItemsRoute,
  taxAdvisorExportRoute,
} from './open-items-api';
import { TaxAdvisorExport, TaxAdvisorExportGuide } from './tax-advisor-export';
import { SalesInvoiceDetail } from './sales-invoice-detail';
import { invoiceGrants, salesInvoicesRoute } from './sales-invoice-api';
import {
  supplierInvoiceGrants,
  supplierInvoicesRoute,
} from './supplier-invoice-api';
import { SupplierInvoiceGuide, SupplierInvoices } from './supplier-invoices';
import { SupplierInvoiceDetail } from './supplier-invoice-detail';
import {
  InboundMail,
  InboundMailDetail,
  InboundMailGuide,
} from './inbound-mail';
import { SalesQuotationDetail } from './sales-quotation-detail';
import { quotationGrants, salesQuotationsRoute } from './sales-quotation-api';
import { salesAllocationSegment, salesOrdersRoute } from './sales-api';
import { SalesOrderDetail, SalesOrderGuide } from './sales-order-detail';
import {
  salesOrderBoardRoute,
  salesOrderFileSegment,
} from './sales-order-flow';
import {
  AdministrationGuide,
  RolesGuide,
  ServiceGuide,
  ModelsGuide,
  SystemGuide,
  BomGuide,
  DocumentsGuide,
  ImportGuide,
  KanbanGuide,
  ManufacturingGuide,
  PurchaseDirectoryGuide,
  ReorderGuide,
  SalesListGuide,
  StockGuide,
  SupplierPricesGuide,
  WarehouseGuide,
} from './workspace-guides';
import { OrderReservation } from './order-reservation';
import { materialPlansRoute } from './material-plan-api';
import { MaterialPlanDetail, MaterialPlanGuide } from './material-plan-detail';
import {
  ReceiptCheckpointDetail,
  ReceiptCheckpointGuide,
} from './receipt-checkpoint-detail';
import {
  receiptCheckpointRoute,
  shipmentLookupRoute,
  shipmentReviewRoute,
} from './record-links';
import {
  ProductionRunDetail,
  ProductionRunGuide,
} from './production-run-detail';
import {
  productionRunLookupRoute,
  productionRunRoute,
} from './production-run-ref';
import { ShipmentReview, ShipmentReviewGuide } from './shipment-review';
import { DeliveredUnitGuide, DeliveredUnitPage } from './delivered-unit';
import { deliveredUnitsRoute } from './delivered-unit-api';
import {
  articleSearchRoute,
  assignmentSearchRoute,
} from './workspace-goal-navigation';
import { extendedSearchRoute } from './workspace-search-state';
import { MaterialShortages } from './material-shortages';
import { materialShortagesRoute } from './material-shortages-api';
import { StockThreshold } from './stock-threshold';
import { stockThresholdRoute } from './stock-threshold-api';
import { warehouseReaders, warehouseRoute } from './warehouse-api';
import { goodsReceiptGrants, goodsReceiptRoute } from './goods-receipt-route';
import { ReceiptGuide, receiptHelp } from './handbook';
import { kanbanGrants, kanbanRoute } from './kanban-api';
import {
  workspaceModelsGrant,
  workspaceModelsRoute,
} from './workspace-models-api';

const registration: ShellRegistration = {
  modules: [
    {
      schemaVersion: 1,
      id: 'workspace',
      section: 'workspace',
      label: 'workspace',
      icon: LucideLayoutDashboard,
      route: '/',
      groups: [],
    },
    {
      schemaVersion: 1,
      id: 'master-data',
      section: 'workspace',
      label: 'masterData',
      icon: LucideDatabase,
      route: '/products',
      groups: [
        {
          id: 'catalog',
          label: 'catalog',
          entries: [
            { id: 'products', label: 'products', route: '/products' },
            {
              id: 'article-classifications',
              label: 'articleClasses',
              route: classificationRoute,
              permissions: [classificationRead],
            },
            {
              id: 'partners',
              label: 'partners',
              route: partnersRoute,
              permissions: [partnerRead],
            },
            {
              id: 'master-data-import',
              label: 'importTitle',
              route: importRoute,
              permissions: [importGrants.check],
            },
          ],
        },
      ],
    },
    {
      schemaVersion: 1,
      id: 'sales',
      section: 'operations',
      label: 'salesModule',
      icon: LucideShoppingCart,
      route: salesOrdersRoute,
      groups: [
        {
          id: 'sales-documents',
          label: 'salesArea',
          entries: [
            {
              id: 'sales-quotations',
              label: 'salesQuotationList',
              route: salesQuotationsRoute,
              permissions: [quotationGrants.read],
            },
            {
              id: 'sales-orders',
              label: 'salesOrderList',
              route: salesOrdersRoute,
              permissions: [salesOrderRead],
            },
            {
              id: 'sales-order-board',
              label: 'salesOrderBoard',
              route: salesOrderBoardRoute,
              permissions: [salesOrderRead],
            },
            {
              id: 'sales-invoices',
              label: 'salesInvoiceList',
              route: salesInvoicesRoute,
              permissions: [invoiceGrants.read],
            },
          ],
        },
      ],
      anyPermission: [salesOrderRead, quotationGrants.read, invoiceGrants.read],
    },
    {
      schemaVersion: 1,
      id: 'manufacturing',
      section: 'operations',
      label: 'manufacturing',
      icon: LucideFactory,
      route: '/manufacturing',
      groups: [
        {
          id: 'manufacturing-structure',
          label: 'manufacturing',
          entries: [
            {
              id: 'material-needs',
              label: 'materialNeeds',
              route: '/manufacturing',
              permissions: ['manufacturing.plan.read'],
            },
            {
              id: 'bom-explorer',
              label: 'bomExplorer',
              route: bomExplorerRoute,
              permissions: ['manufacturing.plan.read'],
            },
            {
              id: 'stock-runs',
              label: 'stockRuns',
              route: stockRunsRoute,
              anyPermission: [stockRunGrants.read, stockRunGrants.posting],
            },
          ],
        },
      ],
      anyPermission: [
        'manufacturing.plan.read',
        stockRunGrants.read,
        stockRunGrants.posting,
      ],
    },
    {
      schemaVersion: 1,
      id: 'procurement',
      section: 'operations',
      label: 'purchaseDirectory',
      icon: LucideClipboardList,
      route: purchaseDirectoryRoute,
      groups: [
        {
          id: 'purchasing',
          label: 'purchasingArea',
          entries: [
            {
              id: 'purchase-orders',
              label: 'purchaseDirectory',
              route: purchaseDirectoryRoute,
              permissions: [purchaseOrderRead],
            },
            {
              id: 'supplier-invoices',
              label: 'supplierInvoiceList',
              route: supplierInvoicesRoute,
              permissions: [supplierInvoiceGrants.read],
            },
            {
              id: 'reorder',
              label: 'reorder',
              route: reorderRoute,
              permissions: [
                orderPurchasingGrants.read,
                orderPurchasingGrants.reservation,
                orderPurchasingGrants.article,
                orderPurchasingGrants.partner,
              ],
            },
            {
              id: 'stock-order',
              label: 'stockOrderNew',
              route: stockOrderRoute,
              permissions: [
                orderPurchasingGrants.draft,
                orderPurchasingGrants.article,
                orderPurchasingGrants.partner,
              ],
            },
          ],
        },
      ],
      permissions: [purchaseOrderRead],
    },
    // No ledger (ROADMAP #804): receivables and payables from the invoices,
    // and the export for the tax advisor.
    {
      schemaVersion: 1,
      id: 'finance',
      section: 'operations',
      label: 'financeModule',
      icon: LucideWallet,
      route: openItemsRoute,
      groups: [
        {
          id: 'finance-area',
          label: 'financeArea',
          entries: [
            {
              id: 'open-items',
              label: 'openItemsTitle',
              route: openItemsRoute,
              anyPermission: [
                openItemGrants.receivable,
                openItemGrants.payable,
              ],
            },
            {
              id: 'tax-advisor-export',
              label: 'taxExportTitle',
              route: taxAdvisorExportRoute,
              anyPermission: [exportGrants.receivable, exportGrants.payable],
            },
          ],
        },
      ],
      anyPermission: [openItemGrants.receivable, openItemGrants.payable],
    },
    {
      schemaVersion: 1,
      id: 'inventory',
      section: 'operations',
      label: 'warehouseWorkspace',
      icon: LucideWarehouse,
      route: warehouseRoute,
      groups: [
        {
          id: 'inventory-stock',
          label: 'stockGroup',
          entries: [
            {
              id: 'warehouse',
              label: 'warehouseWorkspace',
              route: warehouseRoute,
              anyPermission: [...warehouseReaders, kanbanGrants.read],
            },
            {
              id: 'goods-receipts',
              label: 'goodsReceipts',
              route: goodsReceiptRoute,
              permissions: [...goodsReceiptGrants],
            },
            {
              id: 'kanban',
              label: 'kanbanTitle',
              route: kanbanRoute,
              permissions: [kanbanGrants.read],
            },
            {
              id: 'stock-correction',
              label: 'stockCorrectionTitle',
              route: stockCorrectionRoute,
              permissions: [stockCorrectionGrants.read],
            },
            {
              id: 'stock-import',
              label: 'stockImportTitle',
              route: stockImportRoute,
              permissions: [stockCorrectionGrants.write],
            },
          ],
        },
      ],
      anyPermission: [
        ...warehouseReaders,
        kanbanGrants.read,
        stockCorrectionGrants.read,
        stockCorrectionGrants.write,
      ],
    },
    {
      schemaVersion: 1,
      id: 'documents',
      section: 'support',
      label: 'documentsDirectory',
      icon: LucideFiles,
      route: documentsRoute,
      groups: [
        {
          id: 'documents-area',
          label: 'documentsDirectory',
          entries: [
            {
              id: 'documents-directory',
              label: 'documentsDirectory',
              route: documentsRoute,
              permissions: [documentGrants.read, documentGrants.directory],
            },
            {
              id: 'inbound-mail',
              label: 'inboundMail',
              route: inboundMailRoute,
              permissions: [mailGrants.read],
            },
          ],
        },
      ],
      permissions: [documentGrants.read, documentGrants.directory],
    },
    {
      schemaVersion: 1,
      id: 'administration',
      section: 'support',
      label: 'administration',
      icon: LucideActivity,
      route: '/administration',
      groups: [
        {
          id: 'administration-tools',
          label: 'administration',
          entries: [
            {
              id: 'admin-users',
              label: 'adminUsers',
              route: usersRoute,
              permissions: [usersManageGrant],
            },
            {
              id: 'admin-roles',
              label: 'adminRoles',
              route: rolesRoute,
              permissions: [usersManageGrant],
            },
            {
              id: 'admin-companies',
              label: 'adminOrganizations',
              route: companiesRoute,
              permissions: [identityDirectoryGrant],
            },
            {
              id: 'company-profile',
              label: 'adminLetterhead',
              route: companyProfileRoute,
              permissions: [companyProfileRead],
            },
            {
              id: 'mail',
              label: 'mailSettings',
              route: mailRoute,
              anyPermission: [
                mailGrants.read,
                mailGrants.manage,
                mailGrants.configure,
              ],
            },
            {
              id: 'ai-models',
              label: 'adminModels',
              route: workspaceModelsRoute,
              anyPermission: [workspaceModelsGrant, 'platform.health.read'],
            },
            {
              id: 'admin-system',
              label: 'adminSystem',
              route: systemRoute,
              anyPermission: [...platformDiagnosticsPermissions],
            },
          ],
        },
      ],
      anyPermission: [
        ...platformDiagnosticsPermissions,
        workspaceModelsGrant,
        identityDirectoryGrant,
        usersManageGrant,
        companyProfileRead,
        mailGrants.read,
        mailGrants.manage,
      ],
    },
  ],
  panels: [
    { id: 'import-guide', title: 'importGuide', component: ImportGuide },
    { id: 'reorder-guide', title: 'reorderGuide', component: ReorderGuide },
    {
      id: 'documents-guide',
      title: 'documentsGuide',
      component: DocumentsGuide,
    },
    {
      id: 'administration-guide',
      title: 'administrationGuide',
      component: AdministrationGuide,
    },
    { id: 'models-guide', title: 'adminModels', component: ModelsGuide },
    { id: 'roles-guide', title: 'adminRoles', component: RolesGuide },
    { id: 'service-guide', title: 'svcLifecycle', component: ServiceGuide },
    { id: 'system-guide', title: 'adminSystem', component: SystemGuide },
    {
      id: 'warehouse-guide',
      title: 'warehouseGuide',
      component: WarehouseGuide,
    },
    { id: 'kanban-guide', title: 'kanbanGuide', component: KanbanGuide },
    {
      id: receiptHelp,
      title: 'goodsReceipts',
      component: ReceiptGuide,
      permissions: goodsReceiptGrants,
    },
    { id: 'bom-guide', title: 'bomGuide', component: BomGuide },
    {
      id: 'manufacturing-guide',
      title: 'manufacturingGuide',
      component: ManufacturingGuide,
    },
    {
      id: 'purchase-directory-guide',
      title: 'purchaseDirectoryGuide',
      component: PurchaseDirectoryGuide,
    },
    {
      id: 'sales-list-guide',
      title: 'salesListGuide',
      component: SalesListGuide,
    },
    { id: 'stock-guide', title: 'stockGuide', component: StockGuide },
    {
      id: 'supplier-prices-guide',
      title: 'supplierPricesGuide',
      component: SupplierPricesGuide,
    },
    {
      id: 'sales-quotation-guide',
      title: 'salesQuotationGuide',
      component: SalesQuotationGuide,
    },
    {
      id: 'sales-order-guide',
      title: 'salesOrderGuide',
      component: SalesOrderGuide,
    },
    {
      id: 'sales-invoice-guide',
      title: 'salesInvoiceGuide',
      component: SalesInvoiceGuide,
    },
    {
      id: 'open-items-guide',
      title: 'openItemsGuide',
      component: OpenItemsGuide,
    },
    {
      id: 'tax-advisor-export-guide',
      title: 'taxExportGuide',
      component: TaxAdvisorExportGuide,
    },
    {
      id: 'supplier-invoice-guide',
      title: 'supplierInvoiceGuide',
      component: SupplierInvoiceGuide,
    },
    {
      id: 'inbound-mail-guide',
      title: 'inboundMailGuide',
      component: InboundMailGuide,
    },
    {
      id: 'material-plan-guide',
      title: 'materialPlanGuide',
      component: MaterialPlanGuide,
    },
    { id: 'product-guide', title: 'productGuide', component: ProductGuide },
    {
      id: 'classified-product-guide',
      title: 'productGuide',
      component: ClassifiedProductGuide,
    },
    {
      id: 'classification-guide',
      title: 'classificationGuide',
      component: ClassificationGuide,
    },
    { id: 'partner-guide', title: 'partnerGuide', component: PartnerGuide },
    {
      id: 'manual-purchase-guide',
      title: 'manualPurchaseGuide',
      component: ManualPurchaseGuide,
    },
    {
      id: 'supplier-quote-guide',
      title: 'supplierQuoteGuide',
      component: SupplierQuoteGuide,
    },
    {
      id: 'planned-purchase-guide',
      title: 'plannedPurchaseGuide',
      component: PlannedPurchaseGuide,
    },
    {
      id: 'receipt-checkpoint-guide',
      title: 'receiptCheckpointTitle',
      component: ReceiptCheckpointGuide,
    },
    {
      id: 'production-run-guide',
      title: 'productionRunReview',
      component: ProductionRunGuide,
    },
    {
      id: 'shipment-review-guide',
      title: 'shipmentReview',
      component: ShipmentReviewGuide,
    },
    {
      id: 'delivered-unit-guide',
      title: 'deliveredUnit',
      component: DeliveredUnitGuide,
    },
    {
      id: 'purchase-supply-guide',
      title: 'purchaseSupplyGuide',
      component: PurchaseSupplyGuide,
    },
    {
      id: 'supplier-confirmation-guide',
      title: 'supplierConfirmationGuide',
      component: SupplierConfirmationGuide,
    },
  ],
  access: {
    installed: new Set([
      'workspace',
      'master-data',
      'inventory',
      'procurement',
      'manufacturing',
      'administration',
      'sales',
      'finance',
      'documents',
    ]),
    enabled: new Set([
      'workspace',
      'master-data',
      'inventory',
      'procurement',
      'manufacturing',
      'administration',
      'sales',
      'finance',
      'documents',
    ]),
    permissions: new Set(),
  },
  localSetup: isLoopback(),
};

const loadClassification = () =>
  import('./article-classification').then((page) => page.ArticleClassification);
const loadClassComposer = () =>
  import('./compose-article-class').then((page) => page.ComposeArticleClass);
const loadWarehouse = () =>
  import('./warehouse-workspace').then((page) => page.WarehouseWorkspace);
const loadGoodsReceipt = () =>
  import('./goods-receipt').then((page) => page.GoodsReceipt);
const loadKanban = () =>
  import('./kanban-workspace').then((page) => page.KanbanWorkspace);
const loadPurchaseDirectory = () =>
  import('./purchase-directory').then((page) => page.PurchaseDirectory);
const loadDocuments = () =>
  import('./documents-directory').then((page) => page.DocumentsDirectory);
const loadBomAnalysis = () =>
  import('./bom-analysis').then((page) => page.BomAnalysis);

const routes: Routes = [
  { path: '', component: Workspace, data: { module: 'workspace' } },
  {
    path: purchaseDirectoryRoute.slice(1),
    loadComponent: loadPurchaseDirectory,
    data: { module: 'procurement', panel: 'purchase-directory-guide' },
  },
  {
    path: `${purchaseDirectoryRoute.slice(1)}/:reference`,
    loadComponent: loadPurchaseDirectory,
    data: { module: 'procurement', panel: 'purchase-directory-guide' },
  },
  {
    path: reorderRoute.slice(1),
    loadComponent: () => import('./reorder').then((page) => page.Reorder),
    data: { module: 'procurement', panel: 'reorder-guide' },
  },
  {
    path: stockOrderRoute.slice(1),
    loadComponent: () =>
      import('./stock-order').then((page) => page.StockOrder),
    data: { module: 'procurement' },
  },
  {
    path: supplierInvoicesRoute.slice(1),
    component: SupplierInvoices,
    data: { module: 'procurement', panel: 'supplier-invoice-guide' },
  },
  {
    path: `${supplierInvoicesRoute.slice(1)}/:invoiceId`,
    component: SupplierInvoiceDetail,
    data: { module: 'procurement', panel: 'supplier-invoice-guide' },
  },
  {
    path: inboundMailRoute.slice(1),
    component: InboundMail,
    data: { module: 'documents', panel: 'inbound-mail-guide' },
  },
  {
    path: `${inboundMailRoute.slice(1)}/:mailId`,
    component: InboundMailDetail,
    data: { module: 'documents', panel: 'inbound-mail-guide' },
  },
  {
    path: documentsRoute.slice(1),
    loadComponent: loadDocuments,
    data: { module: 'documents', panel: 'documents-guide' },
  },
  {
    path: `${documentsRoute.slice(1)}/:id`,
    loadComponent: loadDocuments,
    data: { module: 'documents', panel: 'documents-guide' },
  },
  {
    path: warehouseRoute.slice(1),
    loadComponent: loadWarehouse,
    data: { module: 'inventory', panel: 'warehouse-guide' },
  },
  {
    path: goodsReceiptRoute.slice(1),
    loadComponent: loadGoodsReceipt,
    data: { module: 'inventory', panel: receiptHelp },
  },
  {
    path: `${goodsReceiptRoute.slice(1)}/:id`,
    loadComponent: loadGoodsReceipt,
    data: { module: 'inventory', panel: receiptHelp },
  },
  {
    path: `${goodsReceiptRoute.slice(1)}/:id/:receipt`,
    loadComponent: loadGoodsReceipt,
    data: { module: 'inventory', panel: receiptHelp },
  },
  {
    path: `${deliveredUnitsRoute.slice(1)}/:serial`,
    component: DeliveredUnitPage,
    data: { module: 'inventory', panel: 'delivered-unit-guide' },
  },
  {
    path: kanbanRoute.slice(1),
    loadComponent: loadKanban,
    data: { module: 'inventory', panel: 'kanban-guide' },
  },
  {
    path: `${kanbanRoute.slice(1)}/new`,
    loadComponent: loadKanban,
    data: { module: 'inventory', create: true },
  },
  {
    path: `${kanbanRoute.slice(1)}/points/:point`,
    loadComponent: loadKanban,
    data: { module: 'inventory', panel: 'kanban-guide' },
  },
  {
    path: `${kanbanRoute.slice(1)}/requests/:request`,
    loadComponent: loadKanban,
    data: { module: 'inventory', panel: 'kanban-guide' },
  },
  {
    path: `${warehouseRoute.slice(1)}/:id`,
    loadComponent: loadWarehouse,
    data: { module: 'inventory', panel: 'warehouse-guide' },
  },
  {
    path: `${warehouseRoute.slice(1)}/:id/reservations/:reservation`,
    loadComponent: loadWarehouse,
    data: { module: 'inventory', panel: 'warehouse-guide' },
  },
  {
    path: stockThresholdRoute.slice(1),
    component: StockThreshold,
    data: { module: 'workspace', panel: 'stock-guide' },
  },
  {
    path: articleSearchRoute.slice(1),
    component: ArticleSearch,
    data: { module: 'workspace', panel: 'product-guide' },
  },
  {
    path: extendedSearchRoute.slice(1),
    loadComponent: () =>
      import('./extended-search').then((page) => page.ExtendedSearch),
    data: { module: 'workspace' },
  },
  {
    path: 'purchase-drafts',
    component: ManualPurchase,
    data: { module: 'workspace', panel: 'manual-purchase-guide' },
  },
  {
    path: 'purchase-drafts/:id',
    component: ManualPurchase,
    data: { module: 'workspace', panel: 'manual-purchase-guide' },
  },
  {
    path: `${issuedPurchaseRoute.slice(1)}/:planId/:batchId`,
    loadComponent: () =>
      import('./issued-purchase-detail').then(
        (page) => page.IssuedPurchaseDetail,
      ),
    data: { module: 'workspace', panel: 'planned-purchase-guide' },
  },
  {
    path: `${receiptCheckpointRoute.slice(1)}/:orderId/:lineId/:planId/:purchaseOrderId/:purchaseLineId`,
    component: ReceiptCheckpointDetail,
    data: { module: 'workspace', panel: 'receipt-checkpoint-guide' },
  },
  {
    path: `${productionRunLookupRoute.slice(1)}/:orderId/:lineId/:sku/A`,
    component: ProductionRunDetail,
    data: { module: 'workspace', panel: 'production-run-guide' },
  },
  {
    path: `${productionRunRoute.slice(1)}/:orderId/:lineId/:planId/:sku/A/:runId`,
    component: ProductionRunDetail,
    data: { module: 'workspace', panel: 'production-run-guide' },
  },
  {
    path: `${shipmentLookupRoute.slice(1)}/:orderId/:lineId`,
    component: ShipmentReview,
    data: { module: 'workspace', panel: 'shipment-review-guide' },
  },
  {
    path: `${shipmentReviewRoute.slice(1)}/:orderId/:lineId/:dispatchId`,
    component: ShipmentReview,
    data: { module: 'workspace', panel: 'shipment-review-guide' },
  },
  {
    path: supplierConfirmationRoute.slice(1),
    component: SupplierConfirmation,
    data: { module: 'workspace', panel: 'supplier-confirmation-guide' },
  },
  {
    path: bomRevisionRoute.slice(1),
    loadComponent: () =>
      import('./bom-revision').then((page) => page.BomRevision),
    data: { module: 'workspace' },
  },
  {
    path: supplierQuoteRoute.slice(1),
    loadComponent: () =>
      import('./supplier-quote-page').then((page) => page.SupplierQuotePage),
    data: { module: 'workspace', panel: 'supplier-quote-guide' },
  },
  {
    path: `${supplierQuoteRoute.slice(1)}/:id`,
    loadComponent: () =>
      import('./supplier-quote-detail').then(
        (page) => page.SupplierQuoteDetail,
      ),
    data: { module: 'workspace', panel: 'supplier-quote-guide' },
  },
  {
    path: supplierPricesRoute.slice(1),
    loadComponent: () =>
      import('./supplier-prices').then((page) => page.SupplierPrices),
    data: { module: 'workspace', panel: 'supplier-prices-guide' },
  },
  {
    path: materialShortagesRoute.slice(1),
    component: MaterialShortages,
    data: { module: 'workspace', panel: 'purchase-supply-guide' },
  },
  {
    path: `${materialShortagesRoute.slice(1)}/:order/:line/:plan`,
    component: MaterialShortages,
    data: { module: 'workspace', panel: 'purchase-supply-guide' },
  },
  {
    path: 'products',
    data: { module: 'master-data' },
    children: [
      { path: '', component: Products, data: { panel: 'product-guide' } },
      {
        path: classificationRoute.slice('/products/'.length),
        loadComponent: loadClassification,
        data: { panel: 'classification-guide' },
      },
      {
        path: classificationAttributesRoute.slice('/products/'.length),
        loadComponent: loadClassification,
        data: { attributes: true, panel: 'classification-guide' },
      },
      {
        path: createClassRoute.slice('/products/'.length),
        loadComponent: loadClassComposer,
        data: { panel: 'classification-guide' },
      },
      {
        path: `${classificationRevisionPath}/new`,
        loadComponent: loadClassComposer,
        data: { successor: true, panel: 'classification-guide' },
      },
      {
        path: classificationRevisionPath,
        loadComponent: loadClassification,
        data: { exact: true, panel: 'classification-guide' },
      },
      {
        path: classificationAttributePath,
        loadComponent: loadClassification,
        data: { exact: true, attributes: true, panel: 'classification-guide' },
      },
      {
        path: createAttributeRoute.slice('/products/'.length),
        loadComponent: () =>
          import('./create-article-attribute').then(
            ({ CreateArticleAttribute }) => CreateArticleAttribute,
          ),
        data: { panel: 'classification-guide' },
      },
      {
        path: 'search-by-name',
        component: ArticleSearch,
        data: { exactName: true, panel: 'product-guide' },
      },
      {
        path: assignmentSearchRoute.slice('/products/'.length),
        component: ArticleSearch,
        data: {
          assignClassification: true,
          panel: 'classified-product-guide',
        },
      },
      {
        path: 'new',
        component: ProductRegistration,
        canDeactivate: [confirmLeave],
        data: { panel: 'product-guide' },
      },
      {
        path: ':id',
        component: ProductDetail,
        data: { panel: 'classified-product-guide', sectionTabs: true },
      },
    ],
  },
  {
    path: 'local-access',
    component: WorkspaceAccess,
    canMatch: [supportsBrowserSignIn],
  },
  {
    path: authCallbackPath.slice(1),
    component: SignInCallback,
    canMatch: [supportsBrowserSignIn],
  },
  {
    path: partnersRoute.slice(1),
    component: Partners,
    data: { module: 'master-data', panel: 'partner-guide' },
  },
  {
    path: `${partnersRoute.slice(1)}/:id`,
    component: PartnerDetail,
    data: { module: 'master-data', panel: 'partner-guide' },
  },
  {
    path: stockRunsRoute.slice(1),
    loadComponent: () =>
      import('./stock-run-workspace').then((page) => page.StockRunWorkspace),
    data: { module: 'manufacturing' },
  },
  {
    path: `${stockRunsRoute.slice(1)}/new/:sku/:revision`,
    loadComponent: () =>
      import('./stock-run-workspace').then((page) => page.StockRunWorkspace),
    data: { module: 'manufacturing', record: true },
  },
  {
    path: `${stockRunsRoute.slice(1)}/:id`,
    loadComponent: () =>
      import('./stock-run-workspace').then((page) => page.StockRunWorkspace),
    data: { module: 'manufacturing' },
  },
  {
    path: bomExplorerRoute.slice(1),
    loadComponent: () =>
      import('./bom-directory').then((page) => page.BomDirectory),
    data: { module: 'manufacturing', panel: 'bom-guide' },
  },
  {
    path: `${bomExplorerRoute.slice(1)}/article/:sku`,
    loadComponent: () =>
      import('./bom-article-route').then((page) => page.BomArticleRoute),
    data: { module: 'manufacturing' },
  },
  {
    path: `${bomExplorerRoute.slice(1)}/explosion/:sku`,
    loadComponent: loadBomAnalysis,
    data: { module: 'manufacturing', panel: 'bom-guide' },
  },
  {
    path: `${bomExplorerRoute.slice(1)}/where-used/:sku`,
    loadComponent: loadBomAnalysis,
    data: { module: 'manufacturing', analysis: 'usage' },
  },
  {
    path: `${bomExplorerRoute.slice(1)}/where-used/:sku/:revision`,
    loadComponent: loadBomAnalysis,
    data: { module: 'manufacturing', analysis: 'usage' },
  },
  {
    path: `${bomExplorerRoute.slice(1)}/:sku/:revision/structure`,
    loadComponent: loadBomAnalysis,
    data: { module: 'manufacturing', panel: 'bom-guide' },
  },
  {
    path: `${bomExplorerRoute.slice(1)}/:sku/:revision`,
    loadComponent: () => import('./bom-detail').then((page) => page.BomDetail),
    data: { module: 'manufacturing', panel: 'bom-guide' },
  },
  {
    path: 'manufacturing',
    component: Manufacturing,
    data: { module: 'manufacturing', panel: 'manufacturing-guide' },
  },
  {
    path: salesOrdersRoute.slice(1),
    component: SalesOrders,
    data: { module: 'sales', panel: 'sales-list-guide' },
  },
  {
    path: salesQuotationsRoute.slice(1),
    component: SalesQuotations,
    data: { module: 'sales', panel: 'sales-quotation-guide' },
  },
  {
    path: openItemsRoute.slice(1),
    component: OpenItems,
    data: { module: 'finance', panel: 'open-items-guide' },
  },
  {
    path: taxAdvisorExportRoute.slice(1),
    component: TaxAdvisorExport,
    data: { module: 'finance', panel: 'tax-advisor-export-guide' },
  },
  {
    path: salesInvoicesRoute.slice(1),
    component: SalesInvoices,
    data: { module: 'sales', panel: 'sales-invoice-guide' },
  },
  {
    path: `${salesInvoicesRoute.slice(1)}/:invoiceId`,
    component: SalesInvoiceDetail,
    data: { module: 'sales', panel: 'sales-invoice-guide' },
  },
  {
    path: `${salesQuotationsRoute.slice(1)}/:quotationId`,
    component: SalesQuotationDetail,
    data: { module: 'sales', panel: 'sales-quotation-guide' },
  },
  {
    path: `${materialPlansRoute.slice(1)}/:orderId/:lineId/:planId`,
    component: MaterialPlanDetail,
    data: { module: 'sales', panel: 'material-plan-guide' },
  },
  {
    path: 'sales/orders/:orderId/reservations/:lineId',
    component: OrderReservation,
    data: { module: 'sales', panel: 'planned-purchase-guide' },
  },
  {
    path: `${salesOrdersRoute.slice(1)}/:orderId/${salesAllocationSegment}/:lineId`,
    loadComponent: () =>
      import('./order-admission-workspace').then(
        ({ OrderAdmissionWorkspace }) => OrderAdmissionWorkspace,
      ),
    data: { module: 'sales', panel: 'sales-order-guide' },
  },
  {
    path: salesOrderBoardRoute.slice(1),
    loadComponent: () =>
      import('./sales-order-board').then((page) => page.SalesOrderBoard),
    data: { module: 'sales', panel: 'sales-list-guide' },
  },
  {
    path: `${salesOrdersRoute.slice(1)}/:orderId/${salesOrderFileSegment}`,
    loadComponent: () =>
      import('./sales-order-file').then((page) => page.SalesOrderFile),
    data: { module: 'sales', panel: 'sales-order-guide' },
  },
  {
    path: `${salesOrdersRoute.slice(1)}/:orderId`,
    component: SalesOrderDetail,
    data: { module: 'sales', panel: 'sales-order-guide' },
  },
  {
    // The assistant links an applied import by its ID.
    path: `${importRoute.slice(1)}/:importId`,
    redirectTo: ({ params }) =>
      inject(Router).createUrlTree([importRoute], {
        queryParams: { import: params['importId'] },
      }),
  },
  {
    path: importRoute.slice(1),
    loadComponent: () =>
      import('./master-data-import').then((page) => page.MasterDataImportPage),
    data: { module: 'master-data', panel: 'import-guide' },
  },
  {
    path: `${stockImportRoute.slice(1)}/:importId`,
    redirectTo: ({ params }) =>
      inject(Router).createUrlTree([stockImportRoute], {
        queryParams: { import: params['importId'] },
      }),
  },
  {
    path: stockImportRoute.slice(1),
    loadComponent: () =>
      import('./master-data-import').then((page) => page.MasterDataImportPage),
    data: { module: 'inventory', source: 'stock', panel: 'import-guide' },
  },
  {
    // The assistant links a booked correction by its article.
    path: `${stockCorrectionRoute.slice(1)}/:sku`,
    redirectTo: ({ params }) =>
      inject(Router).createUrlTree([stockCorrectionRoute], {
        queryParams: { sku: params['sku'] },
      }),
  },
  {
    path: stockCorrectionRoute.slice(1),
    loadComponent: () =>
      import('./stock-correction').then((page) => page.StockCorrectionPage),
    data: { module: 'inventory', panel: 'warehouse-guide' },
  },
  {
    path: companyProfileRoute.slice(1),
    loadComponent: () =>
      import('./company-profile').then((page) => page.CompanyProfilePage),
    data: { module: 'administration', panel: 'administration-guide' },
  },
  {
    path: mailRoute.slice(1),
    loadComponent: () =>
      import('./mail-settings').then((page) => page.MailSettings),
    data: { module: 'administration', panel: 'administration-guide' },
  },
  {
    path: workspaceModelsRoute.slice(1),
    loadComponent: () =>
      import('./workspace-models').then((page) => page.WorkspaceModels),
    data: { module: 'administration', panel: 'models-guide' },
  },
  {
    path: 'administration',
    pathMatch: 'full',
    redirectTo: administrationRedirect,
  },
  {
    path: systemRoute.slice(1),
    loadComponent: () =>
      import('./administration').then((page) => page.AdministrationSystem),
    data: { module: 'administration', panel: 'system-guide' },
  },
  {
    path: usersRoute.slice(1),
    loadComponent: () =>
      import('./administration').then((page) => page.AdministrationUsersPage),
    data: { module: 'administration', panel: 'administration-guide' },
  },
  {
    path: rolesRoute.slice(1),
    loadComponent: () =>
      import('./administration').then((page) => page.AdministrationRolesPage),
    data: { module: 'administration', panel: 'roles-guide' },
  },
  {
    path: companiesRoute.slice(1),
    loadComponent: () =>
      import('./administration').then(
        (page) => page.AdministrationCompaniesPage,
      ),
    data: { module: 'administration', panel: 'administration-guide' },
  },
  {
    path: 'administration/services/:id',
    loadComponent: () =>
      import('./admin-services').then((page) => page.AdminServiceDetail),
    data: { module: 'administration', panel: 'service-guide' },
  },
  { path: '**', redirectTo: '' },
];

bootstrapApplication(Shell, {
  providers: [
    provideRouter(routes),
    provideBrnButtonConfig({ size: 'sm' }),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    { provide: SHELL_REGISTRATION, useValue: registration },
  ],
}).catch(() => console.error('Workspace startup failed.'));
