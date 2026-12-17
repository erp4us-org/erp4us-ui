import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  type OnInit,
  output,
  signal,
  type TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideShoppingCart,
  LucideStar,
  LucideTag,
  LucideWarehouse,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  type ArticlePosition,
  type ArticleSort,
  type CatalogFilter,
  type PimFilters,
  readArticleCatalog,
} from './article-catalog-api';
import { type Lifecycle, lifecycleLabels, standardLabels } from './article-pim';
import {
  ArticlePimFilters,
  pimFilterForm,
  selectedPimFilters,
} from './article-pim-filters';
import {
  type OrderFigure,
  type Part,
  pooled,
  purchaseOrderRead,
  readOrders,
  readStock,
  type StockFigure,
  stockDirectoryRead,
} from './article-insights-api';
import { ColumnChooser } from './column-chooser';
import { type ActiveFilter, FilterBar } from './filter-bar';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import type { Message } from './messages';
import { PageSearch } from './page-search';
import { PageStepper, type PageSize } from './page-stepper';
import { Term } from './master-data-glossary';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, StatusLabel } from './ui';
import { type CatalogColumn, CatalogColumns } from './catalog-columns';
import {
  type ArticleSearchSelection,
  catalogSearchTerm,
} from './workspace-search-state';
import { formatMoney } from './values';

const browse: CatalogFilter = { kind: 'browse', skuPrefix: '', name: '' };
type CatalogResult = Awaited<ReturnType<typeof readArticleCatalog>>;

