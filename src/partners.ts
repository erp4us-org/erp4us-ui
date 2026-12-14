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
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  ActivatedRoute,
  NavigationStart,
  Router,
  RouterLink,
} from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRotateCw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { FilterBar } from './filter-bar';
import type { Message } from './messages';
import {
  listPartners,
  partnerRead,
  partnerRegister,
  partnerSearchQuery,
  partnersRoute,
  searchPartners,
  type PartnerPage,
  type PartnerPosition,
  type PartnerRole,
  type PartnerSelection,
  type PartnerSort,
  type PartnerSearchResult,
} from './partner-api';
import { PageSearch } from './page-search';
import { Preferences } from './preferences';
import { RegisterPartner } from './register-partner';
import {
  partnerCatalogQuery,
  partnerRoleParam,
  recordLinkScope,
  recordScopeStatus,
} from './record-links';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { bookmarkSearchTerm } from './workspace-search-state';

type CatalogView = PartnerSelection & {
  after: PartnerPosition | null;
  previous: (PartnerPosition | null)[];
};

@Component({
  selector: 'erp-partners',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    ReactiveFormsModule,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRotateCw,
    Feedback,
    FilterBar,
    ListPanel,
    PageHeading,
    TableScroll,
    RegisterPartner,
  ],
  template: `
    @if (!search()) {
      <erp-page-heading
        [title]="t()('partners')"
        [description]="t()('partnersIntro')"
      />
    }
    @if (accessError(); as error) {
      <erp-feedback [message]="t()(error)" />
      @if (error === 'recordScopeSelect' && linkedScopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    } @else {
      <section
        erpListPanel
        headingId="partner-page"
        [title]="search() ? t()('searchPartners') : t()('partnerCatalog')"
        aria-labelledby="partner-page"
      >
        <ng-template #sorting>
          <label for="partner-sort">{{ t()('catalogSort') }}</label>
          <select
            id="partner-sort"
            #sortSelect
            [disabled]="isLegacy()"
            (change)="changeSort(sortSelect.value)"
          >
            @if (isLegacy()) {
              <option value="legacy">{{ t()('catalogLegacyOrder') }}</option>
            } @else {
              <option value="code" [selected]="view().sort === 'code'">
                {{ t()('partnerCode') }}
              </option>
              @if (!localPhrase()) {
                <option value="name" [selected]="view().sort === 'name'">
                  {{ t()('name') }}
                </option>
              }
            }
          </select>
        </ng-template>
        @if (search()) {
          <form (submit)="$event.preventDefault(); applyRole(roleFilter.value)">
            <erp-filter-bar
              [active]="activeFilters()"
              (cleared)="applyRole('')"
              (removed)="applyRole('')"
            >
              <div primary-filters>
                <label for="partner-role">{{ t()('partnerRole') }}</label>
                <select id="partner-role" [formControl]="roleFilter">
                  <option value="">{{ t()('allPartners') }}</option>
                  <option value="customer">{{ t()('customer') }}</option>
                  <option value="supplier">{{ t()('supplier') }}</option>
                </select>
              </div>
              <div list-options>
                <ng-container [ngTemplateOutlet]="sorting" />
              </div>
            </erp-filter-bar>
          </form>
        } @else {
          <ng-template #searchFilters>
            <div>
              <label for="partner-role">{{ t()('partnerRole') }}</label>
              <select
                id="partner-role"
                #roleSelect
                [value]="view().role"
                (change)="chooseRole(roleSelect)"
              >
                <option value="">{{ t()('allPartners') }}</option>
                <option value="customer">{{ t()('customer') }}</option>
                <option value="supplier">{{ t()('supplier') }}</option>
              </select>
            </div>
            <div><ng-container [ngTemplateOutlet]="sorting" /></div>
          </ng-template>
          <erp-filter-bar
            [chipsOnly]="true"
            [active]="pageFilters()"
            (cleared)="setRole(null); browse()"
            (removed)="$event === 'role' ? setRole(null) : browse()"
          />
        }
        @let status = message();
        <erp-feedback [message]="status ? t()(status) : ''" />
        @if (isLegacy()) {
          <p>{{ t()('partnerLegacySearch') }}</p>
        }
        @if (visibleItems().length) {
          <erp-table-scroll labelledBy="partner-page">
            <table aria-labelledby="partner-page">
              <thead>
                <tr>
                  <th scope="col">{{ t()('partnerCode') }}</th>
                  <th scope="col">{{ t()('name') }}</th>
                  <th scope="col">{{ t()('partnerRole') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (partner of visibleItems(); track partner.id) {
                  <tr>
                    <th scope="row">
                      <a
                        [routerLink]="[route, partner.id]"
                        [queryParams]="detailQuery()"
                        >{{ partner.code }}</a
                      >
                    </th>
                    <td>{{ partner.name }}</td>
                    <td>{{ roleLabels(partner.roles) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
        <div class="actions">
          @if (view(); as selection) {
            @if (!isLegacy()) {
              <button
                type="button"
                [attr.aria-disabled]="!selection.previous.length"
                (click)="previousPage()"
              >
                <svg lucideArrowLeft aria-hidden="true"></svg
                >{{ t()('partnerPrevious') }}
              </button>
              <button
                type="button"
                [attr.aria-disabled]="!next()"
                (click)="nextPage()"
              >
                <svg lucideArrowRight aria-hidden="true"></svg
                >{{ t()('nextPage') }}
              </button>
            }
          }
          @if (result()?.kind === 'failed') {
            <button type="button" (click)="retry.update((value) => value + 1)">
              <svg lucideRotateCw aria-hidden="true"></svg
              >{{ t()(view().text ? 'partnerSearchRetry' : 'partnerRetry') }}
            </button>
          }
        </div>
      </section>
      @if (!search() && canRegister()) {
        <erp-register-partner [role]="view().role" />
      }
    }
  `,
  styles: `
    .partner-filters {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    .partner-filters > div {
      min-inline-size: 0;
      flex: 1 1 15rem;
    }
    .searched-query {
      overflow-wrap: anywhere;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    td,
    th {
      text-align: start;
      overflow-wrap: anywhere;
      padding: var(--space-2);
      border-block-end: var(--border-width) solid var(--edge);
    }
    .actions {
      margin-block-start: var(--space-3);
    }
    button[aria-disabled='true'] {
      color: var(--muted);
      cursor: default;
    }
  `,
})
export class Partners implements OnInit {
  readonly search = input<PartnerSelection>();
  readonly selectionChanged = output<PartnerSelection>();
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly route = partnersRoute;
  protected readonly canRegister = computed(
    () => this.api.grant()?.permissions.includes(partnerRegister) ?? false,
  );
  private readonly linkedScope = computed(() => recordLinkScope(this.query()));
  protected readonly linkedScopeLabel = computed(() => {
    const scope = this.linkedScope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  protected readonly detailQuery = computed(() =>
    partnerCatalogQuery(this.api.grant(), this.view().role || null),
  );
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly accessError = computed<Message | null>(() => {
    if (!this.api.freshCredential()) return 'partnerSignInRequired';
    return (
      recordScopeStatus(
        this.linkedScope(),
        this.api.grant(),
        this.api.grants(),
        partnerRead,
      ) ?? (this.api.canReadPartners() ? null : 'partnerGrantRequired')
    );
  });
  // Only the role in the link selects the list; other keys such as the
  // shared search's `q` must not restart it.
  private readonly roleParam = computed(
    () => partnerRoleParam(this.query()) ?? '',
  );
  private readonly listContext = computed(() => ({
    scope: this.api.scopedContext(),
    role: this.search()?.role ?? this.roleParam(),
    search: this.search(),
  }));
  protected readonly localPhrase = computed(() => {
    const search = this.search();
    return !!search && !bookmarkSearchTerm(search.text);
  });
  protected readonly view = linkedSignal({
    source: this.listContext,
    computation: ({ role, search }): CatalogView => ({
      role,
      sort: search?.sort ?? 'code',
      text: search?.text ?? '',
      after: null,
      previous: [],
    }),
  });
  protected readonly roleFilter = new FormControl<PartnerRole | ''>('', {
    nonNullable: true,
  });
  protected readonly activeFilters = computed(() => {
    const role = this.view().role;
    return role
      ? [
          {
            key: 'role',
            label: `${this.t()('partnerRole')}: ${this.t()(role)}`,
          },
        ]
      : [];
  });
  protected readonly pageFilters = computed(() => {
    const text = this.view().text;
    return [
      ...(text ? [{ key: 'text', label: `“${text}”` }] : []),
      ...this.activeFilters(),
    ];
  });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  private readonly pageSearch = inject(PageSearch);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly searchText = new FormControl('', { nonNullable: true });
  protected readonly validation = signal<'partnerSearchInvalid' | null>(null);
  protected readonly retry = signal(0);
  private readonly request = computed(() =>
    !this.accessError()
      ? {
          context: this.api.scopedContext(),
          view: this.view(),
          attempt: this.retry(),
        }
      : null,
  );
  private readonly loaded = signal<{
    request: ReturnType<Partners['request']>;
    page: PartnerPage | PartnerSearchResult;
  } | null>(null);
  protected readonly result = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.request === this.request() ? loaded.page : null;
  });
  readonly incomplete = computed(() => {
    const page = this.result();
    return (
      !!this.accessError() ||
      (!!page &&
        (page.kind !== 'ready' || ('truncated' in page && page.truncated)))
    );
  });
  protected readonly isLegacy = computed(() => {
    const page = this.result();
    return page?.kind === 'ready' && 'truncated' in page;
  });
  protected readonly visibleItems = computed(() => {
    const page = this.result();
    return page?.kind === 'ready' ? page.items : [];
  });
  protected readonly next = computed(() => {
    const page = this.result();
    return page?.kind === 'ready' && 'next' in page ? page.next : null;
  });
  protected readonly message = computed<Message | ''>(() => {
    const invalid = this.validation();
    if (invalid) return invalid;
    const page = this.result();
    if (!page) return 'busy';
    if (page.kind === 'denied') return 'partnerGrantRequired';
    if (page.kind === 'failed') return 'partnerUnavailable';
    if (page.kind === 'unsupported')
      return this.localPhrase() && !this.view().role
        ? 'searchPartnerLocalOnly'
        : 'partnerCatalogUnsupported';
    if ('truncated' in page) {
      if (page.truncated) return 'partnerSearchTruncated';
      return page.items.length ? 'partnerSearchFound' : 'partnerSearchEmpty';
    }
    if (!page.items.length && this.view().after) return 'catalogPageEmpty';
    if (this.view().text)
      return page.items.length ? 'partnerSearchFound' : 'partnerSearchEmpty';
    return page.items.length ? '' : 'noPartners';
  });

