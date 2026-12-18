import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { ArticleApi, isArticleId } from './article-api';
import { FilterBar, type ActiveFilter } from './filter-bar';
import type { Message } from './messages';
import type { OwnerRead } from './owner-client';
import { PageSearch, type PageSearchContext } from './page-search';
import { PageStepper, type PageSize } from './page-stepper';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import {
  findInvoice,
  invoiceGrants,
  invoiceViewParam,
  invoiceViews,
  isInvoiceNumber,
  listInvoices,
  salesInvoicesRoute,
  type InvoiceItem,
  type InvoicePage,
  type InvoiceView,
} from './sales-invoice-api';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';
import { status, Values } from './values';
import { bookmarkSearchTerm } from './workspace-search-state';

type Loaded = OwnerRead<InvoicePage> | { kind: 'loading' };
// Sales filters open and overdue invoices; paid ones are found among all
// loaded invoices, at most this many.
const paidScanLimit = 500;

const viewLabels = {
  open: 'invoiceViewOpen',
  overdue: 'invoiceViewOverdue',
  paid: 'invoiceViewPaid',
} as const satisfies Record<InvoiceView, Message>;

@Component({
  imports: [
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
  ],
  template: `
    <erp-page-heading [title]="t()('salesInvoiceList')" />
    @if (!canRead()) {
      <erp-feedback
        [message]="
          t()(api.freshCredential() ? 'invoiceReadRequired' : 'invoiceSignIn')
        "
      />
      <a routerLink="/local-access">{{ t()('access') }}</a>
    } @else {
      <section
        erpListPanel
        headingId="sales-invoice-results"
        [showTitle]="false"
        [title]="t()('salesInvoiceList')"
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
            <erp-feedback tone="error" [message]="t()('invoiceReadRequired')" />
          }
          @case ('missing') {
            <erp-feedback tone="error" [message]="t()('invoicesUnavailable')" />
          }
          @case ('unavailable') {
            <erp-feedback tone="error" [message]="t()('invoicesUnavailable')" />
            <button hlmBtn variant="outline" type="button" (click)="reload()">
              <erp-action-icon action="retry" />
              {{ t()('invoiceListRetry') }}
            </button>
          }
        }
        @if (rows(); as items) {
          @if (items.length) {
            <erp-record-list
              [caption]="t()('salesInvoiceList')"
              [hideCaption]="true"
              [columns]="columns()"
              [rows]="items.slice(offset(), offset() + size())"
              [pageOnly]="!!nextCursor() || pageCount() > 1"
              [key]="invoiceKey"
            >
              <ng-template [erpCellOf]="items" erpCell="status" let-item>
                @let state = invoiceStatus(item.status);
                <erp-status-label [tone]="state.tone">{{
                  t()(state.label)
                }}</erp-status-label>
              </ng-template>
            </erp-record-list>
          } @else if (!loadingMore()) {
            <erp-feedback
              [message]="t()(filtered() ? 'invoiceNoMatches' : 'invoicesEmpty')"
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
                  ? t()('invoiceLoadMore')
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
export class SalesInvoices {
  protected readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  private readonly format = inject(Values).format;
  protected readonly canRead = computed(
    () =>
      this.api.freshCredential() &&
      (this.api.grant()?.permissions.includes(invoiceGrants.read) ?? false),
  );
  private readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly link = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  // `view=open|overdue|paid`, e.g. from Today; absent lists every invoice.
  protected readonly view = computed(() => invoiceViewParam(this.link()));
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
  // Sales lists invoices by ID only. The search narrows what is loaded.
  protected readonly rows = computed(() => {
    const loaded = this.loaded();
    if (loaded.kind !== 'ok') return null;
    const term = this.query().toLocaleLowerCase();
    const paid = this.view() === 'paid';
    return loaded.value.items.filter(
      (item) =>
        (!paid || item.status === 'paid') &&
        (!term ||
          [item.number, item.customer].some((value) =>
            value.toLocaleLowerCase().includes(term),
          )),
    );
  });
  protected readonly facets = computed(() => [
    {
      key: 'view',
      label: this.t()('invoiceShow'),
      options: [
        { value: 'all', label: this.t()('invoiceViewAll') },
        ...invoiceViews.map((value) => ({
          value,
          label: this.t()(viewLabels[value]),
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
              label: `${this.t()('invoiceShow')}: ${this.t()(viewLabels[view])}`,
            },
          ]
        : []),
      ...(this.query() ? [{ key: 'search', label: `“${this.query()}”` }] : []),
    ];
  });
  private readonly pageSearchContext: PageSearchContext = {
    label: 'salesInvoiceList',
    placeholder: 'searchPlaceholderInvoices',
    url: 'shared',
    available: this.canRead,
    query: this.query.asReadonly(),
    search: (text) => void this.search(text),
    clear: () => this.clear(),
  };
  protected readonly invoiceKey = (item: InvoiceItem) => item.id;
  protected readonly invoiceStatus = (state: string) =>
    status('invoice', state);
  protected readonly columns = computed((): RecordColumn<InvoiceItem>[] => {
    const t = this.t();
    const format = this.format();
    const scope = this.scopeQuery();
    return [
      {
        key: 'number',
        summary: 'reference',
        label: t('invoice'),
        header: true,
        value: (item) => item.number,
        sort: (item) => item.number,
        link: (item) => ({
          route: [salesInvoicesRoute, item.id],
          queryParams: scope,
        }),
      },
      {
        key: 'customer',
        summary: 'title',
        label: t('customer'),
        value: (item) => item.customer,
        sort: (item) => item.customer,
      },
      {
        key: 'due',
        label: t('invoiceDueDate'),
        value: (item) => format.date(item.dueDate),
        sort: (item) => item.dueDate,
      },
      {
        key: 'total',
        label: t('invoiceTotal'),
        numeric: true,
        value: (item) => format.money(item.total),
        sort: (item) => Number(item.total),
      },
      {
        key: 'remaining',
        summary: 'figure',
        label: t('invoiceRemaining'),
        numeric: true,
        value: (item) => format.money(item.remaining),
        sort: (item) => Number(item.remaining),
      },
      {
        key: 'status',
        summary: 'status',
        label: t('salesOrderStatus'),
        sort: (item) => t(this.invoiceStatus(item.status).label),
      },
    ];
  });

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    effect(() => {
      const q = this.link().get('q');
      untracked(() => {
        if (q && bookmarkSearchTerm(q) && q !== this.query())
          void this.search(q);
      });
    });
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
      void listInvoices(
        this.api.requestHeaders(),
        controller.signal,
        this.filter(view),
      ).then((page) => {
        if (!controller.signal.aborted) this.loaded.set(page);
      });
    });
    // Paid invoices are among all of them: keep loading up to the limit.
    effect(() => {
      const loaded = this.loaded();
      if (
        this.view() === 'paid' &&
        loaded.kind === 'ok' &&
        loaded.value.next &&
        loaded.value.items.length < paidScanLimit &&
        !this.loadingMore()
      )
        void this.more(loaded.value.next);
    });
  }

  private filter(view: InvoiceView | null) {
    return view === 'open'
      ? { unpaid: true }
      : view === 'overdue'
        ? { overdue: true }
        : {};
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
    const page = await listInvoices(
      this.api.requestHeaders(),
      controller.signal,
      this.filter(this.view()),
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

  private async search(text: string) {
    const term = text.trim();
    // An exact number or ID opens the invoice; Sales checks the scope.
    const number = term.toUpperCase();
    if (isArticleId(term) || isInvoiceNumber(number)) {
      let id = term.toLowerCase();
      if (!isArticleId(term)) {
        const found = await findInvoice(
          number,
          this.api.requestHeaders(),
          new AbortController().signal,
        );
        if (found.kind !== 'ok') {
          this.query.set(term.slice(0, 100));
          return;
        }
        id = found.value.id;
      }
      this.query.set('');
      void this.router.navigate([salesInvoicesRoute, id], {
        queryParams: this.scopeQuery(),
      });
      return;
    }
    this.query.set(term.slice(0, 100));
  }

  protected show(value: string) {
    const view = invoiceViews.find((item) => item === value) ?? null;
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
  selector: 'erp-sales-invoice-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('invoiceGuideIntro') }}</p>
    <p>{{ t()('invoiceGuideStatus') }}</p>
    <p>{{ t()('invoiceGuidePayment') }}</p>
    <p>{{ t()('invoiceGuideFiles') }}</p>
    <p>{{ t()('invoiceGuideSearch') }}</p>
  `,
})
export class SalesInvoiceGuide {
  protected readonly t = inject(Preferences).t;
}
