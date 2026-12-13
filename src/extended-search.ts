import {
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
} from '@angular/router';
import { LucideList, LucidePackage, LucideUsers } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { ArticleCatalog } from './article-catalog';
import type { Message } from './messages';
import { partnerRead } from './partner-api';
import { Partners } from './partners';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { Feedback, ListPanel, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import {
  extendedSearchRoute,
  parseSearchOptions,
  searchCategories,
  searchOptionParams,
  type ArticleSearchSelection,
  type PartnerSearchSelection,
  type SearchCategory,
} from './workspace-search-state';

const categoryLabels = {
  all: 'searchAllTypes',
  articles: 'searchArticles',
  partners: 'searchPartners',
} as const satisfies Record<SearchCategory, Message>;

@Component({
  imports: [
    ArticleCatalog,
    Feedback,
    ListPanel,
    LucideList,
    LucidePackage,
    LucideUsers,
    PageHeading,
    Partners,
    RouterLink,
  ],
  template: `
    <erp-page-heading [title]="t()('extendedSearch')" />
    @if (accessError(); as error) {
      <erp-feedback [message]="t()(error)" />
      @if (error === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    } @else if (query(); as term) {
      <div class="search-workspace">
        <p class="search-context">
          {{ t()('searchResultsFor') }} <bdi>{{ term }}</bdi> ·
          <bdi>{{ scopeLabel() }}</bdi>
        </p>
        @if (!options()?.query) {
          <p>{{ t()('searchLocalOnly') }}</p>
        }
        <nav
          class="actions search-categories"
          [attr.aria-label]="t()('searchObjectType')"
        >
          @for (category of categories; track category) {
            <a
              class="button"
              [routerLink]="route"
              [queryParams]="categoryParams(category)"
              [class.primary]="category === options()?.category"
              [attr.aria-current]="
                category === options()?.category ? 'page' : null
              "
            >
              @switch (category) {
                @case ('all') {
                  <svg lucideList aria-hidden="true"></svg>
                }
                @case ('articles') {
                  <svg lucidePackage aria-hidden="true"></svg>
                }
                @case ('partners') {
                  <svg lucideUsers aria-hidden="true"></svg>
                }
              }
              {{ t()(categoryLabels[category]) }}
            </a>
          }
        </nav>
        @if (options()?.category === 'all') {
          <erp-feedback [message]="partial() ? t()('searchPartial') : ''" />
        }
        @if (options()?.category !== 'partners') {
          @if (canSearchArticle() && articleSelection(); as selection) {
            <erp-article-catalog
              [search]="selection"
              (selectionChanged)="updateArticle($event)"
            />
          } @else {
            <section
              erpListPanel
              headingId="search-articles-denied"
              [title]="t()('searchArticles')"
              aria-labelledby="search-articles-denied"
            >
              <erp-feedback [message]="t()('articleSearchDenied')" />
            </section>
          }
        }
        @if (options()?.category !== 'articles') {
          @if (canSearchPartner() && partnerSelection(); as selection) {
            <erp-partners
              [search]="selection"
              (selectionChanged)="updatePartner($event)"
            />
          } @else {
            <section
              erpListPanel
              headingId="search-partners-denied"
              [title]="t()('searchPartners')"
              aria-labelledby="search-partners-denied"
            >
              <erp-feedback [message]="t()('partnerGrantRequired')" />
            </section>
          }
        }
      </div>
    } @else {
      <erp-feedback [message]="t()('searchStartInHeader')" />
    }
  `,
  styles: `
    .search-workspace {
      display: grid;
      gap: var(--section-gap);
      min-inline-size: 0;
    }
    .search-context {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .search-categories {
      margin: 0;
    }
  `,
})
export class ExtendedSearch {
  private readonly api = inject(ArticleApi);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  private readonly local = signal(this.navigation.localSearch());
  protected readonly t = inject(Preferences).t;
  protected readonly route = extendedSearchRoute;
  protected readonly categories = searchCategories;
  protected readonly categoryLabels = categoryLabels;
  protected readonly options = computed(() =>
    parseSearchOptions(this.params()),
  );
  private readonly linkedScope = computed(() => recordLinkScope(this.params()));
  protected readonly scopeLabel = computed(() => {
    const scope = this.linkedScope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  protected readonly canSearchArticle = computed(() =>
    this.navigation.hasDestination('article'),
  );
  protected readonly canSearchPartner = computed(() =>
    this.navigation.hasDestination('partners'),
  );
  protected readonly accessError = computed<Message | null>(() => {
    const scope = this.linkedScope();
    if (!scope || scope === 'invalid' || !this.options())
      return 'searchInvalidLink';
    if (!this.api.freshCredential()) return 'catalogSignIn';
    const grants = this.api.grants();
    const grant = this.api.grant();
    const article = recordScopeStatus(
      scope,
      grant,
      grants,
      'master-data.article.read',
    );
    const partner = recordScopeStatus(scope, grant, grants, partnerRead);
    if (article === null || partner === null)
      return this.navigation.canOpenSearch() ? null : 'recordScopeDenied';
    return article === 'recordScopeSelect' || partner === 'recordScopeSelect'
      ? 'recordScopeSelect'
      : 'recordScopeDenied';
  });
  protected readonly query = computed(() => {
    if (this.accessError()) return null;
    const local = this.local();
    return (
      this.options()?.query ??
      (local?.scope === this.api.scopedContext() ? local.query : null)
    );
  });
  private readonly articleView = viewChild(ArticleCatalog);
  private readonly partnerView = viewChild(Partners);
  protected readonly partial = computed(
    () =>
      !this.canSearchArticle() ||
      !this.canSearchPartner() ||
      this.articleView()?.incomplete() === true ||
      this.partnerView()?.incomplete() === true,
  );
  protected readonly articleSelection = computed(
    () => {
      const query = this.query();
      const options = this.options();
      return query && options ? { ...options.article, query } : null;
    },
    {
      equal: (a, b) =>
        a?.query === b?.query &&
        a?.sort === b?.sort &&
        a?.filters.lifecycle === b?.filters.lifecycle &&
        a?.filters.preferred === b?.filters.preferred,
    },
  );
  protected readonly partnerSelection = computed(
    () => {
      const text = this.query();
      const options = this.options();
      return text && options ? { ...options.partner, text } : null;
    },
    {
      equal: (a, b) =>
        a?.text === b?.text && a?.sort === b?.sort && a?.role === b?.role,
    },
  );

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      const local = this.navigation.localSearch();
      if (
        local ||
        this.options()?.query ||
        this.router.currentNavigation()?.trigger === 'popstate'
      )
        this.local.set(local);
    });
    effect(() => {
      const local = this.local();
      if (local && local.scope !== this.api.scopedContext())
        this.local.set(null);
    });
  }

  protected categoryParams(category: SearchCategory) {
    return this.queryParams({ category });
  }

  protected updateArticle({ filters, sort }: ArticleSearchSelection) {
    if (this.query())
      void this.router.navigate([this.route], {
        queryParams: this.queryParams({ article: { filters, sort } }),
      });
  }

  protected updatePartner({ role, sort }: PartnerSearchSelection) {
    if (this.query())
      void this.router.navigate([this.route], {
        queryParams: this.queryParams({ partner: { role, sort } }),
      });
  }

  private queryParams(
    changes: Partial<NonNullable<ReturnType<typeof parseSearchOptions>>>,
  ) {
    const options = this.options();
    return options
      ? {
          ...recordScopeQuery(this.api.grant()),
          ...searchOptionParams({ ...options, ...changes }),
        }
      : {};
  }
}
