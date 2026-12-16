import {
  DestroyRef,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideClipboardCheck,
  LucideClipboardList,
  LucideFiles,
  LucideTruck,
  LucidePackageCheck,
  LucideBan,
  LucideCalendarCheck,
  LucideWrench,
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
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { status, Values } from './values';
import { partnerRead, partnersRoute } from './partner-api';
import { ProcessStrip } from './process-strip';
import { salesProcess } from './process-stages';
import { RecordLayout } from './record-layout';
import { TaskNavigator, type WorkTask } from './task-navigator';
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
  type SalesLine,
  type SalesOrder,
  type SalesOrderKind,
} from './sales-api';
import { openPdfBlob } from './owner-pdf';
import { SalesOrderActions, type ActionOrder } from './sales-order-actions';
import { OrderPurchasing } from './order-purchasing';
import { OrderRemainder } from './order-remainder';
import {
  changeSalesOrder,
  salesOrderCancelGrant,
  salesOrderChangeGrant,
} from './sales-order-command-api';
import { deliveryDateGrants } from './delivery-date-api';
import { DeliveryDateProposal } from './delivery-date-proposal';
import { OrderServices } from './order-services';
import { OrderShipping } from './order-shipping';
import {
  orderShippingGrants,
  readOrderShipments,
  type Shipment,
} from './order-shipping-api';
import { stepBy } from './actor-name';
import { orderPurchasingGrants } from './order-purchasing-api';
import {
  Feedback,
  PageHeading,
  parentCrumbs,
  Section,
  StatusLabel,
} from './ui';
import { DocumentTitle } from './document-title';

type ReadResult =
  | Awaited<ReturnType<typeof readSalesOrderDetail>>
  | { kind: 'partial'; order: PartialOrder };

