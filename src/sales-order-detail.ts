import {
  DestroyRef,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideClipboardList,
  LucideFileText,
  LucidePackageCheck,
  LucideRefreshCw,
  LucideTruck,
} from '@lucide/angular';
import { ArticleApi, isArticleId, salesOrderRead } from './article-api';
import { MasterDataGlossary } from './master-data-glossary';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import { admissionRead } from './order-admission-api';
import { OrderSupply } from './order-supply';
import { PartialFulfillment } from './partial-fulfillment';
import { readPartialOrder, type PartialOrder } from './partial-order-api';
import { Preferences } from './preferences';
import { status } from './values';
import { partnerRead, partnersRoute } from './partner-api';
import { ProcessStrip, type ProcessStage } from './process-strip';
import { FactGrid } from './record-layout';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
  shipmentLookupRoute,
} from './record-links';
import { ExecutionPreview } from './execution-preview-api';
import {
  readSalesOrderDetail,
  salesAllocationSegment,
  salesOrderKindParam,
  salesOrdersRoute,
  readSalesOrderPdf,
  type SalesOrderKind,
  priceBasis,
} from './sales-api';
import { openPdfBlob } from './owner-pdf';
import { SalesOrderActions, type ActionOrder } from './sales-order-actions';
import { OrderPurchasing } from './order-purchasing';
import { OrderShipping } from './order-shipping';
import { orderShippingGrants, type Shipment } from './order-shipping-api';
import { orderPurchasingGrants } from './order-purchasing-api';
import { TableScroll } from './table-scroll';
import { Feedback, PageHeading, Section, StatusLabel } from './ui';

type ReadResult =
  | Awaited<ReturnType<typeof readSalesOrderDetail>>
  | { kind: 'partial'; order: PartialOrder };

