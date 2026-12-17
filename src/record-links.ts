import { isArticleId } from './article-api';
import { bomExplorerRoute } from './bom-explorer-api';
import { validRevision, validSku } from './bom-revision-api';
import { documentCriteria, documentsRoute } from './documents-api';
import { workspaceModelsRoute } from './workspace-models-api';
import {
  assignmentRevision,
  classificationAttributesRoute,
  classificationReference,
  classificationRoute,
  classificationSuccessorSource,
  createAttributeRoute,
  createClassRoute,
} from './article-classification-api';
import { isManualDraftId, manualDraftRoute } from './manual-purchase-api';
import { materialPlansRoute } from './material-plan-api';
import { exactPlan, materialShortagesRoute } from './material-shortages-api';
import type { Message } from './messages';
import { partnersRoute, type PartnerRole } from './partner-api';
import {
  productionRunLookupRoute,
  productionRunRoute,
  runLookupRef,
  savedRunRef,
  type RunRef,
} from './production-run-ref';
import { isPurchaseRecordId, issuedPurchaseRoute } from './purchase-batch-api';
import {
  purchaseDirectoryRoute,
  purchaseOrderSelector,
} from './purchase-directory-api';
import { receiptId } from './purchase-receipt-api';
import {
  salesAllocationSegment,
  salesOrderKindParam,
  salesOrdersRoute,
} from './sales-api';
import { fulfillmentJournalRef } from './partial-fulfillment-api';
import { supplierQuoteId, supplierQuoteRoute } from './supplier-quote-api';
import { warehousePrefixParam, warehouseRoute } from './warehouse-api';
import { kanbanRoute } from './kanban-api';
import { stockRunsRoute } from './stock-run-api';
import {
  extendedSearchRoute,
  parseSearchOptions,
  searchOptionParams,
} from './workspace-search-state';

interface RecordScope {
  tenant_id: string;
  organization_id: string;
}
type RecordGrant = RecordScope & { permissions: readonly string[] };

export const receiptCheckpointRoute = '/receipt-checkpoints';
export const shipmentReviewRoute = '/shipment-reviews';
export const shipmentLookupRoute = `${shipmentReviewRoute}/lookup`;

export function articleDocumentFragment(fragment: string | null) {
  const prefix = 'document-';
  const id = fragment?.startsWith(prefix) ? fragment.slice(prefix.length) : '';
  return isArticleId(id) ? id.toLowerCase() : null;
}

export function dispatchLookupRef(ids: readonly string[]) {
  const [order, line] = ids;
  return ids.length === 2 && receiptId(order) && receiptId(line)
    ? { order, line }
    : null;
}

export function savedDispatchRef(ids: readonly string[]) {
  const dispatchId = ids[2];
  const line = dispatchLookupRef(ids.slice(0, 2));
  return ids.length === 3 && line && receiptId(dispatchId)
    ? { ...line, dispatchId }
    : null;
}

export function shipmentReviewLink(
  ref: { order: string; line: string },
  dispatchId: string,
  scope: RecordScope,
) {
  return {
    path: [shipmentReviewRoute, ref.order, ref.line, dispatchId],
    query: recordScopeQuery(scope),
  };
}

export function productionRunReviewLink(
  ref: RunRef,
  run: { id: string; plan: string },
  scope: RecordScope,
) {
  return {
    path: [
      productionRunRoute,
      ref.order,
      ref.line,
      run.plan,
      ref.sku,
      'A',
      run.id,
    ],
    query: recordScopeQuery(scope),
  };
}

export function receiptCheckpointSelection(ids: readonly string[]) {
  const [order, line, plan, purchaseOrder, purchaseLine] = ids;
  const selection = exactPlan(order, line, plan);
  return ids.length === 5 &&
    selection &&
    receiptId(purchaseOrder) &&
    receiptId(purchaseLine)
    ? {
        plan: selection,
        line: {
          purchase_order_id: purchaseOrder,
          purchase_line_id: purchaseLine,
        },
      }
    : null;
}

export function recordScopeQuery(scope: RecordScope | undefined) {
  return scope
    ? { tenant: scope.tenant_id, organization: scope.organization_id }
    : undefined;
}

interface ScopeParameters {
  has(name: string): boolean;
  getAll(name: string): string[];
}

export function partnerRoleParam(params: ScopeParameters): PartnerRole | null {
  const [role, ...duplicates] = params.getAll('role');
  return !duplicates.length && (role === 'customer' || role === 'supplier')
    ? role
    : null;
}

export function purchaseViewParam(params: ScopeParameters) {
  const [view, ...duplicates] = params.getAll('view');
  return !duplicates.length &&
    (view === 'overdue' || view === 'unconfirmed' || view === 'sales')
    ? view
    : null;
}

