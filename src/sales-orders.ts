import { MailNewBlock } from './mail-new-block';
import { ActionIcon, RowAction } from './action-icon';
import { ActionGroup } from './action-group';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injectable,
  Injector,
  signal,
  type TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Location, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ArticleApi, isArticleId } from './article-api';
import { ExecutionPreview, isPreviewProduct } from './execution-preview-api';
import { FilterBar } from './filter-bar';
import type { Message } from './messages';
import type { PartnerReference } from './partner-api';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { status, Values } from './values';
import { ProductionExecution } from './production-execution';
import { runPins } from './production-run-ref';
import {
  confirmSalesOrder,
  fetchSalesJson,
  saveSalesDraft,
  salesArticle,
  salesFilters,
  SalesHttpError,
  salesOrdersRoute,
  validSalesFilter,
  type SalesFilter,
  type SalesOrder as Order,
} from './sales-api';
import { SalesCustomerSearch } from './sales-customer-search';
import { PartialOrderDraft } from './partial-order-draft';
import {
  readSalesDirectory,
  type SalesDirectoryCursor,
  type SalesDirectoryPage,
  type SalesDirectoryRow,
} from './sales-directory-api';
import { SalesDispatch } from './sales-dispatch';
import { recordScopeQuery } from './record-links';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';
import { PageStepper, type PageSize } from './page-stepper';

interface Customer {
  id: string;
  name: string;
  code: string;
  profile?: { currency: string };
}
interface Product {
  sku: string;
  revision: string;
  name: string;
  price_eur: string;
}
interface Page<T> {
  items: T[];
  next_after: string | null;
}

// Browser Back rereads the same page. Keep criteria and owner cursors in memory,
// tied to the verified session and the history entry that opened the order.
@Injectable({ providedIn: 'root' })
class SalesDirectoryHistory {
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly api = inject(ArticleApi);
  private entry?: {
    key: string;
    scope: ReturnType<ArticleApi['scopedContext']>;
    filter: SalesFilter | null;
    customer: string | null;
    cursors: readonly SalesDirectoryCursor[];
    size: PageSize;
  };

  constructor() {
    effect(() => {
      if (this.entry?.scope !== this.api.scopedContext())
        this.entry = undefined;
    });
  }

  remember(
    filter: SalesFilter | null,
    customer: string | null,
    cursors: readonly SalesDirectoryCursor[],
    size: PageSize,
  ) {
    const key = crypto.randomUUID();
    this.entry = {
      key,
      scope: this.api.scopedContext(),
      filter,
      customer,
      cursors,
      size,
    };
    const state = this.location.getState();
    this.location.replaceState(this.router.url, '', {
      ...(state && typeof state === 'object' ? state : {}),
      salesDirectory: key,
    });
  }

  restore() {
    const navigation = this.router.currentNavigation();
    const entry = this.entry;
    return navigation?.trigger === 'popstate' &&
      entry?.key === navigation.extras.state?.['salesDirectory'] &&
      entry?.scope === this.api.scopedContext()
      ? entry
      : undefined;
  }
}

