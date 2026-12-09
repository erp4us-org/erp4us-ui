import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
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
  LucideSearch,
  LucideList,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  listPartners,
  partnerRead,
  partnerSearchQuery,
  partnersRoute,
  searchPartners,
  type PartnerPage,
  type PartnerRole,
  type PartnerSearchResult,
} from './partner-api';
import { Preferences } from './preferences';
import {
  partnerCatalogQuery,
  partnerRoleParam,
  recordLinkScope,
  recordScopeStatus,
} from './record-links';
import { TableScroll } from './table-scroll';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type CatalogView =
  | {
      kind: 'browse';
      role: PartnerRole | '';
      after: string | null;
      previous: (string | null)[];
    }
  | { kind: 'search'; role: PartnerRole; query: string };

@Component({
  imports: [
    RouterLink,
    ReactiveFormsModule,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRotateCw,
    LucideSearch,
    LucideList,
    Feedback,
    PageHeading,
    TableScroll,
  ],
  template: `
    <erp-page-heading
      [title]="t()('partners')"
      [description]="t()('partnersIntro')"
    />
    @if (accessError(); as error) {
      <erp-feedback [message]="t()(error)" />
      @if (error === 'recordScopeSelect' && linkedScopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    } @else {
      <section class="card partner-list" aria-labelledby="partner-page">
        <h2 id="partner-page">
          {{ t()('partnerCatalog') }} · {{ scopeLabel() }}
        </h2>
        <form
          class="partner-filters"
          (submit)="
            $event.preventDefault(); submitSearch(roleSelect, queryInput)
          "
        >
          <div>
            <label for="partner-role">{{ t()('partnerRole') }}</label>
            <select
              id="partner-role"
              #roleSelect
              [value]="view().role"
              [attr.aria-invalid]="validation() === 'partnerSearchRole' || null"
              aria-describedby="partner-role-hint"
              (change)="chooseRole(roleSelect)"
            >
              <option value="">{{ t()('allPartners') }}</option>
              <option value="customer">{{ t()('customer') }}</option>
              <option value="supplier">{{ t()('supplier') }}</option>
            </select>
            <small id="partner-role-hint">{{
              t()('partnerRoleMeaning')
            }}</small>
          </div>
          <div>
            <label for="partner-query">{{ t()('partnerSearch') }}</label>
            <input
              id="partner-query"
              #queryInput
              type="search"
              autocomplete="off"
              [formControl]="searchText"
              [attr.aria-invalid]="
                validation() === 'partnerSearchInvalid' || null
              "
              aria-describedby="partner-query-hint"
            />
            <small id="partner-query-hint">{{
              t()('partnerSearchHint')
            }}</small>
          </div>
          <div class="actions">
            <button type="submit" class="primary">
              <svg lucideSearch aria-hidden="true"></svg
              >{{ t()('partnerSearchAction') }}
            </button>
            @if (view().kind === 'search') {
              <button type="button" (click)="browse(); roleSelect.focus()">
                <svg lucideList aria-hidden="true"></svg
                >{{ t()('partnerBrowseAction') }}
              </button>
            }
          </div>
        </form>
        @if (view(); as selection) {
          @if (selection.kind === 'search') {
            <p class="searched-query">
              {{ t()('partnerSearchedFor') }} <bdi>{{ selection.query }}</bdi>
            </p>
          }
        }
        @let status = message();
        <erp-feedback [message]="status ? t()(status) : ''" />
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
            @if (selection.kind === 'browse') {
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
              >{{
                t()(
                  view().kind === 'search'
                    ? 'partnerSearchRetry'
                    : 'partnerRetry'
                )
              }}
            </button>
          }
        </div>
      </section>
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
export class Partners {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly route = partnersRoute;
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
  private readonly listContext = computed(() => ({
    scope: this.api.scopedContext(),
    params: this.query(),
  }));
  protected readonly view = linkedSignal({
    source: this.listContext,
    computation: ({ params }): CatalogView => ({
      kind: 'browse',
      role: partnerRoleParam(params) ?? '',
      after: null,
      previous: [],
    }),
  });
  protected readonly searchText = new FormControl('', { nonNullable: true });
  protected readonly validation = signal<
    'partnerSearchRole' | 'partnerSearchInvalid' | null
  >(null);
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
    if ('truncated' in page) {
      if (page.truncated) return 'partnerSearchTruncated';
      return page.items.length ? 'partnerSearchFound' : 'partnerSearchEmpty';
    }
    return page.items.length ? '' : 'noPartners';
  });

  constructor() {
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
      const read =
        view.kind === 'search'
          ? searchPartners(headers, controller.signal, view.role, view.query)
          : listPartners(headers, controller.signal, view.role, view.after);
      void read.then((page) => {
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
        if (goal?.kind === 'partners') {
          context = this.api.scopedContext();
          this.searchText.setValue(goal.query ?? '');
          if (goal.query !== undefined)
            this.view.set({
              kind: 'search',
              role: goal.role,
              query: goal.query,
            });
          else this.resetBrowse(goal.role);
        }
      });
  }

  protected async chooseRole(select: HTMLSelectElement) {
    const { value } = select;
    const role = value === 'customer' || value === 'supplier' ? value : null;
    const hadFocus = select.matches(':focus');
    this.validation.set(null);
    const opened = await this.router.navigate([partnersRoute], {
      queryParams: partnerCatalogQuery(this.api.grant(), role),
    });
    if (opened && hadFocus && select.isConnected) select.focus();
  }

  private resetBrowse(role: PartnerRole | '') {
    this.validation.set(null);
    this.view.set({ kind: 'browse', role, after: null, previous: [] });
  }

  protected browse() {
    this.searchText.reset();
    this.resetBrowse(this.view().role);
  }

  protected submitSearch(
    roleSelect: HTMLSelectElement,
    queryInput: HTMLInputElement,
  ) {
    const query = partnerSearchQuery(this.searchText.value);
    const { role } = this.view();
    if (!query || !role) {
      this.validation.set(role ? 'partnerSearchInvalid' : 'partnerSearchRole');
      (role ? queryInput : roleSelect).focus();
      return;
    }
    this.validation.set(null);
    this.view.set({ kind: 'search', role, query });
  }

  protected previousPage() {
    const view = this.view();
    if (view.kind === 'browse' && view.previous.length) {
      const { role, previous } = view;
      this.view.set({
        kind: 'browse',
        role,
        after: previous.at(-1) ?? null,
        previous: previous.slice(0, -1),
      });
    }
  }

  protected nextPage() {
    const next = this.next();
    const view = this.view();
    if (next && view.kind === 'browse') {
      const { role, after, previous } = view;
      this.view.set({
        kind: 'browse',
        role,
        after: next,
        previous: [...previous, after],
      });
    }
  }

  protected roleLabels(roles: PartnerRole[]) {
    return roles.map((role) => this.t()(role)).join(', ');
  }
}
