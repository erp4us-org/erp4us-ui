import { MailNewBlock } from './mail-new-block';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import { FilterBar, type ActiveFilter } from './filter-bar';
import type { Message } from './messages';
import type { OwnerRead } from './owner-client';
import { PageSearch, type PageSearchContext } from './page-search';
import { PageStepper, type PageSize } from './page-stepper';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import {
  inView,
  listSupplierInvoices,
  supplierInvoiceGrants,
  supplierInvoicesRoute,
  supplierInvoiceViewParam,
  supplierInvoiceViews,
  viewStatus,
  type SupplierInvoice,
  type SupplierInvoicePage,
  type SupplierInvoiceView,
} from './supplier-invoice-api';
import { SupplierInvoiceUpload } from './supplier-invoice-upload';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';
import { status, Values } from './values';

type Loaded = OwnerRead<SupplierInvoicePage> | { kind: 'loading' };
// Views Procurement does not filter are found among loaded invoices, at most
// this many.
const scanLimit = 500;

export const supplierInvoiceViewLabels = {
  'to-check': 'siViewToCheck',
  matched: 'siViewMatched',
  exception: 'siViewException',
  approved: 'siViewApproved',
  disputed: 'siViewDisputed',
  paid: 'siViewPaid',
  overdue: 'siViewOverdue',
} as const satisfies Record<SupplierInvoiceView, Message>;