@Component({
  imports: [
    MailNewBlock,
    ActionIcon,
    RowAction,
    ActionGroup,
    HlmInputImports,
    HlmButtonImports,
    FormsModule,
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    Feedback,
    FilterBar,
    ListPanel,
    PageHeading,
    PageStepper,
    StatusLabel,
    ProductionExecution,
    SalesDispatch,
    SalesCustomerSearch,
    PartialOrderDraft,
    RecordCell,
    RecordList,
  ],
  template: `
    <erp-page-heading
      [title]="t()('salesOrderList')"
      [description]="t()('salesIntro')"
    >
      @if (
        canReadOrders() &&
        api.canCreateSalesDraft() &&
        !(draftOpen() && partialOpen())
      ) {
        <erp-action-group>
          @if (!draftOpen()) {
            <button hlmBtn type="button" (click)="openDraft()">
              <erp-action-icon action="create" />
              {{ t()('salesNewDraft') }}
            </button>
          }
          @if (!partialOpen()) {
            <ng-template #secondary>
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="partialOpen.set(true)"
              >
                <erp-action-icon action="create" />
                {{ t()('partialOrderNew') }}
              </button>
            </ng-template>
          }
        </erp-action-group>
      }
    </erp-page-heading>
    @if (goals.savedOffersGoal()) {
      <erp-feedback [message]="t()('workspaceSavedOffersChooseReservation')" />
    }
    @if (!canReadOrders()) {
      <erp-feedback
        [message]="
          t()(api.freshCredential() ? 'salesReadRequired' : 'salesListSignIn')
        "
      />
      <a routerLink="/local-access">{{ t()('access') }}</a>
    } @else {
      <ng-template #draftForm>
        <form
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] max-w-2xl"
          (ngSubmit)="create()"
        >
          <h2 class="mt-0 mb-3 text-base font-semibold">
            {{ t()('salesNewDraft') }}
          </h2>
          <erp-sales-customer-search
            fieldId="sales-draft-customer-query"
            [disabled]="saving() || !!saved()"
            (selected)="selectDiscoveredCustomer($event)"
          />
          <label for="sales-customer">{{ t()('customer') }}</label>
          <select
            id="sales-customer"
            name="customer"
            [ngModel]="customerIndex"
            (ngModelChange)="selectCustomer($event)"
            [disabled]="saving() || !!saved()"
          >
            @if (discoveredCustomer(); as customer) {
              <option [ngValue]="-1">
                {{ customer.code }} · {{ customer.name }}
              </option>
            }
            @for (item of customers(); track item.id; let i = $index) {
              <option [ngValue]="i">{{ item.code }} · {{ item.name }}</option>
            }
          </select>
          @if (nextCustomer(); as cursor) {
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="moreCustomers(cursor)"
              [disabled]="saving() || !!saved()"
            >
              <erp-action-icon action="next" />
              {{ t()('salesNextCustomers') }}
            </button>
          }
          <label for="sales-product">{{ t()('planningProduct') }}</label>
          <select
            id="sales-product"
            name="product"
            [ngModel]="productIndex"
            (ngModelChange)="selectProduct($event)"
            [disabled]="saving() || !!saved()"
          >
            @for (item of products(); track $index; let i = $index) {
              <option [ngValue]="i">
                {{ item.sku }} · {{ item.name }} ({{ item.revision }}) · EUR
                {{ item.price_eur }}
              </option>
            }
          </select>
          <label for="sales-pieces">{{ t()('planningPieces') }}</label>
          <input
            hlmInput
            id="sales-pieces"
            name="pieces"
            inputmode="numeric"
            autocomplete="off"
            [(ngModel)]="pieces"
            [disabled]="saving() || !!saved()"
            required
          />
          @if (canChooseTerms()) {
            <label>
              <input
                type="checkbox"
                class="shipment-terms"
                name="shipComplete"
                data-testid="sales-ship-complete"
                [(ngModel)]="shipComplete"
                aria-describedby="sales-ship-complete-help"
                [disabled]="saving() || !!saved()"
              />
              {{ preview.texts().terms }}
            </label>
            <p id="sales-ship-complete-help">{{ preview.texts().termsHelp }}</p>
          }
          <div class="mt-3 flex flex-wrap items-center gap-2">
            @if (saved(); as order) {
              <p>
                {{ t()('salesSaved') }}:
                {{ format().money(order.total, order.currency) }}
              </p>
              @if (isArticleId(order.id) && orderScope(); as scope) {
                <a
                  [routerLink]="[salesOrdersRoute, order.id]"
                  [queryParams]="scope"
                >
                  {{ t()('salesOpenOrder') }}
                </a>
              }
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="newDraft()"
              >
                <erp-action-icon action="create" />
                {{ t()('salesNewDraft') }}
              </button>
            } @else {
              <button
                hlmBtn
                type="submit"
                [disabled]="saving() || !draftCustomer() || !products().length"
              >
                <erp-action-icon action="save" />
                {{ t()('salesSaveDraft') }}
              </button>
            }
          </div>
          <erp-feedback [message]="formMessage() ? t()(formMessage()!) : ''" />
          @if (termsInvalid()) {
            <erp-feedback [message]="preview.texts().termsHelp" />
          }
        </form>
      </ng-template>
      @if (api.canCreateSalesDraft() && draftOpen()) {
        <ng-container [ngTemplateOutlet]="draftForm" />
      }
      @if (api.canCreateSalesDraft() && partialOpen()) {
        <erp-partial-order-draft (closed)="partialOpen.set(false)" />
      }
      <erp-mail-new class="mb-(--section-gap) block" step="sales-orders" />
      <section
        erpListPanel
        headingId="sales-saved-orders"
        [showTitle]="draftOpen() || partialOpen()"
        [title]="t()('salesSavedOrders')"
      >
        <ng-template #searchFilters>
          <div>
            <label for="sales-search-field">{{
              t()('salesSearchField')
            }}</label>
            <select id="sales-search-field" [formControl]="searchBy">
              @for (field of searchFields; track field) {
                <option [value]="field">
                  {{
                    t()(
                      field === 'customer'
                        ? 'salesCustomerDiscovery'
                        : filterLabels[field]
                    )
                  }}
                </option>
              }
            </select>
          </div>
        </ng-template>
        <erp-filter-bar
          [chipsOnly]="true"
          clearLabel="salesBrowseOrders"
          [active]="activeFilters()"
          [disabled]="confirmationPending()"
          (cleared)="browseOrders()"
          (removed)="browseOrders()"
        />
        <erp-sales-customer-search
          #customerSearch
          class="contents"
          fieldId="sales-directory-customer-query"
          [external]="true"
          [disabled]="confirmationPending()"
          (selected)="findCustomerOrders($event)"
        />
        @if (directorySource() === 'legacy-directory') {
          <erp-feedback [message]="t()('salesCombinedUnavailable')" />
        }
        @if (legacyList()) {
          <erp-feedback [message]="t()('salesLegacyBrowse')" />
        }
        @let message = listMessage();
        @let retryable =
          message === 'unavailable' || message === 'salesSearchUnavailable';
        <div class="contents">
          @if (message !== 'busy') {
            <erp-feedback
              [tone]="retryable ? 'error' : 'neutral'"
              [message]="message ? t()(message) : ''"
            />
          }
          @if (retryable) {
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="retryOrders()"
              [disabled]="confirmationPending()"
            >
              <erp-action-icon action="retry" />
              {{ t()('salesRetryList') }}
            </button>
          }
        </div>
        @if (message === 'busy' || orders().items.length) {
          <erp-record-list
            listId="sales-orders"
            [pageOnly]="!!orders().next || cursors().length > 0"
            [caption]="t()('salesSavedOrders')"
            [hideCaption]="true"
            [columns]="columns()"
            [rows]="message === 'busy' ? null : orders().items"
            [key]="rowKey"
          >
            <ng-template
              [erpCellOf]="message === 'busy' ? null : orders().items"
              erpCell="order"
              let-row
            >
              @let order = row.order;
              @let scope = directoryOrderScope(row);
              @if (scope) {
                <a
                  [routerLink]="[salesOrdersRoute, order.id]"
                  [queryParams]="scope"
                  (click)="rememberDirectory()"
                  >{{ orderReference(order) }}</a
                >
              } @else {
                {{ orderReference(order) }}
              }
              @if (row.kind === 'partial-delivery') {
                <small>{{ t()('partialDelivery') }}</small>
              }
            </ng-template>
            <ng-template
              [erpCellOf]="message === 'busy' ? null : orders().items"
              erpCell="status"
              let-row
            >
              @let state = salesStatus('salesOrder', row.order.status);
              <erp-status-label [tone]="state.tone">{{
                t()(state.label)
              }}</erp-status-label>
            </ng-template>
            <ng-template
              [erpCellOf]="message === 'busy' ? null : orders().items"
              erpCell="actions"
              let-row
            >
              @if (row.kind === 'legacy') {
                @let order = row.order;
                @if (order.status === 'draft' && api.canConfirmSales()) {
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    #reviewButton
                    (focus)="revealReviewStatus(reviewButton)"
                    (click)="review(order)"
                    [disabled]="confirmationPending()"
                  >
                    <erp-action-icon action="review" />
                    {{ t()('salesReviewConfirmation') }}
                  </button>
                }
                @if (
                  order.status === 'confirmed' &&
                  order.line &&
                  api.canReadReservation()
                ) {
                  <a
                    erpRowAction="reservation"
                    [label]="t()('reservationLink')"
                    [routerLink]="[
                      salesOrdersRoute,
                      order.id,
                      'reservations',
                      order.line.id,
                    ]"
                    [queryParams]="orderScope()"
                  ></a>
                }
                @if (canOpenExecution(order)) {
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    data-testid="execution-details-open"
                    [attr.aria-expanded]="executionOrder()?.id === order.id"
                    [attr.aria-controls]="
                      executionOrder()?.id === order.id
                        ? 'sales-execution'
                        : null
                    "
                    (click)="toggleExecution(order)"
                  >
                    <erp-action-icon action="open" />
                    {{ preview.texts().details }}
                  </button>
                }
              }
            </ng-template>
          </erp-record-list>
        }
        @if (directorySource() || message === 'busy') {
          <erp-page-stepper
            [page]="cursors().length + 1"
            [pageSize]="size()"
            [resizable]="!legacyList()"
            [busy]="confirmationPending() || message === 'busy'"
            [complete]="!!directorySource()"
            [hasNext]="!!orders().next"
            (next)="forward()"
            (previous)="backward()"
            (pageSizeChange)="size.set($event); moreOrders()"
          />
        }
      </section>
      @if (executionOrder(); as order) {
        @if (canOpenExecution(order) && order.line; as line) {
          <section
            id="sales-execution"
            aria-labelledby="sales-execution-heading"
          >
            <h2 #executionHeading id="sales-execution-heading" tabindex="-1">
              {{ preview.texts().details }} · {{ order.customer.name }}
            </h2>
            <p>
              {{ orderReference(order) }} · {{ line.sku
              }}{{ line.product_revision ? '/' + line.product_revision : '' }} ·
              {{ format().quantity(line.pieces, line.unit) }}
            </p>
            @if (preview.access()?.readiness || preview.access()?.runRead) {
              <h3>{{ preview.texts().heading }}</h3>
              @for (sku of runPins; track sku) {
                <erp-production-execution
                  [orderId]="order.id"
                  [lineId]="line.id"
                  [sku]="sku"
                />
              }
            }
            @if (
              preview.access()?.dispatch ||
              line.shipment_terms === 'ship-complete'
            ) {
              <erp-sales-dispatch [orderId]="order.id" [lineId]="line.id" />
            }
          </section>
        }
      }
      @if (api.canConfirmSales() && reviewOrder(); as order) {
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] max-w-2xl"
          aria-labelledby="sales-confirm-heading"
        >
          <h2
            class="mt-0 mb-3 text-base font-semibold"
            id="sales-confirm-heading"
          >
            {{ t()('salesReviewConfirmation') }}
          </h2>
          @if (order.line; as line) {
            <p>
              {{ order.customer.name }} ·
              {{ format().quantity(line.pieces, line.unit) }} ×
              {{ salesArticle(line, 'review') }} ·
              {{ format().money(order.total, order.currency) }}
            </p>
            <p>
              @if (line.name; as name) {
                {{ name }} ·
              }
              {{ t()('salesUnitPrice') }}:
              {{
                format().unitPrice(
                  line.unit_price,
                  line.price_per,
                  'EA',
                  order.currency
                )
              }}
            </p>
          } @else {
            <p>
              {{ order.customer.name }} ·
              {{ format().money(order.total, order.currency) }}
            </p>
            <ul>
              @for (line of order.lines; track line.id) {
                <li>
                  {{ format().quantity(line.pieces, line.unit) }} ×
                  {{ salesArticle(line, 'review') }}
                  @if (line.name; as name) {
                    · {{ name }}
                  }
                  · {{ t()('salesUnitPrice') }}:
                  {{
                    format().unitPrice(
                      line.unit_price,
                      line.price_per,
                      'EA',
                      order.currency
                    )
                  }}
                  @if (line.discount_percent; as discount) {
                    · {{ t()('quotationLineDiscount') }}
                    {{ format().percent(discount) }}
                  }
                </li>
              }
            </ul>
          }
          <p>{{ t()('salesConfirmationHelp') }}</p>
          @if (
            preview.enabled() && order.line?.shipment_terms === 'ship-complete'
          ) {
            <p>{{ preview.texts().savedTerms }}</p>
          }
          <erp-feedback
            [message]="confirmationMessage() ? t()(confirmationMessage()!) : ''"
          />
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <button
              hlmBtn
              type="button"
              (click)="confirm()"
              [disabled]="confirmationPending()"
            >
              <erp-action-icon action="confirm" />
              {{ t()('salesConfirm') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="cancelReview()"
              [disabled]="confirmationPending()"
            >
              <erp-action-icon action="cancel" />
              {{ t()('salesCancelReview') }}
            </button>
          </div>
        </section>
      }
      @if (confirmedOrder(); as order) {
        <erp-feedback
          [message]="
            orderReference(order) + ' — ' + t()('salesConfirmationSaved')
          "
        />
        @if (orderScope(); as scope) {
          <a
            [routerLink]="[salesOrdersRoute, order.id]"
            [queryParams]="scope"
            >{{ t()('salesOpenConfirmedOrder') }}</a
          >
        }
      }
    }
  `,
  styles: [
    `
      form select {
        max-inline-size: 100%;
      }
      .shipment-terms {
        width: auto;
      }
    `,
  ],
})
export class SalesOrders {
  protected readonly salesArticle = salesArticle;
  readonly api = inject(ArticleApi);
  protected readonly canReadOrders = computed(
    () => this.api.freshCredential() && this.api.canReadSales(),
  );
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly salesStatus = status;
  protected readonly isArticleId = isArticleId;
  protected readonly orderScope = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly goals = inject(WorkspaceGoalNavigation);
  private readonly history = inject(SalesDirectoryHistory);
  readonly preview = inject(ExecutionPreview);
  readonly runPins = runPins;
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  protected readonly rowKey = (row: SalesDirectoryRow) =>
    `${row.kind}:${row.order.id}`;
  protected readonly columns = computed(
    (): RecordColumn<SalesDirectoryRow>[] => {
      const t = this.t();
      const format = this.format();
      return [
        {
          key: 'order',
          label: t('salesOrderNumber'),
          header: true,
          summary: 'reference',
          sort: (row) => this.orderReference(row.order),
        },
        {
          key: 'customer',
          summary: 'title',
          label: t('customer'),
          value: ({ order }) =>
            `${order.customer.code} · ${order.customer.name}`,
        },
        {
          key: 'product',
          label: t('planningProduct'),
          value: ({ order: { lines } }) => {
            const [first] = lines;
            if (!first) return '–';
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
          label: t('salesOrderTotal'),
          sort: (row) =>
            row.kind === 'legacy'
              ? Number(row.order.total)
              : row.total == null
                ? null
                : Number(row.total),
          numeric: true,
          value: (row) =>
            row.kind === 'legacy'
              ? format.money(row.order.total, row.order.currency)
              : row.total
                ? format.money(row.total)
                : t('salesTotalUnavailable'),
        },
        {
          key: 'status',
          label: t('salesOrderStatus'),
          summary: 'status',
          sort: (row) =>
            t(this.salesStatus('salesOrder', row.order.status).label),
        },
        ...(this.showActions()
          ? [{ key: 'actions', label: t('salesActions'), hiddenLabel: true }]
          : []),
      ];
    },
  );
  readonly customers = signal<Customer[]>([]);
  protected readonly discoveredCustomer = signal<PartnerReference | null>(null);
  readonly products = signal<Product[]>([]);
  readonly nextCustomer = signal<string | null>(null);
  readonly orders = signal<SalesDirectoryPage>({ items: [], next: null });
  protected readonly filterLabels = salesFilters;
  // Technical IDs stay reachable through links and direct routes, not the business picker.
  protected readonly searchFields = [
    'customer',
    'order_number',
    'customer_code',
    'sku',
  ] as const;
  protected readonly searchBy = new FormControl<
    (typeof this.searchFields)[number]
  >('customer', { nonNullable: true });
  private readonly customerSearch =
    viewChild<SalesCustomerSearch>('customerSearch');
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  private readonly pageSearchContext: PageSearchContext = {
    label: 'salesOrders',
    placeholder: 'searchPlaceholderOrders',
    url: 'shared',
    available: this.api.canReadSales,
    query: computed(() =>
      this.appliedCustomer() ? '' : (this.appliedFilter()?.value ?? ''),
    ),
    filters: this.searchFilters,
    search: (text) => this.searchFromWorkspace(text),
    clear: () => this.browseOrders(),
  };

  private searchFromWorkspace(text: string) {
    if (!text) {
      this.browseOrders();
      return;
    }
    const field = this.searchBy.value;
    if (field === 'customer') {
      void this.customerSearch()?.find(text);
      return;
    }
    this.filterField.setValue(field);
    this.filterValue.setValue(text);
    this.searchOrders();
  }
  protected readonly filterField = new FormControl<SalesFilter['field']>(
    'order_number',
    { nonNullable: true },
  );
  protected readonly filterValue = new FormControl('', { nonNullable: true });
  protected readonly appliedFilter = signal<SalesFilter | null>(null);
  protected readonly appliedCustomer = signal<string | null>(null);
  protected readonly activeFilters = computed(() => {
    const filter = this.appliedFilter();
    if (!filter) return [];
    const customer = this.appliedCustomer();
    return [
      {
        key: filter.field,
        label: customer
          ? `${this.t()('customer')}: ${customer}`
          : `${this.t()(salesFilters[filter.field])}: ${filter.value}`,
      },
    ];
  });
  protected readonly directorySource = signal<
    'combined' | 'legacy-directory' | 'legacy-list' | null
  >(null);
  protected readonly legacyList = computed(
    () => this.directorySource() === 'legacy-list',
  );
  readonly formMessage = signal<Message | null>(null);
  readonly termsInvalid = signal(false);
  readonly listMessage = signal<Message | null>(null);
  readonly saving = signal(false);
  readonly saved = signal<Order | null>(null);
  readonly reviewOrder = signal<Order | null>(null);
  readonly confirmationPending = signal(false);
  readonly confirmationMessage = signal<Message | null>(null);
  protected readonly confirmedOrder = signal<Order | null>(null);
  private readonly executionSelection = signal<{
    order: Order;
    context: ReturnType<ArticleApi['scopedContext']>;
  } | null>(null);
  readonly executionOrder = computed(() => {
    const selection = this.executionSelection();
    return selection?.context === this.api.scopedContext()
      ? selection.order
      : null;
  });
  private readonly injector = inject(Injector);
  private readonly executionHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('executionHeading');
  // The actions column only appears when a listed order offers one.
  readonly showActions = computed(() =>
    this.orders().items.some(
      ({ kind, order }) =>
        kind === 'legacy' &&
        ((order.status === 'draft' && this.api.canConfirmSales()) ||
          (order.status === 'confirmed' &&
            !!order.line &&
            this.api.canReadReservation()) ||
          this.canOpenExecution(order)),
    ),
  );
  customerIndex = 0;
  productIndex = 0;
  pieces = '';
  shipComplete = false;
  private access?: {
    headers: Record<string, string>;
    signal: AbortSignal;
    scope: ReturnType<ArticleApi['scopedContext']>;
  };
  private orderLoad?: AbortController;
  private customerLoad?: AbortController;
  private command?: { identity: string; id: string };
  private confirmationId?: string;
  protected readonly cursors = signal<readonly SalesDirectoryCursor[]>([]);
  protected readonly size = signal<PageSize>(25);

  protected readonly draftOpen = signal(false);
  protected readonly partialOpen = signal(false);

  protected openDraft() {
    this.draftOpen.set(true);
    setTimeout(() =>
      document.getElementById('sales-draft-customer-query')?.focus(),
    );
  }

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    let restored = this.history.restore();
    let pendingGoal:
      | { scope: ReturnType<ArticleApi['scopedContext']>; number?: string }
      | undefined;
    this.goals.incoming.pipe(takeUntilDestroyed()).subscribe((goal) => {
      if (goal?.kind !== 'sales-orders') return;
      if (!this.currentAccess()) {
        pendingGoal = { scope: this.api.scopedContext(), number: goal.number };
      } else {
        this.openGoal(goal.number);
      }
    });
    effect((onCleanup) => {
      const canRead = this.canReadOrders();
      const canCreate = this.api.canCreateSalesDraft();
      const headers = this.api.requestHeaders();
      const scope = this.api.scopedContext();
      this.access = undefined;
      this.customers.set([]);
      this.discoveredCustomer.set(null);
      this.products.set([]);
      this.nextCustomer.set(null);
      this.orders.set({ items: [], next: null });
      this.executionSelection.set(null);
      this.newDraft();
      this.cancelReview();
      this.confirmationPending.set(false);
      this.confirmedOrder.set(null);
      this.appliedFilter.set(null);
      this.appliedCustomer.set(null);
      this.filterField.reset();
      this.filterValue.reset();
      this.directorySource.set(null);
      this.cursors.set([]);
      this.productIndex = 0;
      this.customerIndex = 0;
      this.saving.set(false);
      if (!canRead) return;
      const active = new AbortController();
      this.access = { headers, signal: active.signal, scope };
      onCleanup(() => active.abort());
      untracked(() => {
        if (pendingGoal?.scope === scope) this.openGoal(pendingGoal.number);
        else if (restored?.scope === scope) {
          const { filter, customer, cursors, size } = restored;
          this.size.set(size);
          if (filter) {
            this.filterField.setValue(filter.field);
            this.filterValue.setValue(filter.value);
          }
          this.appliedFilter.set(filter);
          this.appliedCustomer.set(customer);
          void this.moreOrders(cursors);
        } else void this.moreOrders();
        restored = undefined;
        pendingGoal = undefined;
        if (canCreate) {
          void this.moreCustomers();
          void this.loadProducts({ headers, signal: active.signal, scope });
        }
      });
    });
  }

