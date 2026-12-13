import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRotateCcw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  type ArticlePosition,
  type ArticleSort,
  type CatalogFilter,
  readArticleCatalog,
} from './article-catalog-api';
import { lifecycleLabels } from './article-pim';
import {
  ArticlePimFilters,
  pimFilterForm,
  selectedPimFilters,
} from './article-pim-filters';
import { type ActiveFilter, FilterBar } from './filter-bar';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

const browse: CatalogFilter = { kind: 'browse', skuPrefix: '', name: '' };
type CatalogResult = Awaited<ReturnType<typeof readArticleCatalog>>;

@Component({
  selector: 'erp-article-catalog',
  imports: [
    Feedback,
    FilterBar,
    ArticlePimFilters,
    ListPanel,
    ReactiveFormsModule,
    RouterLink,
    TableScroll,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRotateCcw,
  ],
  templateUrl: './article-catalog.html',
  styles: `
    .catalog-actions {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--space-3);
    }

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

    button[aria-disabled='true'] {
      color: var(--muted);
      cursor: default;
    }
  `,
})
export class ArticleCatalog {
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
  protected readonly pageNumber = computed(
    () => this.request()?.cursors.length ?? 1,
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
  protected readonly page = computed(() => {
    const result = this.currentResult();
    return result && 'page' in result ? result.page : null;
  });
  constructor() {
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (goal?.kind !== 'article-catalog') return;
        this.reset();
        this.load({ kind: 'search', query: goal.query });
      });
    effect(() => {
      const context = this.api.scopedContext();
      const allowed = this.api.canSearchArticles();
      // The Workspace can send a search before this catalog's first render.
      if (allowed && untracked(() => this.request()?.context === context))
        return;
      this.reset();
      this.request.set(
        allowed
          ? { context, filter: browse, sort: 'sku', cursors: [null] }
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
  }

  protected apply() {
    const query = this.query();
    const pim = selectedPimFilters(this.form);
    this.load(
      pim
        ? { kind: 'pim', query, filters: pim }
        : query
          ? { kind: 'search', query }
          : browse,
    );
  }

  protected clear() {
    this.form.reset();
    this.apply();
  }

  protected remove(key: string) {
    const filter = this.applied();
    if (filter.kind !== 'pim') return;
    const { lifecycle, preferred } = filter.filters;
    this.form.setValue({
      lifecycle: key === 'lifecycle' ? '' : (lifecycle ?? ''),
      preferred:
        key === 'preferred' || preferred === undefined
          ? ''
          : preferred
            ? 'yes'
            : 'no',
    });
    this.apply();
  }

  protected retry() {
    const request = this.request();
    if (request?.context === this.api.scopedContext())
      this.request.set({ ...request });
  }

  protected paginate(direction: 'next' | 'previous') {
    const request = this.request();
    if (!request || request.context !== this.api.scopedContext()) return;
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
      value === 'sku' ||
      value === 'name' ||
      (value === 'relevance' &&
        request.filter.kind !== 'browse' &&
        !!request.filter.query)
    )
      this.request.set({ ...request, sort: value, cursors: [null] });
  }

  private reset() {
    this.form.reset();
    this.response.set(null);
  }

  private load(filter: CatalogFilter) {
    if (!this.api.canSearchArticles() || !this.api.credentialStillCurrent())
      return;
    const current = this.request();
    this.request.set({
      context: this.api.scopedContext(),
      filter,
      sort:
        current?.filter.kind === filter.kind &&
        !this.page()?.legacy &&
        (current.sort !== 'relevance' ||
          (filter.kind !== 'browse' && filter.query))
          ? current.sort
          : filter.kind !== 'browse' && filter.query
            ? 'relevance'
            : 'sku',
      cursors: [null],
    });
  }
}