@Component({
  selector: 'erp-article-catalog',
  imports: [
    Term,
    StatusLabel,
    Feedback,
    FilterBar,
    ArticlePimFilters,
    ListPanel,
    ColumnChooser,
    NgTemplateOutlet,
    LucideShoppingCart,
    LucideStar,
    LucideTag,
    LucideWarehouse,
    PageStepper,
    RouterLink,
    TableScroll,
  ],
  templateUrl: './article-catalog.html',
  styles: `
    .catalog-criteria {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      color: var(--muted);
      font-size: 0.9rem;
      overflow-wrap: anywhere;
    }

    th,
    td {
      overflow-wrap: anywhere;
    }

    .pim-results {
      min-inline-size: 30rem;
    }

    .pim-results thead th {
      overflow-wrap: normal;
    }

    th[scope='row'] a {
      white-space: nowrap;
    }

    .numeric {
      text-align: end;
      white-space: nowrap;
    }

    .article-cell {
      display: grid;
      gap: 0.1rem;
      font-weight: 400;
    }

    .article-cell a {
      font-weight: 600;
    }

    .article-cell bdi {
      color: var(--muted);
      font-size: 0.9rem;
    }

    .symbols {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-2);
    }

    .symbol,
    .chip {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.85rem;
      white-space: nowrap;
      color: var(--ink);
    }

    .chip {
      min-inline-size: 4em;
      font-variant-numeric: tabular-nums;
    }

    @media (max-width: 480px) {
      .workspace-table {
        --table-cell-inline: var(--space-1);
      }
    }

    .symbol .label,
    .chip.empty,
    .unknown,
    .zero {
      color: var(--muted);
    }

    a.chip {
      color: var(--accent);
    }
  `,
})
export class ArticleCatalog implements OnInit {
  readonly columnSettings = viewChild<TemplateRef<unknown>>('columnSettings');
  readonly search = input<ArticleSearchSelection>();
  private readonly pageSearch = inject(PageSearch);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  readonly selectionChanged = output<ArticleSearchSelection>();
  private readonly api = inject(ArticleApi);
  private readonly prefs = inject(Preferences);
  protected readonly t = this.prefs.t;
  protected readonly lifecycleLabels = lifecycleLabels;
  protected readonly canRead = this.api.canSearchArticles;
  protected readonly scope = computed(() => recordScopeQuery(this.api.grant()));
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly form = pimFilterForm();
  private readonly request = signal<{
    context: ReturnType<ArticleApi['scopedContext']>;
    filter: CatalogFilter;
    sort: ArticleSort;
    limit: PageSize;
    cursors: readonly (ArticlePosition | null)[];
  } | null>(null);
  private readonly response = signal<{
    request: NonNullable<ReturnType<ArticleCatalog['request']>>;
    result: CatalogResult;
  } | null>(null);
  protected readonly applied = computed(() => this.request()?.filter ?? browse);
  protected readonly query = computed(() => {
    const filter = this.applied();
    return filter.kind === 'browse' ? '' : filter.query;
  });
  protected readonly activeFilters = computed(() => {
    const filter = this.applied();
    const active: ActiveFilter[] = [];
    if (filter.kind !== 'browse' && filter.query && !this.search())
      active.push({ key: 'query', label: `“${filter.query}”` });
    if (filter.kind !== 'pim') return active;
    const t = this.t();
    const { lifecycle, preferred } = filter.filters;
    if (lifecycle)
      active.push({
        key: 'lifecycle',
        label: `${t('pimLifecycle')}: ${t(lifecycleLabels[lifecycle])}`,
      });
    if (preferred !== undefined)
      active.push({
        key: 'preferred',
        label: `${t('pimPreferred')}: ${t(preferred ? 'pimPreferredYes' : 'pimPreferredNo')}`,
      });
    return active;
  });
  protected readonly sort = computed(() => this.request()?.sort ?? 'sku');
  protected readonly pageSize = signal<PageSize>(50);
  private readonly offset = linkedSignal({
    source: this.request,
    computation: () => 0,
  });
  protected readonly pageNumber = computed(
    () => (this.request()?.cursors.length ?? 1) + this.offset(),
  );
  protected readonly status = computed<Message | null>(() => {
    if (!this.api.freshCredential()) return 'catalogSignIn';
    if (!this.api.canSearchArticles()) return 'catalogDenied';
    const result = this.currentResult();
    if (!result) return 'busy';
    if ('error' in result) {
      if (result.error === 'denied') return 'catalogDenied';
      if (result.error === 'invalid') return 'catalogInvalid';
      if (result.error === 'unavailable') return 'catalogUnavailable';
      return result.error;
    }
    if (result.page.truncated) return 'catalogTruncated';
    if (!result.page.items.length)
      return this.pageNumber() === 1 ? 'catalogEmpty' : 'catalogPageEmpty';
    return null;
  });
  protected readonly loadFailed = computed(
    () =>
      this.status() === 'catalogUnavailable' ||
      this.status() === 'listUnavailable',
  );
  private readonly currentResult = computed(() => {
    const response = this.response();
    return this.api.canSearchArticles() &&
      response?.request === this.request() &&
      response?.request.context === this.api.scopedContext()
      ? response.result
      : null;
  });
  private readonly loadedPage = computed(() => {
    const result = this.currentResult();
    return result && 'page' in result ? result.page : null;
  });
  // A complete first response can be divided without another read. Never
  // walk the remaining cursors to count results.
  protected readonly totalPages = computed(() => {
    const data = this.loadedPage();
    return data?.items.length &&
      !data.next &&
      !data.truncated &&
      this.request()?.cursors.length === 1
      ? Math.ceil(data.items.length / this.pageSize())
      : null;
  });
  protected readonly page = computed(() => {
    const data = this.loadedPage();
    if (!data || !this.totalPages()) return data;
    const start = this.offset() * this.pageSize();
    return { ...data, items: data.items.slice(start, start + this.pageSize()) };
  });
  protected readonly purchaseRoute = purchaseDirectoryRoute;
  protected readonly columns = inject(CatalogColumns);
  protected readonly standardLabels = standardLabels;
  protected readonly columnChoices = computed(() => {
    const choices: { id: CatalogColumn; label: Message }[] = [
      { id: 'traits', label: 'catalogTraits' },
    ];
    if (this.showStock() || this.showOrders())
      choices.push({ id: 'situation', label: 'catalogSituation' });
    if (this.showStock())
      choices.push({ id: 'stock', label: 'insightAvailable' });
    if (this.showOrders())
      choices.push(
        { id: 'ordered', label: 'insightOrdered' },
        { id: 'price', label: 'insightLastPrice' },
      );
    return choices;
  });
  protected readonly situationColumn = computed(
    () =>
      this.columns.visible().includes('situation') &&
      (this.showStock() || this.showOrders()),
  );
  protected lifecycleTone(lifecycle: Lifecycle) {
    return lifecycle === 'active'
      ? ('success' as const)
      : lifecycle === 'blocked' || lifecycle === 'obsolete'
        ? ('error' as const)
        : lifecycle === 'phase_out'
          ? ('warning' as const)
          : ('neutral' as const);
  }
  protected readonly showStock = computed(
    () => this.api.grant()?.permissions.includes(stockDirectoryRead) ?? false,
  );
  protected readonly showOrders = computed(
    () => this.api.grant()?.permissions.includes(purchaseOrderRead) ?? false,
  );
  protected readonly stock = signal<ReadonlyMap<string, Part<StockFigure>>>(
    new Map(),
  );
  protected readonly orders = signal<ReadonlyMap<string, Part<OrderFigure>>>(
    new Map(),
  );
  readonly incomplete = computed(() => {
    const result = this.currentResult();
    return (
      !this.canRead() ||
      (!!result && ('error' in result || result.page.truncated))
    );
  });