  private openGoal(number?: string) {
    if (number) {
      this.filterField.setValue('order_number');
      this.filterValue.setValue(number);
      this.searchOrders();
    } else {
      this.browseOrders();
    }
  }

  private currentAccess() {
    const access = this.access;
    return access?.scope === this.api.scopedContext() &&
      !access.signal.aborted &&
      this.canReadOrders() &&
      this.api.credentialStillCurrent()
      ? access
      : undefined;
  }

  protected directoryOrderScope(row: SalesDirectoryRow) {
    const scope = this.orderScope();
    return scope &&
      (this.directorySource() === 'combined' || row.kind === 'partial-delivery')
      ? { ...scope, kind: row.kind }
      : scope;
  }

  protected rememberDirectory() {
    if (this.currentAccess())
      this.history.remember(
        this.appliedFilter(),
        this.appliedCustomer(),
        this.cursors(),
        this.size(),
      );
  }

  protected orderReference(order: {
    status: string;
    orderNumber?: string | null;
  }) {
    if (order.status === 'draft') return this.t()('salesUnnumberedDraft');
    return (
      order.orderNumber ??
      this.t()(
        order.orderNumber === null
          ? 'salesUnnumberedLegacy'
          : 'salesNumberUnavailable',
      )
    );
  }

  protected searchOrders() {
    if (this.confirmationPending()) return;
    const field = this.filterField.value;
    const text = this.filterValue.value;
    const value =
      field === 'customer_id' || field === 'order_id'
        ? text.toLowerCase()
        : text;
    const filter = { field, value };
    if (!validSalesFilter(filter)) {
      this.orderLoad?.abort();
      this.cancelReview();
      this.executionSelection.set(null);
      this.orders.set({ items: [], next: null });
      this.appliedFilter.set(null);
      this.appliedCustomer.set(null);
      this.directorySource.set(null);
      this.listMessage.set('salesInvalidSearch');
      return;
    }
    this.appliedFilter.set(filter);
    this.appliedCustomer.set(null);
    void this.moreOrders();
  }

