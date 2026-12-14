import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, Subject } from 'rxjs';
import { ArticleApi } from './article-api';
import {
  classificationRoute,
  createClassRoute,
} from './article-classification-api';
import { bomRevisionRoute } from './bom-revision-api';
import { bomExplorerRoute } from './bom-explorer-api';
import { BrowserIdentity } from './browser-identity';
import { ExecutionPreview } from './execution-preview-api';
import { kanbanGrants, kanbanRoute } from './kanban-api';
import { manualDraftRoute, manualDraftWrite } from './manual-purchase-api';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { materialShortagesRoute } from './material-shortages-api';
import { SHELL_REGISTRATION } from './navigation';
import { partnersRoute } from './partner-api';
import { productionRunLookupRoute } from './production-run-ref';
import { salesOrdersRoute } from './sales-api';
import {
  partnerCatalogQuery,
  recordScopeQuery,
  shipmentLookupRoute,
} from './record-links';
import { supplierConfirmationRoute } from './supplier-confirmation-api';
import {
  configuredSupplierQuoteWrite,
  supplierQuoteRead,
  supplierQuoteRoute,
  supplierQuoteWrite,
} from './supplier-quote-api';
import {
  supplierPricePermission,
  supplierPricesRoute,
} from './supplier-prices-api';
import {
  stockThresholdPermission,
  stockThresholdRoute,
} from './stock-threshold-api';
import type { WorkspaceGoal } from './workspace-goal';
import { quotationGrants, salesQuotationsRoute } from './sales-quotation-api';
import { documentGrants, documentsRoute } from './documents-api';
import { warehouseGrants, warehouseRoute } from './warehouse-api';
import {
  bookmarkSearchTerm,
  extendedSearchRoute,
} from './workspace-search-state';

export const articleSearchRoute = '/search';
export const assignmentSearchRoute = '/products/assign-classification';
const destinations = {
  article: { module: 'master-data', route: articleSearchRoute },
  'article-classes': { module: 'master-data', route: classificationRoute },
  'compose-class': { module: 'master-data', route: createClassRoute },
  'classified-articles': { module: 'master-data', route: classificationRoute },
  'assign-classification': {
    module: 'master-data',
    route: assignmentSearchRoute,
  },
  partners: { module: 'master-data', route: partnersRoute },
  'sales-orders': { module: 'sales', route: salesOrdersRoute },
  'purchase-orders': { module: 'procurement', route: purchaseDirectoryRoute },
  'sales-quotations': { module: 'sales', route: salesQuotationsRoute },
  purchase: { module: 'procurement', route: manualDraftRoute },
  'supplier-quote': { module: 'procurement', route: supplierQuoteRoute },
  confirmation: { module: 'procurement', route: supplierConfirmationRoute },
  'supplier-prices': { module: 'master-data', route: supplierPricesRoute },
  shortages: { module: 'manufacturing', route: materialShortagesRoute },
  'bom-revision': { module: 'manufacturing', route: bomRevisionRoute },
  'bom-explorer': { module: 'manufacturing', route: bomExplorerRoute },
  documents: { module: 'documents', route: documentsRoute },
  stock: { module: 'workspace', route: stockThresholdRoute },
  kanban: { module: 'inventory', route: kanbanRoute },
  warehouses: { module: 'inventory', route: warehouseRoute },
  'saved-offers': { module: 'sales', route: '/sales/orders' },
  'saved-shipment': { module: 'sales', route: shipmentLookupRoute },
  'saved-run': { module: 'manufacturing', route: productionRunLookupRoute },
} as const;

type SavedOffersGoal = Extract<WorkspaceGoal, { kind: 'saved-offers' }>;

class LocalSearch {
  constructor(
    readonly query: string,
    readonly scope: ReturnType<ArticleApi['scopedContext']>,
  ) {}
}