  constructor() {
    effect(() => {
      const context = this.api.scopedContext();
      const allowed = this.api.canSearchArticles();
      const search = this.search();
      this.syncForm(search?.filters);
      this.response.set(null);
      this.request.set(
        allowed
          ? {
              context,
              filter: this.catalogFilter(search?.query ?? '', search?.filters),
              sort: search?.sort ?? 'sku',
              limit: untracked(this.pageSize),
              cursors: [null],
            }
          : null,
      );
    });
    effect((onCleanup) => {
      const request = this.request();
      if (
        !request ||
        !this.api.canSearchArticles() ||
        request.context !== this.api.scopedContext()
      )
        return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const cursor = request.cursors.at(-1) ?? null;
      void readArticleCatalog(
        request.filter,
        cursor,
        request.sort,
        this.api.requestHeaders(),
        controller.signal,
        request.limit,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.scopedContext() === request.context &&
          this.api.canSearchArticles() &&
          this.api.credentialStillCurrent()
        )
          this.response.set({ request, result });
      });
    });
    effect((onCleanup) => {
      const skus = this.page()?.items.map((article) => article.sku) ?? [];
      const stockAllowed = this.showStock();
      const ordersAllowed = this.showOrders();
      this.stock.set(new Map());
      this.orders.set(new Map());
      if (!skus.length || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      const context = this.api.scopedContext();
      const current = () =>
        !controller.signal.aborted &&
        context === this.api.scopedContext() &&
        this.api.credentialStillCurrent();
      if (stockAllowed) {
        this.stock.set(new Map(skus.map((sku) => [sku, { state: 'loading' }])));
        void readStock(skus, headers, controller.signal).then((result) => {
          if (current()) this.stock.set(result);
        });
      }
      if (ordersAllowed) {
        this.orders.set(
          new Map(skus.map((sku) => [sku, { state: 'loading' }])),
        );
        void pooled(
          skus,
          4,
          (sku) =>
            readOrders(sku, headers, controller.signal).catch(
              () => ({ state: 'unavailable' }) as const,
            ),
          (sku, value) => {
            if (current())
              this.orders.update((map) => new Map(map).set(sku, value));
          },
        );
      }
    });
  }

  ngOnInit() {
    if (this.search()) return;
    this.pageSearch.register(
      {
        label: 'products',
        placeholder: 'searchPlaceholderArticles',
        url: 'shared',
        available: this.api.canSearchArticles,
        query: this.query,
        filters: this.searchFilters,
        search: (text) =>
          this.applyFilters(
            selectedPimFilters(this.form) ?? {},
            catalogSearchTerm(text) ?? '',
          ),
        clear: () => this.applyFilters({}, ''),
      },
      this.destroyRef,
    );
  }

  protected apply() {
    this.applyFilters(selectedPimFilters(this.form) ?? {});
  }

  protected count(value: number) {
    return new Intl.NumberFormat(this.prefs.locale()).format(value);
  }

  protected money(amount: string, currency: string) {
    return formatMoney(this.prefs.locale(), amount, currency);
  }

  protected clear() {
    this.applyFilters({}, '');
  }

  protected remove(key: string) {
    const filter = this.applied();
    if (key === 'query') {
      this.applyFilters(filter.kind === 'pim' ? filter.filters : {}, '');
      return;
    }
    if (filter.kind !== 'pim') return;
    const filters = { ...filter.filters };
    if (key === 'lifecycle' || key === 'preferred') delete filters[key];
    this.applyFilters(filters);
  }

  protected retry() {
    const request = this.request();
    if (request?.context === this.api.scopedContext())
      this.request.set({ ...request });
  }

  protected resize(size: PageSize) {
    const request = this.request();
    if (!request || request.context !== this.api.scopedContext()) return;
    this.pageSize.set(size);
    this.offset.set(0);
    if (!this.totalPages())
      this.request.set({ ...request, limit: size, cursors: [null] });
  }

  protected paginate(direction: 'next' | 'previous') {
    const request = this.request();
    if (!request || request.context !== this.api.scopedContext()) return;
    const pages = this.totalPages();
    if (pages) {
      this.offset.update((index) =>
        Math.min(
          pages - 1,
          Math.max(0, index + (direction === 'next' ? 1 : -1)),
        ),
      );
      return;
    }
    const next = this.page()?.next;
    const cursors =
      direction === 'next'
        ? next && [...request.cursors, next]
        : request.cursors.length > 1 && request.cursors.slice(0, -1);
    if (cursors) this.request.set({ ...request, cursors });
  }

  protected changeSort(value: string) {
    const request = this.request();
    if (!request || this.page()?.legacy) return;
    if (
      value !== 'sku' &&
      value !== 'name' &&
      !(value === 'relevance' && this.query())
    )
      return;
    const search = this.search();
    if (search) this.selectionChanged.emit({ ...search, sort: value });
    else
      this.request.set({
        ...request,
        sort: value,
        limit: this.pageSize(),
        cursors: [null],
      });
  }

  private syncForm(filters: PimFilters = {}) {
    const { lifecycle, preferred } = filters;
    this.form.reset({
      lifecycle: lifecycle ?? '',
      preferred: preferred === undefined ? '' : preferred ? 'yes' : 'no',
    });
  }

  private applyFilters(filters: PimFilters, query = this.query()) {
    const current = this.request();
    if (
      !current ||
      current.context !== this.api.scopedContext() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.syncForm(filters);
    const search = this.search();
    if (search) this.selectionChanged.emit({ ...search, filters });
    else
      this.request.set({
        ...current,
        limit: this.pageSize(),
        filter: this.catalogFilter(query, filters),
        cursors: [null],
      });
  }

  private catalogFilter(
    query: string,
    filters: PimFilters = {},
  ): CatalogFilter {
    if (filters.lifecycle || filters.preferred !== undefined)
      return { kind: 'pim', query, filters };
    return query ? { kind: 'search', query } : browse;
  }
}
