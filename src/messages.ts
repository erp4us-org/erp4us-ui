import { bomExplorerDe, bomExplorerEn } from './bom-explorer-messages';
import { stockRunDe, stockRunEn } from './stock-run-messages';
import { pimDe, pimEn } from './article-pim-messages';
import { documentsDe, documentsEn } from './documents-messages';
import {
  articleStructureDe,
  articleStructureEn,
} from './article-structure-messages';
import {
  classificationDe,
  classificationEn,
} from './article-classification-messages';
import {
  articleUnitRolesDe,
  articleUnitRolesEn,
} from './article-unit-roles-messages';
import {
  classificationHelpDe,
  classificationHelpEn,
} from './classification-help-messages';
import { plannedQuoteDe, plannedQuoteEn } from './planned-quote-messages';
import {
  purchaseDirectoryDe,
  purchaseDirectoryEn,
} from './purchase-directory-messages';
import { goodsReceiptDe, goodsReceiptEn } from './goods-receipt-messages';
import { quoteDe, quoteEn } from './quote-messages';
import { aiModelsDe, aiModelsEn } from './workspace-models-messages';
import { companyProfileDe, companyProfileEn } from './company-profile-messages';
import {
  masterDataImportDe,
  masterDataImportEn,
} from './master-data-import-messages';
import { accessDe, accessEn } from './access-messages';
import { administrationDe, administrationEn } from './administration-messages';
import {
  notificationsDe,
  notificationsEn,
} from './workspace-notifications-messages';
import {
  supplierConfirmationDe,
  supplierConfirmationEn,
} from './supplier-confirmation-messages';
import { supplierPricesDe, supplierPricesEn } from './supplier-prices-messages';

import { warehouseDe, warehouseEn } from './warehouse-messages';
import { pagePatternsDe, pagePatternsEn } from './page-patterns-messages';
import { kanbanDe, kanbanEn } from './kanban-messages';
import { quotationDe, quotationEn } from './quotation-messages';
import { navigatorDe, navigatorEn } from './navigator-messages';
import { partnerPageDe, partnerPageEn } from './partner-page-messages';
import { supplyDe, supplyEn } from './supply-messages';
import { measuredDe, measuredEn } from './measured-definition-messages';
import { salesOrderDe, salesOrderEn } from './sales-order-messages';
import { recordFileDe, recordFileEn } from './record-file-messages';
import { salesInvoiceDe, salesInvoiceEn } from './sales-invoice-messages';
import { openItemsDe, openItemsEn } from './open-items-messages';
import {
  supplierInvoiceDe,
  supplierInvoiceEn,
} from './supplier-invoice-messages';
import { releaseUpdateDe, releaseUpdateEn } from './release-update-messages';
import { mailDe, mailEn } from './mail-messages';
import { mailWorkDe, mailWorkEn } from './mail-work-messages';
import { articleVersionDe, articleVersionEn } from './article-version-messages';
import { deliveredUnitDe, deliveredUnitEn } from './delivered-unit-messages';
import {
  orderPurchasingDe,
  orderPurchasingEn,
} from './order-purchasing-messages';
import { orderShippingDe, orderShippingEn } from './order-shipping-messages';
import {
  workspaceAssistantDe,
  workspaceAssistantEn,
} from './workspace-assistant-messages';
import { logsV2De, logsV2En } from './diagnostic-logs-v2-messages';
import { runtimeV2De, runtimeV2En } from './runtime-v2-messages';
import { stockCountDe, stockCountEn } from './stock-count-messages';
import { serviceLineDe, serviceLineEn } from './service-line-messages';
import { orderRemainderDe, orderRemainderEn } from './order-remainder-messages';
import { deliveryDateDe, deliveryDateEn } from './delivery-date-messages';
import {
  stockCorrectionDe,
  stockCorrectionEn,
} from './stock-correction-messages';
import {
  articleCommercialDe,
  articleCommercialEn,
} from './article-commercial-messages';
import {
  partialFulfillmentDe,
  partialFulfillmentEn,
} from './partial-fulfillment-messages';