@Component({
  imports: [
    BusinessDocuments,
    Feedback,
    LucideFileText,
    LucidePackageCheck,
    LucideRefreshCw,
    PageHeading,
    FactGrid,
    OrderSupply,
    PartialFulfillment,
    ProcessStrip,
    RouterLink,
    Section,
    StatusLabel,
    OrderPurchasing,
    OrderShipping,
    SalesOrderActions,
    TableScroll,
  ],
  template: `
    <erp-page-heading
      [title]="orderReference() || t()('salesOrderDetail')"
      [description]="
        order()?.customer.name ??
        partialOrder()?.customer.name ??
        t()('salesOrderDetailIntro')
      "
    />
    <erp-process-strip
      [label]="t()('salesNavigation')"
      [parent]="parent()"
      [stages]="stages()"
      current="order"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (status === 'salesOrderUnavailable') {
        <button type="button" (click)="retryRead()">
          <svg lucideRefreshCw aria-hidden="true"></svg>
          {{ t()('salesRetryOrder') }}
        </button>
      }
    }
    @if (order(); as saved) {
      <erp-fact-grid>
        <section class="card" aria-labelledby="sales-order-status">
          <h2 id="sales-order-status">
            {{ t()('salesOrderStatus') }}:
            <erp-status-label
              [tone]="
                saved.status === 'confirmed'
                  ? 'success'
                  : saved.status === 'cancelled'
                    ? 'warning'
                    : 'neutral'
              "
            >
              {{ t()(salesStatus('salesOrder', saved.status).label) }}
            </erp-status-label>
          </h2>
          <dl class="entity-details">
            <dt>{{ t()('customer') }}</dt>
            <dd>
              @let customerLink = partnerLink(saved.customer.id);
              @if (customerLink) {
                <a [routerLink]="customerLink" [queryParams]="partnerScope()">{{
                  saved.customer.name
                }}</a>
              } @else {
                {{ saved.customer.name }}
              }
              <span class="code">{{ saved.customer.code }}</span>
            </dd>
            <dt>{{ t()('salesDeliveryDate') }}</dt>
            <dd>
              {{
                saved.deliveryDate
                  ? dateFormat().format(dateValue(saved.deliveryDate))
                  : t()('salesNoDeliveryDate')
              }}
            </dd>
            @if (saved.discount || saved.lines.length > 1) {
              <dt>{{ t()('quotationSubtotal') }}</dt>
              <dd>
                {{ saved.currency }} {{ priceFormat().format(+saved.subtotal) }}
              </dd>
            }
            @if (saved.discount; as discount) {
              <dt>
                {{ t()('quotationDocumentDiscount') }}
                ({{ percentFormat().format(+discount.percent) }} %)
              </dt>
              <dd>
                − {{ saved.currency }}
                {{ priceFormat().format(+discount.amount) }}
              </dd>
            }
            <dt>{{ t()('salesOrderTotal') }}</dt>
            <dd class="total">
              {{ saved.currency }} {{ priceFormat().format(+saved.total) }}
            </dd>
          </dl>
          @if (saved.cancellation; as cancellation) {
            <h3>{{ t()('salesCancellation') }}</h3>
            <dl class="entity-details">
              <dt>{{ t()('salesCancellationReason') }}</dt>
              <dd class="reason">{{ cancellation.reason }}</dd>
              <dt>{{ t()('salesCancelledAt') }}</dt>
              <dd>
                {{ timeFormat().format(timeValue(cancellation.cancelledAt)) }}
              </dd>
            </dl>
          }
          @if (actionOrder(); as editable) {
            <erp-sales-order-actions [order]="editable" (saved)="retryRead()" />
          }
          @if (saved.status !== 'draft') {
            <div class="actions">
              <button
                type="button"
                (click)="openPdf(saved.id)"
                [disabled]="pdfBusy()"
              >
                <svg lucideFileText aria-hidden="true"></svg
                >{{ t()('salesOrderOpenPdf') }}
              </button>
            </div>
            <erp-feedback
              [tone]="pdfMessage() === 'busy' ? 'neutral' : 'error'"
              [message]="pdfMessage() ? t()(pdfMessage()!) : ''"
            />
          }
          @if (allocationLink(); as allocation) {
            <p class="next-step">
              <a [routerLink]="allocation" [queryParams]="allocationScope()"
                ><svg lucidePackageCheck aria-hidden="true"></svg
                >{{ t()('admissionTitle') }}</a
              >
            </p>
          }
        </section>
        @if (saved.line; as line) {
          <section class="card" aria-labelledby="sales-order-line">
            <h2 id="sales-order-line">{{ t()('salesOrderLine') }}</h2>
            <dl class="entity-details">
              <dt>{{ t()('planningProduct') }}</dt>
              <dd>
                @if (line.name) {
                  {{ line.name }}
                  <br />
                }
                <span class="code"
                  >{{ line.sku
                  }}{{
                    line.product_revision ? ' / ' + line.product_revision : ''
                  }}</span
                >
              </dd>
              <dt>{{ t()('planningPieces') }}</dt>
              <dd>
                {{ piecesFormat().format(+line.pieces) }}
                {{ line.unit }}
              </dd>
              <dt>{{ t()('salesUnitPrice') }}</dt>
              <dd>
                {{ saved.currency }}
                {{ unitPriceFormat().format(+line.unit_price)
                }}{{ priceBasis(line.price_per) }}
              </dd>
              @if (line.discount_percent; as discount) {
                <dt>{{ t()('quotationLineDiscount') }}</dt>
                <dd>{{ percentFormat().format(+discount) }} %</dd>
              }
            </dl>
          </section>
        }
      </erp-fact-grid>
      @if (!saved.line) {
        <section class="card" aria-labelledby="sales-order-lines">
          <h2 id="sales-order-lines">{{ t()('salesOrderLines') }}</h2>
          <erp-table-scroll labelledBy="sales-order-lines">
            <table class="workspace-table" aria-labelledby="sales-order-lines">
              <thead>
                <tr>
                  <th scope="col">{{ t()('planningProduct') }}</th>
                  <th scope="col" class="number">
                    {{ t()('planningPieces') }}
                  </th>
                  <th scope="col" class="number">
                    {{ t()('salesUnitPrice') }}
                  </th>
                  <th scope="col" class="number">
                    {{ t()('quotationLineDiscount') }}
                  </th>
                  <th scope="col" class="number">
                    {{ t()('quotationLineNet') }}
                  </th>
                  @if (lineLinks()) {
                    <th scope="col">{{ t()('salesOrderLineFollowUp') }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (line of saved.lines; track $index) {
                  <tr>
                    <th scope="row">
                      @if (line.name) {
                        {{ line.name }}
                        <br />
                      }
                      <span class="code"
                        >{{ line.sku
                        }}{{
                          line.product_revision
                            ? ' / ' + line.product_revision
                            : ''
                        }}</span
                      >
                    </th>
                    <td class="number">
                      {{ piecesFormat().format(+line.pieces) }} {{ line.unit }}
                    </td>
                    <td class="number">
                      {{ saved.currency }}
                      {{ unitPriceFormat().format(+line.unit_price)
                      }}{{ priceBasis(line.price_per) }}
                    </td>
                    <td class="number">
                      {{
                        line.discount_percent
                          ? percentFormat().format(+line.discount_percent) +
                            ' %'
                          : '–'
                      }}
                    </td>
                    <td class="number">
                      @if (line.net) {
                        {{ saved.currency }}
                        {{ priceFormat().format(+line.net) }}
                      } @else {
                        –
                      }
                    </td>
                    @if (lineLinks(); as links) {
                      <td>
                        @if (line.id) {
                          <span class="line-links">
                            @if (links.reservation) {
                              <a
                                [routerLink]="[
                                  salesOrdersRoute,
                                  saved.id,
                                  'reservations',
                                  line.id,
                                ]"
                                [queryParams]="links.reservation"
                                >{{ t()('reservationLink') }}</a
                              >
                            }
                            @if (links.shipment) {
                              <a
                                [routerLink]="[
                                  shipmentLookupRoute,
                                  saved.id,
                                  line.id,
                                ]"
                                [queryParams]="scopeQuery()"
                                >{{ t()('salesShipmentLink') }}</a
                              >
                            }
                          </span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
          <p>{{ t()('salesOrderMultiLineStages') }}</p>
        </section>
      }
      @if (
        saved.status !== 'draft' && (saved.fulfillment || canReadShipping())
      ) {
        <erp-order-shipping
          [order]="saved"
          [recorded]="lastShipment()"
          (shipped)="afterShipment($event)"
        />
      }
      @if (saved.status === 'confirmed' && canReadPurchasing()) {
        <erp-order-purchasing [orderId]="saved.id" />
      }
      @if (
        saved.status === 'confirmed' && canReadSupply() && saved.line?.id;
        as lineId
      ) {
        <erp-order-supply [orderId]="saved.id" [lineId]="lineId" />
      }
      <details class="record-provenance">
        <summary>{{ t()('salesOrderId') }}</summary>
        <p>
          <code>{{ saved.id }}</code>
        </p>
      </details>
      @if (canReadDocuments()) {
        <erp-business-documents
          kind="sales-order"
          [entityId]="saved.id"
          [scope]="documentScope()"
        />
      }
    }
    @if (partialOrder(); as saved) {
      @if (saved.status === 'confirmed') {
        <erp-partial-fulfillment [order]="saved" />
      } @else {
        <erp-section [title]="t()('partialDelivery')">
          <p>{{ t()('partialDraft') }}</p>
          <ul>
            @for (line of saved.lines; track line.id) {
              <li>
                {{ line.name }} · {{ line.sku
                }}{{
                  line.product_revision ? ' / ' + line.product_revision : ''
                }}: {{ piecesFormat().format(+line.pieces) }} {{ line.unit }}
              </li>
            }
          </ul>
        </erp-section>
      }
      <details class="record-provenance">
        <summary>{{ t()('salesOrderId') }}</summary>
        <p>
          {{ saved.customer.code }} · <code>{{ saved.id }}</code>
        </p>
      </details>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    .code {
      color: var(--muted);
      white-space: nowrap;
    }
    dd .code {
      margin-inline-start: var(--space-2);
    }
    dd br + .code {
      margin-inline-start: 0;
    }
    .total {
      font-weight: 600;
    }
    .reason {
      white-space: pre-line;
    }
    .number {
      text-align: end;
      white-space: nowrap;
    }
    .line-links {
      display: inline-flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .next-step {
      margin-block: var(--space-3) 0;
    }
    .next-step a {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 600;
    }
  `,
})
export class SalesOrderDetail {
  private readonly api = inject(ArticleApi);
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  private readonly route = inject(ActivatedRoute);
  private readonly execution = inject(ExecutionPreview);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly piecesFormat = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  protected readonly priceBasis = priceBasis;
  // The Sales wire format bounds values to ten euro digits plus two cents
  // digits. Formatting back to cents preserves every supported amount.
  // Exact unit prices keep up to six decimals (erp4us#648).
  protected readonly unitPriceFormat = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      }),
  );
  protected readonly priceFormat = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
  );
  protected readonly percentFormat = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        maximumFractionDigits: 2,
      }),
  );
  protected readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }),
  );
  protected readonly timeFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
  );
  protected dateValue(date: string) {
    // A calendar date without a time zone: format it as that date in UTC.
    return new Date(`${date}T00:00:00Z`);
  }
  protected timeValue(instant: string) {
    return new Date(instant);
  }
  protected readonly salesStatus = status;
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly shipmentLookupRoute = shipmentLookupRoute;
  protected readonly pdfBusy = signal(false);
  protected readonly pdfMessage = signal<Message | null>(null);
  private pdfController: AbortController | null = null;
  protected readonly allocationScope = computed(() => {
    const grant = this.api.grant();
    return grant?.permissions.includes(admissionRead)
      ? recordScopeQuery(grant)
      : undefined;
  });
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly orderKind = computed(() =>
    salesOrderKindParam(this.query()),
  );
  private readonly scope = computed(() => {
    const kind = this.orderKind();
    return kind !== 'invalid' && this.query().keys.length === (kind ? 3 : 2)
      ? recordLinkScope(this.query())
      : 'invalid';
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const id = this.path()[2]?.path;
    const scope = this.scope();
    const kind = this.orderKind();
    if (
      !id ||
      !isArticleId(id) ||
      !scope ||
      scope === 'invalid' ||
      kind === 'invalid' ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'salesOrderSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      salesOrderRead,
    );
    if (error) return { error };
    return { id: id.toLowerCase(), kind, context: this.api.scopedContext() };
  });
  private readonly retry = signal(0);
  private readonly result = linkedSignal<
    ReturnType<SalesOrderDetail['access']>,
    ReadResult | null
  >({
    source: this.access,
    computation: () => null,
  });
  protected readonly order = computed(() => {
    const result = this.result();
    return result?.kind === 'found' ? result.order : null;
  });
  protected readonly partialOrder = computed(() => {
    const result = this.result();
    return result?.kind === 'partial' ? result.order : null;
  });
  protected readonly scopeQuery = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid'
      ? recordScopeQuery(this.api.grant())
      : undefined;
  });
  protected readonly partnerScope = computed(() =>
    this.api.grant()?.permissions.includes(partnerRead)
      ? this.scopeQuery()
      : undefined,
  );
  protected partnerLink(id: string | undefined) {
    return id && this.partnerScope() ? [partnersRoute, id] : null;
  }
  protected readonly canReadSupply = this.api.canReadReservation;
  // Procurement checks both grants again; they only show the section.
  protected readonly canReadPurchasing = computed(() => {
    const held = this.api.grant()?.permissions ?? [];
    return (
      held.includes(orderPurchasingGrants.read) &&
      held.includes(orderPurchasingGrants.reservation)
    );
  });
  protected readonly allocationLink = computed(() => {
    const order = this.order();
    return order?.allocationSource && this.allocationScope()
      ? [
          salesOrdersRoute,
          order.id,
          salesAllocationSegment,
          order.allocationSource.line,
        ]
      : null;
  });
  // Inventory checks both grants again; they only show the section.
  protected readonly canReadShipping = computed(() => {
    const held = this.api.grant()?.permissions ?? [];
    return (
      held.includes(orderShippingGrants.read) &&
      held.includes(orderShippingGrants.ship)
    );
  });
  // Sales learns a shipment from Inventory's event: read now and once more.
  private shipmentReread: ReturnType<typeof setTimeout> | undefined;
  private readonly stopReread = inject(DestroyRef).onDestroy(() =>
    clearTimeout(this.shipmentReread),
  );
  // Kept here: the re-read rebuilds the shipping section.
  protected readonly lastShipment = signal<Shipment | null>(null);
  private lastShipmentOrder: string | null = null;
  protected afterShipment(shipment: Shipment) {
    this.lastShipmentOrder = this.order()?.id ?? null;
    this.lastShipment.set(shipment);
    this.retryRead();
    clearTimeout(this.shipmentReread);
    this.shipmentReread = setTimeout(() => this.retryRead(), 2500);
  }
  // Per-line reservation and shipment for multi-line orders: both owner reads
  // are keyed by order and line, so each line opens its own record.
  protected readonly lineLinks = computed(() => {
    const order = this.order();
    if (order?.status !== 'confirmed' || order.line) return null;
    const reservation = this.canReadSupply()
      ? (this.scopeQuery() ?? null)
      : null;
    const shipment = !!this.execution.access()?.salesRead;
    return reservation || shipment ? { reservation, shipment } : null;
  });
  // Change and cancel need the owner revision and every line ID; Sales
  // decides whether the order may still change (nothing shipped).
  protected readonly actionOrder = computed<ActionOrder | null>(() => {
    const order = this.order();
    if (
      !order ||
      order.status === 'cancelled' ||
      // Sales takes no change or cancellation once something shipped.
      (order.fulfillment !== null &&
        order.fulfillment.status !== 'not_shipped') ||
      order.revision === undefined ||
      !this.scopeQuery()
    )
      return null;
    const lines = order.lines.flatMap((line) =>
      line.id
        ? [{ id: line.id, sku: line.sku, name: line.name, pieces: line.pieces }]
        : [],
    );
    return lines.length === order.lines.length
      ? {
          id: order.id,
          revision: order.revision,
          status: order.status,
          deliveryDate: order.deliveryDate,
          lines,
        }
      : null;
  });
  protected readonly parent = computed(() => ({
    label: this.t()('salesOrders'),
    route: [salesOrdersRoute],
  }));
  // The sales flow around this order. Only Sales facts set a state: the
  // order's own status. The quotation, reservation and shipment stay neutral
  // because this read does not report them.
  protected readonly stages = computed(() => {
    const t = this.t();
    const order = this.order();
    const partial = this.partialOrder();
    const status = order?.status ?? partial?.status;
    const scope = this.allocationScope();
    const stages: ProcessStage[] = [
      { id: 'quotation', label: t('stageQuotation'), icon: LucideFileText },
      {
        id: 'order',
        label: t('stageOrder'),
        icon: LucideClipboardList,
        state: status === 'confirmed' ? 'done' : status ? 'current' : undefined,
      },
      {
        id: 'reservation',
        label: t('stageReservation'),
        icon: LucidePackageCheck,
        // The line status holds reservation, plan, purchasing and receipts.
        ...(order?.status === 'confirmed' && order.line?.id && scope
          ? {
              route: [
                salesOrdersRoute,
                order.id,
                'reservations',
                order.line.id,
              ],
              queryParams: scope,
            }
          : {}),
      },
      {
        id: 'shipment',
        label: t('stageShipment'),
        icon: LucideTruck,
        // The saved dispatch is found by exact order and line.
        ...(order?.status === 'confirmed' &&
        order.line?.id &&
        this.execution.access()?.salesRead
          ? {
              route: [shipmentLookupRoute, order.id, order.line.id],
              queryParams: this.scopeQuery(),
            }
          : {}),
      },
    ];
    return stages;
  });
  protected readonly orderReference = computed(() => {
    const result = this.result();
    if (result?.kind === 'partial')
      return result.order.orderNumber ?? this.t()('salesUnnumberedDraft');
    if (result?.kind !== 'found') return '';
    if (result.order.status === 'draft')
      return this.t()('salesUnnumberedDraft');
    return (
      result.order.orderNumber ??
      this.t()(
        result.order.orderNumber === null
          ? 'salesUnnumberedLegacy'
          : 'salesNumberUnavailable',
      )
    );
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'found':
      case 'partial':
        return null;
      case 'denied':
        return 'salesReadRequired';
      case 'missing':
        return 'salesOrderMissing';
      case 'unavailable':
        return 'salesOrderUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      this.pdfController?.abort();
      this.pdfBusy.set(false);
      this.pdfMessage.set(null);
      // A shipment confirmation belongs to the order it was recorded for.
      if (this.lastShipmentOrder !== access.id) this.lastShipment.set(null);
      if (!access.id || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { id, kind } = access;
      const headers = this.api.requestHeaders();
      const { signal } = controller;
      void this.readOrder(id, kind, headers, signal).then((result) => {
        if (
          !signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  private async readOrder(
    id: string,
    kind: SalesOrderKind | null,
    headers: Record<string, string>,
    signal: AbortSignal,
  ): Promise<ReadResult> {
    if (kind !== 'partial-delivery') {
      const legacy = await readSalesOrderDetail(id, headers, signal);
      if (kind === 'legacy' || legacy.kind !== 'missing' || signal.aborted)
        return legacy;
    }
    const partial = await readPartialOrder(id, headers, signal);
    switch (partial.kind) {
      case 'ok':
        return { kind: 'partial', order: partial.value };
      case 'missing':
        return { kind: 'missing' };
      case 'denied':
        return { kind: 'denied' };
      default:
        return { kind: 'unavailable' };
    }
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }

  protected async openPdf(id: string) {
    if (this.pdfBusy()) return;
    this.pdfController?.abort();
    const controller = new AbortController();
    this.pdfController = controller;
    this.pdfBusy.set(true);
    this.pdfMessage.set('busy');
    const result = await readSalesOrderPdf(
      id,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.pdfBusy.set(false);
    if (result.kind !== 'ready') {
      this.pdfMessage.set(
        result.kind === 'denied'
          ? 'salesReadRequired'
          : result.kind === 'draft'
            ? 'salesOrderPdfDraft'
            : result.kind === 'missing'
              ? 'salesOrderMissing'
              : 'salesOrderPdfUnavailable',
      );
      return;
    }
    this.pdfMessage.set(null);
    openPdfBlob(result.pdf);
  }
}

@Component({
  selector: 'erp-sales-order-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('salesOrderDetailIntro') }}</p>
    <p>{{ t()('salesOrderGuideStatus') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision', 'stockUnit']" />
  `,
})
export class SalesOrderGuide {
  protected readonly t = inject(Preferences).t;
}
