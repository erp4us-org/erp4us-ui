import { MailConversation } from './mail-conversation';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideTriangleAlert } from '@lucide/angular';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { ActionIcon } from './action-icon';
import { ArticleApi, isArticleId } from './article-api';
import { DocumentTitle } from './document-title';
import { inboundMailRoute } from './mail-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { saveBlob } from './sales-invoice-api';
import {
  approveSupplierInvoice,
  deviationsOf,
  disputeSupplierInvoice,
  markSupplierInvoicePaid,
  readFile,
  readSupplierInvoice,
  supplierInvoiceGrants,
  supplierInvoiceOriginalPath,
  supplierInvoicesRoute,
  type CheckLine,
  type Deviation,
  type SupplierInvoice,
  type SupplierInvoiceWrite,
} from './supplier-invoice-api';
import { Feedback, PageHeading, parentCrumbs, StatusLabel } from './ui';
import { status, Values } from './values';
import { WorkspaceRecords } from './workspace-records';

type Read =
  | { kind: 'ok'; value: SupplierInvoice }
  | { kind: 'failed'; message: Message }
  | null;
type Notice = {
  message: Message;
  detail?: string;
  tone: 'neutral' | 'success' | 'error';
};
type LineRow = {
  id: string;
  name: string;
  article: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  priceBasis: string;
  net: string;
  check: CheckLine | undefined;
  deviations: Deviation[];
};
type Decision = 'approve' | 'dispute' | 'pay';

const today = () => new Date().toISOString().slice(0, 10);
const codeLabels = {
  siCode_price: true,
  siCode_quantity_over_order: true,
  siCode_quantity_not_received: true,
  siCode_line_not_ordered: true,
  siCode_unit: true,
  siCode_line_amount: true,
} as const satisfies Partial<Record<Message, true>>;
// UN/ECE piece codes read as pieces.
const pieceUnit = (unit: string) =>
  ['H87', 'C62', 'EA', 'XPP'].includes(unit) ? 'EA' : unit;
// Which figures a deviation is about, to mark them in the line.
const marks: Record<string, readonly string[]> = {
  price: ['price', 'orderedPrice'],
  quantity_over_order: ['quantity', 'ordered', 'invoicedBefore'],
  quantity_not_received: ['quantity', 'received', 'invoicedBefore'],
  line_amount: ['net'],
  unit: ['quantity'],
  line_not_ordered: ['article'],
};

