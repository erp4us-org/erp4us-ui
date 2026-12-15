import {
  Component,
  computed,
  effect,
  inject,
  signal,
  type TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideArrowDown, LucidePlus, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { FilterBar, type ActiveFilter } from './filter-bar';
import { MasterDataGlossary } from './master-data-glossary';
import type { Message } from './messages';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { QuotationOfferForm } from './quotation-offer-form';
import { recordScopeQuery } from './record-links';
import {
  createQuotation,
  listQuotations,
  quotationGrants,
  quotationStatuses,
  salesQuotationsRoute,
  type Quotation,
  type QuotationOfferInput,
  type QuotationStatus,
} from './sales-quotation-api';
import { TableScroll } from './table-scroll';
import { bookmarkSearchTerm } from './workspace-search-state';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';

export const quotationStatusLabels: Record<QuotationStatus, Message> = {
  draft: 'quotationStatusDraft',
  issued: 'quotationStatusIssued',
  accepted: 'quotationStatusAccepted',
  declined: 'quotationStatusDeclined',
  expired: 'quotationStatusExpired',
};
export const quotationStatusTone = {
  draft: 'neutral',
  issued: 'warning',
  accepted: 'success',
  declined: 'error',
  expired: 'neutral',
} as const;

// Sales stores an exclusive cutoff. A cutoff at local midnight reads as
// "through" the previous day, which is how the actor chose it.
export function quotationValidity(
  value: string,
  locale: string,
  through: string,
) {
  const cutoff = new Date(value);
  const midnight =
    cutoff.getHours() === 0 &&
    cutoff.getMinutes() === 0 &&
    cutoff.getSeconds() === 0 &&
    cutoff.getMilliseconds() === 0;
  return midnight
    ? `${through} ${new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(cutoff.getTime() - 1))}`
    : new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(cutoff);
}

type Loaded =
  | { kind: 'ready'; items: Quotation[]; next: string | null }
  | { kind: 'denied' | 'unavailable' | 'loading' };

@Component({
  imports: [
    Feedback,
    FilterBar,
    ListPanel,
    LucideArrowDown,
    LucidePlus,
    LucideRefreshCw,
    PageHeading,
    QuotationOfferForm,
    ReactiveFormsModule,
    RouterLink,
    StatusLabel,
    TableScroll,
  ],
  styles: `
    .reference {
      white-space: nowrap;
    }
  `,
  template: `
    <erp-page-heading
      [title]="t()('salesQuotations')"
      [description]="t()('salesQuotationsIntro')"
    >
      @if (canRead() && canWrite() && !drafting()) {
        <button type="button" class="primary" (click)="drafting.set(true)">
          <svg lucidePlus aria-hidden="true"></svg>{{ t()('quotationNew') }}
        </button>
      }
    </erp-page-heading>
    @if (!canRead()) {
      <erp-feedback
        [message]="
          t()(
            api.freshCredential() ? 'quotationReadRequired' : 'quotationSignIn'
          )
        "
      />
      <a routerLink="/local-access">{{ t()('access') }}</a>
    } @else {
      @if (drafting() && canWrite()) {
        <erp-quotation-offer-form
          headingId="quotation-new"
          [title]="t()('quotationNew')"
          [submitLabel]="t()('quotationSaveDraft')"
          [busy]="saving()"
          [status]="formMessage()"
          (submitted)="create($event)"
          (cancelled)="closeDraft()"
        />
      }
      <section
        erpListPanel
        headingId="sales-quotation-results"
        [title]="t()('salesQuotations')"
      >
        <ng-template #searchFilters>
          <div>
            <label for="quotation-status-filter">{{
              t()('salesOrderStatus')
            }}</label>
            <select id="quotation-status-filter" [formControl]="statusFilter">
              <option value="">{{ t()('quotationAnyStatus') }}</option>
              @for (status of statuses; track status) {
                <option [value]="status">
                  {{ t()(statusLabels[status]) }}
                </option>
              }
            </select>
          </div>
        </ng-template>
        <erp-filter-bar
          [chipsOnly]="true"
          [active]="activeFilters()"
          (cleared)="clear()"
          (removed)="remove($event)"
        />
        <p>{{ t()('quotationSearchLoaded') }}</p>
        @switch (loaded().kind) {
          @case ('loading') {
            <erp-feedback [message]="t()('busy')" />
          }
          @case ('denied') {
            <erp-feedback
              tone="error"
              [message]="t()('quotationReadRequired')"
            />
          }
          @case ('unavailable') {
            <erp-feedback
              tone="error"
              [message]="t()('quotationsUnavailable')"
            />
            <button type="button" (click)="reload()">
              <svg lucideRefreshCw aria-hidden="true"></svg
              >{{ t()('quotationRetry') }}
            </button>
          }
        }
        @if (rows(); as items) {
          @if (items.length) {
            <erp-table-scroll labelledBy="sales-quotation-results">
              <table
                class="workspace-table"
                aria-labelledby="sales-quotation-results"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ t()('quotation') }}</th>
                    <th scope="col">{{ t()('customer') }}</th>
                    <th scope="col">{{ t()('planningProduct') }}</th>
                    <th scope="col">{{ t()('quotationTotal') }}</th>
                    <th scope="col">{{ t()('quotationValidUntil') }}</th>
                    <th scope="col">{{ t()('salesOrderStatus') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of items; track item.id) {
                    <tr>
                      <th scope="row">
                        <a
                          [routerLink]="[route, item.id]"
                          [queryParams]="scopeQuery()"
                        >
                          @if (item.issuance) {
                            <bdi class="reference">{{
                              item.issuance.number
                            }}</bdi>
                          } @else {
                            {{ t()('quotationUnnumbered') }}
                          }
                        </a>
                      </th>
                      <td>
                        <bdi>{{ item.offer.customer.code }}</bdi> ·
                        <bdi>{{ item.offer.customer.name }}</bdi>
                      </td>
                      <td>
                        @let first = item.offer.lines[0];
                        <bdi>{{ first.sku }}</bdi>{{
                          first.product_revision
                            ? ' (' + first.product_revision + ')'
                            : ''
                        }}
                        · {{ pieces(first.pieces) }} EA
                        @if (item.offer.lines.length > 1) {
                          <span class="more"
                            >+ {{ item.offer.lines.length - 1 }}
                            {{ t()('quotationMoreLines') }}</span
                          >
                        }
                      </td>
                      <td>
                        {{ item.offer.currency }} {{ money(item.offer.total) }}
                      </td>
                      <td>
                        @if (item.issuance) {
                          <time [attr.datetime]="item.issuance.validUntil">{{
                            validity(item.issuance.validUntil)
                          }}</time>
                        } @else {
                          {{ t()('quotationValidityOnIssue') }}
                        }
                      </td>
                      <td>
                        <erp-status-label [tone]="tones[item.status]">{{
                          t()(statusLabels[item.status])
                        }}</erp-status-label>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </erp-table-scroll>
          } @else {
            <erp-feedback
              [message]="
                t()(filtered() ? 'quotationNoMatches' : 'quotationsEmpty')
              "
            />
          }
        }
        @if (nextCursor(); as cursor) {
          <div class="actions">
            <button
              type="button"
              (click)="more(cursor)"
              [disabled]="loadingMore()"
            >
              <svg lucideArrowDown aria-hidden="true"></svg
              >{{ t()('quotationLoadMore') }}
            </button>
          </div>
        }
      </section>
    }
  `,
})
export class SalesQuotations {
  protected readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly route = salesQuotationsRoute;
  protected readonly statuses = quotationStatuses;
  protected readonly statusLabels = quotationStatusLabels;
  protected readonly tones = quotationStatusTone;
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  protected readonly canRead = computed(
    () => this.api.freshCredential() && this.has(quotationGrants.read),
  );
  // Sales resolves the customer and product under the actor's own grants.
  protected readonly canWrite = computed(
    () =>
      this.has(quotationGrants.draft) &&
      this.api.canReadPartners() &&
      this.api.canPlan(),
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly drafting = signal(false);
  protected readonly saving = signal(false);
  protected readonly formMessage = signal<Message | null>(null);
  private command?: { identity: string; id: string };
  protected readonly loaded = signal<Loaded>({ kind: 'loading' });
  protected readonly loadingMore = signal(false);
  private readonly reloads = signal(0);
  private load?: AbortController;
  private readonly query = signal('');
  protected readonly statusFilter = new FormControl<QuotationStatus | ''>('', {
    nonNullable: true,
  });
  private readonly status = signal<QuotationStatus | ''>('');
  protected readonly filtered = computed(
    () => !!this.query() || !!this.status(),
  );
  protected readonly nextCursor = computed(() => {
    const loaded = this.loaded();
    return loaded.kind === 'ready' ? loaded.next : null;
  });
  // Sales lists quotations by ID only. The search narrows what is loaded and
  // says so; it does not claim to have searched the whole owner record.
  protected readonly rows = computed(() => {
    const loaded = this.loaded();
    if (loaded.kind !== 'ready') return null;
    const term = this.query().toLocaleLowerCase();
    const status = this.status();
    return loaded.items.filter(
      (item) =>
        (!status || item.status === status) &&
        (!term ||
          [
            item.issuance?.number ?? '',
            item.offer.customer.code,
            item.offer.customer.name,
            ...item.offer.lines.flatMap((line) => [line.sku, line.name]),
          ].some((value) => value.toLocaleLowerCase().includes(term))),
    );
  });
  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const filters: ActiveFilter[] = [];
    const status = this.status();
    if (status)
      filters.push({
        key: 'status',
        label: `${this.t()('salesOrderStatus')}: ${this.t()(this.statusLabels[status])}`,
      });
    if (this.query())
      filters.push({ key: 'search', label: `“${this.query()}”` });
    return filters;
  });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  private readonly pageSearchContext: PageSearchContext = {
    label: 'salesQuotations',
    // Numbers and customer words stay in the link as `q`.
    url: 'shared',
    available: this.canRead,
    query: this.query.asReadonly(),
    filters: this.searchFilters,
    search: (text) => this.search(text),
    clear: () => this.clear(),
  };
  private readonly moneyFormat = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
  );
  private readonly piecesFormat = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
  );

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    // A goal such as a quotation number can reopen this page with a new `q`.
    const link = toSignal(inject(ActivatedRoute).queryParamMap, {
      requireSync: true,
    });
    effect(() => {
      const q = link().get('q');
      untracked(() => {
        if (q && bookmarkSearchTerm(q) && q !== this.query()) this.search(q);
      });
    });
    effect((onCleanup) => {
      this.api.scopedContext();
      this.reloads();
      this.drafting.set(false);
      this.command = undefined;
      if (!this.canRead() || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      this.load = controller;
      onCleanup(() => controller.abort());
      this.loaded.set({ kind: 'loading' });
      void listQuotations(this.api.requestHeaders(), controller.signal).then(
        (page) => {
          if (!controller.signal.aborted) this.loaded.set(page);
        },
      );
    });
  }

  protected money(value: string) {
    return this.moneyFormat().format(+value);
  }

  protected pieces(value: string) {
    return this.piecesFormat().format(+value);
  }

  protected date(value: string) {
    return this.dateFormat().format(new Date(value));
  }

  protected validity(value: string) {
    return quotationValidity(
      value,
      this.preferences.locale(),
      this.t()('quotationThrough'),
    );
  }

  protected reload() {
    this.reloads.update((value) => value + 1);
  }

  protected async more(cursor: string) {
    const loaded = this.loaded();
    const controller = this.load;
    if (loaded.kind !== 'ready' || !controller || this.loadingMore()) return;
    this.loadingMore.set(true);
    const page = await listQuotations(
      this.api.requestHeaders(),
      controller.signal,
      cursor,
    );
    if (controller.signal.aborted) return;
    this.loadingMore.set(false);
    if (page.kind !== 'ready') {
      this.loaded.set(page);
      return;
    }
    const known = new Set(loaded.items.map(({ id }) => id));
    this.loaded.set({
      kind: 'ready',
      items: [
        ...loaded.items,
        ...page.items.filter(({ id }) => !known.has(id)),
      ],
      next: page.next,
    });
  }

  private search(text: string) {
    const term = text.trim();
    this.status.set(this.statusFilter.value);
    // A technical ID opens the record directly; Sales checks the scope.
    if (isArticleId(term)) {
      this.query.set('');
      void this.router.navigate([salesQuotationsRoute, term.toLowerCase()], {
        queryParams: this.scopeQuery(),
      });
      return;
    }
    this.query.set(term.slice(0, 100));
  }

  protected clear() {
    this.query.set('');
    this.status.set('');
    this.statusFilter.reset();
  }

  protected remove(key: string) {
    if (key === 'search') this.query.set('');
    if (key === 'status') {
      this.status.set('');
      this.statusFilter.reset();
    }
  }

  protected closeDraft() {
    this.drafting.set(false);
    this.formMessage.set(null);
    this.command = undefined;
  }

  protected async create(offer: QuotationOfferInput) {
    const controller = this.load;
    if (!controller || this.saving() || !this.canWrite()) return;
    // The same reviewed offer reuses its ID, so a lost response is recovered.
    const identity = JSON.stringify(offer);
    if (this.command?.identity !== identity)
      this.command = { identity, id: crypto.randomUUID() };
    const { id } = this.command;
    this.saving.set(true);
    this.formMessage.set('busy');
    const result = await createQuotation(
      id,
      offer,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.saving.set(false);
    if (result.kind === 'saved') {
      this.formMessage.set(null);
      this.command = undefined;
      void this.router.navigate([salesQuotationsRoute, result.quotation.id], {
        queryParams: this.scopeQuery(),
      });
      return;
    }
    this.formMessage.set(
      result.kind === 'invalid'
        ? 'quotationInvalid'
        : result.kind === 'denied'
          ? 'quotationWriteDenied'
          : result.kind === 'conflict'
            ? 'quotationIdConflict'
            : 'unavailable',
    );
    if (result.kind === 'conflict') this.command = undefined;
  }
}

@Component({
  selector: 'erp-sales-quotation-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('salesQuotationsIntro') }}</p>
    <p>{{ t()('quotationGuideLifecycle') }}</p>
    <p>{{ t()('quotationGuideSearch') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision']" />
  `,
})
export class SalesQuotationGuide {
  protected readonly t = inject(Preferences).t;
}