@Component({
  imports: [
    HlmButtonImports,
    BusinessDocuments,
    Feedback,
    PageHeading,
    RecordLayout,
    TaskNavigator,
    OrderSupply,
    PartialFulfillment,
    OrderRemainder,
    DeliveryDateProposal,
    OrderServices,
    ProcessStrip,
    RouterLink,
    Section,
    StatusLabel,
    OrderPurchasing,
    OrderShipping,
    SalesOrderActions,
    RecordCell,
    RecordList,
  ],
  template: `
    <erp-page-heading
      [title]="orderReference() || t()('salesOrderDetail')"
      [crumbs]="crumbs()"
      [description]="
        order()?.customer.name ??
        partialOrder()?.customer.name ??
        t()('salesOrderDetailIntro')
      "
    />
    <erp-process-strip
      [label]="t()('salesNavigation')"
      [stages]="stages()"
      current="order"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (status === 'salesOrderUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="retryRead()">
          {{ t()('salesRetryOrder') }}
        </button>
      }
    }
    @if (order(); as saved) {
      <erp-record-layout>
        <erp-task-navigator
          aside
          id="sales-order-tasks"
          [label]="t()('recordTasks')"
          [tasks]="tasks()"
          [current]="nextTask()"
          [expanded]="wide()"
          (act)="act($event)"
        />
        <section
          id="sales-order-facts"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="sales-order-status"
        >
          <h2
            class="mt-0 mb-3 flex items-center gap-2 text-base font-semibold"
            id="sales-order-status"
          >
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
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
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
              ·
              <bdi class="font-mono text-muted-foreground">{{
                saved.customer.code
              }}</bdi>
            </dd>
            <dt>{{ t()('salesDeliveryDate') }}</dt>
            <dd>
              {{
                saved.deliveryDate
                  ? format().date(saved.deliveryDate)
                  : t()('salesNoDeliveryDate')
              }}
            </dd>
            @if (saved.discount || saved.lines.length > 1) {
              <dt>{{ t()('quotationSubtotal') }}</dt>
              <dd>
                {{ format().money(saved.subtotal, saved.currency) }}
              </dd>
            }
            @if (saved.discount; as discount) {
              <dt>
                {{ t()('quotationDocumentDiscount') }}
                ({{ format().percent(discount.percent) }})
              </dt>
              <dd>− {{ format().money(discount.amount, saved.currency) }}</dd>
            }
            <dt>{{ t()('salesOrderTotal') }}</dt>
            <dd class="font-semibold">
              {{ format().money(saved.total, saved.currency) }}
            </dd>
          </dl>
          @if (saved.cancellation; as cancellation) {
            <h3>{{ t()('salesCancellation') }}</h3>
            <dl
              class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
            >
              <dt>{{ t()('salesCancellationReason') }}</dt>
              <dd class="whitespace-pre-line">{{ cancellation.reason }}</dd>
              <dt>{{ t()('salesCancelledAt') }}</dt>
              <dd>
                {{ format().instant(cancellation.cancelledAt) }}
              </dd>
            </dl>
          }
          @if (actionOrder(); as editable) {
            <erp-sales-order-actions [order]="editable" (saved)="retryRead()" />
          }
          @if (saved.status !== 'draft') {
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="openPdf(saved.id)"
                [disabled]="pdfBusy()"
              >
                {{ t()('salesOrderOpenPdf') }}
              </button>
            </div>
            <erp-feedback
              [tone]="pdfMessage() === 'busy' ? 'neutral' : 'error'"
              [message]="pdfMessage() ? t()(pdfMessage()!) : ''"
            />
          }
          <erp-order-remainder
            [order]="saved"
            [(opened)]="remainderOpen"
            (saved)="retryRead()"
          />
          @if (canPropose() && saved.status === 'confirmed' && hasGoods()) {
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <button
                hlmBtn
                variant="outline"
                type="button"
                [attr.aria-expanded]="deliveryOpen()"
                (click)="deliveryOpen.set(!deliveryOpen())"
              >
                {{ t()('deliveryPropose') }}
              </button>
            </div>
            @if (deliveryOpen()) {
              <erp-delivery-date-proposal
                id="sales-order-delivery-date"
                [question]="{
                  kind: 'order',
                  orderId: saved.id,
                  revision: saved.revision,
                }"
                [canUse]="canSetDate()"
                [saving]="dateMessage() === 'busy'"
                (use)="useDate($event)"
              />
            }
            @if (dateMessage(); as notice) {
              <erp-feedback
                [tone]="
                  notice === 'busy' || notice === 'deliverySaved'
                    ? 'neutral'
                    : 'error'
                "
                [message]="t()(notice)"
              />
            }
          }
          @if (allocationLink(); as allocation) {
            <p class="mt-3 mb-0 font-semibold">
              <a
                class="inline-flex items-center gap-2"
                [routerLink]="allocation"
                [queryParams]="allocationScope()"
                >{{ t()('admissionTitle') }}</a
              >
            </p>
          }
        </section>
        @if (saved.line; as line) {
          <section
            class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
            aria-labelledby="sales-order-line"
          >
            <h2 class="mt-0 mb-3 text-base font-semibold" id="sales-order-line">
              {{ t()('salesOrderLine') }}
            </h2>
            <dl
              class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
            >
              <dt>{{ t()('planningProduct') }}</dt>
              <dd>
                @if (line.name) {
                  {{ line.name }}
                }
                <span class="block font-mono text-xs text-muted-foreground"
                  >{{ line.sku
                  }}{{
                    line.product_revision ? ' / ' + line.product_revision : ''
                  }}</span
                >
              </dd>
              <dt>{{ t()('planningPieces') }}</dt>
              <dd>{{ format().quantity(line.pieces, line.unit) }}</dd>
              <dt>{{ t()('salesUnitPrice') }}</dt>
              <dd>
                {{
                  format().unitPrice(
                    line.unit_price,
                    line.price_per,
                    line.unit,
                    saved.currency
                  )
                }}
              </dd>
              @if (line.discount_percent; as discount) {
                <dt>{{ t()('quotationLineDiscount') }}</dt>
                <dd>{{ format().percent(discount) }}</dd>
              }
            </dl>
          </section>
        }
        @if (!saved.line) {
          <section
            id="sales-order-line-items"
            class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
            aria-labelledby="sales-order-lines"
          >
            <h2
              class="mt-0 mb-3 text-base font-semibold"
              id="sales-order-lines"
            >
              {{ t()('salesOrderLines') }}
            </h2>
            <erp-record-list
              [caption]="t()('salesOrderLines')"
              [hideCaption]="true"
              [columns]="lineColumns()"
              [rows]="saved.lines"
              [key]="lineKey()"
            >
              <ng-template erpCell="product" let-line>
                @if (line.name) {
                  {{ line.name }}
                }
                <span class="block font-mono text-xs text-muted-foreground"
                  >{{ line.sku
                  }}{{
                    line.product_revision ? ' / ' + line.product_revision : ''
                  }}</span
                >
              </ng-template>
              <ng-template erpCell="links" let-line>
                @if (line.id && line.unit === 'EA' && lineLinks(); as links) {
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
                      [routerLink]="[shipmentLookupRoute, saved.id, line.id]"
                      [queryParams]="scopeQuery()"
                      >{{ t()('salesShipmentLink') }}</a
                    >
                  }
                }
              </ng-template>
            </erp-record-list>
          </section>
        }
        @if (
          saved.status !== 'draft' &&
          hasGoods() &&
          (saved.fulfillment || canReadShipping())
        ) {
          <erp-order-shipping
            id="sales-order-shipping"
            [order]="saved"
            [recorded]="lastShipment()"
            (shipped)="afterShipment($event)"
          />
        }
        @if (services().length) {
          <erp-order-services
            id="sales-order-services"
            [order]="saved"
            (changed)="serviceDone($event)"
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
            id="sales-order-documents"
            kind="sales-order"
            [entityId]="saved.id"
            [scope]="documentScope()"
          />
        }
      </erp-record-layout>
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
                }}: {{ format().quantity(line.pieces, line.unit) }}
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
  protected readonly format = inject(Values).format;
  protected readonly lineColumns = computed((): RecordColumn<SalesLine>[] => {
    const t = this.t();
    const format = this.format();
    const order = this.order();
    const currency = order?.currency;
    return [
      { key: 'product', label: t('planningProduct'), header: true },
      {
        key: 'pieces',
        // Hours of services and pieces of goods share the column.
        label: t(this.services().length ? 'salesQuantity' : 'planningPieces'),
        numeric: true,
        value: (line) => format.quantity(line.pieces, line.unit),
      },
      {
        key: 'price',
        label: t('salesUnitPrice'),
        numeric: true,
        value: (line) =>
          format.unitPrice(
            line.unit_price,
            line.price_per,
            line.unit,
            currency,
          ),
      },
      ...(order?.lines.some((line) => line.discount_percent)
        ? [
            {
              key: 'discount',
              label: t('quotationLineDiscount'),
              numeric: true,
              value: (line: SalesLine) =>
                line.discount_percent
                  ? format.percent(line.discount_percent)
                  : '–',
            },
          ]
        : []),
      {
        key: 'net',
        label: t('quotationLineNet'),
        numeric: true,
        value: (line) => (line.net ? format.money(line.net, currency) : '–'),
      },
      ...(this.lineLinks()
        ? [{ key: 'links', label: t('salesOrderLineFollowUp') }]
        : []),
    ];
  });
  protected readonly lineKey = computed(() => {
    const lines = this.order()?.lines ?? [];
    return (line: SalesLine) => line.id ?? String(lines.indexOf(line));
  });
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
  // Who shipped the last shipment of a shipped order: Inventory records it
  // (erp4us#699), Sales' copy does not. Read once the order is shipped.
  private readonly shippedBy = signal<Shipment | null>(null);
  private readonly lastShipped = computed(() => {
    const order = this.order();
    const shipments = order?.fulfillment?.shipments ?? [];
    if (order?.fulfillment?.status !== 'shipped' || !shipments.length)
      return null;
    const last = shipments.reduce((latest, shipment) =>
      Date.parse(shipment.shippedAt) > Date.parse(latest.shippedAt)
        ? shipment
        : latest,
    );
    return { orderId: order.id, id: last.id, at: last.shippedAt };
  });
  private readonly readShipper = effect((onCleanup) => {
    const last = this.lastShipped();
    const held = this.api.grant()?.permissions ?? [];
    this.shippedBy.set(null);
    if (!last || !held.includes(orderShippingGrants.read)) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void readOrderShipments(
      last.orderId,
      this.api.requestHeaders(),
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted || result.kind !== 'ok') return;
      this.shippedBy.set(
        result.value.shipments.find((shipment) => shipment.id === last.id) ??
          null,
      );
    });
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
    if (order?.status !== 'confirmed' || order.line || !this.hasGoods())
      return null;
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
        ? [
            {
              id: line.id,
              sku: line.sku,
              name: line.name,
              pieces: line.pieces,
              unit: line.unit,
            },
          ]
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
  // The task list starts open beside the work and collapsed on phones.
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  // This order's own work steps; only facts the reads report set a state.
  protected readonly tasks = computed((): WorkTask[] => {
    const t = this.t();
    const order = this.order();
    if (!order) return [];
    const { status, fulfillment } = order;
    const live = status !== 'cancelled';
    const shipped = fulfillment?.status;
    const services = this.services();
    const tasks: WorkTask[] = [
      {
        id: 'order',
        phase: t('stageOrder'),
        label: t('taskOrder'),
        icon: LucideClipboardList,
        fragment: 'sales-order-facts',
        state: status === 'draft' ? 'open' : 'done',
      },
      {
        id: 'confirm',
        phase: t('stageOrder'),
        label: t('taskOrderConfirm'),
        icon: LucideClipboardCheck,
        fragment: 'sales-order-facts',
        state: status === 'confirmed' ? 'done' : live ? 'open' : 'unavailable',
      },
      ...this.deliveryTask(status),
      ...this.goodsTasks(status, shipped),
    ];
    // Services are never reserved or shipped: their own step, done once
    // every service line is.
    if (services.length)
      tasks.push({
        id: 'services',
        phase: t('taskServices'),
        label: t('taskServices'),
        icon: LucideWrench,
        fragment: 'sales-order-services',
        state: services.every((service) => service.done)
          ? 'done'
          : status === 'confirmed'
            ? 'open'
            : 'unavailable',
      });
    if (this.canReadDocuments())
      tasks.push({
        id: 'documents',
        label: t('taskDocuments'),
        icon: LucideFiles,
        fragment: 'sales-order-documents',
        state: 'optional',
      });
    return tasks;
  });
  private goodsTasks(
    status: 'draft' | 'confirmed' | 'cancelled',
    shipped: string | undefined,
  ): WorkTask[] {
    if (!this.hasGoods()) return [];
    const t = this.t();
    return [
      {
        id: 'reservation',
        phase: t('stageReservation'),
        label: t('taskReservation'),
        icon: LucidePackageCheck,
        route: this.reservationTarget()?.route,
        queryParams: this.reservationTarget()?.queryParams,
        fragment: this.reservationTarget()
          ? undefined
          : 'sales-order-line-items',
        state: status === 'confirmed' ? undefined : 'unavailable',
        actions:
          status === 'confirmed' && (!shipped || shipped === 'not_shipped')
            ? [
                {
                  id: 'reservation',
                  label: t('reservationLink'),
                  primary: true,
                },
              ]
            : [],
      },
      {
        id: 'shipment',
        phase: t('stageShipment'),
        label: t('taskShipment'),
        icon: LucideTruck,
        fragment: 'sales-order-shipping',
        done: this.shipmentDone(),
        state:
          shipped === 'shipped'
            ? 'done'
            : shipped === 'partly_shipped'
              ? 'open'
              : status === 'confirmed'
                ? undefined
                : 'unavailable',
        // A partly shipped order can also stop here: the rest is cancelled.
        actions:
          shipped === 'partly_shipped' && this.canCancelRest()
            ? [
                {
                  id: 'remainder',
                  label: t('remainderCancel'),
                },
              ]
            : [],
      },
      ...this.remainderTask(shipped),
    ];
  }
  private shipmentDone() {
    const last = this.lastShipped();
    if (!last) return null;
    const shipper = this.shippedBy();
    const by =
      shipper?.id === last.id
        ? stepBy(this.t(), this.api.actorId(), shipper.by, shipper.byName)
        : undefined;
    return { at: last.at, ...(by ? { by } : {}) };
  }
  // Shown once something shipped and while something is open, or once a
  // rest was cancelled (done, with when and by whom).
  private remainderTask(shipped: string | undefined): WorkTask[] {
    const order = this.order();
    const last = order?.reductions.at(-1);
    if (!order || (!last && shipped !== 'partly_shipped')) return [];
    const actor = this.api.actorId();
    return [
      {
        id: 'remainder',
        phase: this.t()('stageShipment'),
        label: this.t()('taskRemainder'),
        icon: LucideBan,
        fragment: last ? 'sales-order-reductions' : 'sales-order-facts',
        state: last ? 'done' : 'optional',
        done: last
          ? {
              at: last.reducedAt,
              ...(last.reducedByName
                ? { by: last.reducedByName }
                : actor && last.reducedBy === actor
                  ? { by: this.t()('remainderYou') }
                  : {}),
            }
          : null,
      },
    ];
  }
  protected readonly remainderOpen = signal(false);
  // Proposed delivery date (erp4us#714): a read of stock and purchasing;
  // the order date is set only when the person uses it.
  protected readonly canPropose = computed(() => {
    const permissions = this.api.grant()?.permissions ?? [];
    return deliveryDateGrants.every((grant) => permissions.includes(grant));
  });
  // Sales takes a date change only while nothing shipped.
  protected readonly canSetDate = computed(() => {
    const order = this.order();
    return (
      (this.api.grant()?.permissions.includes(salesOrderChangeGrant) ??
        false) &&
      order?.revision !== undefined &&
      (!order.fulfillment || order.fulfillment.status === 'not_shipped')
    );
  });
  protected readonly deliveryOpen = signal(false);
  protected readonly dateMessage = signal<Message | null>(null);
  private dateCommand: { key: string; id: string } | null = null;
  protected async useDate(date: string) {
    const order = this.order();
    if (!order || order.revision === undefined || this.dateMessage() === 'busy')
      return;
    const key = JSON.stringify([order.id, order.revision, date]);
    if (this.dateCommand?.key !== key)
      this.dateCommand = { key, id: crypto.randomUUID() };
    this.dateMessage.set('busy');
    const result = await changeSalesOrder(
      { id: order.id, revision: order.revision, status: order.status },
      this.dateCommand.id,
      { deliveryDate: date },
      this.api.requestHeaders(),
      new AbortController().signal,
    );
    if (result.kind === 'saved') {
      this.dateCommand = null;
      this.deliveryOpen.set(false);
      this.dateMessage.set('deliverySaved');
      this.retryRead();
      return;
    }
    if (result.kind !== 'unavailable') this.dateCommand = null;
    this.dateMessage.set(
      result.kind === 'stale'
        ? 'salesOrderCommandStale'
        : result.kind === 'denied'
          ? 'salesOrderCommandDenied'
          : result.kind === 'refused'
            ? 'salesOrderCommandRefused'
            : 'salesOrderCommandUnknown',
    );
  }
  // Confirm order → Propose delivery date → Purchase: done once the order
  // has a delivery date.
  private deliveryTask(
    status: 'draft' | 'confirmed' | 'cancelled',
  ): WorkTask[] {
    const order = this.order();
    if (
      !order ||
      !this.hasGoods() ||
      (!this.canPropose() && !order.deliveryDate)
    )
      return [];
    return [
      {
        id: 'delivery-date',
        phase: this.t()('stageOrder'),
        label: this.t()('taskDeliveryDate'),
        icon: LucideCalendarCheck,
        fragment: 'sales-order-facts',
        state: order.deliveryDate
          ? 'done'
          : status === 'confirmed'
            ? 'open'
            : 'unavailable',
        actions:
          status === 'confirmed' && !order.deliveryDate && this.canPropose()
            ? [
                {
                  id: 'delivery-date',
                  label: this.t()('deliveryPropose'),
                  primary: true,
                },
              ]
            : [],
      },
    ];
  }
  private readonly canCancelRest = computed(
    () =>
      this.api.grant()?.permissions.includes(salesOrderCancelGrant) ?? false,
  );
  protected act(id: string) {
    if (id === 'delivery-date') {
      this.deliveryOpen.set(true);
      return;
    }
    if (id !== 'remainder') {
      this.checkReservation();
      return;
    }
    this.remainderOpen.set(true);
    setTimeout(() =>
      document
        .getElementById('sales-order-remainder')
        ?.scrollIntoView({ block: 'start' }),
    );
  }
  protected readonly services = computed(
    () => this.order()?.fulfillment?.services ?? [],
  );
  protected readonly hasGoods = computed(
    () => this.order()?.lines.some((line) => line.unit === 'EA') ?? true,
  );
  protected serviceDone(order: SalesOrder) {
    this.result.set({ kind: 'found', order });
  }
  // The first open step; a confirmed order that has not shipped is at its
  // reservation.
  protected readonly nextTask = computed(() => {
    const order = this.order();
    // Goods come first: open services run alongside the reservation.
    if (
      order?.status === 'confirmed' &&
      this.hasGoods() &&
      (!order.fulfillment || order.fulfillment.status === 'not_shipped')
    )
      // A date to promise comes before the reservation.
      return !order.deliveryDate && this.canPropose()
        ? 'delivery-date'
        : 'reservation';
    return this.tasks().find((task) => task.state === 'open')?.id;
  });
  // Where "Check reservation" leads: the allocation review, the single
  // line's reservation, or the order lines with their per-line links.
  private readonly reservationTarget = computed(() => {
    const allocation = this.allocationLink();
    if (allocation)
      return { route: allocation, queryParams: this.allocationScope() };
    const stage = this.stages().find((item) => item.id === 'reservation');
    return stage?.route
      ? { route: stage.route, queryParams: stage.queryParams }
      : null;
  });
  private readonly router = inject(Router);
  protected checkReservation() {
    const target = this.reservationTarget();
    if (target) {
      void this.router.navigate([...target.route], {
        queryParams: target.queryParams,
      });
      return;
    }
    const lines = document.getElementById('sales-order-line-items');
    lines?.scrollIntoView({ block: 'start' });
    lines?.setAttribute('tabindex', '-1');
    lines?.focus({ preventScroll: true });
  }
  protected readonly crumbs = computed(() => parentCrumbs(this.parent()));
  protected readonly parent = computed(() => ({
    label: this.t()('salesOrderList'),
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
    const line = order?.status === 'confirmed' ? order.line?.id : undefined;
    // An order of services only is never reserved or shipped.
    const goods = this.hasGoods();
    const stages = salesProcess(t, {
      order: {
        state: status === 'confirmed' ? 'done' : status ? 'current' : undefined,
        // Completed with the rest cancelled: nothing is open any more.
        note:
          order?.reductions.length && order.fulfillment?.status === 'shipped'
            ? t('remainderReduced')
            : order?.deliveryDate
              ? `${t('deliveryShort')} ${this.format().date(order.deliveryDate)}`
              : undefined,
      },
      // The line status holds reservation, plan, purchasing and receipts.
      reservation: {
        link:
          order && line && scope
            ? {
                route: [salesOrdersRoute, order.id, 'reservations', line],
                queryParams: scope,
              }
            : null,
      },
      // The saved dispatch is found by exact order and line.
      shipment: {
        state: order?.fulfillment?.status === 'shipped' ? 'done' : undefined,
        link:
          order && line && this.execution.access()?.salesRead
            ? {
                route: [shipmentLookupRoute, order.id, line],
                queryParams: this.scopeQuery(),
              }
            : null,
      },
    });
    return goods
      ? stages
      : stages.filter(({ id }) => id !== 'reservation' && id !== 'shipment');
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
    inject(DocumentTitle).record(() => this.orderReference() || undefined);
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