  protected browseOrders() {
    if (this.confirmationPending()) return;
    this.filterField.reset();
    this.filterValue.reset();
    this.appliedFilter.set(null);
    this.appliedCustomer.set(null);
    void this.moreOrders();
  }

  protected findCustomerOrders(customer: PartnerReference) {
    if (this.confirmationPending() || !this.currentAccess()) return;
    this.filterField.setValue('customer_id');
    this.filterValue.setValue(customer.id);
    this.searchOrders();
    this.appliedCustomer.set(customer.name);
  }

  protected retryOrders() {
    void this.moreOrders(this.cursors());
  }

  protected forward() {
    const next = this.orders().next;
    if (next) void this.moreOrders([...this.cursors(), next]);
  }
  protected backward() {
    void this.moreOrders(this.cursors().slice(0, -1));
  }

  async moreOrders(cursors: readonly SalesDirectoryCursor[] = []) {
    const access = this.currentAccess();
    if (!access) return;
    this.orderLoad?.abort();
    this.orderLoad = new AbortController();
    const signal = AbortSignal.any([access.signal, this.orderLoad.signal]);
    const filter = this.appliedFilter();
    this.cursors.set(cursors);
    this.cancelReview();
    this.executionSelection.set(null);
    this.orders.set({ items: [], next: null });
    this.directorySource.set(null);
    this.listMessage.set('busy');
    const result = await readSalesDirectory(
      access.headers,
      signal,
      filter,
      cursors.at(-1),
      this.size(),
    );
    if (signal.aborted || this.currentAccess() !== access) return;
    if (result.kind !== 'ready') {
      const messages = {
        unsupported: 'salesSearchUnavailable',
        denied: 'salesReadRequired',
        unavailable: 'unavailable',
        ambiguous: 'salesAmbiguousNumber',
      } as const;
      this.listMessage.set(messages[result.kind]);
      return;
    }
    const { page, source } = result;
    this.directorySource.set(source);
    this.orders.set(page);
    this.listMessage.set(
      page.items.length ? null : filter ? 'salesNoMatches' : 'salesNoOrders',
    );
  }

