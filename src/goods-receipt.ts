import { MailNewBlock } from './mail-new-block';
import { ActionIcon } from './action-icon';
import { WorkspaceRecords } from './workspace-records';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideCalendarCheck } from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { stepBy } from './actor-name';
import { ArticleApi, salesOrderRead } from './article-api';
import type { Message } from './messages';
import {
  listOrderPurchaseOrders,
  readOrderPurchaseOrder,
  readReceipts,
  type OrderPurchaseOrder,
  type PurchasingRead,
  type ReceiptStatus,
} from './order-purchasing-api';
import { goodsReceiptGrants, goodsReceiptRoute } from './goods-receipt-route';
import { Preferences } from './preferences';
import { purchaseDefinitions, purchaseProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { RecordLayout } from './record-layout';
import { recordScopeQuery } from './record-links';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { salesOrdersRoute } from './sales-api';
import { TaskNavigator, type WorkTask } from './task-navigator';
import {
  Feedback,
  ListPanel,
  PageHeading,
  StatusLabel,
  parentCrumbs,
} from './ui';
import { status, statuses, Values } from './values';

const readFailures = {
  denied: 'goodsReceiptDenied',
  missing: 'goodsReceiptMissing',
  unavailable: 'goodsReceiptUnavailable',
} as const satisfies Record<
  Exclude<PurchasingRead<unknown>['kind'], 'ok'>,
  Message
>;

// Purchase orders the warehouse can receive or has received.
const receivable = ['issued', 'partly_received', 'received'] as const;

type Loaded = { order: OrderPurchaseOrder; receipts: ReceiptStatus };

/**
 * A purchase order's goods receipt: what was expected, each receipt as
 * Inventory booked it and by whom, and ordered against received per line.
 * Without an ID, the purchase orders to receive. Reads only; booking stays
 * on the purchase order.
 */
@Component({
  imports: [
    MailNewBlock,
    ActionIcon,
    Feedback,
    HlmButtonImports,
    ListPanel,
    PageHeading,
    ProcessStrip,
    RecordCell,
    RecordLayout,
    RecordList,
    RouterLink,
    StatusLabel,
    TaskNavigator,
  ],
  host: { class: 'grid min-w-0 gap-(--section-gap)' },
  template: `
    <erp-page-heading
      [title]="title()"
      [description]="orderId() ? undefined : t()('goodsReceiptsIntro')"
      [crumbs]="crumbs()"
    />
    @if (orderId()) {
      <erp-process-strip
        [label]="t()('purchaseFlow')"
        [parent]="salesParent()"
        [stages]="stages()"
        current="receipt"
      />
    }
    @if (message(); as notice) {
      @if (notice === 'busy') {
        <erp-feedback [message]="t()('busy')" />
      } @else {
        <erp-feedback tone="error" [message]="t()(notice)" />
        @if (notice === 'goodsReceiptUnavailable') {
          <button hlmBtn variant="outline" type="button" (click)="retry()">
            <erp-action-icon action="retry" />
            {{ t()('goodsReceiptRetry') }}
          </button>
        }
      }
    }
    @if (loaded(); as saved) {
      @let order = saved.order;
      @let status = saved.receipts;
      <erp-record-layout>
        <erp-task-navigator
          aside
          id="goods-receipt-tasks"
          [label]="t()('recordTasks')"
          [tasks]="tasks()"
          [current]="currentTask()"
          [expanded]="wide()"
        />
        <section
          id="goods-receipt-facts"
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="goods-receipt-status"
        >
          <h2
            class="mt-0 mb-3 flex items-center gap-2 text-base font-semibold"
            id="goods-receipt-status"
          >
            {{ t()('salesOrderStatus') }}:
            <erp-status-label [tone]="purchaseStatus[order.state].tone">{{
              t()(purchaseStatus[order.state].label)
            }}</erp-status-label>
          </h2>
          @if (order.state === 'cancelled') {
            <p>{{ t()('goodsReceiptCancelled') }}</p>
          }
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('goodsReceiptOrder') }}</dt>
            <dd>
              @if (orderLink(); as link) {
                <a [routerLink]="link.route" [queryParams]="link.queryParams"
                  ><bdi>{{ order.number }}</bdi></a
                >
              } @else {
                <bdi>{{ order.number }}</bdi>
              }
            </dd>
            <dt>{{ t()('goodsReceiptSupplier') }}</dt>
            <dd>
              <bdi>{{ order.supplier.name }}</bdi> ·
              <bdi class="font-mono text-muted-foreground">{{
                order.supplier.code
              }}</bdi>
            </dd>
            <dt>{{ t()('goodsReceiptExpected') }}</dt>
            <dd>
              {{ format().date(status.expectedDate ?? order.expectedDate) }}
            </dd>
            @if (order.confirmation; as confirmation) {
              <dt>{{ t()('goodsReceiptConfirmed') }}</dt>
              <dd>{{ format().date(confirmation.deliveryDate) }}</dd>
            }
            <dt>{{ t()('goodsReceiptForSalesOrder') }}</dt>
            <dd>
              @if (salesParent(); as link) {
                <a [routerLink]="link.route" [queryParams]="link.queryParams">{{
                  t()('salesOrderDetail')
                }}</a>
              } @else if (order.salesOrderId) {
                {{ t()('salesOrderDetail') }}
              } @else {
                {{ t()('goodsReceiptForStock') }}
              }
            </dd>
          </dl>
        </section>

        <section
          id="goods-receipt-lines"
          erpListPanel
          headingId="goods-receipt-lines-heading"
          [title]="t()('goodsReceiptLines')"
        >
          <erp-record-list
            listId="goods-receipt.lines"
            [caption]="t()('goodsReceiptLines')"
            [hideCaption]="true"
            [rows]="lines()"
            key="lineId"
          >
            <ng-template
              [erpCellOf]="lines()"
              [sortValue]="(line) => line.name"
              erpCell="goodsReceiptArticle"
              [label]="t()('goodsReceiptArticle')"
              let-line
            >
              <bdi class="block font-medium">{{ line.name }}</bdi>
              <span class="block font-mono text-xs text-muted-foreground"
                ><bdi>{{ line.sku }}</bdi>
                @if (line.version) {
                  · <bdi>{{ line.version.label }}</bdi>
                }
                @if (line.revision) {
                  · <bdi>{{ line.revision }}</bdi>
                }
              </span>
            </ng-template>
            <ng-template
              [erpCellOf]="lines()"
              [sortValue]="(line) => +line.ordered"
              erpCell="goodsReceiptOrdered"
              [label]="t()('goodsReceiptOrdered')"
              let-line
              numeric
            >
              {{ format().quantity(line.ordered, 'EA') }}
            </ng-template>
            @if (selected()) {
              <ng-template
                [erpCellOf]="lines()"
                [sortValue]="(line) => +line.now"
                erpCell="goodsReceiptThisReceipt"
                [label]="t()('goodsReceiptThisReceipt')"
                let-line
                numeric
              >
                <strong>
                  {{ format().quantity(line.now, 'EA') }}
                </strong>
              </ng-template>
            }
            <ng-template
              [erpCellOf]="lines()"
              [sortValue]="(line) => +line.received"
              erpCell="goodsReceiptReceived"
              [label]="t()('goodsReceiptReceived')"
              let-line
              numeric
            >
              {{ format().quantity(line.received, 'EA') }}
            </ng-template>
            <ng-template
              [erpCellOf]="lines()"
              [sortValue]="(line) => +line.open"
              erpCell="goodsReceiptOpen"
              [label]="t()('goodsReceiptOpen')"
              let-line
              numeric
            >
              {{ format().quantity(line.open, 'EA') }}
            </ng-template>
          </erp-record-list>
        </section>

        <section
          id="goods-receipt-bookings"
          erpListPanel
          headingId="goods-receipt-bookings-heading"
          [title]="t()('goodsReceiptBookings')"
        >
          @if (!status.receipts.length) {
            <p class="m-0 text-muted-foreground">
              {{ t()('goodsReceiptNoBookings') }}
            </p>
          }
          <ol class="m-0 grid list-none gap-2 p-0">
            @for (receipt of status.receipts; track receipt.id) {
              <li
                [id]="'goods-receipt-' + receipt.id"
                class="rounded-md border p-3"
                [class.border-primary]="selected()?.id === receipt.id"
              >
                <p class="m-0 font-medium">
                  {{
                    t()('goodsReceiptBookedAt').replace(
                      '{date}',
                      format().instant(receipt.recordedAt)
                    )
                  }}
                  @if (by(receipt); as actor) {
                    · {{ actor }}
                  }
                </p>
                <ul class="m-0 mt-1 ps-4">
                  @for (line of receipt.lines; track line.lineId) {
                    <li>
                      {{ format().quantity(line.quantity, 'EA') }} ×
                      <bdi>{{ names().get(line.lineId) ?? line.sku }}</bdi>
                      <bdi
                        class="block font-mono text-xs text-muted-foreground [overflow-wrap:anywhere] sm:ms-1 sm:inline"
                      >
                        {{ line.sku }}
                        @if (line.version) {
                          · {{ line.version.label }}
                        }
                      </bdi>
                    </li>
                  }
                </ul>
                @if (selected()?.id !== receipt.id) {
                  <a
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    class="-ms-2 mt-1"
                    [routerLink]="[route, order.id, receipt.id]"
                    [queryParams]="scopeQuery()"
                    ><erp-action-icon action="open" />{{
                      t()('goodsReceiptOpenBooking')
                    }}</a
                  >
                }
              </li>
            }
          </ol>
        </section>
      </erp-record-layout>
    }
    @if (!orderId()) {
      <erp-mail-new class="mb-(--section-gap) block" step="goods-receipts" />
      <section
        erpListPanel
        headingId="goods-receipt-list"
        [title]="t()('goodsReceiptsExpectedAndReceived')"
      >
        <erp-record-list
          listId="goods-receipt"
          [caption]="t()('goodsReceipts')"
          [hideCaption]="true"
          [columns]="columns()"
          [rows]="list()"
          [key]="orderKey"
          [emptyText]="t()('goodsReceiptsEmpty')"
        >
          <ng-template [erpCellOf]="list()" erpCell="state" let-order>
            @let state = stateOf(order.state);
            <erp-status-label [tone]="state.tone">{{
              t()(state.label)
            }}</erp-status-label>
          </ng-template>
        </erp-record-list>
      </section>
    }
  `,
})
export class GoodsReceipt {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly purchaseStatus = statuses.purchaseOrder;
  protected readonly stateOf = (state: string) =>
    status('purchaseOrder', state);
  protected readonly route = goodsReceiptRoute;
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, {
    requireSync: true,
  });
  protected readonly orderId = computed(() => this.params().get('id'));
  private readonly receiptId = computed(() => this.params().get('receipt'));
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly attempt = signal(0);
  protected readonly loaded = signal<Loaded | null>(null);
  protected readonly list = signal<OrderPurchaseOrder[] | null>(null);
  protected readonly message = signal<Message | null>(null);
  // The task list starts open beside the work and collapsed on phones.
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  protected readonly orderKey = (order: OrderPurchaseOrder) => order.id;

  protected readonly title = computed(() => {
    const t = this.t();
    if (!this.orderId()) return t('goodsReceipts');
    const number = this.loaded()?.order.number;
    return number
      ? t('goodsReceiptTitle').replace('{number}', number)
      : t('goodsReceiptUnnumbered');
  });
  protected readonly crumbs = computed(() =>
    this.orderId()
      ? parentCrumbs({
          label: this.t()('goodsReceipts'),
          route: [goodsReceiptRoute],
          queryParams: this.scopeQuery(),
        })
      : [],
  );
  protected readonly selected = computed(() => {
    const id = this.receiptId();
    return id
      ? (this.loaded()?.receipts.receipts.find((entry) => entry.id === id) ??
          null)
      : null;
  });
  // Article names come from the purchase order; Inventory knows the SKU.
  protected readonly names = computed(
    () =>
      new Map(
        (this.loaded()?.order.lines ?? []).flatMap((line) =>
          line.lineId ? [[line.lineId, line.name] as const] : [],
        ),
      ),
  );
  protected readonly lines = computed(() => {
    const saved = this.loaded();
    if (!saved) return [];
    const receipt = this.selected();
    const names = this.names();
    // Inventory keeps a separate version snapshot on each expected and booked line.
    return saved.receipts.lines.map((line) => ({
      ...line,
      name: names.get(line.lineId) ?? line.sku,
      now:
        receipt?.lines.find((entry) => entry.lineId === line.lineId)
          ?.quantity ?? '0',
    }));
  });
  protected readonly orderLink = computed(() => {
    const order = this.loaded()?.order;
    const scope = this.scopeQuery();
    return order?.number && scope && this.api.canReadPurchaseOrders()
      ? { route: [purchaseDirectoryRoute, order.number], queryParams: scope }
      : null;
  });
  protected readonly salesParent = computed(() => {
    const id = this.loaded()?.order.salesOrderId;
    const scope = this.scopeQuery();
    return id && scope && this.api.grant()?.permissions.includes(salesOrderRead)
      ? {
          label: this.t()('processBackToOrder'),
          route: [salesOrdersRoute, id],
          queryParams: scope,
        }
      : undefined;
  });
  protected readonly stages = computed(() => {
    const order = this.loaded()?.order;
    const link = this.orderLink();
    return purchaseProcess(this.t(), {
      need: { state: order?.salesOrderId ? 'done' : undefined },
      'purchase-order': { link, state: order ? 'done' : undefined },
      confirmation: { state: order?.confirmation ? 'done' : undefined },
      receipt: {
        state:
          order?.state === 'received'
            ? 'done'
            : order && order.state !== 'cancelled'
              ? 'current'
              : undefined,
      },
    });
  });
  protected by(step: { by: string | null; byName: string | null }) {
    return stepBy(this.t(), this.api.actorId(), step.by, step.byName);
  }
  // Expected (the issued order) → each receipt as booked → what remains.
  // Inventory records no bin for these receipts, so there is no bin step.
  protected readonly tasks = computed((): WorkTask[] => {
    const saved = this.loaded();
    if (!saved) return [];
    const t = this.t();
    const { order, receipts } = saved;
    const expected = receipts.expectedDate ?? order.expectedDate;
    const booked = receipts.receipts;
    const tasks: WorkTask[] = [
      {
        id: 'expected',
        phase: t('stagePurchaseOrder'),
        label: t('goodsReceiptStepExpected'),
        icon: LucideCalendarCheck,
        fragment: 'goods-receipt-facts',
        state: order.issuedAt ? 'done' : 'open',
        done: order.issuedAt
          ? {
              at: order.issuedAt,
              by: this.by(order),
              outcome: t('goodsReceiptExpectedFor').replace(
                '{date}',
                this.format().date(expected),
              ),
            }
          : null,
      },
      ...booked.map((receipt, index): WorkTask => ({
        id: `receipt-${receipt.id}`,
        phase: t('stageGoodsReceipt'),
        label:
          booked.length > 1
            ? t('goodsReceiptStepReceivedOf')
                .replace('{n}', String(index + 1))
                .replace('{total}', String(booked.length))
            : t('goodsReceiptStepReceived'),
        icon: purchaseDefinitions.receipt.icon,
        fragment: `goods-receipt-${receipt.id}`,
        state: 'done',
        done: { at: receipt.recordedAt, by: this.by(receipt) },
      })),
    ];
    if (receipts.state === 'open' && order.state !== 'cancelled')
      tasks.push({
        id: 'remaining',
        phase: t('stageGoodsReceipt'),
        label: booked.length
          ? t('goodsReceiptStepRemaining')
          : t('goodsReceiptStepReceived'),
        icon: purchaseDefinitions.receipt.icon,
        fragment: 'goods-receipt-lines',
        state: 'open',
      });
    return tasks;
  });
  protected readonly currentTask = computed(() => {
    const receipt = this.selected();
    if (receipt) return `receipt-${receipt.id}`;
    const tasks = this.tasks();
    return (tasks.find((task) => task.state === 'open') ?? tasks.at(-1))?.id;
  });
  protected readonly columns = computed(
    (): RecordColumn<OrderPurchaseOrder>[] => {
      const t = this.t();
      const { date } = this.format();
      const scope = this.scopeQuery();
      return [
        {
          key: 'number',
          label: t('goodsReceiptOrder'),
          header: true,
          value: (order) => order.number ?? '',
          sort: (order) => order.number ?? '',
          link: (order) => ({
            route: [goodsReceiptRoute, order.id],
            queryParams: scope ?? undefined,
          }),
        },
        {
          key: 'supplier',
          label: t('goodsReceiptSupplier'),
          value: (order) => order.supplier.name,
          sort: (order) => order.supplier.name,
        },
        {
          key: 'state',
          label: t('salesOrderStatus'),
          sort: (row) => t(this.stateOf(row.state).label),
        },
        {
          key: 'expected',
          label: t('goodsReceiptExpected'),
          value: (order) =>
            date(order.confirmation?.deliveryDate ?? order.expectedDate),
          sort: (order) =>
            order.confirmation?.deliveryDate ?? order.expectedDate,
        },
      ];
    },
  );

  constructor() {
    inject(WorkspaceRecords).watch(() => {
      const saved = this.loaded()?.order;
      return saved?.number
        ? {
            area: 'goodsReceipts',
            route: [goodsReceiptRoute, saved.id],
            label: saved.number,
          }
        : null;
    });
    effect((onCleanup) => {
      const id = this.orderId();
      this.attempt();
      this.api.scopedContext();
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.loaded.set(null);
      this.list.set(null);
      const held = this.api.grant()?.permissions ?? [];
      if (!goodsReceiptGrants.every((grant) => held.includes(grant))) {
        this.message.set('goodsReceiptDenied');
        return;
      }
      this.message.set(id ? 'busy' : null);
      void (id
        ? this.read(id, controller.signal)
        : this.readList(controller.signal));
    });
  }

  protected retry() {
    this.attempt.update((attempt) => attempt + 1);
  }

  private async read(id: string, signal: AbortSignal) {
    const headers = this.api.requestHeaders();
    const [order, receipts] = await Promise.all([
      readOrderPurchaseOrder(id, headers, signal),
      readReceipts(id, headers, signal),
    ]);
    if (signal.aborted) return;
    if (order.kind !== 'ok') {
      this.message.set(readFailures[order.kind]);
      return;
    }
    if (receipts.kind !== 'ok') {
      this.message.set(
        receipts.kind === 'missing'
          ? 'goodsReceiptNotInInventory'
          : readFailures[receipts.kind],
      );
      return;
    }
    this.message.set(null);
    this.loaded.set({ order: order.value, receipts: receipts.value });
  }

  private async readList(signal: AbortSignal) {
    const result = await listOrderPurchaseOrders(
      {},
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind !== 'ok') {
      this.message.set(readFailures[result.kind]);
      return;
    }
    this.list.set(
      result.value.items.filter((order) =>
        (receivable as readonly string[]).includes(order.state),
      ),
    );
  }
}