  constructor() {
    effect(() => this.roleFilter.reset(this.search()?.role ?? ''));
    let context = this.api.scopedContext();
    this.searchText.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.validation.set(null));
    effect(() => {
      const current = this.api.scopedContext();
      if (context !== current) {
        context = current;
        this.searchText.reset();
      }
    });
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (
        event instanceof NavigationStart &&
        event.navigationTrigger === 'popstate'
      )
        this.searchText.reset();
    });
    effect((onCleanup) => {
      const request = this.request();
      this.loaded.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      const view = request.view;
      // The directory puts its query in a URL. For a local-only search use
      // only the existing bounded POST lookup, which requires a selected role.
      const read: Promise<PartnerPage> = this.localPhrase()
        ? Promise.resolve({ kind: 'unsupported' })
        : listPartners(headers, controller.signal, view, view.after);
      void read.then(async (result) => {
        const page =
          result.kind === 'unsupported' &&
          view.role &&
          view.text &&
          view.sort === 'code' &&
          !view.after &&
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
            ? await searchPartners(
                headers,
                controller.signal,
                view.role,
                view.text,
              )
            : result;
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ request, page });
      });
    });
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (!this.search() && goal?.kind === 'partners') {
          context = this.api.scopedContext();
          this.searchText.setValue(goal.query ?? '');
          if (goal.query !== undefined)
            this.start(goal.role, goal.query, 'code');
          else this.resetBrowse(goal.role);
        }
      });
  }

  ngOnInit() {
    if (this.search()) return;
    this.pageSearch.register(
      {
        label: 'partners',
        url: 'shared',
        available: this.api.canReadPartners,
        query: computed(() => this.view().text),
        filters: this.searchFilters,
        search: (text) => {
          if (!text) {
            this.browse();
            return;
          }
          const query = partnerSearchQuery(text);
          if (!query) {
            this.validation.set('partnerSearchInvalid');
            return;
          }
          this.start(this.view().role, query, this.view().sort);
        },
        clear: () => {
          void this.setRole(null);
          this.browse();
        },
      },
      this.destroyRef,
    );
  }

  protected async chooseRole(select: HTMLSelectElement) {
    const { value } = select;
    const role = value === 'customer' || value === 'supplier' ? value : null;
    const hadFocus = select.matches(':focus');
    const opened = await this.setRole(role);
    if (opened && hadFocus && select.isConnected) select.focus();
  }

  protected setRole(role: PartnerRole | null) {
    this.searchText.reset();
    this.validation.set(null);
    return this.router.navigate([partnersRoute], {
      queryParams: partnerCatalogQuery(this.api.grant(), role),
    });
  }

  private resetBrowse(role: PartnerRole | '') {
    this.start(role, '', this.view().sort);
  }

  private start(role: PartnerRole | '', text: string, sort: PartnerSort) {
    this.validation.set(null);
    this.view.set({ role, text, sort, after: null, previous: [] });
  }

  protected browse() {
    this.searchText.reset();
    this.resetBrowse(this.view().role);
  }

  protected submitSearch(queryInput: HTMLInputElement) {
    const query = partnerSearchQuery(this.searchText.value);
    const { role, sort } = this.view();
    if (!query) {
      this.validation.set('partnerSearchInvalid');
      queryInput.focus();
      return;
    }
    this.start(role, query, sort);
  }

  protected changeSort(sort: string) {
    if (sort !== 'code' && sort !== 'name') return;
    const search = this.search();
    if (search) this.selectionChanged.emit({ ...search, sort });
    else this.start(this.view().role, this.view().text, sort);
  }

  protected applyRole(role: PartnerRole | '') {
    const search = this.search();
    if (!search) return;
    this.roleFilter.reset(role);
    this.selectionChanged.emit({ ...search, role });
  }

  protected previousPage() {
    const view = this.view();
    if (view.previous.length) {
      const { previous } = view;
      this.view.set({
        ...view,
        after: previous.at(-1) ?? null,
        previous: previous.slice(0, -1),
      });
    }
  }

  protected nextPage() {
    const next = this.next();
    const view = this.view();
    if (next) {
      const { after, previous } = view;
      this.view.set({
        ...view,
        after: next,
        previous: [...previous, after],
      });
    }
  }

  protected roleLabels(roles: PartnerRole[]) {
    return roles.map((role) => this.t()(role)).join(', ');
  }
}