  private isDenied(error: unknown) {
    return (
      error instanceof SalesHttpError &&
      (error.status === 401 || error.status === 403)
    );
  }

  async moreCustomers(cursor?: string) {
    const access = this.currentAccess();
    if (!access) return;
    this.customerLoad?.abort();
    this.customerLoad = new AbortController();
    const signal = AbortSignal.any([access.signal, this.customerLoad.signal]);
    try {
      const query = new URLSearchParams({ role: 'customer', limit: '50' });
      if (cursor) query.set('after', cursor);
      const page = await fetchSalesJson<Page<Customer>>(
        `/v1/partners?${query}`,
        access.headers,
        signal,
      );
      if (!signal.aborted && this.currentAccess() === access) {
        if (this.customerIndex !== -1) this.selectCustomer(0);
        this.customers.set(
          page.items.filter((customer) => customer.profile?.currency === 'EUR'),
        );
        this.nextCustomer.set(page.next_after);
      }
    } catch {
      if (!signal.aborted) this.formMessage.set('unavailable');
    }
  }

  private async loadProducts({
    headers,
    signal,
  }: NonNullable<SalesOrders['access']>) {
    try {
      const products = await fetchSalesJson<Product[]>(
        '/v1/manufacturing/products',
        headers,
        signal,
      );
      if (!signal.aborted) this.products.set(products);
    } catch {
      if (!signal.aborted) this.formMessage.set('unavailable');
    }
  }