@Injectable({ providedIn: 'root' })
export class WorkspaceGoalNavigation {
  private readonly access = inject(SHELL_REGISTRATION).access;
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly execution = inject(ExecutionPreview);
  private readonly router = inject(Router);
  private readonly articleQueryEdits = new Subject<void>();
  readonly articleQueryEdited = this.articleQueryEdits.asObservable();
  private readonly routePath = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(
        () =>
          this.router.routerState.snapshot.root.firstChild?.routeConfig?.path,
      ),
    ),
  );
  private readonly offersHandoff = signal<{
    goal: SavedOffersGoal;
    scope: ReturnType<ArticleApi['scopedContext']>;
  } | null>(null);
  readonly savedOffersGoal = computed(() => {
    const handoff = this.offersHandoff();
    return handoff?.scope === this.api.scopedContext() &&
      (this.routePath() === 'sales/orders' || this.onReservation()) &&
      this.hasDestination('saved-offers')
      ? handoff.goal
      : null;
  });
  private pending?: {
    marker: symbol;
    goal: WorkspaceGoal;
    scope: ReturnType<ArticleApi['scopedContext']>;
  };

  readonly stockWarehouse = computed(() => {
    const configured = this.identity.available()?.stockThresholdWarehouse;
    const grant = this.api.grant();
    return configured &&
      grant?.tenant_id === configured.tenant_id &&
      grant.organization_id === configured.organization_id
      ? configured.warehouse_id
      : null;
  });

  readonly onArticleNameSearch = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(
        () =>
          this.router.routerState.snapshot.root.firstChild?.firstChild?.data[
            'exactName'
          ] === true,
      ),
    ),
    { initialValue: false },
  );

  readonly canOpenSearch = computed(
    () => this.hasDestination('article') || this.hasDestination('partners'),
  );

  searchParams(query: string) {
    const bookmark = bookmarkSearchTerm(query);
    return {
      ...recordScopeQuery(this.api.grant()),
      ...(bookmark ? { q: bookmark } : {}),
    };
  }

  searchInfo(query: string) {
    return bookmarkSearchTerm(query)
      ? undefined
      : new LocalSearch(query, this.api.scopedContext());
  }

  localSearch() {
    const info = this.router.currentNavigation()?.extras.info;
    return info instanceof LocalSearch &&
      info.scope === this.api.scopedContext()
      ? info
      : null;
  }

  openSearch(query: string) {
    return this.router.navigate([extendedSearchRoute], {
      queryParams: this.searchParams(query),
      info: this.searchInfo(query),
      onSameUrlNavigation: 'reload',
    });
  }

  readonly incoming = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
    map(() => {
      const pending = this.pending;
      if (
        !pending ||
        pending.marker !== this.router.currentNavigation()?.extras.info
      )
        return;
      this.pending = undefined;
      if (
        pending.scope === this.api.scopedContext() &&
        this.allowsGoal(pending.goal.kind)
      )
        return pending.goal;
      return;
    }),
  );

  constructor() {
    effect(() => {
      const scope = this.api.scopedContext();
      const fresh = this.api.freshCredential();
      if (!fresh || (this.pending && this.pending.scope !== scope))
        this.pending = undefined;
      if (this.offersHandoff() && !this.savedOffersGoal())
        this.offersHandoff.set(null);
    });
  }

  hasDestination(kind: WorkspaceGoal['kind']): boolean {
    const { module } = destinations[kind];
    if (
      !this.access.installed.has(module) ||
      !this.access.enabled.has(module) ||
      !this.api.freshCredential() ||
      !this.api.credentialStillCurrent()
    )
      return false;
    if (kind === 'confirmation') return this.api.canReadPurchaseOrders();
    if (kind === 'partners') return this.api.canReadPartners();
    if (kind === 'sales-orders') return this.api.canReadSales();
    if (kind === 'purchase-orders') return this.api.canReadPurchaseOrders();
    if (kind === 'sales-quotations')
      return (
        this.api.grant()?.permissions.includes(quotationGrants.read) ?? false
      );
    if (kind === 'kanban')
      return this.api.grant()?.permissions.includes(kanbanGrants.read) ?? false;
    if (kind === 'article-classes') return this.api.canReadClassification();
    if (kind === 'compose-class') return this.api.canDefineClassification();
    if (kind === 'classified-articles')
      return this.api.canReadClassification() && this.api.canSearchArticles();
    if (kind === 'assign-classification')
      return this.api.canAssignClassification();
    if (kind === 'saved-shipment')
      return this.execution.access()?.salesRead === true;
    if (kind === 'saved-run') return this.execution.access()?.runRead === true;
    if (kind === 'saved-offers')
      return (
        this.identity.available()?.plannedQuoteSelection === true &&
        (this.api.canReadSales() || this.onReservation()) &&
        this.api.canReadReservation() &&
        this.api.canReadMaterialPlan() &&
        this.api.canReadProposal() &&
        this.api.canSearchArticles() &&
        (this.api.grant()?.permissions.includes(supplierQuoteRead) ?? false)
      );
    if (kind === 'supplier-quote') {
      const config = this.identity.available();
      const permissions = this.api.grant()?.permissions ?? [];
      return (
        config?.workspaceIntentGateway === true &&
        !config.workspaceIntentFixture &&
        config.supplierQuoteDrafts &&
        (config.supplierQuoteReviewedSave ||
          (config.supplierQuoteConfiguredUnits &&
            configuredSupplierQuoteWrite.every((permission) =>
              permissions.includes(permission),
            ))) &&
        config.supplierQuoteModelAssistance &&
        supplierQuoteWrite.every((permission) =>
          permissions.includes(permission),
        )
      );
    }
    if (kind === 'supplier-prices')
      return (
        this.identity.available()?.supplierPricePreview === true &&
        this.api.canReadPartners() &&
        (this.api.grant()?.permissions.includes(supplierPricePermission) ??
          false)
      );
    if (kind === 'shortages') return this.api.canExplainMaterialShortages();
    if (kind === 'bom-revision' || kind === 'bom-explorer')
      return this.api.canPlan();
    if (kind === 'documents') {
      const permissions = this.api.grant()?.permissions ?? [];
      return (
        permissions.includes(documentGrants.read) &&
        permissions.includes(documentGrants.directory)
      );
    }
    if (kind === 'stock')
      return Boolean(
        this.stockWarehouse() &&
        this.api.grant()?.permissions.includes(stockThresholdPermission),
      );
    if (kind === 'warehouses')
      return (
        this.api.grant()?.permissions.includes(warehouseGrants.layout) ?? false
      );
    const permission =
      kind === 'article' ? 'master-data.article.read' : manualDraftWrite;
    return this.api.grant()?.permissions.includes(permission) ?? false;
  }

  allowsGoal(kind: WorkspaceGoal['kind']): boolean {
    return (
      this.hasDestination(kind) &&
      (kind !== 'purchase' || this.hasDestination('article'))
    );
  }

  editArticleQuery() {
    this.articleQueryEdits.next();
  }

  async open(goal: WorkspaceGoal): Promise<boolean> {
    if (!this.allowsGoal(goal.kind)) return false;
    if (goal.kind === 'bom-explorer')
      return this.router.navigate([bomExplorerRoute], {
        queryParams: { ...recordScopeQuery(this.api.grant()), q: goal.query },
      });
    if (goal.kind === 'documents')
      return this.router.navigate([documentsRoute], {
        queryParams: { ...recordScopeQuery(this.api.grant()), q: goal.query },
      });
    // The directory opens an exact number directly; its links carry only scope.
    if (goal.kind === 'purchase-orders')
      return this.router.navigate(
        goal.number
          ? [purchaseDirectoryRoute, goal.number]
          : [purchaseDirectoryRoute],
        { queryParams: recordScopeQuery(this.api.grant()) },
      );
    // Sales lists quotations by ID only: the page filters what it loaded.
    if (goal.kind === 'sales-quotations')
      return this.router.navigate([salesQuotationsRoute], {
        queryParams: { ...recordScopeQuery(this.api.grant()), q: goal.number },
      });
    if (goal.kind === 'compose-class')
      return this.router.navigate([createClassRoute], {
        queryParams: recordScopeQuery(this.api.grant()),
      });
    if (goal.kind === 'kanban')
      return this.router.navigate([kanbanRoute], {
        queryParams: recordScopeQuery(this.api.grant()),
      });
    if (goal.kind === 'warehouses')
      return this.router.navigate([warehouseRoute], {
        queryParams: {
          ...recordScopeQuery(this.api.grant()),
          prefix: goal.prefix,
        },
      });
    if (goal.kind === 'saved-shipment' || goal.kind === 'saved-run') {
      const { ref } = goal;
      const path = [destinations[goal.kind].route, ref.order, ref.line];
      if (goal.kind === 'saved-run') path.push(goal.ref.sku, 'A');
      const target = this.router.createUrlTree(path, {
        queryParams: recordScopeQuery(this.api.grant()),
      });
      return (
        this.router.serializeUrl(target) === this.router.url ||
        this.router.navigateByUrl(target)
      );
    }
    if (goal.kind === 'saved-offers') {
      const scope = this.api.scopedContext();
      const opened =
        this.onReservation() ||
        this.routePath() === 'sales/orders' ||
        (await this.router.navigateByUrl(destinations[goal.kind].route));
      if (opened && scope === this.api.scopedContext())
        this.offersHandoff.set({ goal, scope });
      return opened;
    }
    // History and route URLs receive no payload. Only this navigation can
    // consume the in-memory handoff; classic links and reloads have no marker.
    const marker = Symbol();
    this.pending = { marker, goal, scope: this.api.scopedContext() };
    try {
      if (goal.kind === 'partners')
        return await this.router.navigate([partnersRoute], {
          queryParams: partnerCatalogQuery(this.api.grant(), goal.role || null),
          info: marker,
          onSameUrlNavigation: 'reload',
        });
      const route =
        goal.kind === 'article' &&
        (this.router.isActive(assignmentSearchRoute, {
          paths: 'exact',
          queryParams: 'ignored',
          fragment: 'ignored',
          matrixParams: 'ignored',
        }) ||
          (goal.filter.kind === 'name' && this.onArticleNameSearch()))
          ? this.router.url
          : destinations[goal.kind].route;
      return await this.router.navigateByUrl(route, {
        info: marker,
        onSameUrlNavigation: 'reload',
      });
    } finally {
      if (this.pending?.marker === marker) this.pending = undefined;
    }
  }

  private onReservation(): boolean {
    return this.routePath() === 'sales/orders/:orderId/reservations/:lineId';
  }
}
