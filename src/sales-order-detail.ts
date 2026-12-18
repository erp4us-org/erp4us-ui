import { MailConversation } from './mail-conversation';
import { PriceBreakNote } from './price-break-note';
import { ActionIcon, RowAction } from './action-icon';
import { ActionGroup } from './action-group';
import { NgTemplateOutlet } from '@angular/common';
import { WorkspaceRecords } from './workspace-records';
import {
  DestroyRef,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideClipboardCheck,
  LucideFiles,
  LucideBan,
  LucideCalendarCheck,
  LucideWrench,
  LucideFolderOpen,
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
import { salesDefinitions, salesProcess } from './process-stages';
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
  salesArticle,
  salesOrderKindParam,
  salesOrdersRoute,
  readSalesOrderPdf,
  salesOrderPdfPath,
  type SalesLine,
  type SalesOrder,
  type SalesOrderKind,
} from './sales-api';
import { openPdfBlob } from './owner-pdf';
import { SalesOrderActions, type ActionOrder } from './sales-order-actions';
import { RecordMail } from './record-mail';
import { OrderPurchasing } from './order-purchasing';
import { OrderRemainder } from './order-remainder';
import {
  changeSalesOrder,
  salesOrderChangeGrant,
} from './sales-order-command-api';
import { deliveryDateGrants } from './delivery-date-api';
import { DeliveryDateProposal } from './delivery-date-proposal';
import { OrderServices } from './order-services';
import { canIssueInvoices, OrderInvoicing } from './order-invoicing';
import { OrderShipping } from './order-shipping';
import {
  matchesShipment,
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
import { salesOrderFileSegment } from './sales-order-flow';

type ReadResult =
  | Awaited<ReturnType<typeof readSalesOrderDetail>>
  | { kind: 'partial'; order: PartialOrder };

@Component({
  imports: [
    MailConversation,
    LucideFolderOpen,
    ActionIcon,
    PriceBreakNote,
    ActionGroup,
    NgTemplateOutlet,
    RowAction,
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
    OrderInvoicing,
    ProcessStrip,
    RouterLink,
    Section,
    StatusLabel,
    OrderPurchasing,
    OrderShipping,
    SalesOrderActions,
    RecordCell,
    RecordMail,
    RecordList,
  ],
  template: `
    <erp-page-heading
      [title]="orderReference() || t()('salesOrderDetail')"
      [crumbs]="crumbs()"
      [subtitle]="order()?.customer.name ?? partialOrder()?.customer.name"
    >
      @if (order(); as saved) {
        <a
          hlmBtn
          variant="outline"
          class="no-underline"
          [routerLink]="[salesOrdersRoute, saved.id, fileSegment]"
          [queryParams]="scopeQuery()"
        >
          <svg lucideFolderOpen aria-hidden="true"></svg>
          {{ t()('salesOrderFileOpen') }}
        </a>
      }
    </erp-page-heading>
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
          <erp-action-icon action="retry" />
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
          @let editor = orderEditor();
          @let mailer = orderMail();
          @let propose =
            canPropose() && saved.status === 'confirmed' && hasGoods();
          @let reserve =
            nextTask() === 'reservation' &&
            (reservationTarget() || lineLinks()?.reservation);
          @let editing = !!editor?.mode() || deliveryOpen();
          @let commands =
            [
              invoiceable() ? invoice : null,
              reserve ? reservation : null,
              propose ? date : null,
              editor?.canChange() ? change : null,
              saved.status !== 'draft' ? pdf : null,
              mailer?.canSend() ? mail : null,
            ].filter((command) => command !== null);
          @let primary = commands.at(0) ?? null;
          <ng-template #invoice>
            <button
              hlmBtn
              [variant]="editing ? 'outline' : 'default'"
              type="button"
              aria-controls="sales-order-invoicing"
              (click)="invoicing()?.show()"
            >
              <erp-action-icon action="invoice" />
              {{ t()('invoiceCreate') }}
            </button>
          </ng-template>
          <ng-template #reservation>
            @if (reservationTarget(); as target) {
              <a
                hlmBtn
                [variant]="editing ? 'outline' : 'default'"
                [routerLink]="target.route"
                [queryParams]="target.queryParams"
              >
                <erp-action-icon
                  [action]="allocationLink() ? 'reserve' : 'reservation'"
                />
                {{
                  t()(allocationLink() ? 'admissionTitle' : 'reservationLink')
                }}
              </a>
            } @else {
              <button
                hlmBtn
                [variant]="editing ? 'outline' : 'default'"
                type="button"
                (click)="focusLines()"
              >
                <erp-action-icon action="reservation" />
                {{ t()('reservationLink') }}
              </button>
            }
          </ng-template>
          <ng-template #date>
            <button
              hlmBtn
              id="sales-order-propose"
              [variant]="primary === date && !editing ? 'default' : 'outline'"
              type="button"
              [attr.aria-expanded]="deliveryOpen()"
              (click)="deliveryOpen.set(!deliveryOpen())"
            >
              <erp-action-icon action="deliveryDate" />
              {{ t()('deliveryPropose') }}
            </button>
          </ng-template>
          <ng-template #change>
            @if (editor && editor.canChange()) {
              <button
                hlmBtn
                [variant]="
                  primary === change && !editing ? 'default' : 'outline'
                "
                type="button"
                [attr.aria-expanded]="editor.mode() === 'change'"
                aria-controls="sales-order-change"
                [disabled]="editor.busy()"
                (click)="editor.open('change')"
              >
                <erp-action-icon action="edit" />
                {{ t()('salesOrderChange') }}
              </button>
            }
          </ng-template>
          <ng-template #pdf>
            <button
              hlmBtn
              [variant]="primary === pdf && !editing ? 'default' : 'outline'"
              type="button"
              (click)="openPdf(saved.id)"
              [disabled]="pdfBusy()"
            >
              <erp-action-icon action="file" />
              {{ t()('salesOrderOpenPdf') }}
            </button>
          </ng-template>
          <ng-template #mail>
            <button
              hlmBtn
              variant="outline"
              type="button"
              aria-haspopup="dialog"
              [disabled]="mailer?.busy()"
              (click)="mailer?.prepare()"
            >
              <erp-action-icon action="mail" />
              {{ t()('mailSendCustomer') }}
            </button>
          </ng-template>
          <erp-action-group class="mt-3 empty:hidden">
            <ng-container [ngTemplateOutlet]="primary" />
            @if (commands.length > 1) {
              <ng-template #secondary>
                @for (command of commands.slice(1); track command) {
                  <ng-container [ngTemplateOutlet]="command" />
                }
              </ng-template>
            }
            @if (editor && editor.canCancel()) {
              <ng-template #more>
                <button
                  hlmBtn
                  variant="outline"
                  type="button"
                  [attr.aria-expanded]="editor.mode() === 'cancel'"
                  aria-controls="sales-order-cancel"
                  [disabled]="editor.busy()"
                  (click)="editor.open('cancel')"
                >
                  <erp-action-icon action="stop" />
                  {{ t()('salesOrderCancel') }}
                </button>
              </ng-template>
            }
          </erp-action-group>
          @if (actionOrder(); as editable) {
            <erp-sales-order-actions [order]="editable" (saved)="retryRead()" />
          }
          @if (saved.status !== 'draft') {
            <erp-feedback
              [tone]="pdfMessage() === 'busy' ? 'neutral' : 'error'"
              [message]="pdfMessage() ? t()(pdfMessage()!) : ''"
            />
          }
          @if (
            saved.status === 'confirmed' &&
            saved.orderNumber &&
            saved.customer.id
          ) {
            <!-- The order confirmation goes to the customer's contact; the
                 mails about the order show in the Mail section below. -->
            <erp-record-mail
              [record]="{ kind: 'sales-order', id: saved.id }"
              [number]="saved.orderNumber"
              [partnerId]="saved.customer.id"
              [attachmentPath]="orderPdfPath(saved.id)"
              [showButton]="false"
              purpose="sales"
              [references]="[
                {
                  kind: 'sales-order',
                  id: saved.id,
                  number: saved.orderNumber,
                },
                { kind: 'partner', id: saved.customer.id },
              ]"
              audience="customer"
            />
          }
          <erp-order-remainder [order]="saved" (saved)="retryRead()" />
          @if (propose) {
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
          @if (!reserve && allocationLink(); as allocation) {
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
              <dt>{{ t()('salesArticleVersion') }}</dt>
              <dd>
                @if (line.name) {
                  {{ line.name }}
                }
                <span class="block font-mono text-xs text-muted-foreground">{{
                  salesArticle(line)
                }}</span>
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
              listId="sales-orders.lines"
              [caption]="t()('salesOrderLines')"
              [hideCaption]="true"
              [columns]="lineColumns()"
              [rows]="saved.lines"
              [key]="lineKey()"
            >
              <ng-template [erpCellOf]="saved.lines" erpCell="product" let-line>
                @if (line.name) {
                  {{ line.name }}
                }
                <span class="block font-mono text-xs text-muted-foreground">{{
                  salesArticle(line)
                }}</span>
              </ng-template>
              <ng-template [erpCellOf]="saved.lines" erpCell="price" let-line>
                {{
                  format().unitPrice(
                    line.unit_price,
                    line.price_per,
                    line.unit,
                    saved.currency
                  )
                }}
                <erp-price-break-note
                  [from]="line.price_break_from"
                  [unit]="line.unit"
                  [manual]="line.manual_price"
                />
              </ng-template>
              <ng-template [erpCellOf]="saved.lines" erpCell="links" let-line>
                @if (line.id && line.unit === 'EA' && lineLinks(); as links) {
                  @if (links.reservation) {
                    <a
                      erpRowAction="reservation"
                      [label]="t()('reservationLink')"
                      [routerLink]="[
                        salesOrdersRoute,
                        saved.id,
                        'reservations',
                        line.id,
                      ]"
                      [queryParams]="links.reservation"
                    ></a>
                  }
                  @if (links.shipment) {
                    <a
                      erpRowAction="dispatch"
                      [label]="t()('salesShipmentLink')"
                      [routerLink]="[shipmentLookupRoute, saved.id, line.id]"
                      [queryParams]="scopeQuery()"
                    ></a>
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
            [history]="shipmentHistory()"
            [historyMessage]="historyMessage()"
            (retryHistory)="retryHistory()"
            [recorded]="lastShipment()"
            (shipped)="afterShipment($event)"
          />
        }
        @if (invoiceable()) {
          <erp-order-invoicing id="sales-order-invoicing" [order]="saved" />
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
          <erp-order-supply
            [orderId]="saved.id"
            [lineId]="lineId"
            [delivery]="lineDelivery(saved, lineId)"
          />
        }
        <details class="record-provenance">
          <summary>{{ t()('salesOrderId') }}</summary>
          <p>
            <code>{{ saved.id }}</code>
          </p>
        </details>
        <erp-mail-conversation
          id="sales-order-mail"
          sectionId="sales-order-mail"
          [reference]="{ kind: 'sales-order', id: saved.id }"
          [partnerId]="saved.customer.id"
        />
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
  protected readonly salesArticle = salesArticle;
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
      {
        key: 'product',
        label: t('salesArticleVersion'),
        header: true,
        sort: (line) => line.name ?? line.sku,
      },
      {
        key: 'pieces',
        sort: (line) => Number(line.pieces),
        // Hours of services and pieces of goods share the column.
        label: t(this.services().length ? 'salesQuantity' : 'planningPieces'),
        numeric: true,
        value: (line) => format.quantity(line.pieces, line.unit),
      },
      {
        key: 'price',
        sort: (line) => Number(line.unit_price),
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
              sort: (line: SalesLine) =>
                line.discount_percent == null
                  ? null
                  : Number(line.discount_percent),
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
        sort: (line) => (line.net == null ? null : Number(line.net)),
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
  protected readonly fileSegment = salesOrderFileSegment;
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
  /** What Sales says was ordered and shipped on the line. */
  protected lineDelivery(
    order: {
      fulfillment: SalesOrder['fulfillment'];
      lines: readonly { id?: string; pieces: string }[];
    },
    lineId: string,
  ) {
    const line = order.fulfillment?.lines.find((row) => row.lineId === lineId);
    if (line)
      return { ordered: line.ordered, shipped: line.shipped, open: line.open };
    const ordered = order.lines.find((row) => row.id === lineId)?.pieces;
    return ordered ? { ordered, shipped: null, open: null } : null;
  }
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
  // One scoped Inventory read supplies both the shipper and the actual
  // article versions, including for partial deliveries.
  protected readonly shipmentHistory = signal(new Map<string, Shipment>());
  protected readonly historyMessage = signal<Message | null>(null);
  private readonly historyAttempt = signal(0);
  protected retryHistory() {
    this.historyAttempt.update((attempt) => attempt + 1);
  }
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
    return { id: last.id, at: last.shippedAt };
  });
  private readonly readHistory = effect((onCleanup) => {
    this.historyAttempt();
    const order = this.order();
    const deliveries = order?.fulfillment?.shipments;
    const held = this.api.grant()?.permissions ?? [];
    this.shipmentHistory.set(new Map());
    this.historyMessage.set(null);
    if (
      !order ||
      !deliveries?.length ||
      !held.includes(orderShippingGrants.read)
    )
      return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    this.historyMessage.set('busy');
    void readOrderShipments(
      order.id.toLowerCase(),
      this.api.requestHeaders(),
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted || !this.api.credentialStillCurrent())
        return;
      if (result.kind !== 'ok') {
        this.historyMessage.set(
          result.kind === 'denied'
            ? 'orderShippingHistoryDenied'
            : result.kind === 'missing'
              ? 'orderShippingHistoryMissing'
              : 'orderShippingHistoryUnavailable',
        );
        return;
      }
      const history = new Map<string, Shipment>();
      for (const delivery of deliveries) {
        const stock = result.value.shipments.find((entry) =>
          matchesShipment(delivery, entry),
        );
        if (stock) history.set(delivery.id, stock);
      }
      this.shipmentHistory.set(history);
      this.historyMessage.set(
        history.size === deliveries.length ? null : 'orderShippingHistoryStale',
      );
    });
  });
  // Sales learns a shipment from Inventory's event: read now and once more.
  private shipmentReread: ReturnType<typeof setTimeout> | undefined;
  private readonly stopReread = inject(DestroyRef).onDestroy(() =>
    clearTimeout(this.shipmentReread),
  );
  // Kept here: the re-read rebuilds the shipping section.
  protected readonly lastShipment = linkedSignal({
    source: this.access,
    computation: (): Shipment | null => null,
  });
  protected afterShipment(shipment: Shipment) {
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
  protected readonly orderEditor = viewChild(SalesOrderActions);
  protected readonly invoicing = viewChild(OrderInvoicing);
  protected readonly orderMail = viewChild(RecordMail);
  protected readonly orderPdfPath = salesOrderPdfPath;
  // Sales bills whole delivery notes; it refuses notes already billed.
  protected readonly invoiceable = computed(
    () =>
      this.order()?.status !== 'draft' &&
      !!this.order()?.fulfillment?.shipments.length &&
      this.order()?.revision !== undefined &&
      !!this.scopeQuery() &&
      canIssueInvoices(this.api.grant()?.permissions ?? []),
  );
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
              offeredVersion: line.offeredVersion,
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
        icon: salesDefinitions.order.icon,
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
        icon: salesDefinitions.reservation.icon,
        route: this.reservationTarget()?.route,
        queryParams: this.reservationTarget()?.queryParams,
        fragment:
          !this.reservationTarget() && this.lineLinks()?.reservation
            ? 'sales-order-line-items'
            : undefined,
        state: status === 'confirmed' ? undefined : 'unavailable',
      },
      {
        id: 'shipment',
        phase: t('stageShipment'),
        label: t('taskShipment'),
        icon: salesDefinitions.shipment.icon,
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
      },
      ...this.remainderTask(shipped),
      ...this.invoiceTask(),
    ];
  }
  // Billing starts with the first delivery note. Sales does not report on
  // the order which notes are billed, so the step stays open.
  private invoiceTask(): WorkTask[] {
    if (!this.invoiceable()) return [];
    return [
      {
        id: 'invoice',
        phase: this.t()('stageInvoice'),
        label: this.t()('taskInvoice'),
        icon: salesDefinitions.invoice.icon,
        fragment: 'sales-order-invoicing',
        state: 'open',
      },
    ];
  }
  private shipmentDone() {
    const last = this.lastShipped();
    if (!last) return null;
    const shipper = this.shipmentHistory().get(last.id);
    const by = shipper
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
  protected readonly deliveryOpen = linkedSignal({
    source: this.access,
    computation: () => false,
  });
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
        fragment:
          status === 'confirmed' && this.canPropose() && !order.deliveryDate
            ? 'sales-order-propose'
            : 'sales-order-facts',
        state: order.deliveryDate
          ? 'done'
          : status === 'confirmed'
            ? 'open'
            : 'unavailable',
      },
    ];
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
  protected readonly reservationTarget = computed(() => {
    const allocation = this.allocationLink();
    if (allocation)
      return { route: allocation, queryParams: this.allocationScope() };
    const stage = this.stages().find((item) => item.id === 'reservation');
    return stage?.route
      ? { route: stage.route, queryParams: stage.queryParams }
      : null;
  });
  protected focusLines() {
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
      : stages.filter(
          ({ id }) =>
            id !== 'reservation' && id !== 'shipment' && id !== 'invoice',
        );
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
    inject(WorkspaceRecords).watch(() => {
      const order = this.order() ?? this.partialOrder();
      return order
        ? {
            area: 'salesOrders',
            route: [salesOrdersRoute, order.id],
            kind: this.partialOrder() ? 'partial-delivery' : 'legacy',
            label: this.orderReference(),
          }
        : null;
    });
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      this.pdfController?.abort();
      this.pdfBusy.set(false);
      this.pdfMessage.set(null);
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