  newDraft() {
    this.command = undefined;
    this.saved.set(null);
    this.formMessage.set(null);
    this.termsInvalid.set(false);
    this.pieces = '';
    this.shipComplete = false;
  }

  selectProduct(index: number) {
    this.productIndex = index;
    this.shipComplete = false;
    this.termsInvalid.set(false);
  }

  selectCustomer(index: number) {
    this.customerIndex = index;
    this.shipComplete = false;
    this.termsInvalid.set(false);
  }

  protected selectDiscoveredCustomer(customer: PartnerReference) {
    if (
      !this.currentAccess() ||
      !this.api.canCreateSalesDraft() ||
      this.saving() ||
      this.saved()
    )
      return;
    this.discoveredCustomer.set(customer);
    this.selectCustomer(-1);
  }

  protected draftCustomer() {
    return this.customerIndex === -1
      ? this.discoveredCustomer()
      : this.customers()[this.customerIndex];
  }

  canChooseTerms() {
    const product = this.products()[this.productIndex];
    return (
      !!this.preview.access() &&
      this.draftCustomer()?.code === 'CUS-ATLAS' &&
      !!product &&
      isPreviewProduct(product.sku, product.revision)
    );
  }

  canOpenExecution(order: Order) {
    const access = this.preview.access();
    return (
      !!access?.salesRead &&
      order.status === 'confirmed' &&
      !!order.line &&
      order.line.product_revision !== null &&
      isPreviewProduct(order.line.sku, order.line.product_revision) &&
      (access.readiness ||
        access.runRead ||
        access.dispatch ||
        order.line.shipment_terms === 'ship-complete')
    );
  }