const en = {
  ...pagePatternsEn,
  ...bomExplorerEn,
  ...stockRunEn,
  ...aiModelsEn,
  ...companyProfileEn,
  ...masterDataImportEn,
  ...stockCorrectionEn,
  ...serviceLineEn,
  ...orderRemainderEn,
  ...deliveryDateEn,
  ...administrationEn,
  ...accessEn,
  ...notificationsEn,
  ...purchaseDirectoryEn,
  ...goodsReceiptEn,
  ...warehouseEn,
  ...kanbanEn,
  ...quotationEn,
  ...navigatorEn,
  ...partnerPageEn,
  ...supplyEn,
  ...measuredEn,
  ...salesOrderEn,
  ...recordFileEn,
  ...salesInvoiceEn,
  ...supplierInvoiceEn,
  ...openItemsEn,
  ...orderPurchasingEn,
  ...releaseUpdateEn,
  ...mailEn,
  ...mailWorkEn,
  ...articleVersionEn,
  ...deliveredUnitEn,
  ...orderShippingEn,
  ...workspaceAssistantEn,
  ...logsV2En,
  ...runtimeV2En,
  ...stockCountEn,
  ...articleCommercialEn,
  ...partialFulfillmentEn,
  ...classificationEn,
  ...classificationHelpEn,
  ...articleUnitRolesEn,
  ...pimEn,
  ...documentsEn,
  ...articleStructureEn,
  bomTitle: 'Define and preview a BOM revision',
  bomGoal: 'Define a BOM revision',
  bomIntro:
    'Save a new assembly with its parts, open the saved revision and preview the material it needs.',
  bomUnsupported:
    'BOM revisions are unavailable in this runtime. This workflow requires the opt-in Manufacturing owner profile.',
  bomReadGrant:
    'The selected scope requires manufacturing.plan.read to read and preview BOM revisions.',
  bomExpired:
    'Your session expired. Sign in again and read the exact revision in its original scope to check an earlier save.',
  bomCreateGrant:
    'To create a revision, the same scope also requires manufacturing.bom-revision.create and master-data.article.read.',
  bomFind: 'Find an article by article no.',
  bomFindHelp:
    'Type the article no. of the output or a component in the search at the top.',
  bomSearched: 'Search:',
  bomArticleSelected:
    'Article selected. You can search for the next article no.',
  bomSkuInvalid:
    'Enter the exact article no. (1–32 uppercase letters, digits or hyphens).',
  bomOutput: 'Output article',
  bomUseOutput: 'Use as output',
  bomUseComponent: 'Add component',
  bomComponents: 'Direct components per 1 EA of output',
  bomComponentType: 'Component type',
  bomLeaf: 'Leaf (no assembly revision)',
  bomAssembly: 'Assembly with an exact revision',
  bomComponentRevisionCode: 'Component BOM revision code',
  bomNewRevisionCode: 'New BOM revision code',
  bomSavedRevisionCode: 'Saved BOM revision code',
  bomRevisionHelp:
    'Enter 1–32 letters, digits, dots, underscores or hyphens. A single dot or two dots are not valid codes.',
  bomComponentPieces: 'Whole pieces per output (EA)',
  bomComponentInvalid:
    'Choose a leaf or enter an exact assembly revision. Enter 1–1,000,000 whole pieces.',
  bomDraftInvalid:
    'Choose an output, enter a valid revision code, and add 1–32 distinct components different from the output.',
  bomRemove: 'Remove component',
  bomSave: 'Save new revision',
  bomOpen: 'Read an exact saved revision',
  bomCheckSave: 'Check the exact revision',
  bomDuplicate:
    'That article no. and revision are already in use. The existing definition was not changed.',
  bomRejected:
    'Manufacturing rejected the definition. Check the articles, exact pins, quantities and any circular references.',
  bomUnknown:
    'The save outcome is unknown. Check the exact article no. and revision before attempting another save.',
  bomReadbackPending:
    'The save was acknowledged. Read the exact revision to verify the stored definition.',
  bomStillMissing:
    'The exact revision is not visible yet. The save outcome is still unverified; check again without resubmitting.',
  bomSaved: 'Manufacturing confirmed the saved revision by exact readback.',
  bomRecovered:
    'The exact pin contains the submitted definition. The original save response was unavailable.',
  bomDifferent:
    'This pin contains a different definition. Review the stored revision; your submitted definition was not verified.',
  bomStored: 'Saved Manufacturing revision',
  bomReadMissing:
    'Manufacturing has no authored definition for that exact article no. and revision in this scope.',
  bomPinInvalid: 'Enter the exact article no. and a valid BOM revision code.',
  bomDenied:
    'Manufacturing workflow access was denied or your session expired.',
  bomContextChanged:
    'The access context changed. Previous selections and results were cleared. To verify an earlier save, return to its scope and read the exact pin.',
  bomOutputPieces: 'Requested output quantity (EA)',
  bomOutputInvalid: 'Enter 1–1,000 whole output pieces.',
  bomPreview: 'Preview gross requirements',
  bomPreviewRejected:
    'Manufacturing could not preview this revision and output quantity.',
  bomGrossOnly:
    'Gross requirements cover material demand only. They provide no stock, pricing, readiness or run release evidence.',
  ...quoteEn,
  supplierQuoteGuide: 'Supplier quote guide',
  quoteGuideReview:
    'A supplier quote describes what the supplier offers. A preview checks the entered terms and shows any supported conversion to the stock unit without saving a draft.',
  quoteGuideSave:
    'Where saving is available, a separate confirmation records the reviewed quote as a non-binding draft. Reading a saved quote shows its original evidence. Neither action approves spending, issues a purchase order or changes stock.',
  priceBasisMeaning:
    'The price basis is how many of the price unit the quoted amount pays for. It can differ from the quantity you want to buy.',
  priceBasisExample:
    'Example: For EUR 45 per 100 pieces, enter 45 as the price amount, EUR as the currency, 100 as the basis and EA as the price unit.',
  quoteCurrencyMeaning:
    'Use the currency of the supplier’s quote. The quote review does not exchange currencies.',
  quoteCurrencyExample: 'Example: EUR means euros; USD means US dollars.',
  manualPurchaseGuide: 'Manual purchase draft guide',
  manualPurchaseGuidePreview:
    'Preview checks the requested whole-piece quantity and, where available, looks up the article. A description without an article stays unverified. Preview creates no draft.',
  manualPurchaseGuideSave:
    'Save draft records an internal purchase request for review. It does not record a supplier quote, approve spending, place an order or receive stock. Reopen reads the saved draft in the same scope.',
  plannedPurchaseGuide: 'Planned purchasing and receiving guide',
  plannedPurchaseGuideDraft:
    'Sending the material shortages to Procurement requests an internal draft. Where saved offers are available, finding or reviewing one only reads evidence for the selected article no. and material revision. Confirming a quote selection or saving draft purchase terms creates a new revision without issuing an order.',
  plannedPurchaseGuideApproval:
    'Approval applies to the exact saved revision. If terms change or a quote is reselected, review the new revision and obtain all required approvals again. A quote marked review-only cannot be approved or issued on that revision.',
  plannedPurchaseGuideIssue:
    'Review purchase issuance checks what you are about to issue. Only the separate confirmation records the approved purchase orders locally. It sends nothing to the supplier and does not receive stock.',
  plannedPurchaseGuideReceipt:
    'If receiving is available, choose the exact issued line and count the pieces physically received in this delivery. Preparing a lot records an intent without moving stock. Confirm and post receipt books that lot in Inventory. If the result is unknown, check the current intent before entering any further delivery.',
  purchaseSupplyGuide: 'Material shortages and expected supply guide',
  purchaseSupplyGuideRead:
    'If purchase evidence is available, checking it reads the original issued quantity and any recorded supplier date for the selected shortage. Expected supply is not physically received stock. It does not reduce a shortage or establish a current open purchase balance. Without verified receipt evidence, the received quantity is unknown.',
  supplierConfirmationGuide: 'Supplier confirmation guide',
  supplierConfirmationGuideReview:
    'Preview matches the supplier’s acknowledgment to an issued line and compares the buyer’s requested date with the supplier’s date. Preview does not save anything or verify who sent the acknowledgment.',
  supplierConfirmationGuideSave:
    'Where recording is allowed, confirming saves the reviewed supplier date for the matching issued line. It does not change the original ordered quantity or book a receipt.',
  supplierConfirmationPiecesHint:
    'Enter the quantity the supplier acknowledged for this line. It is not a count of pieces received.',
  quoteQuantityUnitHint: 'Use the supplier’s quoted unit, for example CASE.',
  quoteReferenceHint:
    'Enter the reference from the supplier’s quote, not the saved draft ID.',
  manualPurchasePiecesHint:
    'Enter individual pieces (EA), as a whole number from 1 to 999,999.',
  plannedPurchasePriceHint:
    'Enter the price in EUR for 1 piece (EA), for example 12.50. This field does not take a pack price or a price per 100.',
  plannedQuoteLineHint:
    'Select the article no. and material revision that match the planned shortage.',
  receiptLineHint:
    'Match the delivery to the issued order line by article no. and material revision. The ordered quantity shown here is the original quantity.',
  receiptPartialHint:
    'Count this delivery only. For example, if 12 pieces were ordered and 6 arrived, enter 6.',
  ...plannedQuoteEn,
  ...supplierConfirmationEn,
  ...supplierPricesEn,
  manualPurchaseTitle: 'Prepare a purchase draft',
  manualPurchaseIntro:
    'Review a non-binding purchase request in the selected organization.',
  manualPurchaseInput: 'Purchase request',
  manualPurchaseMode: 'Request type',
  manualPurchasePrompt: 'Describe what you need to buy',
  manualPurchaseHint:
    'Use the exact article name: “Order 20 new input sockets for the machine” or “Bestelle 20 neue Eingangsbuchsen für die Maschine”.',
  manualPurchaseFreeText: 'Use an unverified description',
  manualPurchaseDescription: 'Description',
  manualPurchasePieces: 'Number of pieces',
  manualPurchaseQuantity: 'Quantity',
  manualPurchaseUnit: 'Unit',
  manualPurchasePrice: 'Unit price',
  manualPurchaseSource: 'Source reference',
  manualPurchaseArticle: 'Matched article',
  manualPurchasePreview: 'Preview request',
  manualPurchaseReview: 'Review purchase draft',
  manualPurchaseReviewReady: 'Review the interpreted request before saving.',
  manualPurchaseEmpty: 'Enter a purchase request to preview the draft.',
  manualPurchaseDenied:
    'This action requires permission in the selected organization.',
  manualPurchaseSignInRequired: 'Sign in to open this purchase draft.',
  manualPurchasePreviewing: 'Interpreting the request …',
  manualPurchaseSaving: 'Saving the draft …',
  manualPurchaseOpening: 'Opening the draft …',
  manualPurchaseUnavailable: 'The service is unavailable. Try again.',
  manualPurchaseInputInvalid:
    'Check the request format and enter a whole quantity from 1 to 999999.',
  manualPurchaseAmbiguous: 'Several articles match. Select one to preview it.',
  manualPurchaseMore: 'Only the first five matching articles are shown.',
  manualPurchaseNoMatch:
    'No matching article in this organization. Check the exact name or use an unverified description.',
  manualPurchaseUnverified: 'This description has no verified article match.',
  manualPurchaseUnresolved: 'Supplier and unit price are unresolved.',
  manualPurchaseNonBinding:
    'Saving creates a draft only. It does not place an order.',
  manualPurchaseSave: 'Save draft',
  manualPurchaseRetrySave: 'Retry the same save',
  manualPurchaseUncertain:
    'The save could not be confirmed. Retry the same save to avoid creating a duplicate.',
  manualPurchaseConflict:
    'The draft conflicts with an existing save. Review a new preview before saving.',
  manualPurchaseRejected:
    'The draft was rejected. Check your request and preview again.',
  manualPurchaseSaved: 'Draft saved.',
  manualPurchaseOpened: 'Draft opened.',
  manualPurchaseSavedTitle: 'Saved purchase draft',
  manualPurchaseDetails: 'Draft details',
  manualPurchaseSavedNonBinding:
    'This draft is non-binding. No purchase order was placed by saving it.',
  manualPurchaseId: 'Draft ID',
  manualPurchaseMissing: 'Unresolved details:',
  manualPurchaseNotFound:
    'No draft was found for this ID in the selected organization.',
  manualPurchaseReopen: 'Open saved draft',
  manualPurchaseRetryOpen: 'Retry opening draft',
  manualPurchaseScopeChanged:
    'Access changed. Open the draft again to check it in the current organization.',
  manualPurchaseNew: 'Prepare another draft',
  articleSearch: 'Article search',
  articleNameSearch: 'Find articles by name',
  articleNameSearchHint: 'Enter the stored article name exactly as written.',
  articleSearchSubmit: 'Search',
  articleSearchResults: 'Search results',
  articleSearchReady:
    'Try an article no. like NM-1000 or “Find article named Gearbox”.',
  articleSearchUseWorkspace: 'Enter your search in the Workspace input above.',
  articleSearchPending: 'Searching …',
  articleSearchFound: 'Matching articles',
  articleSearchEmpty: 'No matching articles in this organization.',
  articleSearchDenied: 'Article search requires a verified read permission.',
  articleSearchUnavailable: 'Article search unavailable. Try again.',
  articleSearchInvalid:
    'Enter an article no. or name with up to 120 characters and eight terms.',
  articleSearchLiteralHint: 'Try part of an article no. or name.',
  articleSearchQuery: 'Article search text',
  articleSearchIncomplete:
    'Search results may be incomplete. Narrow your search by article no. or name.',
  articleSearchStale:
    'Access changed. Search again in the current organization.',
  articleSearchFilter: 'Interpreted filter',
  articleSearchValue: 'Value',
  articleSearchScope: 'Organization',
  articleSearchMore:
    'More matches exist. There is no next page; search by exact article no. to narrow the results.',
  articleContinuationOrigin: 'Exact-name search',
  articleFollowUp: 'Follow-up',
  articleFollowUpHint:
    'Use “Only article no. NM-1000” with a displayed article no.',
  articleFollowUpSubmit: 'Run follow-up',
  articleSelectSku: 'Choose a displayed article no.',
  articleSelectPlaceholder: 'Select an article no.',
  articleSelectionSubmit: 'Check selected article no.',
  articleContinuationClear: 'Clear search context',
  articleContinuationChoose:
    'Several articles match. Choose one by article no.',
  articleContinuationPending: 'Checking the selected article …',
  articleContinuationConfirmed: 'Selected article verified.',
  articleContinuationUnsupported:
    'Use “Only article no. NM-1000” or choose a displayed article no.',
  articleContinuationUnshown:
    'That article no. was not displayed. Search for it separately.',
  articleContinuationStale:
    'The selected article changed or is no longer available. Search again.',
  articleContinuationExpired: 'The search context expired. Search again.',
  administration: 'Administration',
  platformContext: 'Platform operations',
  healthIntro:
    'Observe the actual readiness of configured applications. These readings are not container states or logs.',
  platformGrantRequired: 'A platform diagnostics permission is required.',
  applicationHealth: 'Application health',
  modelCapabilities: 'Optional model capabilities',
  modelCapabilitiesIntro:
    'Registry reports its local configuration and whether an adapter can be called locally at the time of the check. It does not contact the provider or verify end-to-end availability.',
  modelClassicSearch: 'Classic business search works without AI.',
  modelCheckStatus: 'Check model status',
  modelStatusIdle: 'Model status has not been checked in this view.',
  modelStatusLoading: 'Checking model status…',
  modelStatusDenied: 'Access denied to model status.',
  modelStatusUnavailable:
    'Model status is currently unavailable. Try checking again later.',
  modelChat: 'Chat (fast route)',
  modelWorkspaceAssistant: 'Workspace assistant',
  modelEmbedding: 'Embedding',
  modelUnknown: 'Unknown — no usable capability report',
  modelUsableLocally: 'Configured and locally usable',
  modelNotConfigured: 'Not configured',
  modelConfiguredUnusable: 'Configured but unusable',
  modelReasonDisabled: 'model configuration is disabled',
  modelReasonUnrouted: 'no route is declared',
  modelReasonPolicy: 'model policy is invalid',
  modelReasonMissingProfile: 'the referenced profile is missing',
  modelReasonUnsupportedCapability:
    'the profile does not support this capability',
  modelReasonInvalidProvider: 'provider configuration is invalid',
  modelReasonInvalidSecret:
    'the server-side credential configuration is invalid',
  modelReasonInvalidTrustAnchor: 'the server-side trust anchor is invalid',
  modelReasonMissingEmbeddingSettings: 'embedding settings are missing',
  modelReasonInvalidEmbeddingSettings: 'embedding settings are invalid',
  modelReasonIncompatibleIndex:
    'the index declaration is missing or incompatible',
  modelReasonAdapterUnavailable: 'no callable adapter is available',
  modelReasonUnknown: 'unrecognized reason category',
  healthObservedAt: 'Observed at',
  healthService: 'Service',
  healthReadiness: 'Readiness',
  healthReady: 'Ready',
  healthUnready: 'Unready',
  healthUnreachable: 'Not responding',
  jetstreamCounters: 'JetStream counters',
  jetstreamInventorySales: 'Sales orders to Inventory',
  jetstreamProcurementMaterialPlans: 'Material plans to Procurement',
  jetstreamMessages: 'Stored messages',
  jetstreamBytes: 'Stored bytes',
  jetstreamPending: 'Awaiting delivery',
  jetstreamAckPending: 'Awaiting acknowledgement',
  jetstreamRedelivered: 'Redelivered messages',
  jetstreamNotObserved: 'No current observation',
  relayHeartbeat: 'Article changes to other areas',
  relayHeartbeatIntro:
    'Shows when the service that passes article changes on to Sales, Purchasing and the Warehouse last reported. It says nothing about whether the other services are ready.',
  relayHeartbeatWaiting: 'Waiting for the first report',
  relayHeartbeatFresh: 'Reported recently',
  relayHeartbeatStale: 'Report overdue',
  relayHeartbeatDisabled: 'Reports switched off',
  relayHeartbeatUnavailable: 'Reports could not be read',
  relayHeartbeatInterval: 'Reports every (seconds)',
  relayHeartbeatInstance: 'Reporting instance',
  relayHeartbeatAge: 'Seconds since the last report',
  serviceNotObserved: 'Unknown — no observation for this service',
  runtimeObservedAt: 'Runtime scan observed at',
  runtimeExpiresAt: 'Runtime scan expires at',
  runtimeRestricted: 'Runtime details: ask an administrator for access',
  runtimeLoading: 'Runtime observation: loading',
  runtimeCurrent: 'Current runtime observation',
  runtimeUnknown: 'Runtime unknown — no usable scan',
  runtimeDenied: 'Runtime observation: access denied',
  runtimeRunning: 'Present, running',
  runtimeExited: 'Present, exited',
  runtimeAbsent: 'Absent from the observed project',
  runtimeStale: 'Runtime observation is stale',
  runtimeUnavailable: 'Runtime observation unavailable',
  diagnosticsMasterData: 'Master data',
  diagnosticsArticleRelay: 'Article change delivery',
  diagnosticLogs: 'Diagnostic logs (preview)',
  logsIntro:
    'Only reviewed diagnostic events from the optional log source are shown, not raw logs.',
  logsShow: 'Show diagnostic logs',
  logsHide: 'Hide diagnostic logs',
  logsRefresh: 'Refresh logs',
  logsBrowse: 'Browse history',
  logsEarlier: 'Load earlier records',
  logsResume: 'Return to live logs',
  logsLiveMode: 'Showing up to 100 recent events. Refreshes while open.',
  logsHistoryMode:
    'Showing one retained page at a time. Live refresh is paused.',
  logsUnavailable: 'Diagnostic logs unavailable',
  logsUnknown: 'Diagnostic logs unknown — no usable source',
  logsDenied: 'Diagnostic logs: access denied',
  logsRestricted: 'Logs: ask an administrator for access',
  logsNoSource: 'No log source for this service',
  logsFiltered: 'Filter in the retained log window',
  logsAllSources: 'Show all log sources',
  logsFilteredEmpty: 'No diagnostic events for this service in this window',
  logsEmpty: 'No diagnostic events in this window',
  logsGap: 'Log continuity could not be confirmed. Some events may be missing.',
  logsTime: 'Observed at',
  logsSeverity: 'Severity',
  logsEvent: 'Diagnostic event',
  logsInfo: 'Info',
  logsWarning: 'Warning',
  logsError: 'Error',
  logsPlanReadUnavailable: 'Planning read unavailable',
  logsManufacturingListening: 'Manufacturing listening',
  logsRelayConnected: 'Relay connected',
  logsRelayDeliveryDelayed: 'Relay delivery delayed',
  salesOrders: 'Sales orders',
  salesIntro: 'Find, save and confirm customer orders.',
  salesReadRequired: 'This organization does not grant access to sales orders.',
  salesListSignIn: 'Sign in through Workspace access to find sales orders.',
  salesNewDraft: 'New draft',
  salesSaveDraft: 'Save draft',
  salesNextCustomers: 'More customers',
  salesSaved: 'Draft saved',
  salesSavedOrders: 'Saved orders',
  salesOpenOrder: 'Open saved order',
  salesOpenConfirmedOrder: 'Open confirmed order',
  salesOrderDetail: 'Saved customer order',
  salesNavigation: 'Sales order navigation',
  salesOrderDetailIntro:
    'Read the saved customer, line and price from Sales. Opening this link does not change the order.',
  salesOrderId: 'Technical order ID',
  salesCustomerId: 'Technical customer ID',
  salesCustomerCode: 'Customer code',
  salesOrderNumber: 'Order number',
  salesUnnumberedDraft: 'Draft · number assigned on confirmation',
  salesUnnumberedLegacy: 'Legacy order · no order number',
  salesNumberUnavailable: 'Order number unavailable',
  salesSearchField: 'Search orders by',
  salesExactHelp:
    'Choose one exact reference. Order numbers, customer codes and article nos. are case-sensitive. To use a customer name, find the customer first.',
  salesExactValue: 'Exact reference',
  salesFindOrders: 'Find orders',
  salesBrowseOrders: 'Browse all orders',
  salesRetryList: 'Retry order list',
  salesInvalidSearch:
    'Enter a valid exact reference for the selected search field.',
  salesNoMatches:
    'No orders match this reference in the selected organization.',
  salesAmbiguousNumber:
    'More than one order has this number in the selected organization. Search by another exact reference to identify the right order.',
  salesCombinedUnavailable:
    'Combined search is unavailable on this Sales owner. This directory covers ordinary orders; an exact order ID may still open a partial-delivery order.',
  salesTotalUnavailable: 'Order total unavailable',
  salesLegacyBrowse:
    'This Sales owner supports browsing saved orders without order numbers.',
  salesSearchUnavailable:
    'This Sales owner does not support exact search. Browse all orders to use its existing list.',
  salesCustomerDiscovery: 'Customer name or code',
  salesFindCustomer: 'Find customer',
  chooseSupplier: 'Choose supplier',
  chooseCustomer: 'Choose customer',
  salesCustomerRefine:
    'More customers match. Narrow the name or code if needed.',
  salesNoCustomers: 'No matching customers.',
  salesCustomerDenied: 'Customer lookup is denied in this organization.',
  salesWriteDenied: 'Sales denied this action in the selected organization.',
  salesWorkspaceGoal: 'Find sales orders',
  salesUnitPrice: 'Price per unit',
  salesOrderSignIn: 'Sign in through Workspace access to open this order.',
  salesOrderMissing:
    'No matching order was found in the selected organization.',
  salesOrderUnavailable:
    'Sales could not verify this order. Try reading it again.',
  salesRetryOrder: 'Read order again',
  salesOrderGuide: 'Help with saved customer orders',
  salesOrderGuideStatus:
    'A draft records the proposed terms. Confirmation commits those terms; it does not prove stock is reserved or shipped. Review and confirm a draft separately in Sales orders if you have permission.',
  tableScrollHint:
    'Scroll sideways for more columns. Use the arrow keys when the table region is focused.',
  salesOrderTotal: 'Order total',
  salesOrderLine: 'Order line',
  salesNoOrders: 'No orders in this organization.',
  salesOrderStatus: 'Status',
  salesActions: 'Actions',
  salesStatusDraft: 'Draft',
  salesStatusConfirmed: 'Confirmed',
  salesReviewConfirmation: 'Review confirmation',
  salesConfirmationHelp:
    'Confirmation commits the saved commercial terms. Check the reservation separately for available stock.',
  salesConfirm: 'Confirm order',
  salesCancelReview: 'Cancel review',
  salesConfirmationSaved:
    'Order confirmed. Check the reservation for the Inventory outcome.',
  salesConfirmationStale:
    'The order no longer matches this draft. Reopen Sales to see its current status.',
  reservationLink: 'Check reservation',
  reservationIntro:
    'Inventory reserves eligible finished stock. An outstanding quantity is not a purchase or shipment commitment.',
  reservationDenied:
    'You do not have permission to read reservations in this organization.',
  reservationRequested: 'Still needed',
  reservationReserved: 'Reserved',
  reservationOutstanding: 'Outstanding',
  reservationWarehouse: 'Warehouse ID',
  reservationEvent: 'Source event ID',
  reservationTrace: 'Inventory trace',
  reservationMissing: 'No reservation has been recorded for this line yet.',
  reservationRefresh: 'Refresh reservation',
  materialPlan: 'Material plan',
  materialPlanOpen: 'Open saved material plan',
  materialPlanDetail: 'Saved material plan',
  materialPlanDetailIntro:
    'These quantities show what Inventory needed, reserved and still lacked when this plan was saved. Current availability and build readiness are unknown from this plan.',
  materialPlanSignIn:
    'Sign in through Workspace access to reopen the saved plan.',
  materialPlanDenied:
    'Inventory denied access to the material plan in this organization.',
  materialPlanMissing:
    'Inventory has no saved material plan for this line in the linked scope.',
  materialPlanStale:
    'Inventory returned a different plan for this line. Open the saved plan from the reservation again.',
  materialPlanUnavailable:
    'Inventory could not supply verified material plan data.',
  materialPlanRetry: 'Retry reading the plan',
  materialPlanGuide: 'Help with saved material plans',
  materialPlanGuideQuantities:
    'Requested is what the plan needed. Reserved is what Inventory held for this plan at the time. The shortage is the uncovered quantity: To make and To buy are recommendations.',
  materialPlanGuideStock:
    'Physical stock includes reserved pieces. Free stock is the part of physical stock that is not reserved. The saved plan shows neither balance and cannot tell you what is free now.',
  materialPlanGuideActions:
    'Keep this link to review the same plan later. Opening it does not reserve anything, send a purchase request or start production. Use the reservation workflow for permitted actions.',
  materialPlanIntro:
    'Planning reserves available components for this line. The remaining quantities are recommendations, not purchase or production orders.',
  materialPlanCreate: 'Plan and reserve materials',
  materialPlanConflict:
    'This line no longer has plannable demand, or the pinned structure could not be used.',
  materialProduction: 'Production requirements',
  materialPurchasing: 'Material requirements',
  materialToMake: 'To make',
  materialToBuy: 'To buy',
  procurementDraft: 'Purchase proposal draft',
  procurementDraftIntro:
    'Send the uncovered quantities to Procurement to prepare a draft. This does not approve or place a purchase order.',
  procurementSend: 'Send shortages to Procurement',
  procurementRefresh: 'Refresh proposal',
  procurementQueued: 'Handoff saved; awaiting JetStream acknowledgement.',
  procurementBrokerAck: 'JetStream acknowledged the handoff.',
  procurementDraftPending:
    'No draft has been recorded yet. You can refresh the proposal.',
  procurementDraftId: 'Proposal ID',
  procurementNoShortages: 'There are no material shortages to send.',
  procurementReadDenied:
    'You do not have permission to read the purchase proposal.',
  procurementHandoffRejected:
    'This plan has no eligible shortages or exceeds the handoff limit.',
  purchaseTerms: 'Draft purchase terms',
  purchaseTermsIntro:
    'Record a supplier and exact EUR unit price for each shortage. Saving does not approve, order or contact a supplier.',
  purchaseTermsRevision: 'Revision',
  purchaseTermsRequestedDate: 'Buyer-requested delivery date',
  purchaseTermsProposedDate: 'New requested delivery date',
  purchaseTermsDateHint:
    'Enter a calendar date, for example March 12, 2027. Leave the field blank to keep the saved request or leave it unrecorded.',
  purchaseTermsDateNotRecorded: 'No requested date recorded',
  purchaseTermsDateActor: 'Recorded by',
  recordedByYou: 'You',
  recordedByOther: 'Another user',
  stepByName: 'by {name}',
  stepByYou: 'by you',
  stepByOther: 'by another user',
  purchaseTermsDateSourceRevision: 'Terms revision of the request',
  purchaseTermsDenied: 'Procurement denied access to the draft terms.',
  purchaseTermsUnavailable:
    'Verified draft purchase terms are unavailable. Reload before editing.',
  purchaseTermsOutcomeUnknown:
    'The save outcome is unknown. Retry the same draft save to check its outcome.',
  purchaseTermsSavedUnverified:
    'Procurement acknowledged the save. Verify the saved revision before continuing.',
  purchaseTermsRetrySave: 'Retry the same draft save',
  purchaseTermsVerifySave: 'Verify saved draft terms',
  purchaseTermsTotal: 'Draft total',
  purchaseTermsUnitPrice: 'Unit price (EUR)',
  purchaseTermsLineTotal: 'Line total',
  savedPurchaseTerms: 'Saved draft purchase terms',
  editPurchaseTerms: 'Edit draft purchase terms',
  selectPurchaseSupplier: 'Select a supplier',
  morePurchaseSuppliers: 'Load more suppliers',
  savePurchaseTerms: 'Save draft purchase terms',
  reloadPurchaseTerms: 'Reload draft purchase terms',
  purchaseTermsConflict:
    'The draft changed. Reload and review the saved terms before entering changes again.',
  purchaseTermsInvalid:
    'The terms could not be saved. Check the suppliers and prices (for example, 12.50).',
  purchaseTermsSaved: 'Draft terms saved. No purchase order was placed.',
  budgetApproval: 'Budget approval',
  budgetApprovalIntro:
    'The organization sets which stages are required. Approval covers only these saved terms and does not issue an order.',
  budgetApprovalBasis: 'Reviewed draft total',
  budgetStageDepartment: 'Department approval',
  budgetStageBudget: 'Budget approval',
  budgetStageApproved: 'Approved',
  budgetStagePending: 'Pending',
  budgetApprovalReady:
    'All required stages are approved. Approval alone does not issue purchase orders.',
  budgetApproveStage: 'Approve stage',
  budgetRefresh: 'Refresh approvals',
  budgetApprovalDenied: 'You are not allowed to approve this stage.',
  budgetApprovalStale:
    'The terms or approval policy changed. Reopen the draft and review it again.',
  budgetApprovalUnavailable:
    'Budget approval is unavailable. The draft is not approved by default.',
  purchaseIssuance: 'Purchase issuance',
  purchaseIssued: 'Issued purchase orders',
  purchaseOpenIssued: 'Open issued purchase review',
  purchaseIssuedSignIn: 'Sign in to open this issued purchase review.',
  purchaseBatchMissing: 'The linked issued purchase batch was not found.',
  purchaseReviewUnavailable: 'The issued purchase review is unavailable.',
  purchaseLocalOnly:
    'Purchase orders are recorded locally only. Nothing is sent to suppliers.',
  purchaseBatchId: 'Issuance batch ID',
  purchaseOrderId: 'Purchase order ID',
  purchaseLineId: 'Purchase line ID',
  purchaseIssuedAt: 'Issued at',
  purchaseIssuedTotal: 'Issued batch total',
  purchaseOrderTotal: 'Supplier order total',
  purchaseOrderedQuantity: 'Ordered quantity',
  purchaseReceiptStatusTitle: 'Receipt status',
  purchaseReceiptStatusRead: 'Check receipt status',
  purchaseReceiptStatusReceived: 'Received quantity',
  purchaseReceiptStatusOpen: 'Open quantity',
  purchaseReceiptStatusSequence: 'Through receipt sequence',
  purchaseReceiptStatusProjectedAt: 'Recorded by Procurement (UTC):',
  purchaseReceiptStatusObserved: 'Procurement returned a receipt observation.',
  purchaseReceiptStatusQuantities:
    'Ordered quantity comes from the issued line. Received quantity counts posted receipts that Procurement has processed. Open quantity is what remained on the line at that point.',
  purchaseReceiptStatusProjection:
    'The time shows when Procurement recorded this view of the receipts. Newer receipts may not be included.',
  purchaseReceiptStatusUnknown:
    'Procurement reports the received and open quantities as unknown. Unknown does not mean zero.',
  purchaseReceiptStatusMissing:
    'Procurement did not return a receipt status for this issued line. The line may be missing or the read may be disabled at Procurement.',
  purchaseReceiptStatusUnavailable:
    'Procurement receipt status is unavailable.',
  purchaseReceiptStatusStale: 'The receipt observation predates issuance.',
  purchaseReceiptStatusDisabled:
    'Receipt status is disabled in this workspace.',
  purchaseTermsVersion: 'Terms revision',
  purchasePolicyVersion: 'Policy ID / revision',
  purchaseReview: 'Review purchase issuance',
  purchaseReviewTitle: 'Confirm purchase issuance',
  purchaseConfirmHelp:
    'Confirm to record local purchase orders for these approved terms. The issued record cannot be edited.',
  purchaseCancelReview: 'Cancel purchase issuance review',
  purchaseConfirm: 'Issue local purchase orders',
  purchaseCheckBatch: 'Check for issued purchase orders',
  purchaseDenied: 'Purchase order access was denied or your session expired.',
  purchaseLookupUnavailable:
    'Could not check for issued purchase orders. Try checking again.',
  purchaseOutcomeUnknown:
    'The issuance outcome is unknown. Check for issued purchase orders before retrying.',
  purchaseIssueConflict:
    'Issuance was rejected. Check for issued purchase orders and refresh approvals. If terms changed, reopen the draft.',
  purchaseRetryHelp:
    'No issued batch was found. Retrying these terms reuses the original command.',
  receiptTitle: 'Local purchase receiving',
  receiptIntro:
    'Preview for issued lines linked to this material plan only. Inventory holds the entire physical receipt for the waiting row; nothing is sent to suppliers.',
  receiptDiscover: 'Find issued purchase lines',
  receiptChooseLine: 'Issued purchase line',
  receiptSelectPlaceholder: 'Select an issued line',
  receiptSourceMissing:
    'No issued lines were found for this material plan in the selected company and organization.',
  receiptSourceUnavailable: 'The issued receiving lines could not be verified.',
  receiptDenied: 'Receiving access was denied or your session expired.',
  receiptCurrent: 'Current Inventory allocation',
  receiptNotChecked: 'No current allocation has been checked for this line.',
  receiptNoneObserved:
    'No posted receipt allocation was observed for this line. This does not establish stock or an open balance.',
  receiptReadSnapshot:
    'As of the latest successful refresh. This does not confirm an individual receipt.',
  receiptReadUnavailable:
    'The current allocation could not be verified. No balance is shown.',
  receiptNoReadGrant:
    'Current allocation is not available without separate Inventory read access.',
  receiptRefresh: 'Refresh current allocation',
  receiptLineOpen: 'Open on purchase line',
  receiptPlanHeld: 'Held for plan row',
  receiptPlanShortage: 'Remaining plan shortage',
  receiptAllocated: 'Allocated from receipts',
  receiptSequence: 'Through receipt sequence',
  receiptOpenCheckpoint: 'Open receipt checkpoint',
  receiptCheckpointTitle: 'Goods receipt',
  receiptCheckpointFor: 'Goods receipt for {number}',
  technicalIds: 'Technical IDs',
  receiptCheckpointAccepted: 'Received so far',
  receiptReceivedOn: 'Received on',
  receiptLots: 'Receipts',
  receiptCheckpointBoundary:
    'The snapshot can change after the observation time. It does not establish the current remaining purchase quantity, stock on hand, or planned supply.',
  receiptCheckpointHelp:
    'The quantity includes committed receipts through the displayed sequence. For example, 6 EA through sequence 1 means Inventory recorded six pieces in the first receipt. Zero appears only when Inventory confirms an empty history. Opening or refreshing this page does not prepare or post a receipt.',
  receiptCheckpointSignIn: 'Sign in to open this receipt checkpoint.',
  receiptCheckpointMissing:
    'No checkpoint is available for this line in the selected scope, or the receiving preview is disabled. The received quantity is unknown.',
  receiptCheckpointMismatch:
    'Inventory returned evidence for a different scope, plan, or line. The received quantity is unknown.',
  receiptCheckpointUnavailable:
    'Inventory could not provide a complete checkpoint. The received quantity is unknown.',
  receiptCheckpointRefresh: 'Check again',
  receiptPiecesLabel: 'Physical pieces received (EA)',
  receiptPiecesLimit:
    'Enter 1 to 1,000,000 whole pieces, without spaces, separators or leading zeroes. Inventory checks what can still be received.',
  receiptReview: 'Review receipt',
  receiptConfirmTitle: 'Confirm physical receipt',
  receiptConfirmHelp:
    'Confirm this line and quantity only if this lot is physically present and has not already been recorded. Do not re-enter an uncertain lot after reload or sign-out; ask an operator to reconcile it.',
  receiptConfirm: 'Confirm and post receipt',
  receiptCancel: 'Cancel receipt review',
  receiptPending: 'Unresolved receipt',
  receiptPendingHelp:
    'Inventory has not confirmed the outcome of this lot. A current allocation may include other receipts. Retry the same receipt only; do not enter the lot again. Keep this tab signed in, or ask an operator to reconcile it.',
  receiptRetry: 'Retry the same receipt',
  receiptOriginal: 'Original receipt snapshot',
  receiptOriginalHelp:
    'These quantities are from the original commit, even on retry. Refresh separately for the current allocation.',
  receiptId: 'Receipt ID',
  receiptPostedPieces: 'Posted pieces',
  receiptRecorded: 'Inventory confirmed this receipt.',
  receiptUnknown: 'The receipt outcome could not be verified.',
  receiptOver: 'That quantity exceeds what is still open on the purchase line.',
  receiptIneligible:
    'The linked plan row cannot receive this lot in its current state.',
  receiptChanged:
    'This receipt ID does not match the original line or quantity. Do not post the lot again; ask an operator to reconcile it.',
  receiptLineMissing:
    'Inventory could not find the matching plan and issued line in this scope.',
  receiptInvalidCommand:
    'Inventory rejected the receipt request as invalid or too large.',
  purchaseReviewRetry: 'Review purchase issuance retry',
  purchaseRetry: 'Retry the same purchase issuance',
  salesInvalid:
    'Choose an eligible customer and article and enter 1–1,000 whole pieces.',
  partners: 'Business partners',
  partnersIntro:
    'Browse or find customers and suppliers in the selected organization.',
  partnerGrantRequired:
    'This organization does not grant access to business partners.',
  partnerSignInRequired:
    'Sign in to browse business partners in your organization.',
  partnerRole: 'Role',
  customer: 'Customer',
  supplier: 'Supplier',
  allPartners: 'All partners',
  partnerCode: 'Partner code',
  deliveryAddress: 'Delivery address',
  paymentDays: 'Payment term in days',
  nextPage: 'Next page',
  noPartners: 'No partners match this filter.',
  partnerCatalog: 'Partner catalog',
  partnerSearch: 'Partner code or name',
  partnerSearchHint:
    'Search by business code or name. Choose a role to narrow the results.',
  partnerSearchAction: 'Search partners',
  partnerBrowseAction: 'Back to browsing',
  partnerSearchedFor: 'Results for:',
  partnerSearchInvalid: 'Enter a partner code or name (1–120 characters).',
  partnerSearchEmpty:
    'No matching partners for this filter in the selected organization.',
  partnerSearchFound: 'Matching partners are shown below.',
  partnerSearchTruncated:
    'Results are incomplete. Refine the code or name to narrow the search.',
  partnerSearchRetry: 'Retry partner search',
  partnerPrevious: 'Previous page',
  partnerRetry: 'Retry partner list',
  partnerUnavailable:
    'Master Data could not provide business partners. Try again later.',
  partnerCatalogUnsupported:
    'This search or sort is unavailable. Try browsing by partner code, or choose one role for a limited lookup.',
  partnerLegacySearch:
    'This service offers only a limited lookup in its default order, without more pages or sorting.',
  partnerCreate: 'Register partner',
  partnerEdit: 'Edit partner details',
  partnerSave: 'Save partner',
  partnerReload: 'Reload partner',
  partnerCreatedOpening:
    'Registration acknowledged. Opening the saved partner.',
  partnerCreateInvalid:
    'Enter a valid partner code and name and select at least one role.',
  partnerCodeConflict:
    'This partner code is already registered. Find it in the catalog before trying a different code.',
  partnerCreateUncertain:
    'Registration could not be verified. Search for the code before registering again.',
  partnerWriteDenied:
    'Access denied for this change in the selected organization.',
  partnerWriteUnsupported:
    'This partner change is unavailable or the record is no longer in scope.',
  partnerEditInvalid:
    'Check the name and any profile fields. Payment days must be a whole number from 0 to 365.',
  partnerEditStale:
    'The partner changed before this edit could be saved. Review the current details before editing again.',
  partnerEditUnverified:
    'The edit could not be verified. Review the current partner before editing again.',
  partnerEditSaved: 'Partner details saved and read back.',
  partnerGoal: 'Browse business partners',
  partnerDetail: 'Business partner',
  partnerProfile: 'Partner profile',
  partnerContactName: 'Contact',
  partnerCurrency: 'Currency',
  partnerBilling: 'Billing address',
  partnerGuide: 'Business partner guide',
  partnerGuideBrowse:
    'Browse the selected organization or enter a code or name, such as NM-SUP. Choose Customer or Supplier to narrow the results.',
  partnerGuideSearchLimit:
    'Use Next page to continue in the selected order. Older services may only offer a limited lookup. Back to browsing clears the search and keeps the selected role.',
  partnerGuideReturn:
    'Open a partner code to read its profile. If you opened it from a filtered catalog, the Business partners link above the profile returns to the same company, organization and role filter without repeating your search.',
  partnerRoleMeaning:
    'You sell to a customer and buy from a supplier. A partner can have both roles.',
  partnerRoleExample:
    'Example: A company can buy spare parts from you and supply packaging to you.',
  paymentDaysMeaning:
    'The payment period recorded on the partner profile, in days.',
  paymentDaysExample:
    'Example: A value of 30 means a 30-day payment period. Check the invoice for its actual due date.',
  partnerProfileMissing: 'No additional profile information is recorded.',
  partnerAddressesMissing: 'No billing or delivery address is recorded.',
  partnerNotFound:
    'No partner with this ID was found in the selected organization.',
  signIn: 'Sign in with Keycloak',
  signOut: 'Sign out',
  signInFailed: 'Sign-in failed. Start again from the access page.',
  workspaceAccess: 'Workspace access',
  workspaceSignInHint:
    'Use your organization’s account. After signing in, check your company and organization. Sign out before switching accounts.',
  signInUnavailable: 'Sign-in is unavailable. Contact your administrator.',
  signInUnreachable:
    'Sign-in cannot be reached right now. Try again in a moment; if it stays like this, contact your administrator.',
  signInRetry: 'Try again',
  selectScope: 'Company and organization',
  shellScopeCompany: 'Company',
  manufacturing: 'Manufacturing',
  productionRunReview: 'Saved production run',
  shipmentReview: 'Saved shipment review',
  manufacturingIntro:
    'Expand a released bill of materials and inspect gross requirements. Stock and purchase orders are not changed.',
  noPlanningGrant:
    'Sign in with permission to view manufacturing plans in this organization.',
  planningProduct: 'Article and revision',
  salesArticleVersion: 'Article and version',
  planningPieces: 'Pieces',
  calculatePlan: 'Calculate gross needs',
  structure: 'Bill of materials',
  grossMaterials: 'Gross material requirements',
  planningEmpty: 'No articles are listed for planning in this organization.',
  planningUnavailable: 'Could not load planning data. Please try again.',
  planningMissing: 'This revision is no longer listed. Reload the articles.',
  planningConflict:
    'Check the bill of materials for missing or circular references.',
  planningMismatch: 'The result does not match the request. Calculate again.',
  planningReload: 'Reload articles',
  planningInvalid: 'Enter 1 to 1,000 whole pieces.',
  planCalculated: 'Gross requirements calculated.',
  skip: 'Skip to content',
  scope: 'No company selected',
  returnToRequestedView: 'Return to the requested view',
  recordScopeSelect:
    'Select the company and organization from the link in the Workspace header to open this record.',
  recordScopeDenied:
    'This link does not identify a company and organization where you have permission to open this record.',
  shellSettings: 'Personal settings',
  accountAccess: 'Your access here',
  termExplain: 'Explain term',
  insightAvailable: 'Available',
  insightWarehousesShort: 'warehouses',
  articleFacts: 'Key facts',
  articleSections: 'Article sections',
  articleOverview: 'Overview',
  articleManagementTab: 'Management and images',
  articleClassificationTab: 'Classification',
  articleUnitsTab: 'Units',
  articleDocumentsTab: 'Documents',
  articleHistory: 'History',
  articleHistoryIntro:
    'Every lifecycle and policy change keeps its before and after state, time and reason. Name changes raise the revision.',
  articleHistoryEmpty: 'No lifecycle or policy changes have been recorded.',
  articleHistoryWhen: 'When',
  articleHistoryChange: 'Change',
  articleHistoryReason: 'Reason',
  articleHistoryMore: 'Show older changes',
  articleHistoryPolicy: 'Standard references changed',
  catalogColumns: 'Columns',
  catalogColumnsReset: 'Default view',
  columnsLocal: 'Could not sync these columns. Reopen the list to try again.',
  columnsConflict:
    'Your columns changed on another device. The latest view is loaded. Please repeat your change.',
  catalogTraits: 'Characteristics',
  catalogStatus: 'Status',
  catalogCategory: 'Category',
  catalogMoreCategories: 'Load more categories…',
  catalogCategoriesUnavailable:
    'Could not load all categories. Reload the page to try again.',
  catalogImages: 'Images',
  catalogSituation: 'Stock and orders',
  catalogHasImages: 'Has images',
  insightOrdered: 'On order',
  insightLastPrice: 'Last purchase price',
  insightWarehouses: 'Warehouses with stock',
  insightOrder: 'issued purchase order',
  insightOrders: 'issued purchase orders',
  termBom: 'BOM (bill of materials)',
  termBomMeaning:
    'The list of components and quantities needed to build one assembly.',
  termBomExample:
    'Example: one lift column needs 1 motor, 2 guide rails and 8 screws.',
  termEffectivityMeaning:
    'The period in which a BOM revision is valid for planning.',
  termEffectivityExample:
    'Example: revision B is valid from 1 March; earlier dates still use revision A.',
  termGross: 'Gross requirement',
  termGrossMeaning:
    'All components needed for a quantity, before stock and open orders are taken into account.',
  termGrossExample:
    'Example: 10 lift columns need 80 screws, even if 50 are in stock.',
  termReservation: 'Reservation',
  termReservationMeaning:
    'Stock that Inventory holds for a confirmed order line so it is not used elsewhere.',
  termReservationExample:
    'Example: 4 of 6 pieces are reserved; 2 pieces are still missing.',
  termKanban: 'Kanban',
  termKanbanMeaning:
    'Refilling a bin when a container becomes empty, instead of planning each movement.',
  termKanbanExample:
    'Example: the empty screw box at the line triggers moving one full box from the store.',
  termLocation: 'Location (bin)',
  termLocationMeaning: 'A place inside a warehouse where stock is kept.',
  termLocationExample: 'Example: shelf A-03 in the central store.',
  termIssuedOrder: 'Issued purchase order',
  termIssuedOrderMeaning:
    'An order that was sent to a supplier; drafts are not issued orders.',
  termIssuedOrderExample:
    'Example: PO-00000012 for 500 screws, confirmed for delivery on 20 March.',
  termShortage: 'Shortage',
  termShortageMeaning:
    'The part of a requirement that stock and reservations could not cover.',
  termShortageExample: 'Example: 80 screws needed, 50 reserved, 30 short.',
  warehouseGuidePurpose:
    'Warehouses show where stock is kept and what is reserved for orders.',
  warehouseGuideWork:
    'Open a warehouse to see its locations, stock and movements. Changes are only offered where your access allows them.',
  kanbanGuidePurpose:
    'Kanban signals that a container is empty and moves one full container to the managed bin.',
  kanbanGuideWork:
    'A refill moves stock between bins; it does not record consumption.',
  bomGuidePurpose:
    'The BOM Explorer shows what an assembly is made of and where a component is used.',
  bomGuideWork:
    'Search by article no. or name in the central search. Open a revision for its structure, or use Where used to see affected assemblies.',
  manufacturingGuidePurpose:
    'Calculate which components a quantity of an article needs, based on its released BOM.',
  manufacturingGuideWork:
    'The calculation is read-only: stock and purchase orders are not changed.',
  purchaseDirectoryGuidePurpose:
    'Check issued purchase orders for this organization. An overdue order can also be awaiting supplier confirmation.',
  purchaseDirectoryGuideWork:
    'Use the central search to find an order by number, supplier or article no. Remove the active filter above the results to return to the full list.',
  salesListGuidePurpose:
    'Review saved drafts and confirmed orders. Choose New draft to enter an order.',
  salesListGuideWork:
    'Use the central search to find an order by customer, order number or article no. Open a confirmed order to check reservations for each line.',
  stockGuidePurpose:
    'Check which articles in a warehouse are below a quantity you choose. Articles without a recorded balance are not counted as zero.',
  supplierPricesGuidePurpose:
    'Preview a supplier price list before taking it into account.',
  supplierPricesGuideWork:
    'The preview does not save or approve prices; it only shows what would change.',
  warehouseGuide: 'About warehouses',
  kanbanGuide: 'About Kanban',
  bomGuide: 'About BOMs',
  manufacturingGuide: 'About gross requirements',
  purchaseDirectoryGuide: 'About purchase orders',
  salesListGuide: 'About sales orders',
  stockGuide: 'About stock checks',
  supplierPricesGuide: 'About supplier prices',
  accountAccessView: 'View',
  accountAccessChange: 'View and change',
  shellMenu: 'Menu',
  simulationBadge: 'Simulation',
  shellSimulation: 'Simulation · Scenario settings (new tab)',
  shellSignedIn: 'Signed in',
  shellAccessExpiring: 'Sign-in access needs renewal soon.',
  shellAccessExpired: 'Sign in again to continue.',
  shellAccessRenewalRequired: 'Renew sign-in access to continue.',
  shellRenewAccess: 'Renew sign-in access',
  shellWorkspaceGoal: 'Workspace goal',
  shellCollapseRail: 'Collapse module labels',
  shellExpandRail: 'Expand module labels',
  buildDetails: 'Build details',
  buildCommit: 'Build',
  buildTime: 'Built on',
  buildUnknown: 'Unknown',
  versionRelease: 'Release',
  versionComponent: 'Component',
  versionDiffers: 'differs from release',
  versionUpdateAvailable: 'Update available:',
  versionOpenSystem: 'Administration → System',
  versionWhatsNew: "What's new",
  versionNoChanges: 'No user-visible changes.',
  versionBuildsNotReported: 'Service builds are not reported right now.',
  versionBuildsHostAgent:
    'Service builds are reported once the host agent (erpctl agent) answers.',
  versionWorkspaceUi: 'Workspace UI',
  versionDiagnostics: 'Diagnostics',
  versionRegistry: 'Registry',
  versionDocuments: 'Documents',
  versionSales: 'Sales',
  versionProcurement: 'Purchasing',
  versionInventory: 'Inventory',
  versionBackend: 'Backend',
  shellHealthRestricted: 'System health: ask an administrator for access',
  shellHealthLoading: 'Application checks: loading',
  shellHealthDenied: 'Application checks: access denied',
  shellHealthUnavailable: 'Application checks: unavailable',
  shellHealthUnknown: 'Application checks: no probe results',
  shellHealthStale: 'Application checks: stale',
  shellHealthReady: 'Application checks: ready',
  shellHealthWarning: 'Application checks: warning',
  shellRelayWarning: 'Article changes are reaching other areas late',
  shellStatusDetails: 'Status details',
  shellNotifications: 'Notifications',
  shellClose: 'Close',
  language: 'Language',
  theme: 'Theme',
  density: 'Density',
  systemTheme: 'System theme',
  lightTheme: 'Light theme',
  darkTheme: 'Dark theme',
  comfortable: 'Comfortable',
  compact: 'Compact',
  modules: 'Modules',
  navigation: 'Module navigation',
  help: 'View help',
  pageSettings: 'Page settings',
  pageTools: 'Settings and help',
  hidePageTools: 'Hide settings and help',
  showPageTools: 'Show settings and help',
  close: 'Close panel',
  breadcrumbs: 'Breadcrumbs',
  catalog: 'Catalog',
  workspaceLabel: 'YOUR WORKSPACE',
  workspace: 'Workspace',
  workspaceGoalLabel: 'What do you want to do?',
  workspaceGoalPlaceholder: 'Search or enter a goal',
  pageSearchIn: 'Search',
  pageSearchAnyReference: 'Any reference',
  searchBack: 'Back',
  searchLeaveScope: 'Search everywhere instead',
  searchFollowUp: 'Ask a follow-up question…',
  assistantTitle: 'Assistant',
  assistantSend: 'Send',
  assistantYou: 'You',
  searchPagePlaceholder: 'Search this page or ask anything',
  searchFilterPage: 'Filter this page by',
  searchMore: 'more',
  searchOnThisPage: 'On this page',
  searchPageFor: 'Search for',
  searchActions: 'Actions',
  searchAsk: 'Ask',
  searchAskAssistant: 'Ask the assistant:',
  searchArticle: 'Article',
  searchOpen: 'Open',
  searchKeysSelect: 'select',
  searchKeysOpen: 'open',
  searchKeysAsk: 'ask assistant',
  searchVerifiedScope: 'Only records from your verified organization',
  searchHomeTitle: 'What do you need?',
  greetingMorning: 'Good morning',
  greetingAfternoon: 'Good afternoon',
  greetingEvening: 'Good evening',
  attentionToday: 'Today',
  attentionUnconfirmed: 'Purchase orders awaiting supplier confirmation',
  attentionQuotations: 'Quotations expiring within 7 days',
  attentionReorder: 'Articles to reorder',
  attentionRelease: 'Update available',
  attentionServiceUpdates: 'Services with an update',
  attentionChecks: 'Application checks not ready',
  attentionNothing: 'Nothing needs your attention right now.',
  attentionFailed: 'Some counts could not be loaded.',
  attentionRetry: 'Try again',
  recentRecords: 'Recently opened',
  frequentSearch: 'Frequently used',
  resetFrequentSearch: 'Reset frequently used suggestions',
  reuseSearch: 'Search again',
  rankingCadence: 'Reorder search suggestions with AI',
  rankingOff: 'Off',
  rankingDaily: 'Daily',
  rankingWeekly: 'Weekly',
  rankingHelp:
    'Simulation: only the types of results you select are counted. Search terms and records stay out of the model.',
  rankingSave: 'Save schedule',
  rankingPending: 'Local order until the next run with selections.',
  rankingReady: 'Prepared suggestions are used for ties.',
  rankingLocal: 'Using local suggestions. Check the model settings.',
  rankingFailed: 'Could not verify the search schedule. Read it again.',
  rankingDenied: 'Check your access to search settings in this organization.',
  rankingConflict:
    'Your schedule changed elsewhere. Read it again before saving.',
  rankingRetry: 'Reload schedule',
  pinRecord: 'Add to favorites for this session',
  unpinRecord: 'Remove from favorites',
  searchHomeRecent: 'Recent searches',
  workspaceConversation: 'Workspace conversation',
  workspaceHistoryOpened: 'Opened in Workspace.',
  workspaceHistoryAssistAnswered: 'Assistance returned a result.',
  workspaceHistoryAssistIncomplete: 'Assistance did not return a result.',
  articleIdentityMismatch: 'The service returned a different article.',
  workspaceAiUnavailable:
    'AI assistance is unavailable in this scope. Search and direct navigation are still available.',
  workspaceAiUnverified:
    'Assistance is enabled for this profile. Model availability is checked when you send a supported question.',
  assistantSessionConsent:
    'Allow model assistance until I switch scope or sign out',
  assistantCancel: 'Cancel question',
  assistantCancelled: 'Question cancelled.',
  assistantClear: 'Clear conversation',
  assistantRecentGoals: 'Recent searches and goals',
  assistantCleared: 'Conversation cleared.',
  assistantLoading: 'Checking for an answer in this scope…',
  assistantWorking: 'Working on your question',
  assistantSlow: 'Taking a little longer …',
  assistantStepSearchArticles: 'Searching articles',
  assistantStepSearchArticlesDone: 'Articles searched',
  assistantStepSearchPartners: 'Searching business partners',
  assistantStepSearchPartnersDone: 'Business partners searched',
  assistantStepReadDocuments: 'Reading documents',
  assistantStepReadDocumentsDone: 'Documents read',
  assistantStepReadOrders: 'Reading orders',
  assistantStepReadOrdersDone: 'Orders read',
  assistantStepReadStock: 'Checking stock',
  assistantStepReadStockDone: 'Stock checked',
  assistantStepReadPurchases: 'Reading purchase orders',
  assistantStepReadPurchasesDone: 'Purchase orders read',
  assistantStepPrepareProposal: 'Preparing a proposal',
  assistantStepPrepareProposalDone: 'Proposal prepared',
  assistantStepOther: 'Checking further data',
  assistantStepOtherDone: 'Further data checked',
  assistantStepCount: '{count} found',
  assistantStepsTaken: 'Steps taken ({count})',
  assistantTableCaption: 'Result with {count} rows',
  assistantTableSingle: 'Result with one row',
  assistantTableShown: 'Showing {shown} of {total}.',
  assistantTableMore: 'Show {count} more',
  assistantExamples: 'Questions you can ask instead:',
  assistantInputInvalid: 'Enter a question of at most 600 UTF-8 bytes.',
  assistantUnsupported:
    'This question could not be answered here. Try a question about an article or business partner.',
  assistantLimit: 'The answer exceeded the assistant’s processing limits.',
  assistantBudget: 'The assistant reached a budget or usage limit.',
  assistantInvalid: 'The assistant did not return a usable answer.',
  assistantWithheld:
    'No answer could be confirmed from the data. Check the sources below.',
  assistantEvidenceMissing: 'Master data returned nothing for this lookup.',
  assistantEvidenceRejected: 'Master data refused this lookup.',
  assistantEvidenceLimited: 'Only part of the results is shown.',
  assistantNoMatch: 'No matching entries found.',
  assistantClassic: 'Browse articles without AI',
  articleCatalog: 'Article catalog',
  articleEdit: 'Edit name',
  articleRenamed: 'Article name saved and read back.',
  articleRenameInvalid:
    'Enter a name of 1–120 characters without control characters.',
  articleRenameConflict:
    'The article has changed. Retrieve the current revision before editing again.',
  articleRenameUnverified:
    'The change could not be verified. Retrieve the current article before editing again.',
  catalogQuery: 'Search by article no. or name',
  catalogClear: 'Clear filters',
  applyFilters: 'Apply filters',
  additionalFilters: 'Additional filters',
  activeFilters: 'Active filters',
  removeFilter: 'Remove filter',
  extendedSearch: 'Extended Search',
  showAllSearchResults: 'Show all results',
  searchAllTypes: 'All types',
  searchArticles: 'Articles',
  searchPartners: 'Business partners',
  searchResultsFor: 'Results for',
  searchObjectType: 'Filter by object type',
  searchStartInHeader:
    'Enter a keyword or business reference in the Workspace search above.',
  searchInvalidLink: 'This search link is invalid. Start a new search above.',
  searchLocalOnly:
    'This phrase stays in the current search view and cannot be reopened from its link.',
  searchPartnerLocalOnly:
    'Choose Customer or Supplier to search this phrase with the bounded partner lookup.',
  searchPartial:
    'Results may be partial. Check each result type for its availability and limits.',
  catalogResults: 'Article catalog results',
  catalogInvalid:
    'Master Data did not accept this search or filter combination.',
  catalogTruncated:
    'The result is limited. Refine the search to see other matches.',
  catalogEmpty: 'No articles match in the selected scope.',
  catalogSignIn: 'Connect through Workspace access to browse articles.',
  catalogDenied: 'Access denied for article browsing or search in this scope.',
  catalogUnavailable: 'The service could not return the articles. Try again.',
  catalogSort: 'Sort by',
  columnSort: 'Column sorting',
  moreActions: 'More actions',
  salesKeepOrder: 'Keep order',
  sortPageOnly: 'Sorting applies to this page.',
  sortAscending: 'Ascending',
  csvColumn: 'Column',
  sortDescending: 'Descending',
  catalogRelevance: 'Relevance',
  catalogLegacyOrder: 'Service order',
  catalogLegacySearch:
    'This service offers only a limited lookup in its default order, without more pages or sorting.',
  catalogSortUnavailable:
    'Name sorting is unavailable. Sort by article no. to browse this catalog.',
  catalogPageEmpty:
    'No results remain on this page. Go back or start a new search.',
  catalogPrevious: 'Previous page',
  catalogNext: 'Next page',
  catalogPage: 'Page',
  pageOf: 'of',
  perPage: 'Per page',
  workspaceGoalOpen: 'Continue',
  workspaceWorkflowLinks: 'Workspace workflows',
  workspaceGoalEmpty: 'Enter a goal.',
  workspaceGoalConfirmationExample: 'Record supplier confirmation',
  workspaceGoalShortagesExample: 'Explain material shortages',
  workspaceGoalMissingSku: 'Add the exact article no.',
  workspaceGoalMissingName: 'Add the exact article name.',
  workspaceGoalMissingThreshold:
    'Specify the threshold in whole pieces or open the stock form to set the threshold and choose a warehouse.',
  workspaceGoalStockForm: 'Open stock threshold form',
  pilotTitle: 'Optional model assistance — isolated pilot',
  pilotFixtureTitle: 'Optional model assistance — browser fixture only',
  pilotDisclosure:
    'Use synthetic text only. Sending this question lets the gateway use model assistance for an exact article or stock read. Continue uses the classic path.',
  pilotSend: 'Send this question for assistance',
  pilotLoading: 'Waiting for the workspace pilot…',
  pilotUnsupported: 'This question needs clarification. Edit it and try again.',
  pilotReorder: 'A stock observation cannot tell you what to reorder.',
  pilotArticleFilter: 'Specify an exact article no. in the Workspace input.',
  pilotDenied: 'The workspace pilot denied access in the selected scope.',
  pilotFixtureRouteUnavailable: 'The workspace fixture route is unavailable.',
  pilotRouteUnavailable: 'The workspace gateway route is unavailable.',
  pilotUnavailable: 'The workspace pilot or its data is unavailable.',
  pilotTimeout: 'The workspace pilot request timed out.',
  pilotBusy:
    'The workspace pilot is at capacity. Try the classic path with Continue.',
  pilotModelDisabled: 'Model assistance is disabled in this scope.',
  pilotModelUnavailable: 'Model assistance is unavailable.',
  pilotModelTimeout: 'Model assistance timed out.',
  pilotModelBudget: 'The model assistance budget is exhausted.',
  pilotModelInvalid: 'Model assistance did not return a usable interpretation.',
  pilotInvalidEvidence: 'The pilot returned invalid or mismatched evidence.',
  pilotModelSource: 'Interpretation: model-assisted',
  pilotDeterministicSource: 'Interpretation: deterministic',
  pilotArticleEvidence: 'Master Data evidence:',
  pilotStockEvidence: 'Inventory evidence:',
  stockThresholdTitle: 'Check stock below a threshold',
  stockThresholdIntro:
    'See recorded available stock for a selected warehouse. Items without a recorded balance are not counted as zero.',
  stockFilters: 'Stock filters',
  stockWarehouse: 'Warehouse',
  stockChooseWarehouse: 'Select the configured warehouse.',
  stockExclusiveThreshold: 'Available pieces strictly below',
  stockThresholdHint:
    'Enter a whole number from 1 to 1,000,000 without separators.',
  stockRead: 'Check available stock',
  stockAnswer: 'Inventory evidence',
  stockUnit: 'Unit',
  stockPieces: 'Pieces (EA)',
  stockObservedAt: 'Observed at (UTC)',
  stockRevision: 'Material revision',
  stockNoRevision: 'Unrevisioned',
  stockAvailable: 'Available',
  stockPhysical: 'Physical',
  stockHeld: 'Held',
  stockNotEvidenced: 'Not evidenced',
  stockLookUp: 'Find an article by article no.',
  stockMatches: 'Inventory found recorded balances below this threshold.',
  stockEmpty:
    'Inventory checked recorded balances. None are below this threshold.',
  stockMissing:
    'Inventory has no recorded catalog balance evidence for this warehouse and unit.',
  stockDenied:
    'Inventory denied access to the selected warehouse in this organization.',
  stockFailed:
    'A complete Inventory answer was unavailable. Check available stock again.',
  stockOversize:
    'Inventory could not check this warehouse because it has more than 256 balances in this unit. No partial answer is available.',
  stockStale:
    'This Inventory snapshot is no longer current. Check available stock again.',
  stockOwnerUnavailable:
    'Inventory could not verify a fresh, consistent snapshot. Check again later.',
  stockLoading: 'Checking Inventory…',
  stockNotEnabled:
    'Stock checking requires a configured warehouse and a verified Inventory grant in the selected organization.',
  materialShortages: 'Explain material shortages',
  shortagesFromSales:
    'Open the shortage explanation from a confirmed sales line:',
  technicalIdsEntry: 'Enter technical IDs',
  shortagesIntro:
    'See which components were short in the frozen plan and what Inventory has since verified for this Sales line.',
  shortagesExactIds:
    'Use the exact order, line and plan IDs (lowercase UUIDs).',
  shortagesOrderId: 'Sales order ID',
  shortagesLineId: 'Sales line ID',
  shortagesPlanId: 'Inventory plan ID',
  shortagesRead: 'Read frozen shortages',
  shortagesLoaded: 'Historical shortage evidence loaded.',
  shortagesDenied:
    'Access to shortage evidence is denied in this company and organization.',
  shortagesMissing:
    'No frozen plan is available for this line in the selected scope. A line without a material plan has no shortage explanation.',
  shortagesStale:
    'The selected plan ID no longer matches. Reopen the authorized material plan and use its exact ID.',
  shortagesUnavailable:
    'Inventory could not provide verifiable shortage evidence. Try the same read again.',
  shortagesHistorical: 'Historical shortages at netting time',
  shortagesLimits: 'These quantities are frozen at netting time.',
  shortagesEmpty: 'This plan had no uncovered leaf material at netting time.',
  shortagesShared:
    'These paths lead to the same shortage component. The quantities above are shared across the paths.',
  shortagesPaths: 'Affected assembly paths (frozen plan)',
  shortagesLinear: 'Read paths in order',
  shortagesLeaf: 'Shortage component',
  shortagesPathsMissing:
    'Pinned assembly paths are unavailable for this saved plan.',
  shortagesSource: 'Source: frozen Inventory material plan',
  shortagesProductRevision: 'Pinned article / revision',
  shortagesCreated: 'Plan created',
  shortagesSalesEvent: 'Sales confirmation event ID',
  shortagesOpenSource: 'Open source material plan',
  allocationHeading: 'Observed current allocation',
  allocationLimits:
    'Allocation applies only at the observation time. This evidence does not establish build readiness.',
  allocationLoading: 'Reading the Inventory allocation snapshot.',
  allocationDisabled:
    'Current allocation is unavailable in this runtime. Historical quantities are still shown.',
  allocationDenied:
    'Access to current allocation is denied in this company and organization.',
  allocationStale:
    'The current allocation evidence is stale. Reopen the authorized material plan and read it again.',
  allocationUnavailable:
    'Inventory could not provide verifiable current allocation. Try the same read again.',
  allocationObserved: 'Current allocation was observed for this waiting plan.',
  allocationMissingStructure:
    'Current allocation is unavailable because the pinned structure is missing.',
  allocationNotWaiting:
    'Current allocation is unavailable because Inventory could not verify a waiting reservation. The reservation may have been released or unlinked.',
  allocationExecutionStarted:
    'Current allocation is unavailable after production or consumption is recorded. Remaining demand and holds are not established.',
  allocationInventory: 'Inventory allocation snapshot',
  allocationObservedAt: 'Observed at (UTC)',
  allocationEmpty:
    'Inventory reported no net leaf requirements in this snapshot.',
  allocationRequired: 'Required',
  allocationHeld: 'Held',
  allocationMissing: 'Missing',
  purchaseSupplyExpected: 'Expected supply · issued purchase lines',
  purchaseSupplyReceived: 'Received supply',
  purchaseSupplyNoReceiptEvidence:
    'This view has no receipt evidence. Issued purchases and supplier dates do not show what was received. See current allocation above for verified holds.',
  purchaseReceiptCheckpointGuide:
    'Receipt quantities are unknown until checked for an exact issued line below Expected supply. The receipt check uses synthetic Inventory evidence.',
  purchaseReceiptCheckpointRead: 'Check receipt fixture for issued line',
  purchaseReceiptCheckpointUnknown: 'Accepted receipt quantity is unknown.',
  purchaseReceiptCheckpointLoading: 'Checking the Inventory receipt fixture.',
  purchaseReceiptCheckpointDenied:
    'Access to the receipt checkpoint is denied in this company and organization. Accepted quantity is unknown.',
  purchaseReceiptCheckpointMissing:
    'No checkpoint is available for this exact issued line. Accepted quantity is unknown.',
  purchaseReceiptCheckpointStale:
    'The receipt checkpoint is stale. Accepted quantity is unknown.',
  purchaseReceiptCheckpointIncomplete:
    'The receipt checkpoint is incomplete. Accepted quantity is unknown.',
  purchaseReceiptCheckpointUnavailable:
    'No verifiable receipt checkpoint is available. Accepted quantity is unknown.',
  purchaseReceiptCheckpointAccepted:
    'Accepted quantity · committed Inventory snapshot (fixture)',
  purchaseReceiptCheckpointSequence: 'Through committed receipt sequence',
  purchaseReceiptCheckpointLimits:
    'The fixture shows accepted receipts at the observed time. The current outstanding balance, operational closure and allocation remain unknown from this checkpoint.',
  purchaseSupplyRead: 'Check purchase evidence',
  purchaseSupplyLoading: 'Reading Procurement issuance and delivery evidence.',
  purchaseSupplyDisabled: 'Purchase evidence is unavailable in this runtime.',
  purchaseSupplyDenied:
    'Access to purchase evidence is denied in this company and organization.',
  purchaseSupplyStale: 'The purchase evidence is stale. Read it again.',
  purchaseSupplyUnavailable:
    'Procurement could not provide verifiable purchase evidence. Try the same read again.',
  purchaseSupplyIncomplete:
    'Procurement returned an incomplete response. No issued quantities or dates can be verified from it.',
  purchaseSupplyNoBatch:
    'No issued batch was found for this plan in the selected company and organization.',
  purchaseSupplyNoLines:
    'No matching issued lines for this article no. in this batch.',
  purchaseSupplyRevisionOnly:
    'This batch has only revision-specific issued lines for this article no. They cannot be matched to the shortage.',
  purchaseSupplyRevisionExcluded:
    'Revision-specific issued lines are excluded because this shortage has no material revision.',
  purchaseSupplyBalancePartial:
    'Partial purchase evidence: issued lines are available; the open balance is unavailable.',
  purchaseSupplySource: 'Procurement issued purchase batch',
  purchaseSupplyLineSource: 'Issued line references',
  purchaseSupplyIssuedAt: 'Issued at (UTC)',
  purchaseSupplyLimits:
    'The issued quantity is the original order quantity. A recorded supplier date is not a delivery guarantee. This evidence does not reduce the missing quantity.',
  purchaseSupplyIssuedPieces: 'Issued quantity',
  purchaseSupplyDate: 'Recorded supplier date',
  purchaseSupplyDateUnknown: 'Unknown — no supplier date recorded',
  purchaseSupplyReadDates: 'Check recorded delivery dates',
  purchaseSupplyDatesLoading: 'Reading delivery dates for this issued line.',
  purchaseSupplyLineMissing:
    'The exact issued line is unavailable in this scope.',
  purchaseSupplyLineStale:
    'The delivery evidence is stale. Check purchase evidence again.',
  purchaseSupplyDatesUnavailable:
    'Procurement could not verify the delivery dates.',
  purchaseSupplyDateUnavailable: 'Unavailable',
  purchaseSupplyRecordedAt: 'Confirmation recorded at (UTC)',
  purchaseSupplyConfirmationRevision: 'Confirmation revision',
  workspaceGoalClarify:
    'This request did not match a supported goal. Check the guidance below or use the navigation.',
  workspaceSavedShipmentExample: 'Show saved shipment',
  workspaceSavedRunExample: 'Show saved production run',
  workspaceShipmentSelectors:
    'Add the exact Sales order ID and line ID, in that order. A dispatch ID alone cannot be looked up.',
  workspaceRunSelectors:
    'Add the exact Sales order ID, line ID and assembly pin (NM-1100/A, NM-1200/A, NM-1000/A or NM2-AUT-00002/A in the Automation scope), in that order. A run ID alone cannot be looked up.',
  workspaceGoalDenied:
    'This goal is not available in the selected access scope.',
  workspaceGoalNotOpened: 'The workspace could not open this goal. Try again.',
  masterData: 'Master data',
  products: 'Articles',
  openProducts: 'Open articles',
  productIntro:
    'Browse articles here, or use Workspace search above to find an article no. or name.',
  tasks: 'My tasks',
  tasksUnavailable: 'Tasks are unavailable.',
  favorites: 'Favorites',
  favoritesUnavailable: 'Saved favorites are unavailable.',
  productGuide: 'Article guide',
  scopeMeaning:
    'The company and organization selected in the header set the scope for these records. If a saved link asks for a different scope, select the named company and organization if you have access.',
  guideLookup:
    'Type an article no. or part of a name into the central search (Ctrl K). On this page it filters the catalog; elsewhere it shows matching articles with a preview.',
  guideCatalogColumns:
    'Select a category to filter by its characteristics. In list settings, select the characteristics to show as columns for that category.',
  guideArticleSearchLimit:
    'An exact name search shows up to 5 matches, with no next page. If more matches exist, search by exact article no. to identify the article.',
  guideArticleApproximateSearch:
    'Article no. and name searches show up to 20 matches, with no next page. If the results are incomplete, enter more of the article no. or name to narrow the search.',
  guideRegister:
    'Enter an internal article no. and a name people can recognize. Save article creates the article in Master Data; it does not set units or post inventory.',
  glossary: 'Glossary',
  skuMeaning: 'Your internal number for this article.',
  skuExample: 'Example: BOLT-08.',
  articleIdMeaning:
    'Master Data assigns this technical ID (UUID). It is separate from the article no. you enter when registering an article.',
  articleIdExample:
    'Copy the article ID from the details page to retrieve the same record later.',
  stockUnitMeaning:
    'The stock unit is the base unit for expressing stock quantities. Article unit settings, where enabled, define the unit and increment; saving those settings does not post inventory.',
  stockUnitExample: 'Example: EA for individual pieces.',
  purchaseUnitMeaning:
    'The purchasing unit is how a purchase quantity is expressed. In article unit settings it defaults to the stock unit unless a purchasing pack is configured.',
  purchaseUnitExample:
    'Example: With a configured pack of 12 pieces (EA) per case (CASE), 2 CASE correspond to 24 EA.',
  revisionMeaning:
    'A revision identifies a version of a record or configuration.',
  revisionExample:
    'Example: Revision 2 identifies version 2 of the same record.',
  access: 'Workspace access',
  token: 'Demo token',
  hint: 'Use the short-lived token from the local identity fixture. The credential is held in memory only, until reload.',
  useCredential: 'Use for this session',
  clearCredential: 'Clear session credential',
  credentialReady:
    'Credential stored for this session. The service verifies it on request.',
  credentialCleared: 'Session credential cleared.',
  register: 'Register article',
  lookup: 'Find by article ID',
  retrieve: 'Retrieve article',
  sku: 'Article no.',
  name: 'Name',
  id: 'Article ID',
  skuHint: '1–32 characters: A–Z, digits or hyphens.',
  listUnavailable:
    'This article catalog operation is unavailable on the current service.',
  registerIntro: 'Create an article with an article no. and name.',
  articleNameHint:
    'Use a recognizable name (up to 120 characters), such as M8 bolt.',
  general: 'General information',
  save: 'Save article',
  cancel: 'Cancel',
  discard: 'Discard unsaved article changes?',
  details: 'Article details',
  revision: 'Revision',
  backToProducts: 'Back to articles',
  saved: 'Article registered.',
  loaded: 'Article retrieved.',
  pimHeading: 'Article management and image',
  pimPolicy: 'Lifecycle and company policy',
  pimLifecycle: 'Lifecycle',
  pimDraft: 'Draft',
  pimActive: 'Active',
  pimPhaseOut: 'Phase-out',
  pimObsolete: 'Obsolete',
  pimBlocked: 'Blocked',
  pimPreferred: 'Preferred part',
  pimPreferredYes: 'Preferred in this scope',
  pimPreferredNo: 'Not preferred in this scope',
  pimStandardKind: 'Part standard',
  pimRegular: 'Regular part',
  pimStandard: 'Standard part',
  pimCompanyStandard: 'Company standard part',
  pimDocumentUse: 'Owner guidance for new documents',
  pimUseAllowed: 'Allowed',
  pimUseDiscouraged: 'Discouraged',
  pimUseDenied: 'Denied',
  pimRevisionChanged:
    'The management facts are for a different article revision. Reload the article before using them.',
  pimPolicyDenied: 'Access to article management facts was denied.',
  pimPolicyUnavailable:
    'Article management facts are unavailable from Master Data.',
  pimPrimaryImage: 'Primary image',
  pimImageDenied: 'Access to article images is denied.',
  pimImageUnavailable: 'The article image could not be read.',
  pimImageStorageUnavailable: 'Article image storage is unavailable.',
  pimNoImage: 'No primary image is recorded.',
  busy: 'Request in progress …',
  tokenMissing: 'Sign in to continue.',
  invalid: 'Check the article no. and name.',
  invalidId: 'Enter a valid article ID (UUID).',
  duplicate: 'This article no. already exists. Please change the article no.',
  denied: 'Access denied in this company and organization.',
  missing: 'No article found with this ID.',
  unavailable: 'Request failed. Check the local API service and try again.',
  retryArticle: 'Retry article retrieval',
  articleContextChanged:
    'The access context changed. Retrieve the article again in the selected context.',
};
const de: typeof en = {
  ...pagePatternsDe,
  ...bomExplorerDe,
  ...stockRunDe,
  ...aiModelsDe,
  ...companyProfileDe,
  ...masterDataImportDe,
  ...stockCorrectionDe,
  ...serviceLineDe,
  ...orderRemainderDe,
  ...deliveryDateDe,
  ...administrationDe,
  ...accessDe,
  ...notificationsDe,
  ...purchaseDirectoryDe,
  ...goodsReceiptDe,
  ...warehouseDe,
  ...kanbanDe,
  ...quotationDe,
  ...navigatorDe,
  ...partnerPageDe,
  ...supplyDe,
  ...measuredDe,
  ...salesOrderDe,
  ...recordFileDe,
  ...salesInvoiceDe,
  ...supplierInvoiceDe,
  ...openItemsDe,
  ...orderPurchasingDe,
  ...releaseUpdateDe,
  ...mailDe,
  ...mailWorkDe,
  ...articleVersionDe,
  ...deliveredUnitDe,
  ...orderShippingDe,
  ...workspaceAssistantDe,
  ...logsV2De,
  ...runtimeV2De,
  ...stockCountDe,
  ...articleCommercialDe,
  ...partialFulfillmentDe,
  ...classificationDe,
  ...classificationHelpDe,
  ...articleUnitRolesDe,
  ...pimDe,
  ...documentsDe,
  ...articleStructureDe,
  bomTitle: 'Stücklistenrevision anlegen und prüfen',
  bomGoal: 'Stücklistenrevision anlegen',
  bomIntro:
    'Speichern Sie eine neue Baugruppe mit ihren Teilen, öffnen Sie die gespeicherte Revision und sehen Sie den Materialbedarf.',
  bomUnsupported:
    'Stücklistenrevisionen sind in dieser Laufzeit nicht verfügbar. Der Ablauf erfordert das eigens aktivierte Fertigungsprofil.',
  bomReadGrant:
    'Zum Lesen und Prüfen von Stücklistenrevisionen ist im gewählten Bereich manufacturing.plan.read erforderlich.',
  bomExpired:
    'Deine Sitzung ist abgelaufen. Melde dich erneut an und lies die exakte Revision im ursprünglichen Bereich, um einen früheren Speichervorgang zu prüfen.',
  bomCreateGrant:
    'Zum Anlegen sind im selben Bereich zusätzlich manufacturing.bom-revision.create und master-data.article.read erforderlich.',
  bomFind: 'Artikel anhand der Artikelnummer finden',
  bomFindHelp:
    'Geben Sie die Artikelnummer der Baugruppe oder einer Komponente oben in der Suche ein.',
  bomSearched: 'Suche:',
  bomArticleSelected:
    'Artikel ausgewählt. Sie können die nächste Artikelnummer suchen.',
  bomSkuInvalid:
    'Die genaue Artikelnummer eingeben (1–32 Großbuchstaben, Ziffern oder Bindestriche).',
  bomOutput: 'Artikel der Baugruppe',
  bomUseOutput: 'Als Baugruppe verwenden',
  bomUseComponent: 'Komponente hinzufügen',
  bomComponents: 'Direkte Komponenten je 1 EA der Baugruppe',
  bomComponentType: 'Komponententyp',
  bomLeaf: 'Einzelteil (ohne Baugruppenrevision)',
  bomAssembly: 'Baugruppe mit exakter Revision',
  bomComponentRevisionCode: 'Revisionscode der Komponente',
  bomNewRevisionCode: 'Neuer Stücklistenrevisionscode',
  bomSavedRevisionCode: 'Gespeicherter Stücklistenrevisionscode',
  bomRevisionHelp:
    '1–32 Buchstaben, Ziffern, Punkte, Unter- oder Bindestriche eingeben. Ein oder zwei Punkte allein sind keine gültigen Codes.',
  bomComponentPieces: 'Ganze Stück je Baugruppe (EA)',
  bomComponentInvalid:
    'Einzelteil wählen oder die exakte Baugruppenrevision eingeben. 1–1.000.000 ganze Stück eingeben.',
  bomDraftInvalid:
    'Eine Baugruppe wählen, einen gültigen Revisionscode eingeben und 1–32 verschiedene Komponenten hinzufügen. Die Baugruppe darf keine eigene Komponente sein.',
  bomRemove: 'Komponente entfernen',
  bomSave: 'Neue Revision speichern',
  bomOpen: 'Exakte gespeicherte Revision lesen',
  bomCheckSave: 'Exakte Revision prüfen',
  bomDuplicate:
    'Artikelnummer und Revision sind bereits belegt. Die bestehende Definition wurde nicht verändert.',
  bomRejected:
    'Die Fertigung hat die Definition abgelehnt. Artikel, exakte Revisionen, Mengen und mögliche Zyklen prüfen.',
  bomUnknown:
    'Das Speicherergebnis ist unbekannt. Vor einem weiteren Speicherversuch die exakte Artikelnummer und Revision prüfen.',
  bomReadbackPending:
    'Der Speichervorgang wurde bestätigt. Die exakte Revision lesen, um die gespeicherte Definition zu überprüfen.',
  bomStillMissing:
    'Die exakte Revision ist noch nicht sichtbar. Das Speicherergebnis bleibt ungeprüft; erneut lesen, ohne erneut zu speichern.',
  bomSaved:
    'Die Fertigung hat die gespeicherte Revision durch erneutes Lesen bestätigt.',
  bomRecovered:
    'Die exakte Revision enthält die übermittelte Definition. Die ursprüngliche Speicherantwort war nicht verfügbar.',
  bomDifferent:
    'Diese Revision enthält eine andere Definition. Die gespeicherte Revision prüfen; die übermittelte Definition wurde nicht bestätigt.',
  bomStored: 'Gespeicherte Fertigungsrevision',
  bomReadMissing:
    'Für diese exakte Artikelnummer und Revision ist im gewählten Bereich keine angelegte Definition vorhanden.',
  bomPinInvalid:
    'Genaue Artikelnummer und gültigen Stücklistenrevisionscode eingeben.',
  bomDenied:
    'Der Zugriff auf den Fertigungsablauf wurde verweigert oder die Sitzung ist abgelaufen.',
  bomContextChanged:
    'Der Zugriffsbereich hat sich geändert. Auswahl und Ergebnisse wurden verworfen. Um einen früheren Speichervorgang zu prüfen, zum zugehörigen Bereich wechseln und die exakte Revision lesen.',
  bomOutputPieces: 'Gewünschte Ausbringungsmenge (EA)',
  bomOutputInvalid: '1–1.000 ganze Stück eingeben.',
  bomPreview: 'Bruttomaterialbedarf prüfen',
  bomPreviewRejected:
    'Die Fertigung konnte für diese Revision und Ausbringungsmenge keinen Bruttobedarf ermitteln.',
  bomGrossOnly:
    'Der Bruttobedarf zeigt nur den Materialbedarf. Er belegt weder Bestand noch Preise, Fertigungsbereitschaft oder Fertigungsfreigabe.',
  ...quoteDe,
  supplierQuoteGuide: 'Hilfe zum Lieferantenangebot',
  quoteGuideReview:
    'Ein Lieferantenangebot beschreibt, was der Lieferant anbietet. Die Vorschau prüft die eingegebenen Konditionen und zeigt eine unterstützte Umrechnung in die Lagereinheit. Sie speichert keinen Entwurf.',
  quoteGuideSave:
    'Wenn Speichern verfügbar ist, erfasst eine separate Bestätigung das geprüfte Angebot als unverbindlichen Entwurf. Beim Lesen eines gespeicherten Angebots sehen Sie die ursprünglichen Belege. Keine dieser Aktionen gibt Ausgaben frei, erstellt eine Bestellung oder ändert den Bestand.',
  priceBasisMeaning:
    'Die Preisbasis gibt an, für wie viele Einheiten der angegebene Preis gilt. Diese Anzahl kann von der Einkaufsmenge abweichen.',
  priceBasisExample:
    'Beispiel: Bei 45 EUR je 100 Stück geben Sie 45 als Preisbetrag, EUR als Währung, 100 als Preisbasis und EA als Preiseinheit ein.',
  quoteCurrencyMeaning:
    'Verwenden Sie die Währung des Lieferantenangebots. Bei der Angebotsprüfung werden keine Währungen umgerechnet.',
  quoteCurrencyExample: 'Beispiel: EUR steht für Euro, USD für US-Dollar.',
  manualPurchaseGuide: 'Hilfe zum manuellen Einkaufsentwurf',
  manualPurchaseGuidePreview:
    'Die Vorschau prüft die gewünschte Menge in ganzen Stück und sucht, sofern verfügbar, den Artikel. Eine Beschreibung ohne Artikel bleibt ungeprüft. Die Vorschau erstellt keinen Entwurf.',
  manualPurchaseGuideSave:
    'Entwurf speichern erfasst einen internen Einkaufsbedarf zur Prüfung. Dabei wird kein Lieferantenangebot erfasst, keine Ausgabe freigegeben, keine Bestellung ausgelöst und kein Bestand gebucht. Beim erneuten Öffnen wird der Entwurf im selben Geltungsbereich gelesen.',
  plannedPurchaseGuide: 'Hilfe zum geplanten Einkauf und Wareneingang',
  plannedPurchaseGuideDraft:
    'Die Übergabe der Materialfehlmengen an den Einkauf fordert einen internen Entwurf an. Sofern gespeicherte Angebote verfügbar sind, lesen Suche und Prüfung nur Belege zur gewählten Artikelnummer und Materialrevision. Die Bestätigung einer Angebotsauswahl oder das Speichern von Einkaufskonditionen erstellt eine neue Revision, ohne eine Bestellung auszulösen.',
  plannedPurchaseGuideApproval:
    'Die Freigabe gilt für die genaue gespeicherte Revision. Ändern sich die Konditionen oder wird ein Angebot neu ausgewählt, prüfen Sie die neue Revision und holen Sie alle erforderlichen Freigaben erneut ein. Ein Angebot, das nur zur Prüfung vorliegt, kann in dieser Revision weder freigegeben noch bestellt werden.',
  plannedPurchaseGuideIssue:
    'Bei der Prüfung der Bestellauslösung sehen Sie, welche Bestellungen Sie erfassen würden. Erst die separate Bestätigung erfasst die freigegebenen Bestellungen lokal. Sie sendet dem Lieferanten nichts und bucht keinen Wareneingang.',
  plannedPurchaseGuideReceipt:
    'Wenn der Wareneingang verfügbar ist, wählen Sie die genaue ausgestellte Bestellposition und zählen Sie die tatsächlich in dieser Lieferung eingegangenen Stücke. Die Vorbereitung erfasst den Vorgang ohne Bestandsbewegung. Erst „Wareneingang bestätigen und buchen“ bucht diese Lieferung im Lager. Wenn das Ergebnis unbekannt ist, prüfen Sie den aktuellen Empfangsvorgang, bevor Sie eine weitere Lieferung erfassen.',
  purchaseSupplyGuide: 'Hilfe zu Materialfehlmengen und erwartetem Zulauf',
  purchaseSupplyGuideRead:
    'Wenn Einkaufsbelege verfügbar sind, zeigt die Abfrage die ursprünglich bestellte Menge und einen gegebenenfalls erfassten Liefertermin zur gewählten Fehlmenge. Erwarteter Zulauf ist kein tatsächlich eingegangener Bestand. Er verringert weder eine Fehlmenge noch belegt er die aktuell offene Bestellmenge. Ohne bestätigten Wareneingangsbeleg bleibt die eingegangene Menge unbekannt.',
  supplierConfirmationGuide: 'Hilfe zur Lieferantenbestätigung',
  supplierConfirmationGuideReview:
    'Die Vorschau ordnet die Lieferantenbestätigung einer ausgestellten Bestellposition zu und vergleicht den Wunschtermin des Einkaufs mit dem Lieferantentermin. Sie speichert nichts und prüft nicht, von wem die Bestätigung stammt.',
  supplierConfirmationGuideSave:
    'Sofern die Erfassung erlaubt ist, speichert die Bestätigung den geprüften Lieferantentermin zur passenden Bestellposition. Die ursprünglich bestellte Menge bleibt unverändert und es wird kein Wareneingang gebucht.',
  supplierConfirmationPiecesHint:
    'Geben Sie die Menge ein, die der Lieferant für diese Position bestätigt hat. Sie gibt nicht die Zahl der eingegangenen Stücke an.',
  quoteQuantityUnitHint:
    'Verwenden Sie die Einheit aus dem Lieferantenangebot, zum Beispiel CASE für Karton.',
  quoteReferenceHint:
    'Geben Sie die Referenz aus dem Lieferantenangebot ein. Die gespeicherte Entwurfs-ID ist davon unabhängig.',
  manualPurchasePiecesHint:
    'Geben Sie einzelne Stücke (EA) als ganze Zahl von 1 bis 999.999 ein.',
  plannedPurchasePriceHint:
    'Geben Sie den Preis in EUR für 1 Stück (EA) ein, zum Beispiel 12.50 mit Dezimalpunkt. Dieses Feld nimmt keinen Packungspreis oder Preis je 100 Stück an.',
  plannedQuoteLineHint:
    'Wählen Sie die zur geplanten Fehlmenge passende Artikelnummer und Materialrevision.',
  receiptLineHint:
    'Ordnen Sie die Lieferung anhand von Artikelnummer und Materialrevision der ausgestellten Bestellposition zu. Die angezeigte Bestellmenge ist die ursprünglich bestellte Menge.',
  receiptPartialHint:
    'Zählen Sie nur diese Lieferung. Wenn zum Beispiel 12 Stück bestellt wurden und 6 eingegangen sind, geben Sie 6 ein.',
  ...plannedQuoteDe,
  ...supplierConfirmationDe,
  ...supplierPricesDe,
  manualPurchaseTitle: 'Einkaufsentwurf vorbereiten',
  manualPurchaseIntro:
    'Prüfe eine unverbindliche Einkaufsanfrage in der ausgewählten Organisation.',
  manualPurchaseInput: 'Einkaufsanfrage',
  manualPurchaseMode: 'Art der Anfrage',
  manualPurchasePrompt: 'Beschreibe, was du einkaufen möchtest',
  manualPurchaseHint:
    'Verwende die exakte Artikelbezeichnung: „Bestelle 20 neue Eingangsbuchsen für die Maschine“ oder „Order 20 new input sockets for the machine“.',
  manualPurchaseFreeText: 'Ungeprüfte Beschreibung verwenden',
  manualPurchaseDescription: 'Beschreibung',
  manualPurchasePieces: 'Stückzahl',
  manualPurchaseQuantity: 'Menge',
  manualPurchaseUnit: 'Einheit',
  manualPurchasePrice: 'Stückpreis',
  manualPurchaseSource: 'Quellenangabe',
  manualPurchaseArticle: 'Gefundener Artikel',
  manualPurchasePreview: 'Anfrage prüfen',
  manualPurchaseReview: 'Einkaufsentwurf prüfen',
  manualPurchaseReviewReady: 'Prüfe die erkannte Anfrage vor dem Speichern.',
  manualPurchaseEmpty: 'Gib eine Einkaufsanfrage für die Entwurfsvorschau ein.',
  manualPurchaseDenied:
    'Diese Aktion erfordert eine Berechtigung in der ausgewählten Organisation.',
  manualPurchaseSignInRequired:
    'Melde dich an, um diesen Einkaufsentwurf zu öffnen.',
  manualPurchasePreviewing: 'Anfrage wird ausgewertet …',
  manualPurchaseSaving: 'Entwurf wird gespeichert …',
  manualPurchaseOpening: 'Entwurf wird geöffnet …',
  manualPurchaseUnavailable:
    'Der Dienst ist nicht verfügbar. Versuche es erneut.',
  manualPurchaseInputInvalid:
    'Prüfe das Anfrageformat und gib eine ganze Stückzahl von 1 bis 999999 ein.',
  manualPurchaseAmbiguous:
    'Mehrere Artikel passen. Wähle einen für die Vorschau aus.',
  manualPurchaseMore: 'Nur die ersten fünf passenden Artikel werden angezeigt.',
  manualPurchaseNoMatch:
    'Kein passender Artikel in dieser Organisation. Prüfe die exakte Bezeichnung oder verwende eine ungeprüfte Beschreibung.',
  manualPurchaseUnverified:
    'Für diese Beschreibung wurde kein Artikel bestätigt.',
  manualPurchaseUnresolved: 'Lieferant und Stückpreis sind noch offen.',
  manualPurchaseNonBinding:
    'Beim Speichern wird nur ein Entwurf erstellt. Es wird keine Bestellung ausgelöst.',
  manualPurchaseSave: 'Entwurf speichern',
  manualPurchaseRetrySave: 'Denselben Speichervorgang wiederholen',
  manualPurchaseUncertain:
    'Das Speichern konnte nicht bestätigt werden. Wiederhole denselben Speichervorgang, um kein Duplikat zu erstellen.',
  manualPurchaseConflict:
    'Der Entwurf steht im Konflikt mit einer bestehenden Speicherung. Prüfe vor dem Speichern eine neue Vorschau.',
  manualPurchaseRejected:
    'Der Entwurf wurde abgelehnt. Prüfe die Anfrage und erstelle eine neue Vorschau.',
  manualPurchaseSaved: 'Entwurf gespeichert.',
  manualPurchaseOpened: 'Entwurf geöffnet.',
  manualPurchaseSavedTitle: 'Gespeicherter Einkaufsentwurf',
  manualPurchaseDetails: 'Entwurfsdetails',
  manualPurchaseSavedNonBinding:
    'Dieser Entwurf ist unverbindlich. Durch das Speichern wurde keine Bestellung erteilt.',
  manualPurchaseId: 'Entwurfs-ID',
  manualPurchaseMissing: 'Offene Angaben:',
  manualPurchaseNotFound:
    'Für diese ID wurde in der ausgewählten Organisation kein Entwurf gefunden.',
  manualPurchaseReopen: 'Gespeicherten Entwurf öffnen',
  manualPurchaseRetryOpen: 'Öffnen des Entwurfs erneut versuchen',
  manualPurchaseScopeChanged:
    'Der Zugriff hat sich geändert. Öffne den Entwurf erneut, um ihn in der aktuellen Organisation zu prüfen.',
  manualPurchaseNew: 'Weiteren Entwurf vorbereiten',
  articleSearch: 'Artikelsuche',
  articleNameSearch: 'Artikel nach Bezeichnung suchen',
  articleNameSearchHint:
    'Gib die Artikelbezeichnung exakt wie gespeichert ein.',
  articleSearchSubmit: 'Suchen',
  articleSearchResults: 'Suchergebnisse',
  articleSearchReady:
    'Versuche eine Artikelnummer wie NM-1000 oder „Finde Artikel mit Bezeichnung Getriebe“.',
  articleSearchUseWorkspace: 'Gib deine Suche oben im Arbeitsbereich ein.',
  articleSearchPending: 'Suche läuft …',
  articleSearchFound: 'Passende Artikel',
  articleSearchEmpty: 'Keine passenden Artikel in dieser Organisation.',
  articleSearchDenied:
    'Die Artikelsuche erfordert eine verifizierte Leseberechtigung.',
  articleSearchUnavailable: 'Artikelsuche nicht verfügbar. Versuche es erneut.',
  articleSearchInvalid:
    'Gib eine Artikelnummer oder -bezeichnung mit bis zu 120 Zeichen und acht Suchbegriffen ein.',
  articleSearchLiteralHint:
    'Gib einen Teil der Artikelnummer oder der Bezeichnung ein.',
  articleSearchQuery: 'Suchtext für Artikel',
  articleSearchIncomplete:
    'Die Suchergebnisse können unvollständig sein. Grenze die Suche nach Artikelnummer oder Bezeichnung ein.',
  articleSearchStale:
    'Der Zugriff hat sich geändert. Suche erneut in der aktuellen Organisation.',
  articleSearchFilter: 'Interpretierter Filter',
  articleSearchValue: 'Wert',
  articleSearchScope: 'Organisation',
  articleSearchMore:
    'Es gibt weitere Treffer, aber keine Folgeseite. Grenze die Suche mit der genauen Artikelnummer ein.',
  articleContinuationOrigin: 'Suche nach exakter Bezeichnung',
  articleFollowUp: 'Folgeabfrage',
  articleFollowUpHint:
    'Verwende „Nur Artikelnummer NM-1000“ mit einer angezeigten Artikelnummer.',
  articleFollowUpSubmit: 'Folgeabfrage ausführen',
  articleSelectSku: 'Angezeigte Artikelnummer wählen',
  articleSelectPlaceholder: 'Artikelnummer auswählen',
  articleSelectionSubmit: 'Gewählte Artikelnummer prüfen',
  articleContinuationClear: 'Suchkontext löschen',
  articleContinuationChoose:
    'Mehrere Artikel passen. Wähle einen anhand der Artikelnummer.',
  articleContinuationPending: 'Der gewählte Artikel wird geprüft …',
  articleContinuationConfirmed: 'Gewählter Artikel verifiziert.',
  articleContinuationUnsupported:
    'Verwende „Nur Artikelnummer NM-1000“ oder wähle eine angezeigte Artikelnummer.',
  articleContinuationUnshown:
    'Diese Artikelnummer wurde nicht angezeigt. Suche separat danach.',
  articleContinuationStale:
    'Der gewählte Artikel hat sich geändert oder ist nicht mehr verfügbar. Suche erneut.',
  articleContinuationExpired: 'Der Suchkontext ist abgelaufen. Suche erneut.',
  administration: 'Administration',
  platformContext: 'Plattformbetrieb',
  healthIntro:
    'Prüfe die Bereitschaft der konfigurierten Dienste. Das sind keine Containerzustände oder Logs.',
  platformGrantRequired:
    'Hierfür ist die Plattformberechtigung für die Diagnose erforderlich.',
  applicationHealth: 'Anwendungsdiagnose',
  modelCapabilities: 'Optionale Modellfunktionen',
  modelCapabilitiesIntro:
    'Die Registry meldet ihre lokale Konfiguration und ob ein Adapter zum Prüfzeitpunkt lokal aufrufbar ist. Sie kontaktiert dabei keinen Anbieter und prüft keine durchgängige Verfügbarkeit.',
  modelClassicSearch:
    'Die klassische Suche nach Geschäftsdaten funktioniert ohne KI.',
  modelCheckStatus: 'Modellstatus prüfen',
  modelStatusIdle:
    'Der Modellstatus wurde in dieser Ansicht noch nicht geprüft.',
  modelStatusLoading: 'Modellstatus wird geprüft…',
  modelStatusDenied: 'Zugriff auf den Modellstatus verweigert.',
  modelStatusUnavailable:
    'Der Modellstatus ist derzeit nicht verfügbar. Prüfen Sie ihn später erneut.',
  modelChat: 'Chat (schnelle Route)',
  modelWorkspaceAssistant: 'Arbeitsbereich-Assistenz',
  modelEmbedding: 'Einbettung',
  modelUnknown: 'Unbekannt — kein auswertbarer Funktionsstatus',
  modelUsableLocally: 'Konfiguriert und lokal nutzbar',
  modelNotConfigured: 'Nicht konfiguriert',
  modelConfiguredUnusable: 'Konfiguriert, aber nicht nutzbar',
  modelReasonDisabled: 'die Modellkonfiguration ist deaktiviert',
  modelReasonUnrouted: 'es ist keine Route deklariert',
  modelReasonPolicy: 'die Modellrichtlinie ist ungültig',
  modelReasonMissingProfile: 'das referenzierte Profil fehlt',
  modelReasonUnsupportedCapability:
    'das Profil unterstützt diese Funktion nicht',
  modelReasonInvalidProvider: 'die Anbieterkonfiguration ist ungültig',
  modelReasonInvalidSecret:
    'die serverseitige Zugangskonfiguration ist ungültig',
  modelReasonInvalidTrustAnchor:
    'der serverseitige Vertrauensanker ist ungültig',
  modelReasonMissingEmbeddingSettings: 'Einbettungseinstellungen fehlen',
  modelReasonInvalidEmbeddingSettings:
    'die Einbettungseinstellungen sind ungültig',
  modelReasonIncompatibleIndex:
    'die Indexdeklaration fehlt oder ist inkompatibel',
  modelReasonAdapterUnavailable: 'kein aufrufbarer Adapter verfügbar',
  modelReasonUnknown: 'unbekannte Grundkategorie',
  healthObservedAt: 'Geprüft um',
  healthService: 'Dienst',
  healthReadiness: 'Bereitschaft',
  healthReady: 'Bereit',
  healthUnready: 'Nicht bereit',
  healthUnreachable: 'Keine Antwort',
  jetstreamCounters: 'JetStream-Zähler',
  jetstreamInventorySales: 'Kundenaufträge an die Lagerverwaltung',
  jetstreamProcurementMaterialPlans: 'Materialpläne an den Einkauf',
  jetstreamMessages: 'Gespeicherte Nachrichten',
  jetstreamBytes: 'Gespeicherte Bytes',
  jetstreamPending: 'Warten auf Zustellung',
  jetstreamAckPending: 'Warten auf Bestätigung',
  jetstreamRedelivered: 'Erneut zugestellte Nachrichten',
  jetstreamNotObserved: 'Keine aktuelle Messung',
  relayHeartbeat: 'Artikeländerungen an andere Bereiche',
  relayHeartbeatIntro:
    'Zeigt, wann der Dienst, der Artikeländerungen an Verkauf, Einkauf und Lager weitergibt, zuletzt gemeldet hat. Über die Bereitschaft der anderen Dienste sagt das nichts.',
  relayHeartbeatWaiting: 'Warten auf die erste Meldung',
  relayHeartbeatFresh: 'Kürzlich gemeldet',
  relayHeartbeatStale: 'Meldung überfällig',
  relayHeartbeatDisabled: 'Meldungen ausgeschaltet',
  relayHeartbeatUnavailable: 'Meldungen konnten nicht gelesen werden',
  relayHeartbeatInterval: 'Meldet alle (Sekunden)',
  relayHeartbeatInstance: 'Meldende Instanz',
  relayHeartbeatAge: 'Sekunden seit der letzten Meldung',
  serviceNotObserved: 'Unbekannt — keine Beobachtung für diesen Dienst',
  runtimeObservedAt: 'Containerzustände beobachtet um',
  runtimeExpiresAt: 'Containerbeobachtung gültig bis',
  runtimeRestricted: 'Laufzeitdetails: Zugriff bei der Administration erfragen',
  runtimeLoading: 'Laufzeitbeobachtung: wird geladen',
  runtimeCurrent: 'Aktuelle Laufzeitbeobachtung',
  runtimeUnknown: 'Laufzeit unbekannt — keine verwertbare Beobachtung',
  runtimeDenied: 'Laufzeitbeobachtung: Zugriff verweigert',
  runtimeRunning: 'Vorhanden, läuft',
  runtimeExited: 'Vorhanden, beendet',
  runtimeAbsent: 'Im beobachteten Projekt nicht vorhanden',
  runtimeStale: 'Laufzeitbeobachtung ist veraltet',
  runtimeUnavailable: 'Laufzeitbeobachtung nicht verfügbar',
  diagnosticsMasterData: 'Stammdaten',
  diagnosticsArticleRelay: 'Weitergabe von Artikeländerungen',
  diagnosticLogs: 'Diagnoseprotokoll (Vorschau)',
  logsIntro:
    'Aus der optionalen Protokollquelle werden nur geprüfte Diagnoseereignisse angezeigt, keine Rohprotokolle.',
  logsShow: 'Diagnoseprotokoll anzeigen',
  logsHide: 'Diagnoseprotokoll ausblenden',
  logsRefresh: 'Protokoll aktualisieren',
  logsBrowse: 'Verlauf durchsuchen',
  logsEarlier: 'Ältere Einträge laden',
  logsResume: 'Zur Live-Ansicht zurückkehren',
  logsLiveMode:
    'Zeigt bis zu 100 aktuelle Ereignisse. Die Anzeige wird aktualisiert, solange sie geöffnet ist.',
  logsHistoryMode:
    'Zeigt jeweils eine gespeicherte Seite. Die Live-Aktualisierung ist pausiert.',
  logsUnavailable: 'Diagnoseprotokoll nicht verfügbar',
  logsUnknown: 'Diagnoseprotokoll unbekannt — keine verwertbare Quelle',
  logsDenied: 'Diagnoseprotokoll: Zugriff verweigert',
  logsRestricted: 'Protokoll: Zugriff bei der Administration erfragen',
  logsNoSource: 'Keine Protokollquelle für diesen Dienst',
  logsFiltered: 'Filter im gespeicherten Protokollausschnitt',
  logsAllSources: 'Alle Protokollquellen anzeigen',
  logsFilteredEmpty:
    'Keine Diagnoseereignisse für diesen Dienst in diesem Ausschnitt',
  logsEmpty: 'Keine Diagnoseereignisse in diesem Ausschnitt',
  logsGap:
    'Die Vollständigkeit des Protokolls konnte nicht bestätigt werden. Ereignisse können fehlen.',
  logsTime: 'Beobachtet am',
  logsSeverity: 'Schweregrad',
  logsEvent: 'Diagnoseereignis',
  logsInfo: 'Info',
  logsWarning: 'Warnung',
  logsError: 'Fehler',
  logsPlanReadUnavailable: 'Planungsabfrage nicht verfügbar',
  logsManufacturingListening: 'Fertigungsdienst nimmt Anfragen an',
  logsRelayConnected: 'Relay verbunden',
  logsRelayDeliveryDelayed: 'Relay-Zustellung verzögert',
  salesOrders: 'Kundenaufträge',
  salesIntro: 'Finde, speichere und bestätige Kundenaufträge.',
  salesReadRequired:
    'Für diese Organisation fehlt die Leseberechtigung für Kundenaufträge.',
  salesListSignIn:
    'Melde dich über den Arbeitsbereichszugang an, um Kundenaufträge zu finden.',
  salesNewDraft: 'Neuer Entwurf',
  salesSaveDraft: 'Entwurf speichern',
  salesNextCustomers: 'Weitere Kunden',
  salesSaved: 'Entwurf gespeichert',
  salesSavedOrders: 'Gespeicherte Aufträge',
  salesOpenOrder: 'Gespeicherten Auftrag öffnen',
  salesOpenConfirmedOrder: 'Bestätigten Auftrag öffnen',
  salesOrderDetail: 'Gespeicherter Kundenauftrag',
  salesNavigation: 'Navigation zum Kundenauftrag',
  salesOrderDetailIntro:
    'Lies Kundendaten, Position und Preis wie vom Vertrieb gespeichert. Das Öffnen dieses Links ändert den Auftrag nicht.',
  salesOrderId: 'Technische Auftrags-ID',
  salesCustomerId: 'Technische Kunden-ID',
  salesCustomerCode: 'Kundencode',
  salesOrderNumber: 'Auftragsnummer',
  salesUnnumberedDraft: 'Entwurf · Nummer bei Bestätigung',
  salesUnnumberedLegacy: 'Altauftrag · ohne Auftragsnummer',
  salesNumberUnavailable: 'Auftragsnummer nicht verfügbar',
  salesSearchField: 'Aufträge suchen nach',
  salesExactHelp:
    'Wähle genau eine Referenz. Bei Auftragsnummer, Kundencode und Artikelnummer zählt die Groß- und Kleinschreibung. Suche bei einem Kundennamen zuerst den Kunden.',
  salesExactValue: 'Exakte Referenz',
  salesFindOrders: 'Aufträge suchen',
  salesBrowseOrders: 'Alle Aufträge durchsuchen',
  salesRetryList: 'Auftragsliste erneut laden',
  salesInvalidSearch:
    'Gib eine gültige exakte Referenz für das ausgewählte Suchfeld ein.',
  salesNoMatches:
    'In dieser Organisation entspricht kein Auftrag der Referenz.',
  salesAmbiguousNumber:
    'In dieser Organisation haben mehrere Aufträge diese Nummer. Suche nach einer anderen exakten Referenz, um den richtigen Auftrag zu finden.',
  salesCombinedUnavailable:
    'Die gemeinsame Suche ist bei diesem Vertriebsdienst nicht verfügbar. Dieses Verzeichnis enthält reguläre Aufträge. Ein Teillieferungsauftrag lässt sich gegebenenfalls per exakter Auftrags-ID öffnen.',
  salesTotalUnavailable: 'Auftragssumme nicht verfügbar',
  salesLegacyBrowse:
    'Dieser Vertriebsdienst listet gespeicherte Aufträge ohne Auftragsnummern.',
  salesSearchUnavailable:
    'Dieser Vertriebsdienst unterstützt keine exakte Suche. Unter „Alle Aufträge durchsuchen“ ist die bisherige Liste verfügbar.',
  salesCustomerDiscovery: 'Kundenname oder Kundencode',
  salesFindCustomer: 'Kunde suchen',
  chooseSupplier: 'Lieferant auswählen',
  chooseCustomer: 'Kunde auswählen',
  salesCustomerRefine:
    'Weitere Kunden passen. Grenze den Namen oder Code bei Bedarf ein.',
  salesNoCustomers: 'Keine passenden Kunden.',
  salesCustomerDenied:
    'Die Kundensuche ist in dieser Organisation nicht erlaubt.',
  salesWriteDenied:
    'Der Vertriebsdienst hat diese Aktion in der ausgewählten Organisation abgelehnt.',
  salesWorkspaceGoal: 'Kundenaufträge finden',
  salesUnitPrice: 'Preis pro Einheit',
  salesOrderSignIn:
    'Melde dich über den Arbeitsbereichszugang an, um diesen Auftrag zu öffnen.',
  salesOrderMissing:
    'In der ausgewählten Organisation wurde kein passender Auftrag gefunden.',
  salesOrderUnavailable:
    'Der Vertrieb konnte diesen Auftrag nicht verifizieren. Versuche erneut, ihn abzurufen.',
  salesRetryOrder: 'Auftrag erneut abrufen',
  salesOrderGuide: 'Hilfe zu gespeicherten Kundenaufträgen',
  salesOrderGuideStatus:
    'Ein Entwurf hält die vorgeschlagenen Konditionen fest. Die Bestätigung macht sie verbindlich, belegt aber weder eine Reservierung noch einen Versand. Mit der nötigen Berechtigung kannst du einen Entwurf unter Kundenaufträge separat prüfen und bestätigen.',
  tableScrollHint:
    'Seitlich scrollen für weitere Spalten. Im fokussierten Tabellenbereich die Pfeiltasten verwenden.',
  salesOrderTotal: 'Auftragssumme',
  salesOrderLine: 'Auftragsposition',
  salesNoOrders: 'Keine Aufträge in dieser Organisation.',
  salesOrderStatus: 'Status',
  salesActions: 'Aktionen',
  salesStatusDraft: 'Entwurf',
  salesStatusConfirmed: 'Bestätigt',
  salesReviewConfirmation: 'Bestätigung prüfen',
  salesConfirmationHelp:
    'Die Bestätigung macht die gespeicherten Konditionen verbindlich. Verfügbaren Bestand siehst du separat in der Reservierung.',
  salesConfirm: 'Auftrag bestätigen',
  salesCancelReview: 'Prüfung abbrechen',
  salesConfirmationSaved:
    'Auftrag bestätigt. Das Ergebnis der Lagerverwaltung siehst du in der Reservierung.',
  salesConfirmationStale:
    'Der Auftrag entspricht nicht mehr diesem Entwurf. Öffne die Kundenaufträge erneut, um den aktuellen Status zu sehen.',
  reservationLink: 'Reservierung prüfen',
  reservationIntro:
    'Die Lagerverwaltung reserviert verfügbaren Fertigbestand. Eine Fehlmenge ist keine Kauf- oder Lieferzusage.',
  reservationDenied:
    'Für diese Organisation fehlt die Leseberechtigung für Reservierungen.',
  reservationRequested: 'Noch benötigt',
  reservationReserved: 'Reserviert',
  reservationOutstanding: 'Offen',
  reservationWarehouse: 'Lager-ID',
  reservationEvent: 'Quellereignis-ID',
  reservationTrace: 'Bestandsnachweis',
  reservationMissing:
    'Für diese Position wurde noch keine Reservierung erfasst.',
  reservationRefresh: 'Reservierung aktualisieren',
  materialPlan: 'Materialplan',
  materialPlanOpen: 'Gespeicherten Materialplan öffnen',
  materialPlanDetail: 'Gespeicherter Materialplan',
  materialPlanDetailIntro:
    'Die Mengen zeigen, was die Lagerverwaltung beim Speichern des Plans benötigte, reservierte und noch nicht decken konnte. Aktuelle Verfügbarkeit und Fertigungsbereitschaft lassen sich daraus nicht ableiten.',
  materialPlanSignIn:
    'Melde dich über den Arbeitsbereich-Zugang an, um den gespeicherten Plan erneut zu öffnen.',
  materialPlanDenied:
    'Die Lagerverwaltung hat den Zugriff auf den Materialplan in dieser Organisation verweigert.',
  materialPlanMissing:
    'Für diese Position gibt es im verlinkten Bereich keinen gespeicherten Materialplan.',
  materialPlanStale:
    'Die Lagerverwaltung hat einen anderen Plan für diese Position geliefert. Öffne den gespeicherten Plan erneut aus der Reservierung.',
  materialPlanUnavailable:
    'Die Lagerverwaltung konnte keine verifizierten Materialplandaten liefern.',
  materialPlanRetry: 'Plan erneut lesen',
  materialPlanGuide: 'Hilfe zu gespeicherten Materialplänen',
  materialPlanGuideQuantities:
    'Angefordert ist die im Plan benötigte Menge. Reserviert ist die Menge, die die Lagerverwaltung damals für diesen Plan zurückgehalten hat. Die ungedeckte Menge ist die Fehlmenge: Zu fertigen und Zu beschaffen sind Empfehlungen.',
  materialPlanGuideStock:
    'Zum physischen Bestand zählen auch reservierte Stücke. Der freie Bestand ist der nicht reservierte Teil. Der gespeicherte Plan weist keinen dieser Bestände aus. Wie viel aktuell frei ist, bleibt unbekannt.',
  materialPlanGuideActions:
    'Speichere diesen Link, um denselben Plan später zu prüfen. Das Öffnen reserviert keinen Bestand, sendet keine Einkaufsanfrage und startet keine Fertigung. Berechtigte Aktionen findest du im Reservierungsablauf.',
  materialPlanIntro:
    'Die Planung reserviert verfügbare Komponenten für diese Position. Offene Mengen sind Vorschläge, keine Einkaufs- oder Fertigungsaufträge.',
  materialPlanCreate: 'Material planen und reservieren',
  materialPlanConflict:
    'Für diese Position ist kein Bedarf mehr planbar oder die festgelegte Stückliste konnte nicht verwendet werden.',
  materialProduction: 'Fertigungsbedarf',
  materialPurchasing: 'Materialbedarf',
  materialToMake: 'Zu fertigen',
  materialToBuy: 'Zu beschaffen',
  procurementDraft: 'Einkaufsvorschlag (Entwurf)',
  procurementDraftIntro:
    'Übergib die Fehlmengen an den Einkauf, damit ein Entwurf entsteht. Das löst weder eine Freigabe noch eine Bestellung aus.',
  procurementSend: 'Fehlmengen an den Einkauf übergeben',
  procurementRefresh: 'Vorschlag aktualisieren',
  procurementQueued:
    'Übergabe gespeichert; die Bestätigung von JetStream steht noch aus.',
  procurementBrokerAck: 'JetStream hat die Übergabe bestätigt.',
  procurementDraftPending:
    'Noch kein Entwurf vorhanden. Du kannst den Vorschlag aktualisieren.',
  procurementDraftId: 'Vorschlags-ID',
  procurementNoShortages: 'Es gibt keine Fehlmengen zur Übergabe.',
  procurementReadDenied:
    'Dir fehlt die Leseberechtigung für den Einkaufsvorschlag.',
  procurementHandoffRejected:
    'Dieser Plan hat keine passenden Fehlmengen oder überschreitet die Übergabegrenze.',
  purchaseTerms: 'Einkaufskonditionen (Entwurf)',
  purchaseTermsIntro:
    'Erfasse je Fehlmenge einen Lieferanten und einen exakten EUR-Stückpreis. Das Speichern löst keine Freigabe, Bestellung oder Nachricht aus.',
  purchaseTermsRevision: 'Version',
  purchaseTermsRequestedDate: 'Vom Einkauf gewünschter Liefertermin',
  purchaseTermsProposedDate: 'Neuer gewünschter Liefertermin',
  purchaseTermsDateHint:
    'Gib ein Kalenderdatum ein, zum Beispiel den 12. März 2027. Lass das Feld leer, um den gespeicherten Wunsch beizubehalten oder weiterhin keinen Termin zu hinterlegen.',
  purchaseTermsDateNotRecorded: 'Kein gewünschter Termin erfasst',
  purchaseTermsDateActor: 'Erfasst von',
  recordedByYou: 'Ihnen',
  recordedByOther: 'einer anderen Person',
  stepByName: 'von {name}',
  stepByYou: 'von Ihnen',
  stepByOther: 'von einer anderen Person',
  purchaseTermsDateSourceRevision: 'Konditionsrevision des Terminwunsches',
  purchaseTermsDenied:
    'Der Einkauf hat den Zugriff auf den Entwurf verweigert.',
  purchaseTermsUnavailable:
    'Verifizierte Einkaufskonditionen sind nicht verfügbar. Lade den Entwurf vor der Bearbeitung neu.',
  purchaseTermsOutcomeUnknown:
    'Das Speicherergebnis ist unbekannt. Wiederhole denselben Speichervorgang, um das Ergebnis zu prüfen.',
  purchaseTermsSavedUnverified:
    'Der Einkauf hat das Speichern bestätigt. Prüfe die gespeicherte Revision, bevor du fortfährst.',
  purchaseTermsRetrySave: 'Denselben Speichervorgang wiederholen',
  purchaseTermsVerifySave: 'Gespeicherte Einkaufskonditionen prüfen',
  purchaseTermsTotal: 'Entwurfssumme',
  purchaseTermsUnitPrice: 'Stückpreis (EUR)',
  purchaseTermsLineTotal: 'Positionssumme',
  savedPurchaseTerms: 'Gespeicherte Einkaufskonditionen',
  editPurchaseTerms: 'Einkaufskonditionen bearbeiten',
  selectPurchaseSupplier: 'Lieferanten auswählen',
  morePurchaseSuppliers: 'Weitere Lieferanten laden',
  savePurchaseTerms: 'Einkaufskonditionen als Entwurf speichern',
  reloadPurchaseTerms: 'Einkaufskonditionen neu laden',
  purchaseTermsConflict:
    'Der Entwurf wurde geändert. Lade und prüfe die gespeicherten Konditionen, bevor du erneut Änderungen eingibst.',
  purchaseTermsInvalid:
    'Die Konditionen konnten nicht gespeichert werden. Prüfe Lieferanten und Preise (z. B. 12.50).',
  purchaseTermsSaved:
    'Entwurf gespeichert. Es wurde keine Bestellung ausgelöst.',
  budgetApproval: 'Budgetfreigabe',
  budgetApprovalIntro:
    'Die Organisation legt die erforderlichen Stufen fest. Die Freigabe gilt nur für diese gespeicherten Konditionen und löst keine Bestellung aus.',
  budgetApprovalBasis: 'Geprüfte Entwurfssumme',
  budgetStageDepartment: 'Fachliche Freigabe',
  budgetStageBudget: 'Budgetverantwortung',
  budgetStageApproved: 'Freigegeben',
  budgetStagePending: 'Ausstehend',
  budgetApprovalReady:
    'Alle erforderlichen Stufen sind freigegeben. Die Freigabe allein löst keine Bestellungen aus.',
  budgetApproveStage: 'Stufe freigeben',
  budgetRefresh: 'Freigaben aktualisieren',
  budgetApprovalDenied: 'Du darfst diese Stufe nicht freigeben.',
  budgetApprovalStale:
    'Konditionen oder Freigaberegel wurden geändert. Öffne den Entwurf erneut und prüfe ihn.',
  budgetApprovalUnavailable:
    'Budgetfreigabe nicht verfügbar. Der Entwurf gilt nicht automatisch als freigegeben.',
  purchaseIssuance: 'Bestellauslösung',
  purchaseIssued: 'Ausgelöste Bestellungen',
  purchaseOpenIssued: 'Ausgelöste Bestellungen ansehen',
  purchaseIssuedSignIn:
    'Melde dich an, um die ausgelösten Bestellungen anzusehen.',
  purchaseBatchMissing: 'Der verlinkte Bestellvorgang wurde nicht gefunden.',
  purchaseReviewUnavailable:
    'Die Ansicht der ausgelösten Bestellungen ist nicht verfügbar.',
  purchaseLocalOnly:
    'Bestellungen werden nur lokal erfasst. Es wird nichts an Lieferanten gesendet.',
  purchaseBatchId: 'ID des Bestellvorgangs',
  purchaseOrderId: 'Bestell-ID',
  purchaseLineId: 'ID der Bestellposition',
  purchaseIssuedAt: 'Ausgelöst am',
  purchaseIssuedTotal: 'Gesamtsumme des Bestellvorgangs',
  purchaseOrderTotal: 'Bestellsumme beim Lieferanten',
  purchaseOrderedQuantity: 'Bestellte Menge',
  purchaseReceiptStatusTitle: 'Wareneingangsstatus',
  purchaseReceiptStatusRead: 'Wareneingangsstatus prüfen',
  purchaseReceiptStatusReceived: 'Erhaltene Menge',
  purchaseReceiptStatusOpen: 'Offene Menge',
  purchaseReceiptStatusSequence: 'Bis Wareneingangssequenz',
  purchaseReceiptStatusProjectedAt: 'Vom Einkauf erfasst (UTC):',
  purchaseReceiptStatusObserved:
    'Der Einkauf hat einen Wareneingangsstand gemeldet.',
  purchaseReceiptStatusQuantities:
    'Die bestellte Menge stammt aus der ausgelösten Bestellposition. Die erhaltene Menge umfasst gebuchte Wareneingänge, die der Einkauf verarbeitet hat. Die offene Menge zeigt, was zu diesem Stand auf der Position noch ausstand.',
  purchaseReceiptStatusProjection:
    'Der Zeitpunkt zeigt, wann der Einkauf diesen Wareneingangsstand erfasst hat. Neuere Wareneingänge sind darin möglicherweise noch nicht enthalten.',
  purchaseReceiptStatusUnknown:
    'Laut Einkauf sind die erhaltene und die offene Menge unbekannt. Unbekannt bedeutet nicht null.',
  purchaseReceiptStatusMissing:
    'Der Einkauf hat für diese ausgelöste Position keinen Wareneingangsstatus geliefert. Die Position fehlt möglicherweise oder die Abfrage ist im Einkauf deaktiviert.',
  purchaseReceiptStatusUnavailable:
    'Der Wareneingangsstatus des Einkaufs ist nicht verfügbar.',
  purchaseReceiptStatusStale:
    'Die Wareneingangsbeobachtung liegt vor der Bestellauslösung.',
  purchaseReceiptStatusDisabled:
    'Der Wareneingangsstatus ist in diesem Arbeitsbereich deaktiviert.',
  purchaseTermsVersion: 'Konditionsrevision',
  purchasePolicyVersion: 'Richtlinien-ID / Revision',
  purchaseReview: 'Bestellauslösung prüfen',
  purchaseReviewTitle: 'Bestellauslösung bestätigen',
  purchaseConfirmHelp:
    'Bestätige, um zu diesen freigegebenen Konditionen lokale Bestellungen zu erfassen. Der erfasste Vorgang kann nicht bearbeitet werden.',
  purchaseCancelReview: 'Prüfung der Bestellauslösung abbrechen',
  purchaseConfirm: 'Lokale Bestellungen auslösen',
  purchaseCheckBatch: 'Auf ausgelöste Bestellungen prüfen',
  purchaseDenied:
    'Der Zugriff auf Bestellungen wurde verweigert oder deine Sitzung ist abgelaufen.',
  purchaseLookupUnavailable:
    'Ausgelöste Bestellungen konnten nicht geprüft werden. Versuche die Prüfung erneut.',
  purchaseOutcomeUnknown:
    'Das Ergebnis der Bestellauslösung ist unbekannt. Prüfe vor einem erneuten Versuch, ob Bestellungen ausgelöst wurden.',
  purchaseIssueConflict:
    'Die Bestellauslösung wurde abgelehnt. Prüfe, ob Bestellungen ausgelöst wurden, und lade die Freigaben neu. Öffne bei geänderten Konditionen den Entwurf erneut.',
  purchaseRetryHelp:
    'Es wurde kein Bestellvorgang gefunden. Für dieselben Konditionen wird der ursprüngliche Befehl erneut verwendet.',
  receiptTitle: 'Lokaler Wareneingang',
  receiptIntro:
    'Vorschau nur für ausgestellte Bestellpositionen dieses Materialplans. Der gesamte Wareneingang wird für die wartende Planposition reserviert; es wird nichts an Lieferanten gesendet.',
  receiptDiscover: 'Ausgestellte Bestellpositionen suchen',
  receiptChooseLine: 'Ausgestellte Bestellposition',
  receiptSelectPlaceholder: 'Ausgestellte Position auswählen',
  receiptSourceMissing:
    'Für diesen Materialplan wurden im ausgewählten Unternehmen und in der ausgewählten Organisation keine ausgestellten Positionen gefunden.',
  receiptSourceUnavailable:
    'Die ausgestellten Bestellpositionen konnten nicht bestätigt werden.',
  receiptDenied:
    'Der Zugriff auf den Wareneingang wurde verweigert oder die Sitzung ist abgelaufen.',
  receiptCurrent: 'Aktuelle Lagerzuordnung',
  receiptNotChecked:
    'Die aktuelle Zuordnung für diese Position wurde noch nicht abgefragt.',
  receiptNoneObserved:
    'Für diese Position wurde keine gebuchte Wareneingangszuordnung gefunden. Daraus lassen sich weder der Lagerbestand noch die offene Menge ableiten.',
  receiptReadSnapshot:
    'Stand der letzten erfolgreichen Abfrage. Dies bestätigt keinen einzelnen Wareneingang.',
  receiptReadUnavailable:
    'Die aktuelle Zuordnung konnte nicht bestätigt werden. Es wird keine Menge angezeigt.',
  receiptNoReadGrant:
    'Für die aktuelle Lagerzuordnung ist eine separate Leseberechtigung erforderlich.',
  receiptRefresh: 'Aktuelle Zuordnung abfragen',
  receiptLineOpen: 'Offen in der Bestellposition',
  receiptPlanHeld: 'Für die Planposition reserviert',
  receiptPlanShortage: 'Verbleibende Fehlmenge im Plan',
  receiptAllocated: 'Aus Wareneingängen zugeordnet',
  receiptSequence: 'Bis Wareneingangsfolge',
  receiptOpenCheckpoint: 'Wareneingangsstand öffnen',
  receiptCheckpointTitle: 'Wareneingang',
  receiptCheckpointFor: 'Wareneingang zu {number}',
  technicalIds: 'Technische IDs',
  receiptCheckpointAccepted: 'Bisher eingegangen',
  receiptReceivedOn: 'Eingegangen am',
  receiptLots: 'Wareneingänge',
  receiptCheckpointBoundary:
    'Nach dem Lesezeitpunkt können weitere Buchungen hinzukommen. Dieser Stand belegt weder die aktuell offene Bestellmenge noch den Lagerbestand oder geplante Zugänge.',
  receiptCheckpointHelp:
    'Die Menge umfasst alle gebuchten Wareneingänge bis zur angezeigten Folge. Beispiel: 6 EA bis Folge 1 bedeutet, dass im ersten Wareneingang sechs Stück gebucht wurden. Null wird nur angezeigt, wenn das Lager eine leere Historie bestätigt. Das Öffnen oder Aktualisieren dieser Seite bereitet keinen Wareneingang vor und bucht keinen.',
  receiptCheckpointSignIn:
    'Melden Sie sich an, um diesen Wareneingangsstand zu öffnen.',
  receiptCheckpointMissing:
    'Für diese Position ist im ausgewählten Bereich kein Stand verfügbar, oder die Wareneingangsvorschau ist deaktiviert. Die Eingangsmenge ist unbekannt.',
  receiptCheckpointMismatch:
    'Das Lager hat Belege für einen anderen Bereich, Plan oder eine andere Position geliefert. Die Eingangsmenge ist unbekannt.',
  receiptCheckpointUnavailable:
    'Das Lager konnte keinen vollständigen Wareneingangsstand liefern. Die Eingangsmenge ist unbekannt.',
  receiptCheckpointRefresh: 'Erneut prüfen',
  receiptPiecesLabel: 'Tatsächlich erhaltene Stückzahl (EA)',
  receiptPiecesLimit:
    'Geben Sie 1 bis 1.000.000 ganze Stück ein, ohne Leerzeichen, Trennzeichen oder führende Nullen. Das Lager prüft die noch zulässige Menge.',
  receiptReview: 'Wareneingang prüfen',
  receiptConfirmTitle: 'Physischen Wareneingang bestätigen',
  receiptConfirmHelp:
    'Bestätigen Sie Position und Menge nur, wenn diese Lieferung tatsächlich vorliegt und noch nicht erfasst wurde. Ungeklärte Lieferungen nach Neuladen oder Abmelden nicht erneut erfassen; bitten Sie den Betrieb um Klärung.',
  receiptConfirm: 'Wareneingang bestätigen und buchen',
  receiptCancel: 'Wareneingangsprüfung abbrechen',
  receiptPending: 'Ungeklärter Wareneingang',
  receiptPendingHelp:
    'Das Lager hat das Ergebnis dieser Lieferung nicht bestätigt. Die aktuelle Zuordnung kann andere Wareneingänge enthalten. Nur denselben Wareneingang erneut versuchen, die Lieferung nicht neu erfassen. Bleiben Sie in diesem Tab angemeldet oder bitten Sie den Betrieb um Klärung.',
  receiptRetry: 'Denselben Wareneingang erneut versuchen',
  receiptOriginal: 'Stand der ursprünglichen Buchung',
  receiptOriginalHelp:
    'Diese Mengen stammen auch bei Wiederholung aus der ursprünglichen Buchung. Rufen Sie die aktuelle Zuordnung separat ab.',
  receiptId: 'Wareneingangs-ID',
  receiptPostedPieces: 'Gebuchte Stückzahl',
  receiptRecorded: 'Das Lager hat diesen Wareneingang bestätigt.',
  receiptUnknown: 'Das Buchungsergebnis konnte nicht bestätigt werden.',
  receiptOver:
    'Diese Menge überschreitet die noch offene Menge der Bestellposition.',
  receiptIneligible:
    'Die verknüpfte Planposition kann diese Lieferung im aktuellen Zustand nicht aufnehmen.',
  receiptChanged:
    'Diese Wareneingangs-ID passt nicht zur ursprünglichen Position oder Menge. Buchen Sie diese Lieferung nicht erneut; bitten Sie den Betrieb um Klärung.',
  receiptLineMissing:
    'Das Lager konnte den passenden Plan und die ausgestellte Position in diesem Bereich nicht finden.',
  receiptInvalidCommand:
    'Das Lager hat die Anfrage abgelehnt, da sie ungültig oder zu groß ist.',
  purchaseReviewRetry: 'Erneute Bestellauslösung prüfen',
  purchaseRetry: 'Dieselbe Bestellauslösung erneut versuchen',
  salesInvalid:
    'Wähle einen berechtigten Kunden und einen Artikel und gib 1–1.000 ganze Stück ein.',
  partners: 'Geschäftspartner',
  partnersIntro:
    'Durchsuche den Katalog oder finde Kunden und Lieferanten in der ausgewählten Organisation.',
  partnerGrantRequired:
    'Für diese Organisation fehlt die Leseberechtigung für Geschäftspartner.',
  partnerSignInRequired:
    'Melde dich an, um Geschäftspartner deiner Organisation zu sehen.',
  partnerRole: 'Rolle',
  customer: 'Kunde',
  supplier: 'Lieferant',
  allPartners: 'Alle Geschäftspartner',
  partnerCode: 'Partnernummer',
  deliveryAddress: 'Lieferanschrift',
  paymentDays: 'Zahlungsziel in Tagen',
  nextPage: 'Nächste Seite',
  noPartners: 'Keine Geschäftspartner für diesen Filter.',
  partnerCatalog: 'Geschäftspartnerkatalog',
  partnerSearch: 'Partnernummer oder Name',
  partnerSearchHint:
    'Suche nach Partnernummer oder Name. Wähle eine Rolle, um die Ergebnisse einzugrenzen.',
  partnerSearchAction: 'Geschäftspartner suchen',
  partnerBrowseAction: 'Zurück zum Blättern',
  partnerSearchedFor: 'Ergebnisse für:',
  partnerSearchInvalid:
    'Gib eine Partnernummer oder einen Namen ein (1–120 Zeichen).',
  partnerSearchEmpty:
    'Keine passenden Geschäftspartner für diesen Filter in der ausgewählten Organisation.',
  partnerSearchFound: 'Passende Geschäftspartner stehen unten.',
  partnerSearchTruncated:
    'Die Ergebnisse sind unvollständig. Grenze die Suche mit einer genaueren Nummer oder einem genaueren Namen ein.',
  partnerSearchRetry: 'Geschäftspartner erneut suchen',
  partnerPrevious: 'Vorherige Seite',
  partnerRetry: 'Geschäftspartnerliste erneut abrufen',
  partnerUnavailable:
    'Die Geschäftspartner konnten nicht aus den Stammdaten abgerufen werden. Versuche es später erneut.',
  partnerCatalogUnsupported:
    'Diese Suche oder Sortierung ist nicht verfügbar. Verwende die Sortierung nach Partnernummer oder wähle eine Rolle für eine begrenzte Suche.',
  partnerLegacySearch:
    'Dieser Dienst bietet nur eine begrenzte Suche in seiner Standardreihenfolge, ohne weitere Seiten oder Sortierung.',
  partnerCreate: 'Geschäftspartner registrieren',
  partnerEdit: 'Geschäftspartnerdaten bearbeiten',
  partnerSave: 'Geschäftspartner speichern',
  partnerReload: 'Geschäftspartner erneut laden',
  partnerCreatedOpening:
    'Registrierung bestätigt. Der gespeicherte Geschäftspartner wird geöffnet.',
  partnerCreateInvalid:
    'Gib eine gültige Partnernummer und einen Namen ein und wähle mindestens eine Rolle.',
  partnerCodeConflict:
    'Diese Partnernummer ist bereits registriert. Suche sie im Katalog, bevor du eine andere Nummer verwendest.',
  partnerCreateUncertain:
    'Die Registrierung konnte nicht geprüft werden. Suche nach der Nummer, bevor du erneut registrierst.',
  partnerWriteDenied:
    'Kein Zugriff für diese Änderung in der ausgewählten Organisation.',
  partnerWriteUnsupported:
    'Diese Änderung ist nicht verfügbar oder der Datensatz liegt nicht mehr im ausgewählten Bereich.',
  partnerEditInvalid:
    'Prüfe den Namen und die Profilfelder. Das Zahlungsziel muss eine ganze Zahl von 0 bis 365 sein.',
  partnerEditStale:
    'Der Geschäftspartner wurde vor dem Speichern dieser Änderung geändert. Prüfe die aktuellen Daten, bevor du sie erneut bearbeitest.',
  partnerEditUnverified:
    'Die Änderung konnte nicht geprüft werden. Prüfe den aktuellen Geschäftspartner, bevor du ihn erneut bearbeitest.',
  partnerEditSaved: 'Geschäftspartnerdaten gespeichert und erneut abgerufen.',
  partnerGoal: 'Geschäftspartner durchsuchen',
  partnerDetail: 'Geschäftspartner',
  partnerProfile: 'Geschäftspartnerprofil',
  partnerContactName: 'Kontakt',
  partnerCurrency: 'Währung',
  partnerBilling: 'Rechnungsanschrift',
  partnerGuide: 'Geschäftspartnerhilfe',
  partnerGuideBrowse:
    'Blättere in der ausgewählten Organisation oder gib eine Partnernummer oder einen Namen ein, zum Beispiel NM-SUP. Wähle Kunde oder Lieferant, um die Ergebnisse einzugrenzen.',
  partnerGuideSearchLimit:
    '„Nächste Seite“ setzt die Liste in der gewählten Reihenfolge fort. Ältere Dienste bieten möglicherweise nur eine begrenzte Suche. „Zurück zum Blättern“ löscht die Suche und behält die gewählte Rolle bei.',
  partnerGuideReturn:
    'Öffne das Profil über die Partnernummer. Wenn du es aus einem gefilterten Katalog geöffnet hast, führt der Link „Geschäftspartner“ über dem Profil zurück zum selben Unternehmen, zur selben Organisation und zum selben Rollenfilter, ohne die Suche zu wiederholen.',
  partnerRoleMeaning:
    'An Kunden verkaufst du, von Lieferanten kaufst du ein. Ein Geschäftspartner kann beide Rollen haben.',
  partnerRoleExample:
    'Beispiel: Ein Unternehmen kann Ersatzteile bei dir kaufen und dir Verpackungen liefern.',
  paymentDaysMeaning:
    'Die im Geschäftspartnerprofil hinterlegte Zahlungsfrist in Tagen.',
  paymentDaysExample:
    'Beispiel: Der Wert 30 steht für eine Zahlungsfrist von 30 Tagen. Prüfe das konkrete Fälligkeitsdatum auf der Rechnung.',
  partnerProfileMissing: 'Es sind keine weiteren Profilangaben hinterlegt.',
  partnerAddressesMissing:
    'Es ist keine Rechnungs- oder Lieferanschrift hinterlegt.',
  partnerNotFound:
    'In der ausgewählten Organisation wurde kein Geschäftspartner mit dieser ID gefunden.',
  signIn: 'Mit Keycloak anmelden',
  signOut: 'Abmelden',
  signInFailed: 'Anmeldung fehlgeschlagen. Starte erneut auf der Zugangsseite.',
  workspaceAccess: 'Arbeitsbereich-Zugang',
  workspaceSignInHint:
    'Verwende das Konto deiner Organisation. Prüfe nach der Anmeldung Mandant und Organisation. Melde dich vor einem Kontowechsel ab.',
  signInUnavailable:
    'Die Anmeldung ist nicht verfügbar. Wende dich an deine Administration.',
  signInUnreachable:
    'Die Anmeldung ist gerade nicht erreichbar. Versuche es gleich noch einmal; bleibt es so, wende dich an deine Administration.',
  signInRetry: 'Erneut versuchen',
  selectScope: 'Mandant und Organisation',
  shellScopeCompany: 'Firma',
  manufacturing: 'Fertigung',
  productionRunReview: 'Gespeicherter Fertigungslauf',
  shipmentReview: 'Gespeicherter Versand',
  manufacturingIntro:
    'Löse eine freigegebene Stückliste auf und prüfe den Bruttobedarf. Bestände und Bestellungen bleiben unverändert.',
  noPlanningGrant:
    'Melde dich mit Leseberechtigung für die Fertigungsplanung dieser Organisation an.',
  planningProduct: 'Artikel und Revision',
  salesArticleVersion: 'Artikel und Version',
  planningPieces: 'Stück',
  calculatePlan: 'Bruttobedarf berechnen',
  structure: 'Stückliste',
  grossMaterials: 'Bruttomaterialbedarf',
  planningEmpty:
    'Für diese Organisation sind keine Artikel zur Planung aufgeführt.',
  planningUnavailable:
    'Die Planungsdaten konnten nicht geladen werden. Versuche es erneut.',
  planningMissing:
    'Diese Revision ist nicht mehr aufgeführt. Lade die Artikel neu.',
  planningConflict:
    'Prüfe die Stückliste auf fehlende oder zirkuläre Verweise.',
  planningMismatch:
    'Das Ergebnis passt nicht zur Anfrage. Berechne den Bedarf erneut.',
  planningReload: 'Artikel neu laden',
  planningInvalid: 'Gib 1 bis 1.000 ganze Stück ein.',
  planCalculated: 'Bruttobedarf berechnet.',
  skip: 'Zum Inhalt',
  scope: 'Kein Mandant ausgewählt',
  returnToRequestedView: 'Zur angeforderten Ansicht zurückkehren',
  recordScopeSelect:
    'Wählen Sie das Unternehmen und die Organisation aus dem Link in der Kopfzeile aus, um den Datensatz zu öffnen.',
  recordScopeDenied:
    'Der Link verweist nicht auf ein Unternehmen und eine Organisation, in denen Sie diesen Datensatz öffnen dürfen.',
  shellSettings: 'Persönliche Einstellungen',
  accountAccess: 'Dein Zugriff hier',
  termExplain: 'Begriff erklären',
  insightAvailable: 'Verfügbar',
  insightWarehousesShort: 'Lager',
  articleFacts: 'Kennzahlen',
  articleSections: 'Artikelbereiche',
  articleOverview: 'Übersicht',
  articleManagementTab: 'Verwaltung und Bilder',
  articleClassificationTab: 'Klassifizierung',
  articleUnitsTab: 'Einheiten',
  articleDocumentsTab: 'Dokumente',
  articleHistory: 'Verlauf',
  articleHistoryIntro:
    'Jede Änderung von Lebenszyklus und Richtlinie behält Vorher- und Nachher-Stand, Zeitpunkt und Grund. Namensänderungen erhöhen die Revision.',
  articleHistoryEmpty:
    'Es wurden noch keine Änderungen an Lebenszyklus oder Richtlinie erfasst.',
  articleHistoryWhen: 'Wann',
  articleHistoryChange: 'Änderung',
  articleHistoryReason: 'Grund',
  articleHistoryMore: 'Ältere Änderungen anzeigen',
  articleHistoryPolicy: 'Normverweise geändert',
  catalogColumns: 'Spalten',
  catalogColumnsReset: 'Standardansicht',
  columnsLocal:
    'Spalten konnten nicht synchronisiert werden. Öffne die Liste erneut, um es noch einmal zu versuchen.',
  columnsConflict:
    'Die Spalten wurden auf einem anderen Gerät geändert. Die aktuelle Ansicht ist geladen. Bitte wiederhole deine Änderung.',
  catalogTraits: 'Merkmale',
  catalogStatus: 'Status',
  catalogCategory: 'Kategorie',
  catalogMoreCategories: 'Weitere Kategorien laden…',
  catalogCategoriesUnavailable:
    'Die Kategorien konnten nicht vollständig geladen werden. Lade die Seite erneut.',
  catalogImages: 'Bilder',
  catalogSituation: 'Bestand und Bestellungen',
  catalogHasImages: 'Hat Bilder',
  insightOrdered: 'Bestellt',
  insightLastPrice: 'Letzter Einkaufspreis',
  insightWarehouses: 'Lager mit Bestand',
  insightOrder: 'erteilte Bestellung',
  insightOrders: 'erteilte Bestellungen',
  termBom: 'Stückliste (BOM)',
  termBomMeaning:
    'Die Liste der Komponenten und Mengen, die für eine Baugruppe benötigt werden.',
  termBomExample:
    'Beispiel: Eine Hubsäule braucht 1 Motor, 2 Führungsschienen und 8 Schrauben.',
  termEffectivityMeaning:
    'Der Zeitraum, in dem eine Stücklisten-Revision für die Planung gilt.',
  termEffectivityExample:
    'Beispiel: Revision B gilt ab 1. März; frühere Termine nutzen noch Revision A.',
  termGross: 'Bruttobedarf',
  termGrossMeaning:
    'Alle Komponenten für eine Menge, bevor Bestand und offene Bestellungen berücksichtigt werden.',
  termGrossExample:
    'Beispiel: 10 Hubsäulen brauchen 80 Schrauben, auch wenn 50 auf Lager sind.',
  termReservation: 'Reservierung',
  termReservationMeaning:
    'Bestand, den das Lager für eine bestätigte Auftragsposition zurückhält.',
  termReservationExample:
    'Beispiel: 4 von 6 Stück sind reserviert; 2 Stück fehlen noch.',
  termKanban: 'Kanban',
  termKanbanMeaning:
    'Nachfüllen eines Lagerplatzes, sobald ein Behälter leer ist, statt jede Bewegung zu planen.',
  termKanbanExample:
    'Beispiel: Die leere Schraubenkiste an der Linie löst den Transport einer vollen Kiste aus dem Lager aus.',
  termLocation: 'Lagerplatz',
  termLocationMeaning: 'Ein Ort im Lager, an dem Bestand liegt.',
  termLocationExample: 'Beispiel: Regal A-03 im Zentrallager.',
  termIssuedOrder: 'Erteilte Bestellung',
  termIssuedOrderMeaning:
    'Eine an den Lieferanten gesendete Bestellung; Entwürfe sind keine erteilten Bestellungen.',
  termIssuedOrderExample:
    'Beispiel: PO-00000012 über 500 Schrauben, Lieferung bestätigt zum 20. März.',
  termShortage: 'Fehlmenge',
  termShortageMeaning:
    'Der Teil eines Bedarfs, den Bestand und Reservierungen nicht decken konnten.',
  termShortageExample:
    'Beispiel: 80 Schrauben benötigt, 50 reserviert, 30 fehlen.',
  warehouseGuidePurpose:
    'Lager zeigen, wo Bestand liegt und was für Aufträge reserviert ist.',
  warehouseGuideWork:
    'Öffne ein Lager für Lagerplätze, Bestand und Bewegungen. Änderungen werden nur angeboten, wo dein Zugriff sie erlaubt.',
  kanbanGuidePurpose:
    'Kanban meldet einen leeren Behälter und bewegt einen vollen Behälter zum verwalteten Lagerplatz.',
  kanbanGuideWork:
    'Ein Nachfüllen bewegt Bestand zwischen Lagerplätzen; es bucht keinen Verbrauch.',
  bomGuidePurpose:
    'Der Stücklisten-Explorer zeigt, woraus eine Baugruppe besteht und wo eine Komponente verwendet wird.',
  bomGuideWork:
    'Suche über die zentrale Suche nach Artikelnummer oder Name. Öffne eine Revision für ihre Struktur oder nutze den Verwendungsnachweis für betroffene Baugruppen.',
  manufacturingGuidePurpose:
    'Berechne, welche Komponenten eine Menge eines Artikels laut freigegebener Stückliste braucht.',
  manufacturingGuideWork:
    'Die Berechnung liest nur: Bestand und Bestellungen bleiben unverändert.',
  purchaseDirectoryGuidePurpose:
    'Hier prüfst du erteilte Bestellungen dieser Organisation. Eine überfällige Bestellung kann gleichzeitig auf die Lieferantenbestätigung warten.',
  purchaseDirectoryGuideWork:
    'Suche oben nach Bestellnummer, Lieferant oder Artikelnummer. Entferne den aktiven Filter über den Ergebnissen, um wieder die ganze Liste zu sehen.',
  salesListGuidePurpose:
    'Hier prüfst du gespeicherte Entwürfe und bestätigte Aufträge. Wähle „Neuer Entwurf“, um einen Auftrag zu erfassen.',
  salesListGuideWork:
    'Suche oben nach Kunde, Auftragsnummer oder Artikelnummer. Öffne einen bestätigten Auftrag, um die Reservierungen je Position zu prüfen.',
  stockGuidePurpose:
    'Prüfe, welche Artikel eines Lagers unter einer gewählten Menge liegen. Artikel ohne erfassten Bestand zählen nicht als null.',
  supplierPricesGuidePurpose:
    'Prüfe eine Preisliste eines Lieferanten, bevor sie berücksichtigt wird.',
  supplierPricesGuideWork:
    'Die Vorschau speichert oder genehmigt keine Preise; sie zeigt nur, was sich ändern würde.',
  warehouseGuide: 'Über Lager',
  kanbanGuide: 'Über Kanban',
  bomGuide: 'Über Stücklisten',
  manufacturingGuide: 'Über Bruttobedarf',
  purchaseDirectoryGuide: 'Über Bestellungen',
  salesListGuide: 'Über Kundenaufträge',
  stockGuide: 'Über Bestandsprüfungen',
  supplierPricesGuide: 'Über Lieferantenpreise',
  accountAccessView: 'Ansehen',
  accountAccessChange: 'Ansehen und ändern',
  shellMenu: 'Menü',
  simulationBadge: 'Simulation',
  shellSimulation: 'Simulation · Szenarien (neuer Tab)',
  shellSignedIn: 'Angemeldet',
  shellAccessExpiring: 'Der Zugang muss bald erneuert werden.',
  shellAccessExpired: 'Melde dich erneut an, um fortzufahren.',
  shellAccessRenewalRequired: 'Erneuere deinen Zugang, um fortzufahren.',
  shellRenewAccess: 'Zugang erneuern',
  shellWorkspaceGoal: 'Arbeitsbereichsziel',
  shellCollapseRail: 'Modulbeschriftungen einklappen',
  shellExpandRail: 'Modulbeschriftungen ausklappen',
  buildDetails: 'Build-Details',
  buildCommit: 'Build',
  buildTime: 'Gebaut am',
  buildUnknown: 'Unbekannt',
  versionRelease: 'Release',
  versionComponent: 'Komponente',
  versionDiffers: 'weicht vom Release ab',
  versionUpdateAvailable: 'Update verfügbar:',
  versionOpenSystem: 'Administration → System',
  versionWhatsNew: 'Neu',
  versionNoChanges: 'Keine sichtbaren Änderungen.',
  versionBuildsNotReported:
    'Die Builds der Dienste werden gerade nicht gemeldet.',
  versionBuildsHostAgent:
    'Die Builds der Dienste erscheinen, sobald der Host-Agent (erpctl agent) antwortet.',
  versionWorkspaceUi: 'Workspace-UI',
  versionDiagnostics: 'Diagnostics',
  versionRegistry: 'Registry',
  versionDocuments: 'Dokumente',
  versionSales: 'Verkauf',
  versionProcurement: 'Einkauf',
  versionInventory: 'Lager',
  versionBackend: 'Backend',
  shellHealthRestricted:
    'Systemstatus: Zugriff bei der Administration erfragen',
  shellHealthLoading: 'Anwendungsprüfungen: werden geladen',
  shellHealthDenied: 'Anwendungsprüfungen: Zugriff verweigert',
  shellHealthUnavailable: 'Anwendungsprüfungen: nicht verfügbar',
  shellHealthUnknown: 'Anwendungsprüfungen: keine Prüfergebnisse',
  shellHealthStale: 'Anwendungsprüfungen: veraltet',
  shellHealthReady: 'Anwendungsprüfungen: bereit',
  shellHealthWarning: 'Anwendungsprüfungen: Warnung',
  shellRelayWarning: 'Artikeländerungen erreichen andere Bereiche verspätet',
  shellStatusDetails: 'Statusdetails',
  shellNotifications: 'Benachrichtigungen',
  shellClose: 'Schließen',
  language: 'Sprache',
  theme: 'Farbschema',
  density: 'Anzeigedichte',
  systemTheme: 'Systemeinstellung',
  lightTheme: 'Helles Design',
  darkTheme: 'Dunkles Design',
  comfortable: 'Komfortabel',
  compact: 'Kompakt',
  modules: 'Module',
  navigation: 'Modulnavigation',
  help: 'Hilfe zum Bereich',
  pageSettings: 'Seiteneinstellungen',
  pageTools: 'Einstellungen und Hilfe',
  hidePageTools: 'Einstellungen und Hilfe ausblenden',
  showPageTools: 'Einstellungen und Hilfe einblenden',
  close: 'Bereich schließen',
  breadcrumbs: 'Brotkrumennavigation',
  catalog: 'Katalog',
  workspaceLabel: 'DEIN ARBEITSBEREICH',
  workspace: 'Arbeitsbereich',
  workspaceGoalLabel: 'Was möchtest du tun?',
  workspaceGoalPlaceholder: 'Suchen oder Ziel eingeben',
  pageSearchIn: 'Suchen in',
  pageSearchAnyReference: 'Beliebige Referenz',
  searchBack: 'Zurück',
  searchLeaveScope: 'Stattdessen überall suchen',
  searchFollowUp: 'Stelle eine weitere Frage …',
  assistantTitle: 'Assistent',
  assistantSend: 'Senden',
  assistantYou: 'Du',
  searchPagePlaceholder: 'Diese Seite durchsuchen oder etwas fragen',
  searchFilterPage: 'Diese Seite filtern nach',
  searchMore: 'weitere',
  searchOnThisPage: 'Auf dieser Seite',
  searchPageFor: 'Suchen nach',
  searchActions: 'Aktionen',
  searchAsk: 'Fragen',
  searchAskAssistant: 'Assistent fragen:',
  searchArticle: 'Artikel',
  searchOpen: 'Öffnen',
  searchKeysSelect: 'auswählen',
  searchKeysOpen: 'öffnen',
  searchKeysAsk: 'Assistent fragen',
  searchVerifiedScope: 'Nur Datensätze deiner verifizierten Organisation',
  searchHomeTitle: 'Was brauchst du?',
  greetingMorning: 'Guten Morgen',
  greetingAfternoon: 'Guten Tag',
  greetingEvening: 'Guten Abend',
  attentionToday: 'Heute',
  attentionUnconfirmed: 'Bestellungen ohne Lieferantenbestätigung',
  attentionQuotations: 'Angebote, die in 7 Tagen ablaufen',
  attentionReorder: 'Artikel zum Nachbestellen',
  attentionRelease: 'Update verfügbar',
  attentionServiceUpdates: 'Dienste mit Update',
  attentionChecks: 'Anwendungsprüfungen nicht bereit',
  attentionNothing: 'Gerade braucht nichts deine Aufmerksamkeit.',
  attentionFailed: 'Einige Zahlen konnten nicht geladen werden.',
  attentionRetry: 'Erneut versuchen',
  recentRecords: 'Zuletzt geöffnet',
  frequentSearch: 'Häufig genutzt',
  resetFrequentSearch: 'Häufig genutzte Vorschläge zurücksetzen',
  reuseSearch: 'Erneut suchen',
  rankingCadence: 'Suchvorschläge mit KI sortieren',
  rankingOff: 'Aus',
  rankingDaily: 'Täglich',
  rankingWeekly: 'Wöchentlich',
  rankingHelp:
    'Simulation: Nur die Art der gewählten Treffer wird gezählt. Suchbegriffe und Datensätze gehen nicht ans Modell.',
  rankingSave: 'Zeitplan speichern',
  rankingPending:
    'Bis zum nächsten Lauf mit ausgewählten Treffern gilt die lokale Reihenfolge.',
  rankingReady: 'Bei gleicher Häufigkeit zählt die vorbereitete Reihenfolge.',
  rankingLocal: 'Lokale Vorschläge aktiv. Prüfe die Modelleinstellungen.',
  rankingFailed: 'Zeitplan nicht bestätigt. Lade ihn erneut.',
  rankingDenied:
    'Prüfe deinen Zugriff auf die Sucheinstellungen dieser Organisation.',
  rankingConflict:
    'Der Zeitplan wurde geändert. Lade ihn vor dem Speichern erneut.',
  rankingRetry: 'Zeitplan neu laden',
  pinRecord: 'Für diese Sitzung als Favorit merken',
  unpinRecord: 'Aus Favoriten entfernen',
  searchHomeRecent: 'Zuletzt gesucht',
  workspaceConversation: 'Arbeitsbereich-Konversation',
  workspaceHistoryOpened: 'Im Arbeitsbereich geöffnet.',
  workspaceHistoryAssistAnswered: 'Die Assistenz hat ein Ergebnis geliefert.',
  workspaceHistoryAssistIncomplete:
    'Die Assistenz hat kein Ergebnis geliefert.',
  articleIdentityMismatch: 'Der Dienst hat einen anderen Artikel geliefert.',
  workspaceAiUnavailable:
    'In diesem Bereich ist keine KI-Assistenz verfügbar. Suche und direkte Navigation bleiben verfügbar.',
  workspaceAiUnverified:
    'Assistenz ist für dieses Profil aktiviert. Die Modellverfügbarkeit wird beim Senden einer unterstützten Frage geprüft.',
  assistantSessionConsent:
    'Modellassistenz bis zur Abmeldung oder zum Bereichswechsel erlauben',
  assistantCancel: 'Frage abbrechen',
  assistantCancelled: 'Frage abgebrochen.',
  assistantClear: 'Konversation leeren',
  assistantRecentGoals: 'Letzte Suchen und Ziele',
  assistantCleared: 'Konversation geleert.',
  assistantLoading: 'Antwort für diesen Bereich wird gesucht …',
  assistantWorking: 'Deine Frage wird bearbeitet',
  assistantSlow: 'Dauert etwas länger …',
  assistantStepSearchArticles: 'Artikel werden gesucht',
  assistantStepSearchArticlesDone: 'Artikel gesucht',
  assistantStepSearchPartners: 'Geschäftspartner werden gesucht',
  assistantStepSearchPartnersDone: 'Geschäftspartner gesucht',
  assistantStepReadDocuments: 'Dokumente werden gelesen',
  assistantStepReadDocumentsDone: 'Dokumente gelesen',
  assistantStepReadOrders: 'Aufträge werden gelesen',
  assistantStepReadOrdersDone: 'Aufträge gelesen',
  assistantStepReadStock: 'Bestand wird geprüft',
  assistantStepReadStockDone: 'Bestand geprüft',
  assistantStepReadPurchases: 'Bestellungen werden gelesen',
  assistantStepReadPurchasesDone: 'Bestellungen gelesen',
  assistantStepPrepareProposal: 'Vorschlag wird vorbereitet',
  assistantStepPrepareProposalDone: 'Vorschlag vorbereitet',
  assistantStepOther: 'Weitere Daten werden geprüft',
  assistantStepOtherDone: 'Weitere Daten geprüft',
  assistantStepCount: '{count} gefunden',
  assistantStepsTaken: 'Ausgeführte Schritte ({count})',
  assistantTableCaption: 'Ergebnis mit {count} Zeilen',
  assistantTableSingle: 'Ergebnis mit einer Zeile',
  assistantTableShown: '{shown} von {total} angezeigt.',
  assistantTableMore: '{count} weitere anzeigen',
  assistantExamples: 'Diese Fragen kannst du stattdessen stellen:',
  assistantInputInvalid: 'Gib eine Frage mit höchstens 600 UTF-8-Bytes ein.',
  assistantUnsupported:
    'Diese Frage konnte hier nicht beantwortet werden. Frage nach einem Artikel oder Geschäftspartner.',
  assistantLimit:
    'Die Antwort hat die Verarbeitungsgrenzen der Assistenz überschritten.',
  assistantBudget: 'Die Assistenz hat ein Budget- oder Nutzungslimit erreicht.',
  assistantInvalid: 'Die Assistenz hat keine verwendbare Antwort geliefert.',
  assistantWithheld:
    'Aus den Daten ließ sich keine Antwort bestätigen. Prüfe unten die Quellen.',
  assistantEvidenceMissing:
    'Die Stammdaten haben für diese Abfrage nichts geliefert.',
  assistantEvidenceRejected: 'Die Stammdaten haben diese Abfrage abgelehnt.',
  assistantEvidenceLimited: 'Die Ergebnisse werden nur teilweise angezeigt.',
  assistantNoMatch: 'Keine passenden Einträge gefunden.',
  assistantClassic: 'Artikel ohne KI durchsuchen',
  articleCatalog: 'Artikelkatalog',
  articleEdit: 'Bezeichnung bearbeiten',
  articleRenamed: 'Artikelbezeichnung gespeichert und erneut abgerufen.',
  articleRenameInvalid:
    'Eine Bezeichnung mit 1–120 Zeichen ohne Steuerzeichen eingeben.',
  articleRenameConflict:
    'Der Artikel wurde geändert. Vor dem Bearbeiten die aktuelle Revision abrufen.',
  articleRenameUnverified:
    'Die Änderung konnte nicht bestätigt werden. Vor dem Bearbeiten den aktuellen Artikel abrufen.',
  catalogQuery: 'Nach Artikelnummer oder Name suchen',
  catalogClear: 'Filter löschen',
  applyFilters: 'Filter anwenden',
  additionalFilters: 'Weitere Filter',
  activeFilters: 'Aktive Filter',
  removeFilter: 'Filter entfernen',
  extendedSearch: 'Erweiterte Suche',
  showAllSearchResults: 'Alle Ergebnisse anzeigen',
  searchAllTypes: 'Alle Objekttypen',
  searchArticles: 'Artikel',
  searchPartners: 'Geschäftspartner',
  searchResultsFor: 'Ergebnisse für',
  searchObjectType: 'Nach Objekttyp filtern',
  searchStartInHeader:
    'Gib oben in der Arbeitsbereichssuche einen Suchbegriff oder eine Geschäftsreferenz ein.',
  searchInvalidLink:
    'Dieser Suchlink ist ungültig. Starte oben eine neue Suche.',
  searchLocalOnly:
    'Dieser Suchtext bleibt in der aktuellen Ansicht und kann über den Link nicht erneut geöffnet werden.',
  searchPartnerLocalOnly:
    'Wähle Kunde oder Lieferant, um diesen Suchtext mit der begrenzten Partnersuche zu suchen.',
  searchPartial:
    'Die Ergebnisse können unvollständig sein. Prüfe Verfügbarkeit und Einschränkungen je Objekttyp.',
  catalogResults: 'Ergebnisse im Artikelkatalog',
  catalogInvalid:
    'Die Stammdaten haben diese Suche oder Filterkombination nicht akzeptiert.',
  catalogTruncated:
    'Das Ergebnis ist begrenzt. Die Suche verfeinern, um weitere Treffer zu sehen.',
  catalogEmpty: 'Keine passenden Artikel im ausgewählten Bereich.',
  catalogSignIn:
    'Melde dich über den Arbeitsbereich-Zugang an, um Artikel zu durchsuchen.',
  catalogDenied:
    'Kein Zugriff auf die Artikelliste oder Artikelsuche in diesem Bereich.',
  catalogUnavailable:
    'Der Dienst konnte keine Artikeldaten liefern. Versuche es erneut.',
  catalogSort: 'Sortieren nach',
  columnSort: 'Spaltensortierung',
  moreActions: 'Weitere Aktionen',
  salesKeepOrder: 'Auftrag behalten',
  sortPageOnly: 'Sortierung gilt für diese Seite.',
  sortAscending: 'Aufsteigend',
  csvColumn: 'Spalte',
  sortDescending: 'Absteigend',
  catalogRelevance: 'Relevanz',
  catalogLegacyOrder: 'Reihenfolge des Dienstes',
  catalogLegacySearch:
    'Dieser Dienst bietet nur eine begrenzte Suche in seiner Standardreihenfolge, ohne weitere Seiten oder Sortierung.',
  catalogSortUnavailable:
    'Sortieren nach Name ist nicht verfügbar. Sortiere nach Artikelnummer, um den Katalog zu durchsuchen.',
  catalogPageEmpty:
    'Auf dieser Seite sind keine Treffer mehr. Gehe zurück oder starte eine neue Suche.',
  catalogPrevious: 'Vorherige Seite',
  catalogNext: 'Nächste Seite',
  catalogPage: 'Seite',
  pageOf: 'von',
  perPage: 'Pro Seite',
  workspaceGoalOpen: 'Weiter',
  workspaceWorkflowLinks: 'Abläufe im Arbeitsbereich',
  workspaceGoalEmpty: 'Gib ein Ziel ein.',
  workspaceGoalConfirmationExample: 'Lieferantenbestätigung erfassen',
  workspaceGoalShortagesExample: 'Materialengpässe erklären',
  workspaceGoalMissingSku: 'Ergänze die genaue Artikelnummer.',
  workspaceGoalMissingName: 'Ergänze die genaue Artikelbezeichnung.',
  workspaceGoalMissingThreshold:
    'Gib die Grenze in ganzen Stückzahlen an oder öffne das Bestandsformular, um die Grenze festzulegen und ein Lager auszuwählen.',
  workspaceGoalStockForm: 'Formular zur Bestandsprüfung öffnen',
  pilotTitle: 'Optionale Modellassistenz — isolierter Pilot',
  pilotFixtureTitle: 'Optionale Modellassistenz — nur Browser-Testdaten',
  pilotDisclosure:
    'Verwende nur synthetischen Text. Beim Senden darf das Gateway Modellassistenz für eine genaue Artikel- oder Bestandsabfrage nutzen. Weiter nutzt den klassischen Weg.',
  pilotSend: 'Diese Frage für Modellassistenz senden',
  pilotLoading: 'Warte auf den Workspace-Piloten…',
  pilotUnsupported:
    'Diese Frage muss präzisiert werden. Passe sie an und versuche es erneut.',
  pilotReorder:
    'Eine Bestandsabfrage sagt nicht, was nachbestellt werden sollte.',
  pilotArticleFilter: 'Gib eine genaue Artikelnummer im Arbeitsbereich ein.',
  pilotDenied:
    'Der Workspace-Pilot hat den Zugriff im gewählten Bereich verweigert.',
  pilotFixtureRouteUnavailable: 'Die Workspace-Testroute ist nicht verfügbar.',
  pilotRouteUnavailable: 'Die Workspace-Gateway-Route ist nicht verfügbar.',
  pilotUnavailable:
    'Der Workspace-Pilot oder seine Quelldaten sind nicht verfügbar.',
  pilotTimeout: 'Die Anfrage an den Workspace-Piloten hat zu lange gedauert.',
  pilotBusy:
    'Der Workspace-Pilot ist ausgelastet. Nutze den klassischen Weg über „Weiter“.',
  pilotModelDisabled: 'Die Modellassistenz ist in diesem Bereich deaktiviert.',
  pilotModelUnavailable: 'Die Modellassistenz ist nicht verfügbar.',
  pilotModelTimeout: 'Die Modellassistenz hat zu lange gedauert.',
  pilotModelBudget: 'Das Budget für die Modellassistenz ist ausgeschöpft.',
  pilotModelInvalid:
    'Die Modellassistenz hat keine verwendbare Interpretation geliefert.',
  pilotInvalidEvidence:
    'Der Pilot hat ungültige oder unpassende Quelldaten geliefert.',
  pilotModelSource: 'Interpretation: modellgestützt',
  pilotDeterministicSource: 'Interpretation: deterministisch',
  pilotArticleEvidence: 'Nachweis aus den Stammdaten:',
  pilotStockEvidence: 'Nachweis aus der Bestandsführung:',
  stockThresholdTitle: 'Bestand unter einer Grenze prüfen',
  stockThresholdIntro:
    'Zeigt den erfassten verfügbaren Bestand für ein ausgewähltes Lager. Artikel ohne erfassten Bestand zählen nicht als null.',
  stockFilters: 'Bestandsfilter',
  stockWarehouse: 'Lager',
  stockChooseWarehouse: 'Wählen Sie das konfigurierte Lager aus.',
  stockExclusiveThreshold: 'Verfügbare Stückzahl kleiner als',
  stockThresholdHint:
    'Geben Sie eine ganze Zahl von 1 bis 1.000.000 ohne Trennzeichen ein.',
  stockRead: 'Verfügbaren Bestand prüfen',
  stockAnswer: 'Bestandsnachweis',
  stockUnit: 'Einheit',
  stockPieces: 'Stück (EA)',
  stockObservedAt: 'Erfasst am (UTC)',
  stockRevision: 'Materialrevision',
  stockNoRevision: 'Ohne Revision',
  stockAvailable: 'Verfügbar',
  stockPhysical: 'Physisch',
  stockHeld: 'Gebunden',
  stockNotEvidenced: 'Nicht belegt',
  stockLookUp: 'Artikel nach Artikelnummer suchen',
  stockMatches:
    'Die Bestandsführung hat erfasste Bestände unter dieser Grenze gefunden.',
  stockEmpty:
    'Die erfassten Bestände wurden geprüft. Keiner liegt unter dieser Grenze.',
  stockMissing:
    'Für dieses Lager und diese Einheit liegen keine erfassten Artikelbestände vor.',
  stockDenied:
    'Die Bestandsführung hat den Zugriff auf das gewählte Lager in dieser Organisation verweigert.',
  stockFailed:
    'Es liegt keine vollständige Antwort der Bestandsführung vor. Prüfen Sie den verfügbaren Bestand erneut.',
  stockOversize:
    'Die Prüfung war nicht möglich, weil das Lager mehr als 256 Bestände in dieser Einheit hat. Es gibt kein Teilergebnis.',
  stockStale:
    'Dieser Bestandsnachweis ist nicht mehr aktuell. Prüfen Sie den verfügbaren Bestand erneut.',
  stockOwnerUnavailable:
    'Die Bestandsführung konnte keinen aktuellen, konsistenten Stand bestätigen. Versuchen Sie es später erneut.',
  stockLoading: 'Bestand wird geprüft…',
  stockNotEnabled:
    'Die Bestandsprüfung erfordert ein konfiguriertes Lager und eine bestätigte Bestandsberechtigung in der ausgewählten Organisation.',
  materialShortages: 'Materialengpässe erklären',
  shortagesFromSales:
    'Öffne die Engpasserklärung aus einer bestätigten Auftragsposition:',
  technicalIdsEntry: 'Technische IDs eingeben',
  shortagesIntro:
    'Zeigt, welche Komponenten im festgeschriebenen Plan fehlten und was die Bestandsverwaltung seitdem für diese Auftragsposition bestätigt hat.',
  shortagesExactIds:
    'Die exakten Auftrags-, Positions- und Plan-IDs eingeben (UUIDs in Kleinschreibung).',
  shortagesOrderId: 'Kundenauftrags-ID',
  shortagesLineId: 'Auftragspositions-ID',
  shortagesPlanId: 'Bestandsplan-ID',
  shortagesRead: 'Historische Engpässe abrufen',
  shortagesLoaded: 'Historische Engpassdaten geladen.',
  shortagesDenied:
    'Der Zugriff auf Engpassdaten ist in dieser Firma und Organisation nicht erlaubt.',
  shortagesMissing:
    'Für diese Position ist im gewählten Bereich kein festgeschriebener Plan verfügbar. Für Positionen ohne Materialplan gibt es keine Engpassanalyse.',
  shortagesStale:
    'Die gewählte Plan-ID stimmt nicht mehr überein. Den berechtigten Materialplan erneut öffnen und dessen exakte ID verwenden.',
  shortagesUnavailable:
    'Die Bestandsverwaltung konnte keine überprüfbaren Engpassdaten liefern. Den Abruf erneut versuchen.',
  shortagesHistorical: 'Historische Engpässe zum Planungszeitpunkt',
  shortagesLimits: 'Diese Mengen wurden zum Planungszeitpunkt festgeschrieben.',
  shortagesEmpty:
    'Zum Planungszeitpunkt gab es für diesen Plan keine ungedeckten Einzelteile.',
  shortagesShared:
    'Diese Pfade führen zur selben fehlenden Komponente. Die obigen Mengen gelten gemeinsam für alle Pfade.',
  shortagesPaths: 'Betroffene Baugruppenpfade (festgeschriebener Plan)',
  shortagesLinear: 'Pfade der Reihe nach lesen',
  shortagesLeaf: 'Fehlende Komponente',
  shortagesPathsMissing:
    'Für diesen gespeicherten Plan sind keine festgeschriebenen Baugruppenpfade verfügbar.',
  shortagesSource:
    'Quelle: festgeschriebener Materialplan der Bestandsverwaltung',
  shortagesProductRevision: 'Festgeschriebener Artikel / Revision',
  shortagesCreated: 'Plan erstellt',
  shortagesSalesEvent: 'Ereignis-ID der Auftragsbestätigung',
  shortagesOpenSource: 'Quellmaterialplan öffnen',
  allocationHeading: 'Beobachtete aktuelle Zuteilung',
  allocationLimits:
    'Die Zuteilung gilt nur zum Beobachtungszeitpunkt. Diese Daten belegen keine Fertigungsbereitschaft.',
  allocationLoading: 'Die Momentaufnahme der Bestandszuteilung wird abgerufen.',
  allocationDisabled:
    'In dieser Laufzeitumgebung ist keine aktuelle Zuteilung verfügbar. Die historischen Mengen werden weiterhin angezeigt.',
  allocationDenied:
    'Der Zugriff auf die aktuelle Zuteilung ist in dieser Firma und Organisation nicht erlaubt.',
  allocationStale:
    'Die Daten zur aktuellen Zuteilung sind veraltet. Den berechtigten Materialplan erneut öffnen und abrufen.',
  allocationUnavailable:
    'Die Bestandsverwaltung konnte keine überprüfbare aktuelle Zuteilung liefern. Den Abruf erneut versuchen.',
  allocationObserved:
    'Die aktuelle Zuteilung für diesen wartenden Plan wurde erfasst.',
  allocationMissingStructure:
    'Die aktuelle Zuteilung ist nicht verfügbar, da die festgeschriebene Struktur fehlt.',
  allocationNotWaiting:
    'Die aktuelle Zuteilung ist nicht verfügbar, da die Bestandsverwaltung keine wartende Reservierung bestätigen konnte. Die Reservierung wurde möglicherweise aufgehoben oder vom Plan getrennt.',
  allocationExecutionStarted:
    'Nach erfasster Fertigung oder erfasstem Verbrauch ist keine aktuelle Zuteilung verfügbar. Der verbleibende Bedarf und die noch gebundenen Mengen sind nicht belegt.',
  allocationInventory: 'Momentaufnahme der Bestandszuteilung',
  allocationObservedAt: 'Beobachtet am (UTC)',
  allocationEmpty:
    'Die Bestandsverwaltung meldet in dieser Momentaufnahme keinen Nettobedarf an Einzelteilen.',
  allocationRequired: 'Benötigt',
  allocationHeld: 'Gebunden',
  allocationMissing: 'Fehlend',
  purchaseSupplyExpected: 'Erwarteter Zugang · ausgelöste Bestellpositionen',
  purchaseSupplyReceived: 'Wareneingang',
  purchaseSupplyNoReceiptEvidence:
    'Diese Ansicht enthält keine Wareneingangsnachweise. Ausgelöste Bestellungen und Lieferantentermine zeigen nicht, was eingegangen ist. Nachgewiesene Bestandsbindungen stehen oben unter der aktuellen Zuteilung.',
  purchaseReceiptCheckpointGuide:
    'Die Wareneingangsmenge bleibt bis zur Prüfung einer konkreten Bestellposition unter „Erwarteter Zugang“ unbekannt. Die Prüfung verwendet synthetische Bestandsdaten.',
  purchaseReceiptCheckpointRead: 'Wareneingangs-Testdaten für Position prüfen',
  purchaseReceiptCheckpointUnknown:
    'Die angenommene Wareneingangsmenge ist unbekannt.',
  purchaseReceiptCheckpointLoading:
    'Die Wareneingangs-Testdaten werden geprüft.',
  purchaseReceiptCheckpointDenied:
    'Der Zugriff auf den Wareneingangsnachweis ist in dieser Firma und Organisation nicht erlaubt. Die angenommene Menge ist unbekannt.',
  purchaseReceiptCheckpointMissing:
    'Für diese Bestellposition liegt kein Wareneingangsnachweis vor. Die angenommene Menge ist unbekannt.',
  purchaseReceiptCheckpointStale:
    'Der Wareneingangsnachweis ist veraltet. Die angenommene Menge ist unbekannt.',
  purchaseReceiptCheckpointIncomplete:
    'Der Wareneingangsnachweis ist unvollständig. Die angenommene Menge ist unbekannt.',
  purchaseReceiptCheckpointUnavailable:
    'Es liegt kein überprüfbarer Wareneingangsnachweis vor. Die angenommene Menge ist unbekannt.',
  purchaseReceiptCheckpointAccepted:
    'Angenommene Menge · bestätigte Bestandsmomentaufnahme (Testdaten)',
  purchaseReceiptCheckpointSequence: 'Bis einschließlich Wareneingangssequenz',
  purchaseReceiptCheckpointLimits:
    'Die Testdaten zeigen die zum Beobachtungszeitpunkt angenommenen Wareneingänge. Der aktuelle Bestellrest, der operative Abschluss und die Zuteilung bleiben aus diesem Nachweis unbekannt.',
  purchaseSupplyRead: 'Bestellnachweis prüfen',
  purchaseSupplyLoading:
    'Bestell- und Liefernachweise werden beim Einkauf abgerufen.',
  purchaseSupplyDisabled:
    'Bestellnachweise sind in dieser Laufzeitumgebung nicht verfügbar.',
  purchaseSupplyDenied:
    'Der Zugriff auf Bestellnachweise ist in dieser Firma und Organisation nicht erlaubt.',
  purchaseSupplyStale: 'Der Bestellnachweis ist veraltet. Erneut abrufen.',
  purchaseSupplyUnavailable:
    'Der Einkauf konnte keinen überprüfbaren Bestellnachweis liefern. Den Abruf erneut versuchen.',
  purchaseSupplyIncomplete:
    'Der Einkauf hat unvollständig geantwortet. Bestellmengen und Liefertermine lassen sich daraus nicht bestätigen.',
  purchaseSupplyNoBatch:
    'Für diesen Plan wurde in der gewählten Firma und Organisation kein ausgelöster Bestellvorgang gefunden.',
  purchaseSupplyNoLines:
    'Dieser Bestellvorgang enthält keine ausgelösten Positionen für diese Artikelnummer.',
  purchaseSupplyRevisionOnly:
    'Dieser Bestellvorgang enthält für diese Artikelnummer nur Positionen mit Materialrevision. Sie lassen sich dem Engpass nicht zuordnen.',
  purchaseSupplyRevisionExcluded:
    'Bestellpositionen mit Materialrevision sind ausgeschlossen, da für diesen Engpass keine Materialrevision vorliegt.',
  purchaseSupplyBalancePartial:
    'Teilweiser Bestellnachweis: Ausgelöste Bestellpositionen sind verfügbar, der offene Bestellrest ist unbekannt.',
  purchaseSupplySource: 'Ausgelöster Bestellvorgang des Einkaufs',
  purchaseSupplyLineSource: 'Referenzen der ausgelösten Position',
  purchaseSupplyIssuedAt: 'Ausgelöst am (UTC)',
  purchaseSupplyLimits:
    'Die ausgelöste Menge ist die ursprüngliche Bestellmenge. Ein erfasster Lieferantentermin ist keine Liefergarantie. Dieser Nachweis verringert die Fehlmenge nicht.',
  purchaseSupplyIssuedPieces: 'Ausgelöste Menge',
  purchaseSupplyDate: 'Erfasster Lieferantentermin',
  purchaseSupplyDateUnknown: 'Unbekannt — kein Liefertermin erfasst',
  purchaseSupplyReadDates: 'Erfasste Liefertermine abrufen',
  purchaseSupplyDatesLoading:
    'Liefertermine für diese Position werden abgerufen.',
  purchaseSupplyLineMissing:
    'Die genaue Bestellposition ist in diesem Bereich nicht verfügbar.',
  purchaseSupplyLineStale:
    'Der Liefernachweis ist veraltet. Rufen Sie den Bestellnachweis erneut ab.',
  purchaseSupplyDatesUnavailable:
    'Der Einkauf konnte die Liefertermine nicht verifizieren.',
  purchaseSupplyDateUnavailable: 'Nicht verfügbar',
  purchaseSupplyRecordedAt: 'Bestätigung erfasst am (UTC)',
  purchaseSupplyConfirmationRevision: 'Revision der Bestätigung',
  workspaceGoalClarify:
    'Diese Eingabe entspricht keinem unterstützten Ziel. Beachte den Hinweis unten oder nutze die Navigation.',
  workspaceSavedShipmentExample: 'Zeige gespeicherten Versand',
  workspaceSavedRunExample: 'Zeige gespeicherten Fertigungslauf',
  workspaceShipmentSelectors:
    'Ergänze die genaue ID des Kundenauftrags und danach die Positions-ID. Eine Versand-ID allein reicht für die Suche nicht aus.',
  workspaceRunSelectors:
    'Ergänze in dieser Reihenfolge die genaue ID des Kundenauftrags, die Positions-ID und die Baugruppe mit Revision (NM-1100/A, NM-1200/A, NM-1000/A oder NM2-AUT-00002/A im Automation-Bereich). Eine Fertigungslauf-ID allein reicht für die Suche nicht aus.',
  workspaceGoalDenied:
    'Dieses Ziel ist im gewählten Zugriffsbereich nicht verfügbar.',
  workspaceGoalNotOpened:
    'Der Arbeitsbereich konnte dieses Ziel nicht öffnen. Versuche es erneut.',
  masterData: 'Stammdaten',
  products: 'Artikel',
  openProducts: 'Artikel öffnen',
  productIntro:
    'Durchstöbere hier die Artikel oder suche oben im Arbeitsbereich nach Artikelnummer oder Bezeichnung.',
  tasks: 'Meine Aufgaben',
  tasksUnavailable: 'Aufgaben sind nicht verfügbar.',
  favorites: 'Favoriten',
  favoritesUnavailable: 'Gespeicherte Favoriten sind nicht verfügbar.',
  productGuide: 'Artikelhilfe',
  scopeMeaning:
    'Das in der Kopfzeile ausgewählte Unternehmen und die Organisation bestimmen den Bereich für diese Datensätze. Verlangt ein gespeicherter Link einen anderen Bereich, wähle das genannte Unternehmen und die Organisation aus, sofern du darauf Zugriff hast.',
  guideLookup:
    'Gib eine Artikelnummer oder einen Teil der Bezeichnung in die zentrale Suche ein (Strg K). Auf dieser Seite filtert sie den Katalog, sonst zeigt sie passende Artikel mit Vorschau.',
  guideCatalogColumns:
    'Wähle eine Kategorie, um nach ihren Merkmalen zu filtern. In den Listeneinstellungen legst du fest, welche Merkmale für diese Kategorie als Spalten erscheinen.',
  guideArticleSearchLimit:
    'Die Suche nach der genauen Bezeichnung zeigt bis zu 5 Treffer und hat keine Folgeseite. Gibt es weitere Treffer, suche mit der genauen Artikelnummer nach dem Artikel.',
  guideArticleApproximateSearch:
    'Die Suche nach einem Teil der Artikelnummer oder einer ähnlichen Bezeichnung zeigt bis zu 20 Treffer und hat keine Folgeseite. Grenze unvollständige Ergebnisse mit mehr Zeichen aus der Artikelnummer oder Bezeichnung ein.',
  guideRegister:
    'Gib eine interne Artikelnummer und eine verständliche Bezeichnung ein. „Artikel speichern“ legt den Artikel in den Stammdaten an. Dabei werden keine Einheiten festgelegt und keine Bestände gebucht.',
  glossary: 'Glossar',
  skuMeaning: 'Ihre interne Nummer für diesen Artikel.',
  skuExample: 'Beispiel: BOLT-08.',
  articleIdMeaning:
    'Die Stammdaten vergeben diese technische ID (UUID). Sie ist von der Artikelnummer getrennt, die du beim Anlegen eingibst.',
  articleIdExample:
    'Kopiere die Artikel-ID aus den Artikeldetails, um denselben Datensatz später abzurufen.',
  stockUnitMeaning:
    'Die Bestandseinheit ist die Basiseinheit für Bestandsmengen. Wenn die Artikeleinheiten aktiviert sind, legst du dort die Einheit und Schrittweite fest. Das Speichern dieser Einstellungen bucht keinen Bestand.',
  stockUnitExample: 'Beispiel: EA für einzelne Stücke.',
  purchaseUnitMeaning:
    'Die Einkaufseinheit gibt an, in welcher Einheit du eine Menge einkaufst. In den Artikeleinheiten gilt standardmäßig die Bestandseinheit, sofern keine Einkaufspackung konfiguriert ist.',
  purchaseUnitExample:
    'Beispiel: Bei einer konfigurierten Packgröße von 12 Stück (EA) pro Karton (CASE) entsprechen 2 CASE genau 24 EA.',
  revisionMeaning:
    'Eine Revision kennzeichnet eine Version eines Datensatzes oder einer Konfiguration.',
  revisionExample:
    'Beispiel: Revision 2 kennzeichnet Version 2 desselben Datensatzes.',
  access: 'Arbeitsbereich-Zugang',
  token: 'Demo-Token',
  hint: 'Verwende das kurzlebige Token aus der lokalen Identitäts-Testumgebung. Der Zugang bleibt bis zum Neuladen im Arbeitsspeicher.',
  useCredential: 'Für diese Sitzung verwenden',
  clearCredential: 'Sitzungszugang löschen',
  credentialReady:
    'Zugang für diese Sitzung hinterlegt. Der Dienst prüft ihn bei einer Anfrage.',
  credentialCleared: 'Sitzungszugang gelöscht.',
  register: 'Artikel anlegen',
  lookup: 'Über Artikel-ID finden',
  retrieve: 'Artikel abrufen',
  sku: 'Artikelnr.',
  name: 'Bezeichnung',
  id: 'Artikel-ID',
  skuHint: '1–32 Zeichen: A–Z, Ziffern oder Bindestrich.',
  listUnavailable:
    'Dieser Vorgang im Artikelkatalog ist beim aktuellen Dienst nicht verfügbar.',
  registerIntro: 'Lege einen Artikel mit Artikelnummer und Bezeichnung an.',
  articleNameHint:
    'Gib eine verständliche Bezeichnung mit bis zu 120 Zeichen ein, zum Beispiel Schraube M8.',
  general: 'Allgemeine Informationen',
  save: 'Artikel speichern',
  cancel: 'Abbrechen',
  discard: 'Nicht gespeicherte Artikeländerungen verwerfen?',
  details: 'Artikeldetails',
  revision: 'Revision',
  backToProducts: 'Zurück zu Artikeln',
  saved: 'Artikel angelegt.',
  loaded: 'Artikel abgerufen.',
  pimHeading: 'Artikelverwaltung und Bild',
  pimPolicy: 'Lebenszyklus und Unternehmensvorgaben',
  pimLifecycle: 'Lebenszyklus',
  pimDraft: 'Entwurf',
  pimActive: 'Aktiv',
  pimPhaseOut: 'Auslaufend',
  pimObsolete: 'Veraltet',
  pimBlocked: 'Gesperrt',
  pimPreferred: 'Vorzugsteil',
  pimPreferredYes: 'Im gewählten Bereich bevorzugt',
  pimPreferredNo: 'Im gewählten Bereich nicht bevorzugt',
  pimStandardKind: 'Art der Normung',
  pimRegular: 'Reguläres Teil',
  pimStandard: 'Normteil',
  pimCompanyStandard: 'Unternehmensnormteil',
  pimDocumentUse: 'Vorgabe des Fachdienstes für neue Belege',
  pimUseAllowed: 'Zulässig',
  pimUseDiscouraged: 'Nicht empfohlen',
  pimUseDenied: 'Nicht zulässig',
  pimRevisionChanged:
    'Die Verwaltungsdaten gehören zu einer anderen Artikelrevision. Laden Sie den Artikel erneut, bevor Sie die Daten verwenden.',
  pimPolicyDenied: 'Zugriff auf Artikelverwaltungsdaten verweigert.',
  pimPolicyUnavailable:
    'Artikelverwaltungsdaten sind im Stammdatendienst nicht verfügbar.',
  pimPrimaryImage: 'Hauptbild',
  pimImageDenied: 'Zugriff auf Artikelbilder verweigert.',
  pimImageUnavailable: 'Das Artikelbild konnte nicht gelesen werden.',
  pimImageStorageUnavailable:
    'Der Speicher für Artikelbilder ist nicht verfügbar.',
  pimNoImage: 'Kein Hauptbild hinterlegt.',
  busy: 'Anfrage läuft …',
  tokenMissing: 'Melde dich an, um fortzufahren.',
  invalid: 'Bitte Artikelnummer und Bezeichnung prüfen.',
  invalidId: 'Bitte eine gültige Artikel-ID (UUID) eingeben.',
  duplicate:
    'Diese Artikelnummer ist bereits vergeben. Bitte ändere die Artikelnummer.',
  denied: 'Zugriff in diesem Mandanten und dieser Organisation verweigert.',
  missing: 'Kein Artikel mit dieser ID gefunden.',
  unavailable:
    'Die Anfrage ist fehlgeschlagen. Prüfe den lokalen API-Dienst und versuche es erneut.',
  retryArticle: 'Artikel erneut abrufen',
  articleContextChanged:
    'Der Zugriffskontext hat sich geändert. Rufe den Artikel im gewählten Kontext erneut ab.',
};
export const messages = { en, de };
export type Message = keyof typeof en;