export function partnerCatalogQuery(
  scope: RecordScope | undefined,
  role: PartnerRole | null,
) {
  return { ...recordScopeQuery(scope), ...(role ? { role } : {}) };
}

export function recordLinkScope(params: ScopeParameters) {
  if (!params.has('tenant') && !params.has('organization')) return null;
  const [tenant, ...otherTenants] = params.getAll('tenant');
  const [organization, ...otherOrganizations] = params.getAll('organization');
  return tenant &&
    organization &&
    !otherTenants.length &&
    !otherOrganizations.length &&
    isArticleId(tenant) &&
    isArticleId(organization)
    ? {
        tenant_id: tenant.toLowerCase(),
        organization_id: organization.toLowerCase(),
      }
    : 'invalid';
}

export function recordScopeStatus(
  scope: ReturnType<typeof recordLinkScope>,
  selected: RecordGrant | undefined,
  grants: readonly RecordGrant[],
  permission: string,
): Message | null {
  if (!scope) return null;
  if (scope === 'invalid') return 'recordScopeDenied';
  const allowsRecord = (grant: RecordGrant) =>
    grant.tenant_id.toLowerCase() === scope.tenant_id &&
    grant.organization_id.toLowerCase() === scope.organization_id &&
    grant.permissions.includes(permission);
  if (selected && allowsRecord(selected)) return null;
  return grants.some(allowsRecord) ? 'recordScopeSelect' : 'recordScopeDenied';
}

// The Documents overview keeps only its verified scope and supported filters;
// a document page keeps only its scope.
function documentReturnTarget(
  path: string,
  query: string | undefined,
  fragment: string | undefined,
) {
  if (fragment !== undefined) return null;
  if (query === undefined) return path === documentsRoute ? path : null;
  const params = new URLSearchParams(query);
  const scope = recordLinkScope(params);
  if (!scope || scope === 'invalid') return null;
  const verified = new URLSearchParams(recordScopeQuery(scope));
  if (path !== documentsRoute)
    return params.size === 2 ? `${path}?${verified}` : null;
  const filters = documentCriteria({
    keys: [...new Set(params.keys())],
    getAll: (key) => params.getAll(key),
  });
  if (!filters) return null;
  if (filters.q) verified.set('q', filters.q);
  if (filters.category) verified.set('category', filters.category);
  if (filters.mediaType) verified.set('type', filters.mediaType);
  if (filters.sort) verified.set('sort', filters.sort);
  return `${path}?${verified}`;
}