  toggleExecution(order: Order) {
    if (!this.canOpenExecution(order)) return;
    if (this.executionOrder()?.id === order.id) {
      this.executionSelection.set(null);
      return;
    }
    this.executionSelection.set({ order, context: this.api.scopedContext() });
    afterNextRender(
      () => {
        if (this.executionOrder()?.id === order.id)
          this.executionHeading()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  async create() {
    const access = this.currentAccess();
    const customer = this.draftCustomer();
    const product = this.products()[this.productIndex];
    if (
      !access ||
      this.saving() ||
      this.saved() ||
      !this.api.canCreateSalesDraft()
    )
      return;
    this.termsInvalid.set(false);
    if (
      !customer ||
      !product ||
      !/^(?:[1-9][0-9]{0,2}|1000)$/.test(this.pieces)
    ) {
      this.formMessage.set('salesInvalid');
      return;
    }
    if (this.shipComplete && (!this.canChooseTerms() || this.pieces !== '10')) {
      this.termsInvalid.set(true);
      return;
    }
    const input = {
      customer_id: customer.id,
      sku: product.sku,
      product_revision: product.revision,
      pieces: this.pieces,
      ...(this.shipComplete
        ? { shipment_terms: 'ship-complete' as const }
        : {}),
    };
    const identity = JSON.stringify(input);
    if (this.command?.identity !== identity)
      this.command = { identity, id: crypto.randomUUID() };
    this.saving.set(true);
    this.formMessage.set('busy');
    try {
      const draft = await saveSalesDraft(access.headers, access.signal, {
        ...input,
        id: this.command.id,
      });
      if (this.currentAccess() === access) {
        this.saved.set(draft);
        this.formMessage.set(null);
        if (!this.confirmationPending() && !this.reviewOrder())
          void this.moreOrders();
      }
    } catch (error) {
      if (!access.signal.aborted)
        this.formMessage.set(
          error instanceof SalesHttpError && error.status === 422
            ? 'salesInvalid'
            : this.isDenied(error)
              ? 'salesWriteDenied'
              : 'unavailable',
        );
    } finally {
      if (!access.signal.aborted) this.saving.set(false);
    }
  }

  protected revealReviewStatus(button: HTMLButtonElement) {
    // Reveal the rendered status first. TableScroll then reveals the focused
    // button, which takes precedence if the viewport cannot fit both.
    if (button.matches(':focus-visible'))
      button
        .closest('tr')
        ?.querySelector('erp-status-label')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  review(order: Order) {
    if (
      this.confirmationPending() ||
      !this.currentAccess() ||
      order.status !== 'draft' ||
      !this.api.canConfirmSales()
    )
      return;
    if (this.reviewOrder()?.id !== order.id)
      this.confirmationId = crypto.randomUUID();
    this.confirmedOrder.set(null);
    this.confirmationMessage.set(null);
    this.reviewOrder.set(order);
  }

  cancelReview() {
    this.confirmationId = undefined;
    this.reviewOrder.set(null);
    this.confirmationMessage.set(null);
  }

  async confirm() {
    const order = this.reviewOrder();
    const command_id = this.confirmationId;
    const access = this.currentAccess();
    if (
      !order ||
      !command_id ||
      !access ||
      this.confirmationPending() ||
      !this.api.canConfirmSales()
    )
      return;
    this.confirmationPending.set(true);
    this.confirmationMessage.set('busy');
    try {
      const confirmed = await confirmSalesOrder(
        access.headers,
        access.signal,
        order,
        command_id,
      );
      if (this.currentAccess() === access) {
        // Cancel an older page request so it cannot overwrite the updated row.
        this.orderLoad?.abort();
        this.orders.update((page) => ({
          ...page,
          items: page.items.map((item) =>
            item.kind === 'legacy' && item.order.id === confirmed.id
              ? { ...item, order: confirmed }
              : item,
          ),
        }));
        this.listMessage.set(null);
        this.cancelReview();
        this.confirmedOrder.set(confirmed);
      }
    } catch (error) {
      if (!access.signal.aborted) {
        this.confirmationMessage.set(
          error instanceof SalesHttpError && error.status === 409
            ? 'salesConfirmationStale'
            : this.isDenied(error)
              ? 'salesWriteDenied'
              : 'unavailable',
        );
      }
    } finally {
      if (!access.signal.aborted) this.confirmationPending.set(false);
    }
  }
}