// Received supplier invoices (erp4us#813) with their check status. A status
// filter, the overdue flag and the central search narrow the list; Upload
// receives an e-invoice file.
@Component({
  imports: [
    MailNewBlock,
    ActionIcon,
    Feedback,
    FilterBar,
    HlmButtonImports,
    ListPanel,
    PageHeading,
    PageStepper,
    RecordCell,
    RecordList,
    RouterLink,
    StatusLabel,
    SupplierInvoiceUpload,
  ],
  template: `
    <erp-page-heading [title]="t()('supplierInvoiceList')">
      @if (canRead() && canReceive()) {
        <erp-supplier-invoice-upload />
      }
    </erp-page-heading>
    @if (!canRead()) {
      <erp-feedback
        [message]="t()(api.freshCredential() ? 'siReadRequired' : 'siSignIn')"
      />
      <a routerLink="/local-access">{{ t()('access') }}</a>
    } @else {
      <erp-mail-new class="mb-(--section-gap) block" step="supplier-invoices" />
      <section
        erpListPanel
        headingId="supplier-invoice-results"
        [showTitle]="false"
        [title]="t()('supplierInvoiceList')"
      >
        <erp-filter-bar
          [chipsOnly]="true"
          [facets]="facets()"
          [active]="activeFilters()"
          (chosen)="show($event.value)"
          (cleared)="clear()"
          (removed)="remove($event)"
        />
        @switch (loaded().kind) {
          @case ('loading') {
            <erp-feedback [message]="t()('busy')" />
          }
          @case ('denied') {
            <erp-feedback tone="error" [message]="t()('siReadRequired')" />
          }
          @case ('missing') {
            <erp-feedback tone="error" [message]="t()('siUnavailable')" />
          }
          @case ('unavailable') {
            <erp-feedback tone="error" [message]="t()('siUnavailable')" />
            <button hlmBtn variant="outline" type="button" (click)="reload()">
              <erp-action-icon action="retry" />
              {{ t()('siRetry') }}
            </button>
          }
        }
        @if (rows(); as items) {
          @if (items.length) {
            <erp-record-list
              [caption]="t()('supplierInvoiceList')"
              [hideCaption]="true"
              [columns]="columns()"
              [rows]="items.slice(offset(), offset() + size())"
              [pageOnly]="!!nextCursor() || pageCount() > 1"
              [key]="invoiceKey"
            >
              <ng-template [erpCellOf]="items" erpCell="status" let-item>
                <span class="inline-flex flex-wrap gap-1">
                  @let state = invoiceStatus(item.status);
                  <erp-status-label [tone]="state.tone">{{
                    t()(state.label)
                  }}</erp-status-label>
                  @if (item.overdue) {
                    <erp-status-label tone="error">{{
                      t()('siOverdue')
                    }}</erp-status-label>
                  }
                </span>
              </ng-template>
            </erp-record-list>
          } @else if (!loadingMore()) {
            <erp-feedback
              [message]="t()(filtered() ? 'siNoMatches' : 'siEmpty')"
            />
          }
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
                  ? t()('siLoadMore')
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
export class SupplierInvoices {
  protected readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  private readonly format = inject(Values).format;
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  protected readonly canRead = computed(
    () => this.api.freshCredential() && this.has(supplierInvoiceGrants.read),
  );
  protected readonly canReceive = computed(() =>
    this.has(supplierInvoiceGrants.receive),
  );
  private readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly link = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  protected readonly view = computed(() =>
    supplierInvoiceViewParam(this.link()),
  );
  private readonly query = signal('');
  private readonly reloads = signal(0);
  protected readonly loaded = signal<Loaded>({ kind: 'loading' });
  protected readonly loadingMore = signal(false);
  private load?: AbortController;
  protected readonly size = signal<PageSize>(25);
  private readonly pageContext = computed(() => [
    this.view(),
    this.query(),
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
  protected readonly nextCursor = computed(() => {
    const loaded = this.loaded();
    return loaded.kind === 'ok' ? loaded.value.next : null;
  });
  protected readonly filtered = computed(() => !!this.view() || !!this.query());
  protected readonly rows = computed(() => {
    const loaded = this.loaded();
    if (loaded.kind !== 'ok') return null;
    const term = this.query().toLocaleLowerCase();
    const view = this.view();
    return loaded.value.items.filter(
      (item) =>
        inView(item, view) &&
        (!term ||
          [
            item.invoice.number,
            item.invoice.seller.name,
            item.check.purchaseOrder?.number ?? '',
            item.invoice.orderReference ?? '',
          ].some((value) => value.toLocaleLowerCase().includes(term))),
    );
  });
  protected readonly facets = computed(() => [
    {
      key: 'view',
      label: this.t()('siShow'),
      options: [
        { value: 'all', label: this.t()('siViewAll') },
        ...supplierInvoiceViews.map((value) => ({
          value,
          label: this.t()(supplierInvoiceViewLabels[value]),
        })),
      ],
    },
  ]);
  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const view = this.view();
    return [
      ...(view
        ? [
            {
              key: 'view',
              label: `${this.t()('siShow')}: ${this.t()(supplierInvoiceViewLabels[view])}`,
            },
          ]
        : []),
      ...(this.query() ? [{ key: 'search', label: `“${this.query()}”` }] : []),
    ];
  });
  private readonly pageSearchContext: PageSearchContext = {
    label: 'supplierInvoiceList',
    placeholder: 'searchPlaceholderSupplierInvoices',
    url: 'shared',
    available: this.canRead,
    query: this.query.asReadonly(),
    search: (text) => this.query.set(text.trim().slice(0, 100)),
    clear: () => this.clear(),
  };
  protected readonly invoiceKey = (item: SupplierInvoice) => item.id;
  protected readonly invoiceStatus = (state: string) =>
    status('supplierInvoice', state);
  protected readonly columns = computed((): RecordColumn<SupplierInvoice>[] => {
    const t = this.t();
    const format = this.format();
    const scope = this.scopeQuery();
    return [
      {
        key: 'number',
        summary: 'reference',
        label: t('siInvoice'),
        header: true,
        value: (item) => item.invoice.number,
        sort: (item) => item.invoice.number,
        link: (item) => ({
          route: [supplierInvoicesRoute, item.id],
          queryParams: scope,
        }),
      },
      {
        key: 'seller',
        summary: 'title',
        label: t('siSeller'),
        value: (item) => item.invoice.seller.name,
        sort: (item) => item.invoice.seller.name,
      },
      {
        key: 'order',
        label: t('siPurchaseOrder'),
        value: (item) =>
          item.check.purchaseOrder?.number ??
          item.invoice.orderReference ??
          '–',
        sort: (item) => item.check.purchaseOrder?.number ?? '',
      },
      {
        key: 'issued',
        label: t('siIssueDate'),
        value: (item) => format.date(item.invoice.issueDate),
        sort: (item) => item.invoice.issueDate,
      },
      {
        key: 'due',
        label: t('siDueDate'),
        value: (item) =>
          item.invoice.dueDate ? format.date(item.invoice.dueDate) : '–',
        sort: (item) => item.invoice.dueDate ?? '',
      },
      {
        key: 'gross',
        summary: 'figure',
        label: t('siGross'),
        numeric: true,
        value: (item) =>
          format.money(item.invoice.totals.gross, item.invoice.currency),
        sort: (item) => Number(item.invoice.totals.gross),
      },
      {
        key: 'status',
        summary: 'status',
        label: t('siStatus'),
        sort: (item) => t(this.invoiceStatus(item.status).label),
      },
    ];
  });

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    effect((onCleanup) => {
      this.api.scopedContext();
      this.reloads();
      const view = this.view();
      if (!this.canRead() || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      this.load = controller;
      this.loadingMore.set(false);
      onCleanup(() => controller.abort());
      this.loaded.set({ kind: 'loading' });
      void listSupplierInvoices(
        this.api.requestHeaders(),
        controller.signal,
        viewStatus(view),
      ).then((page) => {
        if (!controller.signal.aborted) this.loaded.set(page);
      });
    });
    // Views narrowed here keep loading pages up to the limit.
    effect(() => {
      const loaded = this.loaded();
      const view = this.view();
      if (
        (view === 'to-check' || view === 'overdue') &&
        loaded.kind === 'ok' &&
        loaded.value.next &&
        loaded.value.items.length < scanLimit &&
        !this.loadingMore()
      )
        void this.more(loaded.value.next);
    });
  }

  protected reload() {
    this.reloads.update((value) => value + 1);
  }

  protected async forward() {
    if (this.page() < this.pageCount()) {
      this.page.update((page) => page + 1);
      return;
    }
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;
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

  private async more(cursor: string) {
    const loaded = this.loaded();
    const controller = this.load;
    if (loaded.kind !== 'ok' || !controller || this.loadingMore()) return;
    this.loadingMore.set(true);
    const page = await listSupplierInvoices(
      this.api.requestHeaders(),
      controller.signal,
      viewStatus(this.view()),
      cursor,
    );
    if (controller.signal.aborted) return;
    this.loadingMore.set(false);
    if (page.kind !== 'ok') {
      this.loaded.set(page);
      return;
    }
    const known = new Set(loaded.value.items.map(({ id }) => id));
    this.loaded.set({
      kind: 'ok',
      value: {
        items: [
          ...loaded.value.items,
          ...page.value.items.filter(({ id }) => !known.has(id)),
        ],
        next: page.value.next,
      },
    });
  }

  protected show(value: string) {
    const view = supplierInvoiceViews.find((item) => item === value) ?? null;
    if (view === this.view()) return;
    void this.router.navigate([], {
      queryParams: { view },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected remove(key: string) {
    if (key === 'view') this.show('all');
    if (key === 'search') this.query.set('');
  }

  protected clear() {
    this.query.set('');
    this.show('all');
  }
}

@Component({
  selector: 'erp-supplier-invoice-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('siGuideIntro') }}</p>
    <p>{{ t()('siGuideStatus') }}</p>
    <p>{{ t()('siGuideDecide') }}</p>
    <p>{{ t()('siGuideNoPosting') }}</p>
    <p>{{ t()('siGuideSearch') }}</p>
  `,
})
export class SupplierInvoiceGuide {
  protected readonly t = inject(Preferences).t;
}