export function recordReturnTarget(value: unknown): string | null {
  if (
    typeof value === 'string' &&
    value.startsWith(`${extendedSearchRoute}?`)
  ) {
    if (value.length > 512 || value.includes('#')) return null;
    const params = new URLSearchParams(
      value.slice(extendedSearchRoute.length + 1),
    );
    const scope = recordLinkScope(params);
    const options = parseSearchOptions(params);
    if (!scope || scope === 'invalid' || !options?.query) return null;
    const verified = new URLSearchParams({
      ...recordScopeQuery(scope),
      ...searchOptionParams(options),
    });
    return `${extendedSearchRoute}?${verified}`;
  }
  if (typeof value !== 'string' || value.length > 320) return null;
  if (
    [
      '/products',
      '/products/new',
      '/products/search-by-name',
      '/products/assign-classification',
      '/search',
      salesOrdersRoute,
      purchaseDirectoryRoute,
      partnersRoute,
      classificationRoute,
      classificationAttributesRoute,
      warehouseRoute,
      kanbanRoute,
      workspaceModelsRoute,
      bomExplorerRoute,
      stockRunsRoute,
    ].includes(value)
  )
    return value;
  // Administration areas are fragments of one route (see src/administration.ts).
  if (
    value === '/manufacturing' ||
    /^\/administration(?:#(?:overview|users|organizations|services|models|mongodb|messaging|interfaces|logs|maintenance))?$/.test(
      value,
    )
  )
    return value;
  const [target, fragment, ...extraFragments] = value.split('#');
  const [path, query, ...extra] = target.split('?');
  if (extra.length || extraFragments.length) return null;
  const segments = path.split('/');
  if (
    path === documentsRoute ||
    (segments.length === 3 &&
      path.startsWith(`${documentsRoute}/`) &&
      isArticleId(segments[2]))
  )
    return documentReturnTarget(path, query, fragment);
  const masterRecord =
    segments.length === 3 &&
    segments[0] === '' &&
    (segments[1] === 'products' || segments[1] === 'partners') &&
    isArticleId(segments[2]);
  const reservation =
    segments.length === 6 &&
    segments[0] === '' &&
    segments[1] === 'sales' &&
    segments[2] === 'orders' &&
    isArticleId(segments[3]) &&
    segments[4] === 'reservations' &&
    isArticleId(segments[5]);
  const salesOrder =
    segments.length === 4 &&
    path.startsWith(`${salesOrdersRoute}/`) &&
    isArticleId(segments[3]);
  const salesAllocation =
    segments.length === 6 &&
    path.startsWith(`${salesOrdersRoute}/`) &&
    receiptId(segments[3]) &&
    segments[4] === salesAllocationSegment &&
    receiptId(segments[5]);
  const materialPlan =
    segments.length === 5 &&
    path.startsWith(`${materialPlansRoute}/`) &&
    exactPlan(segments[2], segments[3], segments[4]);
  const frozenShortages =
    segments.length === 5 &&
    path.startsWith(`${materialShortagesRoute}/`) &&
    exactPlan(segments[2], segments[3], segments[4]);
  const partnerCatalog = path === partnersRoute;
  const bomDirectory = path === bomExplorerRoute;
  const bomDetail =
    path.startsWith(`${bomExplorerRoute}/`) &&
    ((segments.length === 5 &&
      ['where-used', 'explosion', 'article'].includes(segments[3]) &&
      validSku(segments[4])) ||
      (segments.length === 5 &&
        validSku(segments[3]) &&
        validRevision(segments[4])) ||
      (segments.length === 6 &&
        ((segments[3] === 'where-used' &&
          validSku(segments[4]) &&
          validRevision(segments[5])) ||
          (validSku(segments[3]) &&
            validRevision(segments[4]) &&
            segments[5] === 'structure'))));
  const warehouseRecord =
    segments.length === 3 &&
    path.startsWith(`${warehouseRoute}/`) &&
    receiptId(segments[2]);
  const stockRun =
    path.startsWith(`${stockRunsRoute}/`) &&
    ((segments.length === 4 && receiptId(segments[3])) ||
      (segments.length === 6 &&
        segments[3] === 'new' &&
        validSku(segments[4]) &&
        validRevision(segments[5])));
  const warehouseCatalog = path === warehouseRoute;
  const kanbanCatalog = path === kanbanRoute;
  const kanbanScoped =
    path === `${kanbanRoute}/new` ||
    (segments.length === 5 &&
      path.startsWith(`${kanbanRoute}/`) &&
      (segments[3] === 'points' || segments[3] === 'requests') &&
      receiptId(segments[4]));
  const warehouseReservation =
    segments.length === 5 &&
    path.startsWith(`${warehouseRoute}/`) &&
    receiptId(segments[2]) &&
    segments[3] === 'reservations' &&
    receiptId(segments[4]);
  const articleDocument =
    masterRecord &&
    segments[1] === 'products' &&
    articleDocumentFragment(fragment ?? null);
  const salesJournal = salesOrder && fulfillmentJournalRef(fragment ?? null);
  if (
    fragment !== undefined &&
    !articleDocument &&
    !salesJournal &&
    (!warehouseRecord ||
      !['warehouse-layout', 'warehouse-stock', 'warehouse-journal'].includes(
        fragment,
      ))
  )
    return null;
  const section = fragment ? `#${fragment}` : '';
  const classificationCatalog =
    path === classificationRoute || path === classificationAttributesRoute;
  const classificationCreate =
    path === createAttributeRoute || path === createClassRoute;
  const classificationRecord =
    (segments.length === 6 &&
      path.startsWith(`${classificationRoute}/`) &&
      segments[4] === 'revisions' &&
      classificationReference(segments[3], segments[5])) ||
    (segments.length === 7 &&
      path.startsWith(`${classificationAttributesRoute}/`) &&
      segments[5] === 'revisions' &&
      segments[6] === '1' &&
      classificationReference(segments[4], segments[6]));
  const classSuccessor =
    segments.length === 7 &&
    path.startsWith(`${classificationRoute}/`) &&
    segments[4] === 'revisions' &&
    segments[6] === 'new' &&
    classificationSuccessorSource(segments[3], segments[5]);
  const manualDraft =
    segments.length === 3 &&
    path.startsWith(`${manualDraftRoute}/`) &&
    isManualDraftId(segments[2]);
  const supplierQuote =
    segments.length === 3 &&
    path.startsWith(`${supplierQuoteRoute}/`) &&
    supplierQuoteId(segments[2]);
  const issuedPurchase =
    segments.length === 4 &&
    segments[1] === issuedPurchaseRoute.slice(1) &&
    segments[0] === '' &&
    isPurchaseRecordId(segments[2]) &&
    isPurchaseRecordId(segments[3]);
  const purchaseDirectory = path === purchaseDirectoryRoute;
  const purchaseOrder =
    segments.length === 3 &&
    segments[1] === purchaseDirectoryRoute.slice(1) &&
    segments[0] === '' &&
    purchaseOrderSelector(segments[2]);
  const receiptCheckpoint =
    path.startsWith(`${receiptCheckpointRoute}/`) &&
    receiptCheckpointSelection(segments.slice(2));
  const productionRun = path.startsWith(`${productionRunLookupRoute}/`)
    ? runLookupRef(segments.slice(3))
    : path.startsWith(`${productionRunRoute}/`) &&
      savedRunRef(segments.slice(2));
  const shipmentReview = path.startsWith(`${shipmentLookupRoute}/`)
    ? dispatchLookupRef(segments.slice(3))
    : path.startsWith(`${shipmentReviewRoute}/`) &&
      savedDispatchRef(segments.slice(2));
  if (
    value.length > 240 &&
    !receiptCheckpoint &&
    !productionRun &&
    !salesJournal
  )
    return null;
  if (
    !masterRecord &&
    !reservation &&
    !salesOrder &&
    !salesAllocation &&
    !materialPlan &&
    !frozenShortages &&
    !partnerCatalog &&
    !bomDirectory &&
    !bomDetail &&
    path !== stockRunsRoute &&
    !stockRun &&
    !warehouseRecord &&
    !warehouseCatalog &&
    !kanbanCatalog &&
    !kanbanScoped &&
    !warehouseReservation &&
    !classificationCatalog &&
    !classificationCreate &&
    !classificationRecord &&
    !classSuccessor &&
    !manualDraft &&
    !supplierQuote &&
    !issuedPurchase &&
    !purchaseDirectory &&
    !purchaseOrder &&
    !receiptCheckpoint &&
    !productionRun &&
    !shipmentReview
  )
    return null;
  if (query === undefined)
    return articleDocument ||
      supplierQuote ||
      issuedPurchase ||
      purchaseOrder ||
      salesOrder ||
      salesAllocation ||
      materialPlan ||
      frozenShortages ||
      classificationRecord ||
      classSuccessor ||
      receiptCheckpoint ||
      productionRun ||
      bomDetail ||
      stockRun ||
      shipmentReview ||
      kanbanScoped ||
      warehouseReservation
      ? null
      : `${path}${section}`;
  const params = new URLSearchParams(query);
  const scope = recordLinkScope(params);
  const [bomSearch, ...extraBomSearch] = params.getAll('q');
  const [bomSku, ...extraBomSkus] = params.getAll('sku');
  const scopedBomSearch =
    bomDirectory &&
    !extraBomSearch.length &&
    !extraBomSkus.length &&
    ((bomSku === undefined &&
      bomSearch &&
      /^[^\p{Cc}]{1,64}$/u.test(bomSearch)) ||
      (bomSearch === undefined && validSku(bomSku)));
  const role =
    partnerCatalog || (masterRecord && segments[1] === 'partners')
      ? partnerRoleParam(params)
      : null;
  const [assignment, ...otherAssignments] = params.getAll('assignment');
  const exactAssignment =
    masterRecord && segments[1] === 'products' && !otherAssignments.length
      ? assignmentRevision(assignment ?? null)
      : null;
  const [view, ...otherViews] = params.getAll('view');
  const canonical =
    classificationRecord && view === 'canonical' && !otherViews.length;
  const purchaseView = purchaseDirectory ? purchaseViewParam(params) : null;
  const orderKind = salesOrder ? salesOrderKindParam(params) : null;
  const warehousePrefix = warehouseCatalog
    ? warehousePrefixParam(params)
    : null;
  if (
    !scope ||
    scope === 'invalid' ||
    orderKind === 'invalid' ||
    warehousePrefix === 'invalid' ||
    params.size !==
      (role ||
      exactAssignment ||
      canonical ||
      purchaseView ||
      scopedBomSearch ||
      orderKind ||
      warehousePrefix
        ? 3
        : 2)
  )
    return null;
  const verified = new URLSearchParams(partnerCatalogQuery(scope, role));
  if (exactAssignment) verified.set('assignment', String(exactAssignment));
  if (canonical) verified.set('view', 'canonical');
  if (purchaseView) verified.set('view', purchaseView);
  if (orderKind) verified.set('kind', orderKind);
  if (warehousePrefix) verified.set('prefix', warehousePrefix);
  if (scopedBomSearch) {
    if (bomSearch) verified.set('q', bomSearch);
    if (bomSku) verified.set('sku', bomSku);
  }
  return `${path}?${verified}${section}`;
}
