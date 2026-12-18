import { MailNewBlock } from './mail-new-block';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  type TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { ArticleApi, isArticleId } from './article-api';
import { ActionIcon } from './action-icon';
import { FilterBar, type ActiveFilter } from './filter-bar';
import { MasterDataGlossary } from './master-data-glossary';
import type { Message } from './messages';
import { PageSearch, type PageSearchContext } from './page-search';
import { PageStepper, type PageSize } from './page-stepper';
import { Preferences } from './preferences';
import { status, statuses, Values } from './values';
import { QuotationOfferForm } from './quotation-offer-form';
import { recordScopeQuery } from './record-links';
import { salesArticle } from './sales-api';
import {
  createQuotation,
  listQuotations,
  quotationExpiringSoon,
  quotationGrants,
  quotationStatuses,
  salesQuotationsRoute,
  type Quotation,
  type QuotationOfferInput,
  type QuotationStatus,
} from './sales-quotation-api';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { bookmarkSearchTerm } from './workspace-search-state';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';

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
    : // A validity is a day; its time of day would only distract.
      new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(cutoff);
}

type Loaded =
  | { kind: 'ready'; items: Quotation[]; next: string | null }
  | { kind: 'denied' | 'unavailable' | 'loading' };

@Component({
  imports: [
    ActionIcon,
    Feedback,
    FilterBar,
    MailNewBlock,
    ListPanel,
    HlmButtonImports,
    HlmLabelImports,
    HlmNativeSelectImports,
    PageHeading,
    PageStepper,
    QuotationOfferForm,
    ReactiveFormsModule,
    RouterLink,
    RecordCell,
    RecordList,
    StatusLabel,
  ],
  template: `
    <erp-page-heading [title]="t()('salesQuotationList')" />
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
          class="mb-(--section-gap)"
          headingId="quotation-new"
          [title]="t()('quotationNew')"
          [submitLabel]="t()('quotationSaveDraft')"
          [busy]="saving()"
          [status]="formMessage()"
          (submitted)="create($event)"
          (cancelled)="closeDraft()"
        />
      }
      <erp-mail-new class="mb-(--section-gap) block" step="quotations" />
      <section
        erpListPanel
        headingId="sales-quotation-results"
        [showTitle]="drafting()"
        [title]="t()('salesQuotations')"
      >
        <ng-template #searchFilters>
          <div class="grid gap-2">
            <label hlmLabel for="quotation-status-filter">{{
              t()('salesOrderStatus')
            }}</label>
            <hlm-native-select
              selectId="quotation-status-filter"
              [formControl]="statusFilter"
            >
              <option hlmNativeSelectOption value="">
                {{ t()('quotationAnyStatus') }}
              </option>
              @for (status of statuses; track status) {
                <option hlmNativeSelectOption [value]="status">
                  {{ t()(quotations[status].label) }}
                </option>
              }
            </hlm-native-select>
          </div>
        </ng-template>
        <div class="flex flex-wrap items-center gap-2">
          <erp-filter-bar
            [facets]="facets()"
            (chosen)="chooseStatus($event.value)"
            [chipsOnly]="true"
            [active]="activeFilters()"
            (cleared)="clear()"
            (removed)="remove($event)"
          />
          @if (canWrite() && !drafting()) {
            <button
              #newQuotation
              hlmBtn
              class="ms-auto"
              type="button"
              (click)="openDraft()"
            >
              <erp-action-icon action="create" />
              {{ t()('quotationNew') }}
            </button>
          }
        </div>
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
            <button hlmBtn variant="outline" type="button" (click)="reload()">
              <erp-action-icon action="retry" />
              {{ t()('quotationListRetry') }}
            </button>
          }
        }
        @if (rows(); as items) {
          @if (items.length) {
            @let shown = items.slice(offset(), offset() + size());
            <erp-record-list
              listId="sales-quotations"
              [caption]="t()('salesQuotations')"
              [hideCaption]="true"
              [columns]="columns()"
              [rows]="shown"
              [pageOnly]="!!nextCursor() || pageCount() > 1"
              [key]="quotationKey"
            >
              <ng-template [erpCellOf]="items" erpCell="valid" let-item>
                @if (item.issuance) {
                  <time [attr.datetime]="item.issuance.validUntil">{{
                    validity(item.issuance.validUntil)
                  }}</time>
                } @else {
                  {{ t()('quotationValidityOnIssue') }}
                }
              </ng-template>
              <ng-template [erpCellOf]="items" erpCell="status" let-item>
                @let state = quotationStatus(item.status);
                <erp-status-label [tone]="state.tone">{{
                  t()(state.label)
                }}</erp-status-label>
              </ng-template>
            </erp-record-list>
          } @else {
            <erp-feedback
              [message]="
                t()(filtered() ? 'quotationNoMatches' : 'quotationsEmpty')
              "
            />
          }
        }
        @if (rows(); as items) {
          @if (nextCursor() || items.length > 10 || page() > 1) {
            <erp-page-stepper
              [page]="page()"
              [pageSize]="size()"
              (pageSizeChange)="size.set($event)"
              [busy]="loadingMore()"
              [complete]="!nextCursor()"
              [hasNext]="items.length > offset() + size() || !!nextCursor()"
              [nextLabel]="
                nextCursor() && items.length < offset() + size()
                  ? t()('quotationLoadMore')
                  : undefined
              "
              [totalPages]="nextCursor() ? null : pageCount()"
              (previous)="page.set(page() - 1)"
              (next)="forward()"
            />
          }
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
  protected readonly quotations = statuses.quotation;
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  protected readonly canRead = computed(
    () => this.api.freshCredential() && this.has(quotationGrants.read),
  );
  // Sales resolves the customer and article under the actor's own grants.
  // Catalog articles need no planning read; only manufacturing products do.
  protected readonly canWrite = computed(
    () => this.has(quotationGrants.draft) && this.api.canReadPartners(),
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly drafting = signal(false);
  private readonly injector = inject(Injector);
  private readonly newQuotation =
    viewChild<ElementRef<HTMLButtonElement>>('newQuotation');
  private readonly editor = viewChild(QuotationOfferForm);
  private draftScope?: AbortController;
  protected readonly saving = signal(false);
  protected readonly formMessage = signal<Message | null>(null);
  private command?: { identity: string; id: string };
  protected readonly loaded = signal<Loaded>({ kind: 'loading' });
  protected readonly loadingMore = signal(false);
  protected readonly size = signal<PageSize>(25);
  private readonly pageContext = computed(() => [
    this.query(),
    this.status(),
    this.expiring(),
    this.size(),
    this.reloads(),
    this.api.scopedContext(),
  ]);
  protected readonly page = linkedSignal({
    source: this.pageContext,
    computation: () => 1,
  });
  protected readonly offset = computed(() => (this.page() - 1) * this.size());
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.rows()?.length ?? 0) / this.size())),
  );

  protected async forward() {
    if (this.page() < this.pageCount()) {
      this.page.update((page) => page + 1);
      return;
    }
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;
    // A continuation can fill a partial filtered page. Keep those new
    // matches in view, even when more than one page now fits.
    const full = this.rows()?.length === this.offset() + this.size();
    const context = this.pageContext();
    await this.more(cursor);
    if (
      full &&
      context === this.pageContext() &&
      this.page() < this.pageCount()
    )
      this.page.update((page) => page + 1);
  }
  private readonly reloads = signal(0);
  private load?: AbortController;
  private readonly query = signal('');
  protected readonly statusFilter = new FormControl<QuotationStatus | ''>('', {
    nonNullable: true,
  });
  private readonly status = signal<QuotationStatus | ''>('');
  // `view=expiring` from Today: open offers whose cutoff is within 7 days.
  private readonly expiring = signal(false);
  protected readonly facets = computed(() => {
    const loaded = this.loaded();
    const complete = loaded.kind === 'ready' && !loaded.next;
    return [
      {
        key: 'status',
        label: this.t()('salesOrderStatus'),
        options: this.statuses
          .map((value) => ({
            value,
            label: this.t()(this.quotations[value].label),
            count:
              complete && !this.query()
                ? loaded.items.filter((row) => row.status === value).length
                : undefined,
          }))
          .filter((option) => option.count !== 0),
      },
    ].filter((facet) => facet.options.length);
  });
  protected chooseStatus(value: string) {
    const status = this.statuses.find((item) => item === value);
    if (status) {
      this.statusFilter.setValue(status);
      this.status.set(status);
    }
  }
  protected readonly filtered = computed(
    () => !!this.query() || !!this.status() || this.expiring(),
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
    const expiring = this.expiring();
    const now = Date.now();
    return loaded.items.filter(
      (item) =>
        (!status || item.status === status) &&
        (!expiring || quotationExpiringSoon(item, now)) &&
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
    if (this.expiring())
      filters.push({ key: 'view', label: this.t()('quotationExpiringSoon') });
    const status = this.status();
    if (status)
      filters.push({
        key: 'status',
        label: `${this.t()('salesOrderStatus')}: ${this.t()(this.quotations[status].label)}`,
      });
    if (this.query())
      filters.push({ key: 'search', label: `“${this.query()}”` });
    return filters;
  });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  private readonly pageSearchContext: PageSearchContext = {
    label: 'salesQuotations',
    placeholder: 'searchPlaceholderQuotations',
    // Numbers and customer words stay in the link as `q`.
    url: 'shared',
    available: this.canRead,
    query: this.query.asReadonly(),
    filters: this.searchFilters,
    search: (text) => this.search(text),
    clear: () => this.clear(),
  };
  private readonly format = inject(Values).format;
  protected readonly quotationKey = (item: Quotation) => item.id;
  protected readonly quotationStatus = (state: string) =>
    status('quotation', state);
  protected readonly columns = computed((): RecordColumn<Quotation>[] => {
    const t = this.t();
    const format = this.format();
    const scope = this.scopeQuery();
    return [
      {
        key: 'number',
        summary: 'reference',
        label: t('quotation'),
        header: true,
        value: (item) => item.issuance?.number ?? t('quotationUnnumbered'),
        link: (item) => ({ route: [this.route, item.id], queryParams: scope }),
      },
      {
        key: 'customer',
        summary: 'title',
        label: t('customer'),
        value: ({ offer }) => `${offer.customer.code} · ${offer.customer.name}`,
      },
      {
        key: 'product',
        label: t('planningProduct'),
        value: ({ offer: { lines } }) => {
          const [first] = lines;
          const more =
            lines.length > 1
              ? ` + ${lines.length - 1} ${t(lines.length === 2 ? 'moreLinesOne' : 'quotationMoreLines')}`
              : '';
          return `${salesArticle(first, 'directory')} · ${format.quantity(first.pieces, first.unit)}${more}`;
        },
      },
      {
        key: 'total',
        summary: 'figure',
        label: t('quotationTotal'),
        numeric: true,
        sort: ({ offer }) => Number(offer.total),
        value: ({ offer }) => format.money(offer.total, offer.currency),
      },
      {
        key: 'valid',
        label: t('quotationValidUntil'),
        sort: (item) => item.issuance?.validUntil,
      },
      {
        key: 'status',
        label: t('salesOrderStatus'),
        summary: 'status',
        sort: (item) => t(this.quotationStatus(item.status).label),
      },
    ];
  });

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    // A goal such as a quotation number can reopen this page with a new `q`.
    const link = toSignal(inject(ActivatedRoute).queryParamMap, {
      requireSync: true,
    });
    effect(() => {
      const q = link().get('q');
      const expiring = link().get('view') === 'expiring';
      untracked(() => {
        this.expiring.set(expiring);
        if (q && bookmarkSearchTerm(q) && q !== this.query()) this.search(q);
      });
    });
    // The expiring view needs every loaded offer; Sales lists by ID only.
    effect(() => {
      const loaded = this.loaded();
      if (
        this.expiring() &&
        loaded.kind === 'ready' &&
        loaded.next &&
        loaded.items.length < 500 &&
        !this.loadingMore()
      )
        void this.more(loaded.next);
    });
    // Retrying a directory read must not cancel a save or forget the ID of
    // an offer whose response was lost. Only the verified session owns it.
    effect((onCleanup) => {
      this.api.scopedContext();
      this.drafting.set(false);
      this.saving.set(false);
      this.formMessage.set(null);
      this.command = undefined;
      const controller = new AbortController();
      this.draftScope = controller;
      onCleanup(() => controller.abort());
    });
    effect((onCleanup) => {
      this.api.scopedContext();
      this.reloads();
      if (!this.canRead() || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      this.load = controller;
      this.loadingMore.set(false);
      onCleanup(() => controller.abort());
      this.loaded.set({ kind: 'loading' });
      void listQuotations(this.api.requestHeaders(), controller.signal).then(
        (page) => {
          if (!controller.signal.aborted) this.loaded.set(page);
        },
      );
    });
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
    this.leaveExpiring();
  }

  protected remove(key: string) {
    if (key === 'view') this.leaveExpiring();
    if (key === 'search') this.query.set('');
    if (key === 'status') {
      this.status.set('');
      this.statusFilter.reset();
    }
  }

  private leaveExpiring() {
    if (!this.expiring()) return;
    this.expiring.set(false);
    void this.router.navigate([], {
      queryParams: { view: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected openDraft() {
    this.drafting.set(true);
    afterNextRender(() => this.editor()?.focusHeading(), {
      injector: this.injector,
    });
  }

  protected closeDraft() {
    this.drafting.set(false);
    this.formMessage.set(null);
    this.command = undefined;
    afterNextRender(() => this.newQuotation()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async create(offer: QuotationOfferInput) {
    const controller = this.draftScope;
    if (
      !controller ||
      controller.signal.aborted ||
      this.saving() ||
      !this.canRead() ||
      !this.canWrite() ||
      !this.api.credentialStillCurrent()
    )
      return;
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
            : 'quotationSaveUnconfirmed',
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
    <p>{{ t()('quotationPriceByOwner') }}</p>
    <p>{{ t()('quotationGuideSearch') }}</p>
    <p>{{ t()('quotationSearchLoaded') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision']" />
  `,
})
export class SalesQuotationGuide {
  protected readonly t = inject(Preferences).t;
}
