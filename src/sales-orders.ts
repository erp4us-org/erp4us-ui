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
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Location, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowRight,
  LucideCheck,
  LucideClipboardCheck,
  LucideListChecks,
  LucidePlus,
  LucideSave,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { ExecutionPreview, isPreviewProduct } from './execution-preview-api';
import { FilterBar } from './filter-bar';
import type { Message } from './messages';
import type { PartnerReference } from './partner-api';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { status } from './values';
import { ProductionExecution } from './production-execution';
import { runPins } from './production-run-ref';
import {
  confirmSalesOrder,
  fetchSalesJson,
  saveSalesDraft,
  salesFilters,
  SalesHttpError,
  salesOrdersRoute,
  validSalesFilter,
  type SalesFilter,
  type SalesOrder as Order,
  priceBasis,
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
import { TableScroll } from './table-scroll';
import { recordScopeQuery } from './record-links';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';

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
    cursor?: SalesDirectoryCursor;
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
    cursor?: SalesDirectoryCursor,
  ) {
    const key = crypto.randomUUID();
    this.entry = {
      key,
      scope: this.api.scopedContext(),
      filter,
      customer,
      cursor,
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
    FormsModule,
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    LucideArrowRight,
    LucideCheck,
    LucideClipboardCheck,
    LucideListChecks,
    LucidePlus,
    LucideSave,
    LucideRefreshCw,
    LucideX,
    Feedback,
    FilterBar,
    ListPanel,
    PageHeading,
    StatusLabel,
    ProductionExecution,
    SalesDispatch,
    SalesCustomerSearch,
    PartialOrderDraft,
    TableScroll,
  ],
  template: `
    <erp-page-heading
      [title]="t()('salesOrders')"
      [description]="t()('salesIntro')"
    >
      @if (canReadOrders() && api.canCreateSalesDraft() && !draftOpen()) {
        <button type="button" class="primary" (click)="openDraft()">
          <svg lucidePlus aria-hidden="true"></svg>{{ t()('salesNewDraft') }}
        </button>
      }
      @if (canReadOrders() && api.canCreateSalesDraft() && !partialOpen()) {
        <button type="button" (click)="partialOpen.set(true)">
          <svg lucidePlus aria-hidden="true"></svg>{{ t()('partialOrderNew') }}
        </button>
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
        <form class="card form-width" (ngSubmit)="create()">
          <h2>{{ t()('salesNewDraft') }}</h2>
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
              type="button"
              (click)="moreCustomers(cursor)"
              [disabled]="saving() || !!saved()"
            >
              <svg lucideArrowRight aria-hidden="true"></svg
              >{{ t()('salesNextCustomers') }}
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
          <div class="actions">
            @if (saved(); as order) {
              <p>
                {{ t()('salesSaved') }}: {{ order.currency }}
                {{ money(order.total) }}
              </p>
              @if (isArticleId(order.id) && orderScope(); as scope) {
                <a
                  [routerLink]="[salesOrdersRoute, order.id]"
                  [queryParams]="scope"
                >
                  {{ t()('salesOpenOrder') }}
                </a>
              }
              <button type="button" (click)="newDraft()">
                <svg lucidePlus aria-hidden="true"></svg
                >{{ t()('salesNewDraft') }}
              </button>
            } @else {
              <button
                type="submit"
                class="primary"
                [disabled]="saving() || !draftCustomer() || !products().length"
              >
                <svg lucideSave aria-hidden="true"></svg
                >{{ t()('salesSaveDraft') }}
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
      <section
        erpListPanel
        headingId="sales-saved-orders"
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
        <div>
          <erp-feedback
            [tone]="retryable ? 'error' : 'neutral'"
            [message]="message ? t()(message) : ''"
          />
          @if (retryable) {
            <button
              type="button"
              (click)="retryOrders()"
              [disabled]="confirmationPending()"
            >
              <svg lucideRefreshCw aria-hidden="true"></svg
              >{{ t()('salesRetryList') }}
            </button>
          }
        </div>
        @if (orders().items.length) {
          <erp-table-scroll labelledBy="sales-saved-orders">
            <table class="workspace-table" aria-labelledby="sales-saved-orders">
              <thead>
                <tr>
                  <th scope="col" class="customer-column">
                    {{ t()('salesOrderNumber') }} · {{ t()('customer') }}
                  </th>
                  <th scope="col" class="product-column">
                    {{ t()('planningProduct') }}
                  </th>
                  <th scope="col" class="quantity">
                    {{ t()('planningPieces') }}
                  </th>
                  <th scope="col" class="total-column">
                    {{ t()('salesOrderTotal') }}
                  </th>
                  <th scope="col" class="status-column">
                    {{ t()('salesOrderStatus') }}
                  </th>
                  @if (showActions()) {
                    <th scope="col" class="actions-column">
                      {{ t()('salesActions') }}
                    </th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (
                  row of orders().items;
                  track row.kind + ':' + row.order.id
                ) {
                  @let order = row.order;
                  @let scope = directoryOrderScope(row);
                  <tr>
                    <th scope="row">
                      @if (order.orderNumber && scope) {
                        <a
                          class="order-number"
                          [routerLink]="[salesOrdersRoute, order.id]"
                          [queryParams]="scope"
                          (click)="rememberDirectory()"
                          >{{ order.orderNumber }}</a
                        >
                      } @else {
                        <small class="number-status">{{
                          orderReference(order)
                        }}</small>
                      }
                      <div>
                        {{ order.customer.name }} ·
                        <span class="customer-code">{{
                          order.customer.code
                        }}</span>
                      </div>
                      @if (row.kind === 'partial-delivery') {
                        <small>{{ t()('partialDelivery') }}</small>
                      }
                      @if (!order.orderNumber) {
                        <!-- Without an order number the ID is the only reference. -->
                        <small class="technical-id">
                          @if (scope) {
                            <a
                              [routerLink]="[salesOrdersRoute, order.id]"
                              [queryParams]="scope"
                              (click)="rememberDirectory()"
                              >{{ order.id }}</a
                            >
                          } @else {
                            {{ order.id }}
                          }
                        </small>
                      }
                    </th>
                    @if (row.kind === 'legacy' && row.order.line; as line) {
                      <td>
                        @if (line.name) {
                          {{ line.name }} ·
                        }
                        {{ line.sku
                        }}{{
                          line.product_revision
                            ? ' (' + line.product_revision + ')'
                            : ''
                        }}
                      </td>
                      <td class="quantity">
                        {{ line.pieces }} {{ line.unit }}
                      </td>
                      <td class="total">
                        {{ row.order.currency }} {{ money(row.order.total) }}
                      </td>
                    } @else if (row.kind === 'legacy') {
                      <td colspan="2">
                        <ul class="partial-directory-lines">
                          @for (line of row.order.lines; track line.id) {
                            <li>
                              {{ line.sku
                              }}{{
                                line.product_revision
                                  ? ' (' + line.product_revision + ')'
                                  : ''
                              }}
                              · {{ line.pieces }} {{ line.unit }}
                            </li>
                          }
                        </ul>
                      </td>
                      <td class="total">
                        {{ row.order.currency }} {{ money(row.order.total) }}
                      </td>
                    } @else {
                      <td colspan="2">
                        <ul class="partial-directory-lines">
                          @for (line of row.order.lines; track line.id) {
                            <li>
                              {{ line.sku
                              }}{{
                                line.product_revision
                                  ? ' (' + line.product_revision + ')'
                                  : ''
                              }}
                              · {{ line.pieces }} {{ line.unit }}
                            </li>
                          }
                        </ul>
                      </td>
                      <td class="total">
                        @if (row.total; as total) {
                          EUR {{ money(total) }}
                        } @else {
                          {{ t()('salesTotalUnavailable') }}
                        }
                      </td>
                    }
                    <td class="status" #statusCell>
                      <erp-status-label
                        [tone]="
                          order.status === 'confirmed'
                            ? 'success'
                            : order.status === 'cancelled'
                              ? 'warning'
                              : 'neutral'
                        "
                      >
                        {{ t()(salesStatus('salesOrder', order.status).label) }}
                      </erp-status-label>
                    </td>
                    @if (showActions()) {
                      <td>
                        @if (row.kind === 'legacy') {
                          @let order = row.order;
                          @if (
                            order.status === 'draft' && api.canConfirmSales()
                          ) {
                            <button
                              type="button"
                              #reviewButton
                              (focus)="
                                revealReviewStatus(reviewButton, statusCell)
                              "
                              (click)="review(order)"
                              [disabled]="confirmationPending()"
                            >
                              <svg lucideClipboardCheck aria-hidden="true"></svg
                              >{{ t()('salesReviewConfirmation') }}
                            </button>
                          }
                          @if (
                            order.status === 'confirmed' &&
                            order.line &&
                            api.canReadReservation()
                          ) {
                            <a
                              [routerLink]="[
                                '/sales/orders',
                                order.id,
                                'reservations',
                                order.line.id,
                              ]"
                              [queryParams]="orderScope()"
                              >{{ t()('reservationLink') }}</a
                            >
                          }
                          @if (canOpenExecution(order)) {
                            <button
                              type="button"
                              data-testid="execution-details-open"
                              [attr.aria-expanded]="
                                executionOrder()?.id === order.id
                              "
                              [attr.aria-controls]="
                                executionOrder()?.id === order.id
                                  ? 'sales-execution'
                                  : null
                              "
                              (click)="toggleExecution(order)"
                            >
                              <svg lucideListChecks aria-hidden="true"></svg
                              >{{ preview.texts().details }}
                            </button>
                          }
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
        @if (orders().next; as cursor) {
          <div class="actions">
            <button
              type="button"
              (click)="moreOrders(cursor)"
              [disabled]="confirmationPending()"
            >
              <svg lucideArrowRight aria-hidden="true"></svg
              >{{ t()('nextPage') }}
            </button>
          </div>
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
              {{ line.pieces }} {{ line.unit }}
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
          class="card form-width"
          aria-labelledby="sales-confirm-heading"
        >
          <h2 id="sales-confirm-heading">
            {{ t()('salesReviewConfirmation') }}
          </h2>
          @if (order.line; as line) {
            <p>
              {{ order.customer.name }} · {{ line.pieces }} {{ line.unit }} ×
              {{ line.sku }} · {{ order.currency }}
              {{ money(order.total) }}
            </p>
            <p>
              @if (line.name; as name) {
                {{ name }} ·
              }
              {{ t()('salesUnitPrice') }}: {{ order.currency }}
              {{ unitPrice(line.unit_price) }}{{ priceBasis(line.price_per) }}
            </p>
          } @else {
            <p>
              {{ order.customer.name }} · {{ order.currency }}
              {{ money(order.total) }}
            </p>
            <ul>
              @for (line of order.lines; track line.id) {
                <li>
                  {{ line.pieces }} {{ line.unit }} × {{ line.sku }}
                  @if (line.name; as name) {
                    · {{ name }}
                  }
                  · {{ t()('salesUnitPrice') }}: {{ order.currency }}
                  {{ unitPrice(line.unit_price)
                  }}{{ priceBasis(line.price_per) }}
                  @if (line.discount_percent; as discount) {
                    · {{ t()('quotationLineDiscount') }} {{ discount }} %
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
          <div class="actions">
            <button
              type="button"
              class="primary"
              (click)="confirm()"
              [disabled]="confirmationPending()"
            >
              <svg lucideCheck aria-hidden="true"></svg
              >{{ t()('salesConfirm') }}
            </button>
            <button
              type="button"
              (click)="cancelReview()"
              [disabled]="confirmationPending()"
            >
              <svg lucideX aria-hidden="true"></svg
              >{{ t()('salesCancelReview') }}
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
      .workspace-table {
        --table-cell-inline: var(--space-2);
      }
      .customer-column {
        min-inline-size: 14rem;
      }
      .product-column {
        min-inline-size: 9rem;
      }
      .total-column {
        min-inline-size: 8rem;
      }
      .status-column {
        min-inline-size: 6rem;
      }
      .actions-column {
        min-inline-size: 10rem;
      }
      .quantity,
      .total,
      .status,
      td button {
        white-space: nowrap;
      }
      td button {
        padding-inline: var(--table-cell-inline);
      }
      td :is(button, a) {
        scroll-margin: var(--space-2);
      }
      th[scope='row'] {
        line-height: 1.3;
        padding-block: var(--space-1);
      }
      .order-number {
        display: block;
      }
      .customer-code,
      .number-status,
      .technical-id {
        font-weight: normal;
      }
      .number-status,
      .technical-id {
        margin-block-start: 0;
      }
      .partial-directory-lines {
        margin: 0;
        padding-inline-start: var(--space-4);
      }
      .shipment-terms {
        width: auto;
      }
    `,
  ],
})
export class SalesOrders {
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
  private readonly moneyFormat = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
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
      this.customerSearch()?.find(text);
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
  readonly showActions = computed(
    () =>
      this.api.canConfirmSales() ||
      this.api.canReadReservation() ||
      this.orders().items.some(
        (row) => row.kind === 'legacy' && this.canOpenExecution(row.order),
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
  private after?: SalesDirectoryCursor;

  protected readonly draftOpen = signal(false);
  protected readonly partialOpen = signal(false);

  protected openDraft() {
    this.draftOpen.set(true);
    setTimeout(() =>
      document.getElementById('sales-draft-customer-query')?.focus(),
    );
  }

  // Owner amounts are validated two-decimal strings; format for the active language.
  money(amount: string) {
    return this.moneyFormat().format(Number(amount));
  }

  // Exact unit prices keep up to six decimals (erp4us#648).
  protected readonly priceBasis = priceBasis;
  protected unitPrice(amount: string) {
    return new Intl.NumberFormat(this.preferences.locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    }).format(Number(amount));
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
      this.after = undefined;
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
          const { filter, customer, cursor } = restored;
          if (filter) {
            this.filterField.setValue(filter.field);
            this.filterValue.setValue(filter.value);
          }
          this.appliedFilter.set(filter);
          this.appliedCustomer.set(customer);
          void this.moreOrders(cursor);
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
        this.after,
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
    void this.moreOrders(this.after);
  }

  async moreOrders(cursor?: SalesDirectoryCursor) {
    const access = this.currentAccess();
    if (!access) return;
    this.orderLoad?.abort();
    this.orderLoad = new AbortController();
    const signal = AbortSignal.any([access.signal, this.orderLoad.signal]);
    const filter = this.appliedFilter();
    this.after = cursor;
    this.cancelReview();
    this.executionSelection.set(null);
    this.orders.set({ items: [], next: null });
    this.directorySource.set(null);
    this.listMessage.set('busy');
    const result = await readSalesDirectory(
      access.headers,
      signal,
      filter,
      cursor,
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

  protected revealReviewStatus(
    button: HTMLButtonElement,
    statusCell: HTMLTableCellElement,
  ) {
    // Reveal the rendered status first. TableScroll then reveals the focused
    // button, which takes precedence if the viewport cannot fit both.
    if (button.matches(':focus-visible')) {
      statusCell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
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
