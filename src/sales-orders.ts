import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  LucideArrowRight,
  LucideCheck,
  LucideClipboardCheck,
  LucideListChecks,
  LucidePlus,
  LucideSave,
  LucideSearch,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { ExecutionPreview, isPreviewProduct } from './execution-preview-api';
import type { Message } from './messages';
import type { PartnerReference } from './partner-api';
import { readPartialOrder, type PartialOrder } from './partial-order-api';
import { Preferences } from './preferences';
import { ProductionExecution } from './production-execution';
import { runPins } from './production-run-ref';
import {
  confirmSalesOrder,
  fetchSalesJson,
  listLegacySalesOrders,
  listSalesOrders,
  saveSalesDraft,
  salesFilters,
  SalesHttpError,
  salesOrdersRoute,
  validSalesFilter,
  type SalesFilter,
  type SalesOrder as Order,
  type SalesPage,
} from './sales-api';
import { SalesCustomerSearch } from './sales-customer-search';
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
    LucideSearch,
    LucideRefreshCw,
    LucideX,
    Feedback,
    ListPanel,
    PageHeading,
    StatusLabel,
    ProductionExecution,
    SalesDispatch,
    SalesCustomerSearch,
    TableScroll,
  ],
  template: `
    <erp-page-heading
      [title]="t()('salesOrders')"
      [description]="t()('salesIntro')"
    />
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
                {{ t()('salesSaved') }}: {{ order.currency }} {{ order.total }}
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
      <section
        erpListPanel
        headingId="sales-saved-orders"
        [title]="t()('salesSavedOrders')"
      >
        <form (ngSubmit)="searchOrders()">
          <div class="filter-bar">
            <div>
              <label for="sales-search-field">{{
                t()('salesSearchField')
              }}</label>
              <select id="sales-search-field" [formControl]="filterField">
                @for (field of filterFields; track field) {
                  <option [value]="field">
                    {{ t()(filterLabels[field]) }}
                  </option>
                }
              </select>
            </div>
            <div>
              <label for="sales-search-value">{{
                t()('salesExactValue')
              }}</label>
              <input
                id="sales-search-value"
                [formControl]="filterValue"
                aria-describedby="sales-search-help"
              />
            </div>
            <div class="actions">
              <button
                type="submit"
                class="primary"
                [disabled]="confirmationPending()"
              >
                <svg lucideSearch aria-hidden="true"></svg
                >{{ t()('salesFindOrders') }}
              </button>
              <button
                type="button"
                (click)="browseOrders()"
                [disabled]="confirmationPending()"
              >
                <svg lucideX aria-hidden="true"></svg
                >{{ t()('salesBrowseOrders') }}
              </button>
            </div>
          </div>
          <small id="sales-search-help">{{ t()('salesExactHelp') }}</small>
        </form>
        <erp-sales-customer-search
          fieldId="sales-directory-customer-query"
          [disabled]="confirmationPending()"
          (selected)="findCustomerOrders($event)"
        />
        @if (appliedFilter(); as filter) {
          <p class="sales-reference">
            {{ t()(filterLabels[filter.field]) }}: {{ filter.value }}
            @if (appliedCustomer(); as name) {
              · {{ name }}
            }
          </p>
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
        @if (partialMatch(); as order) {
          <p>
            <a
              [routerLink]="[salesOrdersRoute, order.id]"
              [queryParams]="orderScope()"
            >
              {{ order.orderNumber ?? t()('salesUnnumberedDraft') }}
            </a>
            · {{ order.customer.name }} · {{ t()('partialDelivery') }}
          </p>
        }
        @if (orders().items.length) {
          <erp-table-scroll labelledBy="sales-saved-orders">
            <table class="workspace-table" aria-labelledby="sales-saved-orders">
              <thead>
                <tr>
                  <th scope="col" class="customer-column">
                    {{ t()('customer') }}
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
                @for (order of orders().items; track order.id) {
                  <tr>
                    <th scope="row">
                      @if (order.orderNumber && orderScope(); as scope) {
                        <a
                          class="order-number"
                          [routerLink]="[salesOrdersRoute, order.id]"
                          [queryParams]="scope"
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
                      <small class="technical-id">
                        @if (!order.orderNumber && orderScope(); as scope) {
                          <a
                            [routerLink]="[salesOrdersRoute, order.id]"
                            [queryParams]="scope"
                            >{{ order.id }}</a
                          >
                        } @else {
                          {{ order.id }}
                        }
                      </small>
                    </th>
                    <td>
                      @if (order.line.name) {
                        {{ order.line.name }} ·
                      }
                      {{ order.line.sku }} ({{ order.line.product_revision }})
                    </td>
                    <td class="quantity">
                      {{ order.line.pieces }} {{ order.line.unit }}
                    </td>
                    <td class="total">
                      {{ order.currency }} {{ order.total }}
                    </td>
                    <td class="status" #statusCell>
                      <erp-status-label
                        [tone]="
                          order.status === 'confirmed' ? 'success' : 'neutral'
                        "
                      >
                        {{
                          t()(
                            order.status === 'confirmed'
                              ? 'salesStatusConfirmed'
                              : 'salesStatusDraft'
                          )
                        }}
                      </erp-status-label>
                    </td>
                    @if (showActions()) {
                      <td>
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
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
        @if (orders().next_after; as cursor) {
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
        @if (canOpenExecution(order)) {
          <section
            id="sales-execution"
            aria-labelledby="sales-execution-heading"
          >
            <h2 #executionHeading id="sales-execution-heading" tabindex="-1">
              {{ preview.texts().details }} · {{ order.customer.name }}
            </h2>
            <p>
              {{ orderReference(order) }} · {{ order.line.sku }}/{{
                order.line.product_revision
              }}
              · {{ order.line.pieces }} {{ order.line.unit }}
            </p>
            @if (preview.access()?.readiness || preview.access()?.runRead) {
              <h3>{{ preview.texts().heading }}</h3>
              @for (sku of runPins; track sku) {
                <erp-production-execution
                  [orderId]="order.id"
                  [lineId]="order.line.id"
                  [sku]="sku"
                />
              }
            }
            @if (
              preview.access()?.dispatch ||
              order.line.shipment_terms === 'ship-complete'
            ) {
              <erp-sales-dispatch
                [orderId]="order.id"
                [lineId]="order.line.id"
              />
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
          <p>
            {{ order.customer.name }} · {{ order.line.pieces }}
            {{ order.line.unit }} × {{ order.line.sku }} · {{ order.currency }}
            {{ order.total }}
          </p>
          <p>
            @if (order.line.name; as name) {
              {{ name }} ·
            }
            {{ t()('salesUnitPrice') }}: {{ order.currency }}
            {{ order.line.unit_price }}
          </p>
          <p>{{ t()('salesConfirmationHelp') }}</p>
          @if (
            preview.enabled() && order.line.shipment_terms === 'ship-complete'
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
      @if (api.canCreateSalesDraft()) {
        <ng-container [ngTemplateOutlet]="draftForm" />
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
      .sales-reference {
        overflow-wrap: anywhere;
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
  protected readonly isArticleId = isArticleId;
  protected readonly orderScope = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly goals = inject(WorkspaceGoalNavigation);
  readonly preview = inject(ExecutionPreview);
  readonly runPins = runPins;
  readonly t = inject(Preferences).t;
  readonly customers = signal<Customer[]>([]);
  protected readonly discoveredCustomer = signal<PartnerReference | null>(null);
  readonly products = signal<Product[]>([]);
  readonly nextCustomer = signal<string | null>(null);
  readonly orders = signal<SalesPage>({ items: [], next_after: null });
  protected readonly partialMatch = signal<PartialOrder | null>(null);
  protected readonly filterLabels = salesFilters;
  protected readonly filterFields = Object.keys(
    salesFilters,
  ) as SalesFilter['field'][];
  protected readonly filterField = new FormControl<SalesFilter['field']>(
    'order_number',
    { nonNullable: true },
  );
  protected readonly filterValue = new FormControl('', { nonNullable: true });
  protected readonly appliedFilter = signal<SalesFilter | null>(null);
  protected readonly appliedCustomer = signal<string | null>(null);
  protected readonly legacyList = signal(false);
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
      this.orders().items.some((order) => this.canOpenExecution(order)),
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
  private after?: string;

  constructor() {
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
      this.orders.set({ items: [], next_after: null });
      this.partialMatch.set(null);
      this.executionSelection.set(null);
      this.newDraft();
      this.cancelReview();
      this.confirmationPending.set(false);
      this.confirmedOrder.set(null);
      this.appliedFilter.set(null);
      this.appliedCustomer.set(null);
      this.filterField.reset();
      this.filterValue.reset();
      this.legacyList.set(false);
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
        else void this.moreOrders();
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

  protected orderReference(order: Order) {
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
      this.orders.set({ items: [], next_after: null });
      this.partialMatch.set(null);
      this.appliedFilter.set(null);
      this.appliedCustomer.set(null);
      this.legacyList.set(false);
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

  async moreOrders(cursor?: string) {
    const access = this.currentAccess();
    if (!access) return;
    this.orderLoad?.abort();
    this.orderLoad = new AbortController();
    const signal = AbortSignal.any([access.signal, this.orderLoad.signal]);
    const filter = this.appliedFilter();
    this.after = cursor;
    this.cancelReview();
    this.executionSelection.set(null);
    this.orders.set({ items: [], next_after: null });
    this.partialMatch.set(null);
    this.legacyList.set(false);
    this.listMessage.set('busy');
    try {
      const result = await listSalesOrders(
        access.headers,
        signal,
        filter,
        cursor,
      );
      if (signal.aborted || this.currentAccess() !== access) return;
      if (result.kind === 'unsupported' && filter) {
        this.listMessage.set('salesSearchUnavailable');
        return;
      }
      if (result.kind === 'denied' || result.kind === 'unavailable') {
        this.listMessage.set(
          result.kind === 'denied' ? 'salesReadRequired' : 'unavailable',
        );
        return;
      }
      const page =
        result.kind === 'ready'
          ? result.page
          : await listLegacySalesOrders(access.headers, signal, cursor);
      if (signal.aborted || this.currentAccess() !== access) return;
      this.legacyList.set(result.kind === 'unsupported');
      this.orders.set(page);
      if (filter?.field === 'order_id' && !page.items.length && !cursor) {
        // The Sales directory deliberately excludes the separately stored partial orders.
        const partial = await readPartialOrder(
          filter.value,
          access.headers,
          signal,
        );
        if (signal.aborted || this.currentAccess() !== access) return;
        if (partial.kind === 'ok') {
          this.partialMatch.set(partial.value);
          this.listMessage.set(null);
          return;
        }
        if (partial.kind !== 'missing') {
          this.listMessage.set(
            partial.kind === 'denied' ? 'salesReadRequired' : 'unavailable',
          );
          return;
        }
      }
      this.listMessage.set(
        page.items.length ? null : filter ? 'salesNoMatches' : 'salesNoOrders',
      );
    } catch (error) {
      if (!signal.aborted && this.currentAccess() === access)
        this.listMessage.set(
          this.isDenied(error) ? 'salesReadRequired' : 'unavailable',
        );
    }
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
            item.id === confirmed.id ? confirmed : item,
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
