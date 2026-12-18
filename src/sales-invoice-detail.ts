import { MailConversation } from './mail-conversation';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideBanknoteArrowDown } from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { ActionIcon } from './action-icon';
import { ArticleApi, isArticleId } from './article-api';
import { DocumentTitle } from './document-title';
import type { Message } from './messages';
import type { OwnerFailure, OwnerWrite } from './owner-client';
import { partnerRead, partnersRoute } from './partner-api';
import { Preferences } from './preferences';
import { salesDefinitions, salesProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import { RecordLayout } from './record-layout';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { RecordList, type RecordColumn } from './record-list';
import { RecordMail } from './record-mail';
import { salesOrdersRoute } from './sales-api';
import {
  exceeds,
  invoiceGrants,
  invoicePdfPath,
  paymentAmount,
  readInvoice,
  readInvoicePayments,
  readInvoiceXml,
  recordPayment,
  salesInvoicesRoute,
  saveBlob,
  type Invoice,
  type InvoiceBalance,
  type InvoiceLine,
  type Payment,
} from './sales-invoice-api';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { Feedback, PageHeading, parentCrumbs, StatusLabel } from './ui';
import { status, Values } from './values';
import { WorkspaceRecords } from './workspace-records';

type Read<T> =
  { kind: 'ok'; value: T } | { kind: 'failed'; message: Message } | null;

const paymentFailures = {
  denied: 'invoicePaymentDenied',
  missing: 'invoiceMissing',
  conflict: 'invoicePaymentConflict',
  invalid: 'invoicePaymentRefused',
  unknown: 'invoicePaymentUnknown',
} as const satisfies Record<OwnerFailure<OwnerWrite<Payment>>, Message>;
const today = () => new Date().toISOString().slice(0, 10);

// One issued invoice (erp4us#768): what was billed, what is still open and
// the payments received. Sales owns every figure and the status; recording a
// payment is the person's confirmed command.
@Component({
  imports: [
    MailConversation,
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    PageHeading,
    ProcessStrip,
    ReactiveFormsModule,
    RecordLayout,
    RecordList,
    RecordMail,
    RouterLink,
    StatusLabel,
    TaskNavigator,
  ],
  template: `
    <erp-page-heading
      [title]="invoice()?.number ?? t()('invoiceDetail')"
      [crumbs]="crumbs()"
      [subtitle]="invoice()?.customer?.name"
    />
    <erp-process-strip
      [label]="t()('salesNavigation')"
      [stages]="stages()"
      current="invoice"
    />
    @if (message(); as notice) {
      <erp-feedback
        [tone]="notice === 'busy' ? 'neutral' : 'error'"
        [message]="t()(notice)"
      />
      @if (notice === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (notice === 'invoiceUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="retry()">
          <erp-action-icon action="retry" />
          {{ t()('invoiceRetry') }}
        </button>
      }
    }
    @if (invoice(); as saved) {
      @let item = balance()?.item;
      <erp-record-layout>
        <erp-task-navigator
          aside
          id="sales-invoice-tasks"
          [label]="t()('recordTasks')"
          [tasks]="tasks()"
          [current]="item?.status === 'paid' ? undefined : 'payment'"
          [expanded]="wide()"
        />
        <section
          id="sales-invoice-facts"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="sales-invoice-status"
        >
          <h2
            class="mt-0 mb-3 flex items-center gap-2 text-base font-semibold"
            id="sales-invoice-status"
          >
            {{ t()('salesOrderStatus') }}:
            @if (item) {
              @let state = invoiceStatus(item.status);
              <erp-status-label [tone]="state.tone">{{
                t()(state.label)
              }}</erp-status-label>
            }
          </h2>
          @if (item?.status === 'overdue') {
            <erp-feedback
              tone="error"
              [message]="
                t()('invoiceOverdueHint')
                  .replace('{date}', format().date(saved.dueDate))
                  .replace('{amount}', format().money(item!.remaining))
              "
            />
          }
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('customer') }}</dt>
            <dd>
              @if (partnerScope()) {
                <a
                  [routerLink]="[partnersRoute, saved.customer.id]"
                  [queryParams]="partnerScope()"
                  >{{ saved.customer.name }}</a
                >
              } @else {
                {{ saved.customer.name }}
              }
              ·
              <bdi class="font-mono text-muted-foreground">{{
                saved.customer.code
              }}</bdi>
            </dd>
            <dt>{{ t()('invoiceOrder') }}</dt>
            <dd>
              @if (orderScope()) {
                <a
                  [routerLink]="[salesOrdersRoute, saved.orderId]"
                  [queryParams]="orderScope()"
                  >{{ saved.orderNumber }}</a
                >
              } @else {
                {{ saved.orderNumber }}
              }
            </dd>
            <dt>{{ t()('invoiceKind') }}</dt>
            <dd>
              {{ t()(saved.finalInvoice ? 'invoiceFinal' : 'invoicePartial') }}
            </dd>
            <dt>{{ t()('invoiceIssued') }}</dt>
            <dd>{{ format().instant(saved.issuedAt) }}</dd>
            <dt>{{ t()('invoiceDueDate') }}</dt>
            <dd>
              {{ format().date(saved.dueDate) }} ·
              {{
                t()('invoicePaymentDays').replace(
                  '{days}',
                  saved.paymentDays.toString()
                )
              }}
            </dd>
            <dt>{{ t()('invoiceDeliveryNotes') }}</dt>
            <dd>
              @for (note of saved.deliveryNotes; track note.shipmentId) {
                <span class="block"
                  >{{ note.number }} ·
                  <span class="text-muted-foreground">{{
                    format().instant(note.shippedAt)
                  }}</span></span
                >
              }
            </dd>
            <dt>{{ t()('invoiceTotal') }}</dt>
            <dd class="font-semibold">{{ format().money(saved.total) }}</dd>
            @if (item) {
              <dt>{{ t()('invoiceRemaining') }}</dt>
              <dd class="font-semibold">
                {{ format().money(item.remaining) }}
              </dd>
            }
          </dl>
          <erp-record-mail
            class="mt-3 block"
            [record]="{ kind: 'sales-invoice', id: saved.id }"
            [number]="saved.number"
            [partnerId]="saved.customer.id"
            [pdfPath]="pdfPath()"
            [eInvoice]="true"
            audience="customer"
          >
            @if (payable()) {
              <button
                hlmBtn
                type="button"
                aria-controls="sales-invoice-payment"
                [variant]="paying() ? 'outline' : 'default'"
                [attr.aria-expanded]="paying()"
                (click)="togglePayment()"
              >
                <erp-action-icon action="payment" />
                {{ t()('invoiceRecordPayment') }}
              </button>
            }
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="xmlBusy()"
              (click)="downloadXml(saved)"
            >
              <erp-action-icon action="eInvoice" />
              {{ t()('invoiceDownloadXml') }}
            </button>
          </erp-record-mail>
          <erp-feedback
            [tone]="xmlMessage() === 'busy' ? 'neutral' : 'error'"
            [message]="xmlMessage() ? t()(xmlMessage()!) : ''"
          />
          @if (paying() && item) {
            <form
              id="sales-invoice-payment"
              class="mt-3 grid max-w-xl gap-3 rounded-md border p-3"
              aria-labelledby="sales-invoice-payment-title"
              (submit)="$event.preventDefault(); record(saved, item.remaining)"
            >
              <h3
                #paymentHeading
                tabindex="-1"
                class="m-0 text-base font-semibold"
                id="sales-invoice-payment-title"
              >
                {{ t()('invoiceRecordPayment') }}
              </h3>
              <p class="m-0" id="sales-invoice-payment-help">
                {{ t()('invoicePaymentHelp') }}
              </p>
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="grid gap-1">
                  <label hlmLabel for="sales-invoice-payment-amount"
                    >{{ t()('invoicePaymentAmount') }} (EUR)</label
                  >
                  <input
                    hlmInput
                    id="sales-invoice-payment-amount"
                    inputmode="decimal"
                    autocomplete="off"
                    maxlength="20"
                    [formControl]="amount"
                  />
                </div>
                <div class="grid gap-1">
                  <label hlmLabel for="sales-invoice-payment-date">{{
                    t()('invoicePaymentDate')
                  }}</label>
                  <input
                    hlmInput
                    id="sales-invoice-payment-date"
                    type="date"
                    [max]="today()"
                    [formControl]="paymentDate"
                  />
                </div>
              </div>
              <div class="grid gap-1">
                <label hlmLabel for="sales-invoice-payment-reference">{{
                  t()('invoicePaymentReference')
                }}</label>
                <input
                  hlmInput
                  id="sales-invoice-payment-reference"
                  autocomplete="off"
                  maxlength="140"
                  aria-describedby="sales-invoice-payment-reference-hint"
                  [formControl]="reference"
                />
                <small
                  id="sales-invoice-payment-reference-hint"
                  class="text-muted-foreground"
                  >{{ t()('invoicePaymentReferenceHint') }}</small
                >
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  hlmBtn
                  type="submit"
                  aria-describedby="sales-invoice-payment-help"
                  [disabled]="paymentBusy()"
                >
                  <erp-action-icon action="confirm" />
                  {{ t()('invoicePaymentConfirm') }}
                </button>
                <button
                  hlmBtn
                  variant="outline"
                  type="button"
                  [disabled]="paymentBusy()"
                  (click)="paying.set(false)"
                >
                  <erp-action-icon action="cancel" />
                  {{ t()('cancel') }}
                </button>
              </div>
            </form>
          }
          <erp-feedback
            [tone]="paymentNotice()?.tone ?? 'neutral'"
            [message]="paymentText()"
          />
        </section>
        <section
          id="sales-invoice-lines"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="sales-invoice-lines-title"
        >
          <h2
            class="mt-0 mb-3 text-base font-semibold"
            id="sales-invoice-lines-title"
          >
            {{ t()('invoiceLines') }}
          </h2>
          <erp-record-list
            [caption]="t()('invoiceLines')"
            [hideCaption]="true"
            [columns]="lineColumns()"
            [rows]="saved.lines"
            [key]="lineKey"
          />
          <dl
            class="ms-auto mt-3 grid max-w-sm grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 [&_dd]:text-end [&_dd]:tabular-nums [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('invoiceNet') }}</dt>
            <dd>{{ format().money(saved.net) }}</dd>
            @for (tax of saved.taxes; track tax.percent) {
              <dt>
                {{
                  t()('invoiceVatAt')
                    .replace('{percent}', format().percent(tax.percent))
                    .replace('{amount}', format().money(tax.taxable))
                }}
              </dt>
              <dd>{{ format().money(tax.amount) }}</dd>
            }
            <dt class="font-semibold text-foreground!">
              {{ t()('invoiceTotal') }}
            </dt>
            <dd class="font-semibold">{{ format().money(saved.total) }}</dd>
            @if (item && paid(); as amount) {
              <dt>{{ t()('invoicePaid') }}</dt>
              <dd>− {{ format().money(amount) }}</dd>
              <dt class="font-semibold text-foreground!">
                {{ t()('invoiceRemaining') }}
              </dt>
              <dd class="font-semibold">
                {{ format().money(item.remaining) }}
              </dd>
            }
          </dl>
        </section>
        <section
          id="sales-invoice-payments"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="sales-invoice-payments-title"
        >
          <h2
            class="mt-0 mb-3 text-base font-semibold"
            id="sales-invoice-payments-title"
          >
            {{ t()('invoicePayments') }}
          </h2>
          @if (balance(); as current) {
            @if (current.payments.length) {
              <erp-record-list
                [caption]="t()('invoicePayments')"
                [hideCaption]="true"
                [columns]="paymentColumns()"
                [rows]="current.payments"
                [key]="paymentKey"
              />
            } @else {
              <p class="m-0 text-muted-foreground">
                {{ t()('invoiceNoPayments') }}
              </p>
            }
          } @else if (paymentsMessage(); as notice) {
            <erp-feedback
              [tone]="notice === 'busy' ? 'neutral' : 'error'"
              [message]="t()(notice)"
            />
          }
        </section>
        <erp-mail-conversation
          id="sales-invoice-mail"
          sectionId="sales-invoice-mail"
          [reference]="{ kind: 'sales-invoice', id: saved.id }"
          [partnerId]="saved.customer.id"
        />
        <details class="record-provenance">
          <summary>{{ t()('invoiceId') }}</summary>
          <p>
            <code>{{ saved.id }}</code>
          </p>
        </details>
      </erp-record-layout>
    }
  `,
})
export class SalesInvoiceDetail {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly partnersRoute = partnersRoute;
  protected readonly today = today;
  protected readonly invoiceStatus = (state: string) =>
    status('invoice', state);
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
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
    if (!this.api.freshCredential()) return { error: 'invoiceSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      invoiceGrants.read,
    );
    if (error) return { error };
    return { id: id.toLowerCase(), context: this.api.scopedContext() };
  });
  private readonly attempt = signal(0);
  private readonly result = linkedSignal<unknown, Read<Invoice>>({
    source: this.access,
    computation: () => null,
  });
  private readonly payments = linkedSignal<unknown, Read<InvoiceBalance>>({
    source: this.access,
    computation: () => null,
  });
  protected readonly invoice = computed(() => {
    const result = this.result();
    return result?.kind === 'ok' ? result.value : null;
  });
  protected readonly balance = computed(() => {
    const result = this.payments();
    return result?.kind === 'ok' ? result.value : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    const result = this.result();
    if (!result) return 'busy';
    return result.kind === 'ok' ? null : result.message;
  });
  protected readonly paymentsMessage = computed<Message | null>(() => {
    const result = this.payments();
    if (!result) return 'busy';
    return result.kind === 'ok' ? null : result.message;
  });
  private readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  protected readonly partnerScope = computed(() =>
    this.has(partnerRead) ? this.scopeQuery() : undefined,
  );
  protected readonly orderScope = computed(() =>
    this.has('sales.order.read') ? this.scopeQuery() : undefined,
  );
  protected readonly pdfPath = computed(() => {
    const invoice = this.invoice();
    return invoice ? invoicePdfPath(invoice.id) : null;
  });
  protected readonly payable = computed(
    () =>
      this.has(invoiceGrants.payment) &&
      (this.balance()?.item.remaining ?? '0.00') !== '0.00',
  );
  protected readonly paid = computed(() => {
    const invoice = this.invoice();
    const item = this.balance()?.item;
    if (!invoice || !item || item.remaining === invoice.total) return null;
    const cents =
      BigInt(invoice.total.replace('.', '')) -
      BigInt(item.remaining.replace('.', ''));
    return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
  });
  protected readonly crumbs = computed(() =>
    parentCrumbs({
      label: this.t()('salesInvoiceList'),
      route: [salesInvoicesRoute],
    }),
  );
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  // The order and its shipments are done once an invoice bills them.
  protected readonly stages = computed(() => {
    const invoice = this.invoice();
    const paid = this.balance()?.item.status === 'paid';
    return salesProcess(this.t(), {
      order: {
        state: invoice ? 'done' : undefined,
        link:
          invoice && this.orderScope()
            ? {
                route: [salesOrdersRoute, invoice.orderId],
                queryParams: this.orderScope(),
              }
            : null,
      },
      shipment: { state: invoice ? 'done' : undefined },
      invoice: { state: !invoice ? undefined : paid ? 'done' : 'current' },
    });
  });
  protected readonly tasks = computed((): WorkTask[] => {
    const invoice = this.invoice();
    if (!invoice) return [];
    const t = this.t();
    const balance = this.balance();
    const last = balance?.payments.at(-1);
    return [
      {
        id: 'invoice',
        phase: t('stageInvoice'),
        label: t('taskInvoice'),
        icon: salesDefinitions.invoice.icon,
        fragment: 'sales-invoice-facts',
        state: 'done',
        done: {
          at: invoice.issuedAt,
          outcome: t(invoice.finalInvoice ? 'invoiceFinal' : 'invoicePartial'),
        },
      },
      {
        id: 'payment',
        phase: t('stageInvoice'),
        label: t('taskPayment'),
        icon: LucideBanknoteArrowDown,
        fragment: 'sales-invoice-payments',
        state: !balance
          ? undefined
          : balance.item.status === 'paid'
            ? 'done'
            : 'open',
        done:
          balance?.item.status === 'paid' && last
            ? { at: last.recordedAt }
            : null,
      },
    ];
  });
  protected readonly lineKey = (line: InvoiceLine) => line.lineId;
  protected readonly lineColumns = computed((): RecordColumn<InvoiceLine>[] => {
    const t = this.t();
    const format = this.format();
    const lines = this.invoice()?.lines ?? [];
    return [
      {
        key: 'article',
        label: t('invoiceArticle'),
        header: true,
        value: (line) => `${line.name} · ${line.sku}`,
        sort: (line) => line.name,
      },
      {
        key: 'quantity',
        label: t('planningPieces'),
        numeric: true,
        value: (line) => format.quantity(line.quantity, 'EA'),
        sort: (line) => Number(line.quantity),
      },
      {
        key: 'price',
        label: t('salesUnitPrice'),
        numeric: true,
        value: (line) => format.unitPrice(line.unitPrice, line.per, 'EA'),
        sort: (line) => Number(line.unitPrice),
      },
      ...(lines.some((line) => line.discountPercent)
        ? [
            {
              key: 'discount',
              label: t('quotationLineDiscount'),
              numeric: true,
              value: (line: InvoiceLine) =>
                line.discountPercent
                  ? format.percent(line.discountPercent)
                  : '–',
            },
          ]
        : []),
      ...(lines.some((line) => line.orderDiscount !== '0.00')
        ? [
            {
              key: 'order-discount',
              label: t('invoiceOrderDiscount'),
              numeric: true,
              value: (line: InvoiceLine) =>
                line.orderDiscount === '0.00'
                  ? '–'
                  : `− ${format.money(line.orderDiscount)}`,
            },
          ]
        : []),
      {
        key: 'vat',
        label: t('invoiceVat'),
        numeric: true,
        value: (line) => format.percent(line.vatPercent),
      },
      {
        key: 'net',
        summary: 'figure',
        label: t('quotationLineNet'),
        numeric: true,
        value: (line) => format.money(line.net),
        sort: (line) => Number(line.net),
      },
    ];
  });
  protected readonly paymentKey = (payment: Payment) => payment.commandId;
  protected readonly paymentColumns = computed((): RecordColumn<Payment>[] => {
    const t = this.t();
    const format = this.format();
    return [
      {
        key: 'date',
        summary: 'reference',
        label: t('invoicePaymentDate'),
        header: true,
        value: (payment) => format.date(payment.paymentDate),
        sort: (payment) => payment.paymentDate,
      },
      {
        key: 'reference',
        summary: 'title',
        label: t('invoicePaymentReference'),
        value: (payment) => payment.reference,
      },
      {
        key: 'amount',
        summary: 'figure',
        label: t('invoicePaymentAmount'),
        numeric: true,
        value: (payment) => format.money(payment.amount),
        sort: (payment) => Number(payment.amount),
      },
      {
        key: 'remaining',
        label: t('invoiceBalanceAfter'),
        numeric: true,
        value: (payment) => format.money(payment.remaining),
      },
      {
        key: 'recorded',
        label: t('invoiceRecordedAt'),
        value: (payment) => format.instant(payment.recordedAt),
        sort: (payment) => payment.recordedAt,
      },
    ];
  });

  // Record payment: amount (the open balance), date (today) and reference.
  protected readonly paying = linkedSignal({
    source: this.access,
    computation: () => false,
  });
  private readonly paymentHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('paymentHeading');
  protected readonly amount = new FormControl('', { nonNullable: true });
  protected readonly paymentDate = new FormControl('', { nonNullable: true });
  protected readonly reference = new FormControl('', { nonNullable: true });
  protected readonly paymentBusy = signal(false);
  protected readonly paymentNotice = signal<{
    key: Message;
    tone: 'neutral' | 'success' | 'error';
    amount?: string;
  } | null>(null);
  protected readonly paymentText = computed(() => {
    const notice = this.paymentNotice();
    if (!notice) return '';
    const text = this.t()(notice.key);
    return notice.amount
      ? text.replace('{amount}', this.format().money(notice.amount))
      : text;
  });
  private paymentCommand: { key: string; id: string } | null = null;
  protected readonly xmlBusy = signal(false);
  protected readonly xmlMessage = signal<Message | null>(null);
  private lifetime = new AbortController();

  constructor() {
    inject(DocumentTitle).record(() => this.invoice()?.number);
    inject(WorkspaceRecords).watch(() => {
      const invoice = this.invoice();
      return invoice
        ? {
            area: 'salesInvoiceList',
            route: [salesInvoicesRoute, invoice.id],
            label: invoice.number,
          }
        : null;
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const access = this.access();
      this.attempt();
      this.lifetime.abort();
      this.lifetime = new AbortController();
      this.paymentBusy.set(false);
      this.paymentNotice.set(null);
      this.xmlBusy.set(false);
      this.xmlMessage.set(null);
      this.paymentCommand = null;
      if (!access.id || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      this.payments.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      void readInvoice(access.id, headers, controller.signal).then((read) => {
        if (controller.signal.aborted || this.access() !== access) return;
        this.result.set(
          read.kind === 'ok'
            ? read
            : {
                kind: 'failed',
                message:
                  read.kind === 'denied'
                    ? 'invoiceReadRequired'
                    : read.kind === 'missing'
                      ? 'invoiceMissing'
                      : 'invoiceUnavailable',
              },
        );
      });
      void this.readPayments(access.id, headers, controller.signal);
    });
  }

  private async readPayments(
    id: string,
    headers: Record<string, string>,
    signal: AbortSignal,
  ) {
    const read = await readInvoicePayments(id, headers, signal);
    if (signal.aborted) return;
    this.payments.set(
      read.kind === 'ok'
        ? read
        : {
            kind: 'failed',
            message:
              read.kind === 'denied'
                ? 'invoiceReadRequired'
                : 'invoicePaymentsUnavailable',
          },
    );
  }

  protected retry() {
    this.attempt.update((value) => value + 1);
  }

  protected togglePayment() {
    if (this.paying()) {
      this.paying.set(false);
      return;
    }
    const item = this.balance()?.item;
    if (!item) return;
    this.amount.setValue(item.remaining);
    this.paymentDate.setValue(today());
    this.reference.setValue('');
    this.paymentNotice.set(null);
    this.paying.set(true);
    afterNextRender(() => this.paymentHeading()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async record(invoice: Invoice, remaining: string) {
    if (this.paymentBusy()) return;
    const amount = paymentAmount(this.amount.value);
    const paymentDate = this.paymentDate.value;
    const reference = this.reference.value.trim();
    if (
      !amount ||
      exceeds(amount, remaining) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) ||
      paymentDate > today() ||
      !reference ||
      reference.length > 140 ||
      /[\u0000-\u001f\u007f]/.test(reference)
    ) {
      this.paymentNotice.set({ key: 'invoicePaymentInvalid', tone: 'error' });
      return;
    }
    const input = { amount, paymentDate, reference };
    // The same reviewed payment reuses its command; a lost answer replays.
    const key = JSON.stringify([invoice.id, input]);
    if (this.paymentCommand?.key !== key)
      this.paymentCommand = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.paymentBusy.set(true);
    this.paymentNotice.set({ key: 'busy', tone: 'neutral' });
    const result = await recordPayment(
      invoice.id,
      this.paymentCommand.id,
      input,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.paymentBusy.set(false);
    if (result.kind !== 'ok') {
      if (result.kind !== 'unknown') this.paymentCommand = null;
      this.paymentNotice.set({
        key: paymentFailures[result.kind],
        tone: 'error',
      });
      // A changed balance is read again before the person retries.
      if (result.kind === 'conflict')
        void this.readPayments(invoice.id, this.api.requestHeaders(), signal);
      return;
    }
    this.paymentCommand = null;
    this.paying.set(false);
    const left = result.value.remaining;
    this.paymentNotice.set(
      left === '0.00'
        ? { key: 'invoicePaymentSettled', tone: 'success' }
        : { key: 'invoicePaymentSaved', tone: 'success', amount: left },
    );
    void this.readPayments(invoice.id, this.api.requestHeaders(), signal);
  }

  protected async downloadXml(invoice: Invoice) {
    if (this.xmlBusy()) return;
    const signal = this.lifetime.signal;
    this.xmlBusy.set(true);
    this.xmlMessage.set('busy');
    const result = await readInvoiceXml(
      invoice.id,
      invoice.number,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.xmlBusy.set(false);
    if (result.kind === 'ready') {
      this.xmlMessage.set(null);
      saveBlob(result.xml, result.name);
      return;
    }
    this.xmlMessage.set(
      result.kind === 'denied'
        ? 'invoiceReadRequired'
        : result.kind === 'incomplete'
          ? 'invoiceXmlIncomplete'
          : result.kind === 'missing'
            ? 'invoiceMissing'
            : 'invoiceXmlUnavailable',
    );
  }
}