// One received supplier invoice (erp4us#813): what the supplier billed, the
// check against the purchase order and the receipts line by line, and the
// decision. Approve, dispute and mark paid are the person's confirmed
// commands at the invoice's revision; nothing is posted.
@Component({
  imports: [
    MailConversation,
    ActionIcon,
    Feedback,
    HlmAlertImports,
    HlmButton,
    HlmDialogImports,
    HlmInput,
    HlmLabel,
    HlmTextarea,
    LucideTriangleAlert,
    PageHeading,
    ReactiveFormsModule,
    RecordCell,
    RecordList,
    RouterLink,
    StatusLabel,
  ],
  template: `
    <erp-page-heading
      [title]="invoice()?.invoice?.number ?? t()('siDetail')"
      [crumbs]="crumbs()"
      [subtitle]="invoice()?.invoice?.seller?.name"
    />
    @if (message(); as notice) {
      <erp-feedback
        [tone]="notice === 'busy' ? 'neutral' : 'error'"
        [message]="t()(notice)"
      />
      @if (notice === 'siUnavailableOne') {
        <button hlmBtn variant="outline" type="button" (click)="retry()">
          <erp-action-icon action="retry" />
          {{ t()('siRetryOne') }}
        </button>
      }
    }
    @if (invoice(); as saved) {
      @let bill = saved.invoice;
      @let currency = bill.currency;
      <div class="grid gap-4">
        <section
          id="supplier-invoice-facts"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="supplier-invoice-status"
        >
          <h2
            class="mt-0 mb-3 flex flex-wrap items-center gap-2 text-base font-semibold"
            id="supplier-invoice-status"
          >
            {{ t()('siStatus') }}:
            @let state = invoiceStatus(saved.status);
            <erp-status-label [tone]="state.tone">{{
              t()(state.label)
            }}</erp-status-label>
            @if (saved.overdue) {
              <erp-status-label tone="error">{{
                t()('siOverdue')
              }}</erp-status-label>
            }
          </h2>
          @if (saved.overdue && bill.dueDate) {
            <erp-feedback
              tone="error"
              [message]="
                t()('siOverdueHint').replace(
                  '{date}',
                  format().date(bill.dueDate)
                )
              "
            />
          }
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('siSeller') }}</dt>
            <dd>
              {{ bill.seller.name }}
              @if (bill.seller.vatId; as vat) {
                ·
                <span class="text-muted-foreground">{{
                  t()('siVatId').replace('{id}', vat)
                }}</span>
              }
            </dd>
            <dt>{{ t()('siKind') }}</dt>
            <dd>
              {{
                t()(
                  bill.kind === 'credit_note'
                    ? 'siKindCreditNote'
                    : 'siKindInvoice'
                )
              }}
            </dd>
            <dt>{{ t()('siIssueDate') }}</dt>
            <dd>{{ format().date(bill.issueDate) }}</dd>
            @if (bill.dueDate) {
              <dt>{{ t()('siDueDate') }}</dt>
              <dd>{{ format().date(bill.dueDate) }}</dd>
            }
            @if (bill.deliveryDate) {
              <dt>{{ t()('siDeliveryDate') }}</dt>
              <dd>{{ format().date(bill.deliveryDate) }}</dd>
            }
            <dt>{{ t()('siPurchaseOrder') }}</dt>
            <dd>
              @if (saved.check.purchaseOrder; as order) {
                @if (canReadOrders()) {
                  <a
                    [routerLink]="[purchaseOrders, order.number]"
                    [queryParams]="scopeQuery()"
                    >{{ order.number }}</a
                  >
                } @else {
                  {{ order.number }}
                }
                ·
                <span class="text-muted-foreground">{{
                  order.supplier.name
                }}</span>
              } @else if (bill.orderReference) {
                {{
                  t()('siOrderUnknown').replace(
                    '{reference}',
                    bill.orderReference
                  )
                }}
              } @else {
                {{ t()('siOrderNone') }}
              }
            </dd>
            @if (bill.paymentTerms) {
              <dt>{{ t()('siPaymentTerms') }}</dt>
              <dd>{{ bill.paymentTerms }}</dd>
            }
            <dt>{{ t()('siReceived') }}</dt>
            <dd>
              {{ format().instant(saved.received.at) }} ·
              @if (saved.source.kind === 'mail' && saved.source.mailId) {
                @if (canReadMail()) {
                  <a
                    [routerLink]="[inboundMail, saved.source.mailId]"
                    [queryParams]="scopeQuery()"
                    >{{ t()('siFromMail') }}</a
                  >
                } @else {
                  {{ t()('siFromMail') }}
                }
              } @else {
                {{ t()('siUploaded') }}
              }
              @if (saved.received.actorName; as name) {
                {{ t()('siBy').replace('{name}', name) }}
              }
            </dd>
            @if (saved.decision; as decision) {
              <dt>
                {{
                  t()(
                    decision.status === 'approved'
                      ? 'siApprovedOn'
                      : 'siDisputedOn'
                  )
                }}
              </dt>
              <dd>
                {{ format().instant(decision.at) }}
                @if (decision.actorName; as name) {
                  {{ t()('siBy').replace('{name}', name) }}
                }
              </dd>
              @if (decision.reason) {
                <dt>{{ t()('siReason') }}</dt>
                <dd>{{ decision.reason }}</dd>
              }
              @if (decision.acceptedDeviations.length) {
                <dt>{{ t()('siAcceptedDeviations') }}</dt>
                <dd>
                  <ul class="m-0 ps-4">
                    @for (entry of decision.acceptedDeviations; track $index) {
                      <li>{{ entry }}</li>
                    }
                  </ul>
                </dd>
              }
            }
            @if (saved.payment; as payment) {
              <dt>{{ t()('siPaidOn') }}</dt>
              <dd>
                {{ format().date(payment.paidOn) }}
                @if (payment.actorName; as name) {
                  · {{ t()('siBy').replace('{name}', name) }}
                }
              </dd>
            }
            <dt>{{ t()('siFile') }}</dt>
            <dd>{{ saved.file.name }}</dd>
          </dl>
          <div class="mt-3 flex flex-wrap gap-2">
            @if (canDecide()) {
              @if (approvable()) {
                <button hlmBtn type="button" (click)="start('approve', saved)">
                  <erp-action-icon action="confirm" />
                  {{ t()('siApprove') }}
                </button>
              }
              @if (payable()) {
                <button hlmBtn type="button" (click)="start('pay', saved)">
                  <erp-action-icon action="payment" />
                  {{ t()('siMarkPaid') }}
                </button>
              }
              @if (disputable()) {
                <button
                  hlmBtn
                  variant="outline"
                  type="button"
                  (click)="start('dispute', saved)"
                >
                  <erp-action-icon action="dispute" />
                  {{ t()('siDispute') }}
                </button>
              }
            }
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="downloadBusy()"
              (click)="download(saved)"
            >
              <erp-action-icon action="download" />
              {{ t()('siDownload') }}
            </button>
          </div>
          <erp-feedback
            [tone]="pageNotice()?.tone ?? 'neutral'"
            [message]="noticeText(pageNotice())"
          />
        </section>
        <section
          id="supplier-invoice-check"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="supplier-invoice-check-title"
        >
          <h2
            class="mt-0 mb-3 text-base font-semibold"
            id="supplier-invoice-check-title"
          >
            {{ t()('siCheck') }}
          </h2>
          @if (saved.check.deviations.length) {
            <div hlmAlert variant="destructive">
              <svg lucideTriangleAlert aria-hidden="true"></svg>
              <p hlmAlertTitle>{{ t()('siCheckDeviations') }}</p>
              <ul hlmAlertDescription class="m-0 ps-4">
                @for (deviation of saved.check.deviations; track $index) {
                  <li>{{ deviationText(deviation) }}</li>
                }
              </ul>
            </div>
          } @else {
            <erp-feedback tone="success" [message]="t()('siCheckOk')" />
          }
          <h3 class="mt-4 mb-2 text-sm font-semibold">{{ t()('siLines') }}</h3>
          @let rows = lineRows();
          <erp-record-list
            [caption]="t()('siLines')"
            [hideCaption]="true"
            [columns]="lineColumns()"
            [rows]="rows"
            [phoneSort]="false"
            key="id"
          >
            <ng-template [erpCellOf]="rows" erpCell="article" let-row>
              <span class="grid" [class]="mark(row, 'article')"
                >{{ row.name }}
                @if (row.article) {
                  <span class="text-sm text-muted-foreground">{{
                    row.article
                  }}</span>
                }
              </span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="quantity" let-row>
              <span [class]="mark(row, 'quantity')">{{
                format().quantity(row.quantity, row.unit)
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="ordered" let-row>
              <span [class]="mark(row, 'ordered')">{{
                row.check?.ordered ?? '–'
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="received" let-row>
              <span [class]="mark(row, 'received')">{{
                row.check?.received ?? '–'
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="invoicedBefore" let-row>
              <span [class]="mark(row, 'invoicedBefore')">{{
                row.check?.invoicedBefore
                  ? format().decimal(row.check!.invoicedBefore!)
                  : '–'
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="price" let-row>
              <span [class]="mark(row, 'price')">{{
                format().unitPrice(
                  row.unitPrice,
                  row.priceBasis,
                  row.unit,
                  currency
                )
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="orderedPrice" let-row>
              <span [class]="mark(row, 'orderedPrice')">{{
                row.check?.orderedPrice
                  ? format().money(row.check!.orderedPrice!, currency)
                  : '–'
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="net" let-row>
              <span [class]="mark(row, 'net')">{{
                format().money(row.net, currency)
              }}</span>
            </ng-template>
            <ng-template [erpCellOf]="rows" erpCell="check" let-row>
              @if (row.deviations.length) {
                <span class="grid gap-0.5 font-medium text-destructive">
                  @for (deviation of row.deviations; track $index) {
                    <span
                      class="inline-flex items-center gap-1 whitespace-nowrap"
                      [title]="deviation.message"
                      ><erp-action-icon action="warning" />{{
                        codeLabel(deviation)
                      }}</span
                    >
                  }
                </span>
              } @else {
                <span class="inline-flex items-center gap-1 text-success"
                  ><erp-action-icon action="choose" />{{
                    t()('siLineOk')
                  }}</span
                >
              }
            </ng-template>
          </erp-record-list>
          <dl
            class="ms-auto mt-3 grid max-w-sm grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 [&_dd]:text-end [&_dd]:tabular-nums [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('siTotalLines') }}</dt>
            <dd>{{ format().money(bill.totals.lines, currency) }}</dd>
            @if (bill.totals.allowances; as amount) {
              <dt>{{ t()('siAllowances') }}</dt>
              <dd>− {{ format().money(amount, currency) }}</dd>
            }
            @if (bill.totals.charges; as amount) {
              <dt>{{ t()('siCharges') }}</dt>
              <dd>{{ format().money(amount, currency) }}</dd>
            }
            <dt>{{ t()('siTotalNet') }}</dt>
            <dd>{{ format().money(bill.totals.net, currency) }}</dd>
            @for (tax of bill.vat; track $index) {
              <dt>
                {{
                  (tax.percent
                    ? t()('siVatAt').replace(
                        '{percent}',
                        format().percent(tax.percent)
                      )
                    : t()('siVatCategory').replace('{category}', tax.category)
                  ).replace('{amount}', format().money(tax.basis, currency))
                }}
              </dt>
              <dd>{{ format().money(tax.amount, currency) }}</dd>
            }
            <dt>{{ t()('siTotalVat') }}</dt>
            <dd>{{ format().money(bill.totals.vat, currency) }}</dd>
            <dt class="font-semibold text-foreground!">
              {{ t()('siTotalGross') }}
            </dt>
            <dd class="font-semibold">
              {{ format().money(bill.totals.gross, currency) }}
            </dd>
            @if (bill.totals.prepaid; as amount) {
              <dt>{{ t()('siPrepaid') }}</dt>
              <dd>− {{ format().money(amount, currency) }}</dd>
            }
            <dt class="font-semibold text-foreground!">
              {{ t()('siAmountDue') }}
            </dt>
            <dd class="font-semibold">
              {{ format().money(bill.totals.due, currency) }}
            </dd>
          </dl>
        </section>
        <erp-mail-conversation
          id="supplier-invoice-mail"
          sectionId="supplier-invoice-mail"
          [reference]="{ kind: 'supplier-invoice', id: saved.id }"
          [partnerId]="saved.check.purchaseOrder?.supplier?.id ?? null"
        />
        <details class="record-provenance">
          <summary>{{ t()('siId') }}</summary>
          <p>
            <code>{{ saved.id }}</code>
          </p>
        </details>
      </div>
      <hlm-dialog #decisionDialog (closed)="closed()">
        <hlm-dialog-content
          *hlmDialogPortal="let ctx"
          class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
          [closeLabel]="t()('shellClose')"
        >
          <hlm-dialog-header>
            <h2 hlmDialogTitle>{{ dialogTitle() }}</h2>
            <p hlmDialogDescription>
              {{
                t()(
                  decision() === 'dispute'
                    ? 'siDisputeHelp'
                    : decision() === 'pay'
                      ? 'siPayHelp'
                      : 'siApproveHelp'
                )
              }}
            </p>
          </hlm-dialog-header>
          <form
            id="supplier-invoice-decision"
            class="grid gap-3"
            (submit)="$event.preventDefault(); submit()"
          >
            @if (decision() === 'approve' && deviations().length) {
              <div hlmAlert variant="destructive">
                <svg lucideTriangleAlert aria-hidden="true"></svg>
                <p hlmAlertTitle>{{ t()('siApproveDeviations') }}</p>
                <ul hlmAlertDescription class="m-0 ps-4">
                  @for (entry of deviations(); track $index) {
                    <li>{{ entry }}</li>
                  }
                </ul>
              </div>
            }
            @if (
              decision() === 'dispute' ||
              (decision() === 'approve' && deviations().length)
            ) {
              <div class="grid gap-1.5">
                <label hlmLabel for="supplier-invoice-reason">{{
                  t()(decision() === 'dispute' ? 'siReason' : 'siApproveReason')
                }}</label>
                <textarea
                  hlmTextarea
                  id="supplier-invoice-reason"
                  class="min-h-20"
                  maxlength="500"
                  [formControl]="reason"
                ></textarea>
              </div>
            }
            @if (decision() === 'pay') {
              <div class="grid gap-1.5 sm:max-w-56">
                <label hlmLabel for="supplier-invoice-paid-on">{{
                  t()('siPaidOn')
                }}</label>
                <input
                  hlmInput
                  id="supplier-invoice-paid-on"
                  type="date"
                  [max]="today()"
                  [formControl]="paidOn"
                />
              </div>
            }
            <erp-feedback
              [tone]="dialogNotice()?.tone ?? 'neutral'"
              [message]="noticeText(dialogNotice())"
            />
          </form>
          <hlm-dialog-footer>
            <button
              hlmBtn
              type="button"
              variant="outline"
              [disabled]="busy()"
              (click)="ctx.close()"
            >
              <erp-action-icon action="cancel" />
              {{ t()('cancel') }}
            </button>
            <button
              hlmBtn
              type="submit"
              form="supplier-invoice-decision"
              [variant]="decision() === 'dispute' ? 'destructive' : 'default'"
              [disabled]="busy()"
            >
              <erp-action-icon
                [action]="
                  decision() === 'dispute'
                    ? 'dispute'
                    : decision() === 'pay'
                      ? 'payment'
                      : 'confirm'
                "
              />
              {{ confirmLabel() }}
            </button>
          </hlm-dialog-footer>
        </hlm-dialog-content>
      </hlm-dialog>
    }
  `,
})
export class SupplierInvoiceDetail {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly purchaseOrders = purchaseDirectoryRoute;
  protected readonly inboundMail = inboundMailRoute;
  protected readonly today = today;
  protected readonly invoiceStatus = (state: string) =>
    status('supplierInvoice', state);
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  private readonly access = computed(() => {
    const id = this.path()[2]?.path;
    const scope = this.scope();
    if (
      !id ||
      !isArticleId(id) ||
      !scope ||
      scope === 'invalid' ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential()) return { error: 'siSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      supplierInvoiceGrants.read,
    );
    if (error) return { error };
    return { id: id.toLowerCase(), context: this.api.scopedContext() };
  });
  private readonly attempt = signal(0);
  private readonly result = linkedSignal<unknown, Read>({
    source: this.access,
    computation: () => null,
  });
  protected readonly invoice = computed(() => {
    const result = this.result();
    return result?.kind === 'ok' ? result.value : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    const result = this.result();
    if (!result) return 'busy';
    return result.kind === 'ok' ? null : result.message;
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  protected readonly canReadOrders = computed(() =>
    this.api.canReadPurchaseOrders(),
  );
  protected readonly canReadMail = computed(() =>
    this.has('documents.mail.read'),
  );
  protected readonly canDecide = computed(() =>
    this.has(supplierInvoiceGrants.approve),
  );
  protected readonly approvable = computed(() =>
    ['matched', 'exception', 'disputed'].includes(this.invoice()?.status ?? ''),
  );
  protected readonly disputable = computed(() =>
    ['matched', 'exception', 'approved'].includes(this.invoice()?.status ?? ''),
  );
  protected readonly payable = computed(
    () => this.invoice()?.status === 'approved',
  );
  protected readonly crumbs = computed(() =>
    parentCrumbs({
      label: this.t()('supplierInvoiceList'),
      route: [supplierInvoicesRoute],
    }),
  );

  protected readonly lineRows = computed((): LineRow[] => {
    const saved = this.invoice();
    if (!saved) return [];
    return saved.invoice.lines.map((line) => ({
      id: line.id,
      name: line.name,
      article: line.buyerItemId ?? line.sellerItemId ?? '',
      quantity: line.quantity,
      unit: pieceUnit(line.unit),
      unitPrice: line.unitPrice,
      priceBasis: line.priceBasis,
      net: line.net,
      check: saved.check.lines.find((entry) => entry.line === line.id),
      deviations: saved.check.deviations.filter(
        (deviation) => deviation.line === line.id,
      ),
    }));
  });
  protected readonly lineColumns = computed((): RecordColumn<LineRow>[] => {
    const t = this.t();
    const rows = this.lineRows();
    return [
      {
        key: 'line',
        summary: 'reference',
        label: t('siLineNo'),
        header: true,
        value: (row) => row.id,
      },
      { key: 'article', summary: 'title', label: t('siArticle') },
      { key: 'quantity', label: t('siInvoiced'), numeric: true },
      { key: 'ordered', label: t('siOrdered'), numeric: true },
      { key: 'received', label: t('siReceivedQty'), numeric: true },
      ...(rows.some((row) => row.check?.invoicedBefore)
        ? [
            {
              key: 'invoicedBefore',
              label: t('siInvoicedBefore'),
              numeric: true,
            },
          ]
        : []),
      { key: 'price', label: t('siUnitPrice'), numeric: true },
      { key: 'orderedPrice', label: t('siOrderedPrice'), numeric: true },
      { key: 'net', summary: 'figure', label: t('siNet'), numeric: true },
      { key: 'check', summary: 'status', label: t('siLineCheck') },
    ];
  });
  protected readonly mark = (row: LineRow, cell: string) =>
    row.deviations.some((deviation) => marks[deviation.code]?.includes(cell))
      ? 'font-semibold text-destructive underline decoration-dotted underline-offset-4'
      : '';
  /** A short word for a line's deviation; the full text is listed above. */
  protected readonly codeLabel = (deviation: Deviation) => {
    const key = `siCode_${deviation.code}`;
    return key in codeLabels
      ? this.t()(key as keyof typeof codeLabels)
      : deviation.message;
  };
  protected readonly deviationText = (deviation: Deviation) =>
    deviation.line
      ? `${this.t()('siLineRef').replace('{line}', deviation.line)}: ${deviation.message}`
      : deviation.message;

  // The decision dialog: approve (with accepted deviations), dispute, pay.
  private readonly dialog = viewChild<HlmDialog>('decisionDialog');
  protected readonly decision = signal<Decision>('approve');
  protected readonly deviations = signal<string[]>([]);
  protected readonly reason = new FormControl('', { nonNullable: true });
  protected readonly paidOn = new FormControl('', { nonNullable: true });
  protected readonly busy = signal(false);
  protected readonly dialogNotice = signal<Notice | null>(null);
  protected readonly pageNotice = signal<Notice | null>(null);
  protected readonly downloadBusy = signal(false);
  protected readonly dialogTitle = computed(() => {
    const number = this.invoice()?.invoice.number ?? '';
    const key: Message =
      this.decision() === 'dispute'
        ? 'siDisputeTitle'
        : this.decision() === 'pay'
          ? 'siPayTitle'
          : 'siApproveTitle';
    return this.t()(key).replace('{number}', number);
  });
  protected readonly confirmLabel = computed(() =>
    this.t()(
      this.decision() === 'dispute'
        ? 'siDisputeConfirm'
        : this.decision() === 'pay'
          ? 'siMarkPaid'
          : this.deviations().length
            ? 'siApproveAccept'
            : 'siApproveConfirm',
    ),
  );
  protected readonly noticeText = (notice: Notice | null) =>
    notice
      ? this.t()(notice.message).replace('{detail}', notice.detail ?? '')
      : '';
  private lifetime = new AbortController();

  constructor() {
    inject(DocumentTitle).record(() => this.invoice()?.invoice.number);
    inject(WorkspaceRecords).watch(() => {
      const invoice = this.invoice();
      return invoice
        ? {
            area: 'supplierInvoiceList',
            route: [supplierInvoicesRoute, invoice.id],
            label: invoice.invoice.number,
          }
        : null;
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const access = this.access();
      this.attempt();
      if (!access.id || !this.api.credentialStillCurrent()) return;
      this.lifetime.abort();
      this.lifetime = new AbortController();
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.read(access.id, controller.signal, true);
    });
  }

  private async read(id: string, signal: AbortSignal, fresh = false) {
    if (fresh) this.result.set(null);
    const read = await readSupplierInvoice(
      id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.result.set(
      read.kind === 'ok'
        ? read
        : {
            kind: 'failed',
            message:
              read.kind === 'denied'
                ? 'siReadRequired'
                : read.kind === 'missing'
                  ? 'siMissing'
                  : 'siUnavailableOne',
          },
    );
  }

  protected retry() {
    this.attempt.update((value) => value + 1);
  }

  protected start(decision: Decision, saved: SupplierInvoice) {
    this.decision.set(decision);
    this.deviations.set(
      decision === 'approve'
        ? saved.check.deviations.map((entry) => this.deviationText(entry))
        : [],
    );
    this.reason.setValue('');
    this.paidOn.setValue(today());
    this.dialogNotice.set(null);
    this.pageNotice.set(null);
    this.dialog()?.open();
  }

  protected closed() {
    this.dialogNotice.set(null);
  }

  protected async submit() {
    const saved = this.invoice();
    if (!saved || this.busy()) return;
    const decision = this.decision();
    const reason = this.reason.value.trim();
    const accepting = decision === 'approve' && this.deviations().length > 0;
    if ((accepting || decision === 'dispute') && !reason) {
      this.dialogNotice.set({
        message: accepting
          ? 'siApproveReasonRequired'
          : 'siDisputeReasonRequired',
        tone: 'error',
      });
      return;
    }
    const paidOn = this.paidOn.value;
    if (
      decision === 'pay' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || paidOn > today())
    ) {
      this.dialogNotice.set({ message: 'siPayDateInvalid', tone: 'error' });
      return;
    }
    const headers = this.api.requestHeaders();
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.dialogNotice.set({ message: 'busy', tone: 'neutral' });
    const result: SupplierInvoiceWrite =
      decision === 'dispute'
        ? await disputeSupplierInvoice(saved, reason, headers, signal)
        : decision === 'pay'
          ? await markSupplierInvoicePaid(saved, paidOn, headers, signal)
          : await approveSupplierInvoice(
              saved,
              accepting ? { reason } : null,
              headers,
              signal,
            );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.result.set({ kind: 'ok', value: result.value });
      this.dialog()?.close();
      this.pageNotice.set({
        message:
          decision === 'dispute'
            ? 'siDisputed'
            : decision === 'pay'
              ? 'siPaidDone'
              : 'siApproved',
        tone: 'success',
      });
      return;
    }
    // The check found deviations now: list them and ask to accept them.
    const found =
      result.kind === 'conflict' && decision === 'approve'
        ? deviationsOf(result.detail)
        : null;
    if (found?.length) {
      this.deviations.set(found);
      this.dialogNotice.set(null);
      return;
    }
    if (result.kind === 'conflict' && !result.detail) {
      // A stale revision: read the invoice again, decide again.
      this.dialog()?.close();
      this.pageNotice.set({ message: 'siStale', tone: 'error' });
      void this.read(saved.id, signal);
      return;
    }
    this.dialogNotice.set(
      result.kind === 'denied'
        ? { message: 'siDecisionDenied', tone: 'error' }
        : result.kind === 'missing'
          ? { message: 'siMissing', tone: 'error' }
          : result.kind === 'unknown'
            ? { message: 'siDecisionUnknown', tone: 'error' }
            : result.detail
              ? {
                  message: 'siDecisionRefused',
                  detail: result.detail,
                  tone: 'error',
                }
              : { message: 'siDecisionRefusedPlain', tone: 'error' },
    );
    if (result.kind === 'unknown') void this.read(saved.id, signal);
  }

  protected async download(saved: SupplierInvoice) {
    if (this.downloadBusy()) return;
    this.downloadBusy.set(true);
    this.pageNotice.set({ message: 'busy', tone: 'neutral' });
    const signal = this.lifetime.signal;
    const read = await readFile(
      supplierInvoiceOriginalPath(saved.id),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.downloadBusy.set(false);
    if (read.kind !== 'ready') {
      this.pageNotice.set({
        message: read.kind === 'denied' ? 'siReadRequired' : 'siDownloadFailed',
        tone: 'error',
      });
      return;
    }
    this.pageNotice.set(null);
    saveBlob(read.file, saved.file.name);
  }
}
