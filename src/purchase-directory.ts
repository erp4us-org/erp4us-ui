import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  type TemplateRef,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideRefreshCw,
} from '@lucide/angular';
import { ArticleApi, purchaseOrderRead } from './article-api';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import { FilterBar } from './filter-bar';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import {
  purchaseDirectoryRoute,
  purchaseOrderSelector,
  purchaseSkuPattern,
  purchaseSupplierCodePattern,
  readPurchaseDirectory,
  type PurchaseDirectoryFilters,
} from './purchase-directory-api';
import { isPurchaseRecordId } from './purchase-batch-api';
import { PurchaseOrderEvidence } from './purchase-order-evidence';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { Values } from './values';
import {
  Feedback,
  ListPanel,
  PageHeading,
  StatusLabel,
  type Crumb,
} from './ui';
import { OrderPurchaseList } from './order-purchase-list';
import { orderPurchasingGrants } from './order-purchasing-api';

type DirectoryResult = Awaited<ReturnType<typeof readPurchaseDirectory>>;
type DirectoryOrder = Extract<
  DirectoryResult,
  { kind: 'ready' }
>['items'][number];
type PurchaseListMode = 'issued' | 'sales' | 'overdue';
const pageSize = 10;

@Component({
  imports: [
    BusinessDocuments,
    OrderPurchaseList,
    Feedback,
    FilterBar,
    ListPanel,
    LucideChevronLeft,
    LucideChevronRight,
    LucideRefreshCw,
    PageHeading,
    PurchaseOrderEvidence,
    ReactiveFormsModule,
    RouterLink,
    RecordCell,
    RecordList,
    StatusLabel,
  ],
  templateUrl: './purchase-directory.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .modes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-end: var(--space-3);
    }
    .modes [aria-pressed='true'] {
      border-color: var(--accent);
      background: var(--accent-soft);
      font-weight: 600;
    }
    .filter-bar input {
      inline-size: 14rem;
    }
    .applied {
      margin: 0;
    }
  `,
})
export class PurchaseDirectory {
  private readonly api = inject(ArticleApi);
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly directoryRoute = purchaseDirectoryRoute;
  protected readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }),
  );
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly reference = computed(() => this.path()[1]?.path);
  private readonly scope = computed(() => {
    const query = this.query();
    return query.keys.length === 2 || (!this.reference() && !query.keys.length)
      ? recordLinkScope(query)
      : 'invalid';
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const reference = this.reference();
    const scope = this.scope();
    const selector = reference ? purchaseOrderSelector(reference) : null;
    if (
      scope === 'invalid' ||
      (reference && (!selector || !scope)) ||
      this.path().some((segment) => Object.keys(segment.parameters).length)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'purchaseDirectorySignIn' } as const;
    const grant = this.api.grant();
    const error = recordScopeStatus(
      scope,
      grant,
      this.api.grants(),
      purchaseOrderRead,
    );
    if (error) return { error };
    if (!grant || !this.api.canReadPurchaseOrders())
      return { error: 'purchaseDenied' } as const;
    return { selector, grant, context: this.api.scopedContext() };
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.access().grant),
  );
  protected readonly crumbs = computed<readonly Crumb[]>(() => {
    const scope = this.scope();
    return this.reference()
      ? [
          {
            label: 'purchaseDirectory',
            route: purchaseDirectoryRoute,
            queryParams: recordScopeQuery(
              scope && scope !== 'invalid' ? scope : undefined,
            ),
          },
        ]
      : [];
  });

  protected readonly form = new FormGroup({
    order: new FormControl('', { nonNullable: true }),
    supplier: new FormControl('', { nonNullable: true }),
    sku: new FormControl('', { nonNullable: true }),
  });
  protected readonly invalid = linkedSignal(() => {
    this.access();
    return false;
  });
  private readonly search = linkedSignal<
    ReturnType<PurchaseDirectory['access']>,
    { filters: PurchaseDirectoryFilters; cursors: readonly (string | null)[] }
  >({
    source: this.access,
    computation: () => ({ filters: {}, cursors: [null] }),
  });
  protected readonly applied = computed(() =>
    Object.values(this.search().filters).join(' · '),
  );
  protected readonly activeFilters = computed(() => {
    const applied = this.applied();
    return applied ? [{ key: 'search', label: `“${applied}”` }] : [];
  });
  protected readonly searchBy = new FormControl<
    'auto' | 'order' | 'supplier' | 'sku'
  >('auto', { nonNullable: true });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  private readonly pageSearchContext: PageSearchContext = {
    label: 'purchaseDirectory',
    // Directory links accept only the verified scope.
    url: 'memory',
    available: computed(() => !!this.access().grant),
    query: this.applied,
    filters: this.searchFilters,
    search: (text) => {
      this.form.reset();
      const field = this.searchBy.value;
      // Any reference: an order number or ID selects the order, otherwise the SKU.
      const target =
        field !== 'auto'
          ? field
          : purchaseOrderSelector(text)
            ? 'order'
            : 'sku';
      if (text) this.form.controls[target].setValue(text);
      this.apply();
    },
    clear: () => this.clear(),
  };
  protected readonly hasPrevious = computed(
    () => this.search().cursors.length > 1,
  );
  protected readonly allowed = computed(() => !!this.access().grant);
  // Procurement checks the grant again; it only shows the section.
  protected readonly canReadOrderPurchases = computed(
    () =>
      this.api.grant()?.permissions.includes(orderPurchasingGrants.read) ??
      false,
  );
  // One list of purchase orders: every issued order, or those raised for
  // Sales orders, or the overdue ones among them.
  protected readonly modes = computed(() => [
    ...(this.allowed() ? (['issued'] as const) : []),
    ...(this.canReadOrderPurchases() ? (['sales', 'overdue'] as const) : []),
  ]);
  protected readonly mode = linkedSignal<PurchaseListMode>(
    () => this.modes()[0] ?? 'issued',
  );
  protected readonly modeLabels = {
    issued: 'purchaseDirectoryAllIssued',
    sales: 'purchaseDirectoryForSales',
    overdue: 'orderPurchasingOverdue',
  } as const satisfies Record<PurchaseListMode, Message>;
  protected readonly listTitles = {
    issued: 'purchaseIssued',
    sales: 'orderPurchaseList',
    overdue: 'purchaseDirectoryOverdueTitle',
  } as const satisfies Record<PurchaseListMode, Message>;
  private readonly format = inject(Values).format;
  protected readonly orderKey = (item: DirectoryOrder) =>
    item.order.purchase_order_id;
  protected readonly columns = computed((): RecordColumn<DirectoryOrder>[] => {
    const t = this.t();
    const format = this.format();
    const scope = this.scopeQuery();
    return [
      {
        key: 'number',
        label: t('purchaseDirectoryDetail'),
        header: true,
        value: (item) => item.number ?? t('purchaseDirectoryUnnumbered'),
        link: (item) => ({
          route: [
            purchaseDirectoryRoute,
            item.number ?? item.order.purchase_order_id,
          ],
          queryParams: scope,
        }),
      },
      {
        key: 'supplier',
        label: t('supplier'),
        value: (item) =>
          `${item.order.supplier.name} · ${item.order.supplier.code}`,
      },
      {
        key: 'issued',
        label: t('purchaseIssuedAt'),
        value: (item) => format.instant(item.issuedAt),
      },
      { key: 'state', label: t('salesOrderStatus') },
    ];
  });
  private readonly reload = signal(0);
  private readonly request = computed(() => ({
    access: this.access(),
    search: this.search(),
    revision: this.reload(),
  }));
  protected readonly result = linkedSignal<
    ReturnType<PurchaseDirectory['request']>,
    DirectoryResult | null
  >({
    source: this.request,
    computation: () => null,
  });
  protected readonly page = computed(() => {
    const result = this.result();
    return result?.kind === 'ready' ? result : null;
  });
  protected readonly order = computed(() =>
    this.reference() ? this.page()?.items[0] : undefined,
  );
  protected readonly message = computed<Message | null>(() => {
    const failure = this.access().error;
    if (failure) return failure;
    const result = this.result();
    switch (result?.kind) {
      case 'ready':
        return result.items.length
          ? null
          : this.reference()
            ? 'purchaseDirectoryMissing'
            : 'purchaseDirectoryEmpty';
      case 'denied':
        return 'purchaseDenied';
      case 'rejected':
        return 'purchaseDirectoryRejected';
      case 'unavailable':
        return 'purchaseDirectoryUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    effect(() => {
      this.access();
      this.form.reset();
    });
    effect((onCleanup) => {
      const request = this.request();
      const { access, search } = request;
      if (!access.grant || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const filters = access.selector ?? {
        ...search.filters,
        state: 'issued' as const,
      };
      void readPurchaseDirectory(
        this.api.requestHeaders(),
        controller.signal,
        filters,
        search.cursors.at(-1) ?? null,
        access.selector ? 2 : pageSize,
      ).then((result) => {
        if (
          controller.signal.aborted ||
          this.request() !== request ||
          !this.api.credentialStillCurrent()
        )
          return;
        this.result.set(
          access.selector &&
            result.kind === 'ready' &&
            (result.items.length > 1 || result.nextCursor)
            ? { kind: 'unavailable' }
            : result,
        );
      });
    });
  }

  protected apply() {
    const { order, supplier, sku } = this.form.getRawValue();
    const reference = order.trim();
    const supplierReference = supplier.trim();
    const exactSku = sku.trim();
    const selection = reference ? purchaseOrderSelector(reference) : {};
    const supplierFilter = !supplierReference
      ? {}
      : isPurchaseRecordId(supplierReference)
        ? { supplier_id: supplierReference.toLowerCase() }
        : purchaseSupplierCodePattern.test(supplierReference)
          ? { supplier_code: supplierReference }
          : null;
    const valid =
      !!selection &&
      !!supplierFilter &&
      (!exactSku || purchaseSkuPattern.test(exactSku));
    this.invalid.set(!valid);
    if (valid)
      this.search.set({
        filters: {
          ...selection,
          ...supplierFilter,
          ...(exactSku ? { sku: exactSku } : {}),
        },
        cursors: [null],
      });
  }

  protected clear() {
    this.form.reset();
    this.apply();
  }

  protected previous() {
    if (this.hasPrevious())
      this.search.update(({ filters, cursors }) => ({
        filters,
        cursors: cursors.slice(0, -1),
      }));
  }

  protected retry() {
    this.reload.update((attempt) => attempt + 1);
  }

  protected next() {
    const after = this.page()?.nextCursor;
    if (after)
      this.search.update(({ filters, cursors }) => ({
        filters,
        cursors: [...cursors, after],
      }));
  }
}
