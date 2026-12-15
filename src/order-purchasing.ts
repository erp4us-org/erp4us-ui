import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideBan,
  LucideCalendarCheck,
  LucideFilePlus,
  LucidePackageCheck,
  LucideSend,
  LucideShoppingCart,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  cancelOrderPurchaseOrder,
  confirmOrderPurchaseOrder,
  createDrafts,
  issueOrderPurchaseOrder,
  listOrderPurchaseOrders,
  orderPurchasingGrants as grants,
  readAvailability,
  readProposal,
  orderStateLabels,
  orderStateTone,
  readReceipts,
  receiveGoods,
  type Availability,
  type OrderPurchaseOrder,
  type Proposal,
  type PurchaseReceipt,
  type ReceiptLine,
  type PurchasingRead,
  type PurchasingWrite,
  type UnresolvedReason,
} from './order-purchasing-api';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { priceBasis, salesOrdersRoute } from './sales-api';
import { purchaseProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { TableScroll } from './table-scroll';
import { Feedback, StatusLabel } from './ui';

const writeFailures = {
  denied: 'orderPurchasingWriteDenied',
  missing: 'orderPurchasingMissingOrder',
  conflict: 'orderPurchasingConflict',
  invalid: 'orderPurchasingInvalid',
  unknown: 'orderPurchasingUnknown',
} as const satisfies Record<
  Exclude<PurchasingWrite<unknown>['kind'], 'ok'>,
  Message
>;
const readFailures = {
  denied: 'orderPurchasingDenied',
  missing: 'orderPurchasingMissingOrder',
  unavailable: 'orderPurchasingUnavailable',
} as const satisfies Record<
  Exclude<PurchasingRead<unknown>['kind'], 'ok'>,
  Message
>;
const reasonPattern = /^\S(?:[^\x00-\x1f\x7f]*\S)?$/;

// What a confirmed Sales order is missing, the purchase proposal per
// preferred supplier and the purchase orders raised for it. Every figure is
// Procurement's; the page writes only on an explicit command.
@Component({
  selector: 'erp-order-purchasing',
  imports: [
    Feedback,
    LucideBan,
    LucideCalendarCheck,
    LucideFilePlus,
    LucidePackageCheck,
    LucideSend,
    LucideShoppingCart,
    ReactiveFormsModule,
    RouterLink,
    ProcessStrip,
    StatusLabel,
    TableScroll,
  ],
  template: `
    <section class="card" aria-labelledby="order-purchasing">
      <h2 id="order-purchasing">{{ t()('orderPurchasing') }}</h2>
      <erp-process-strip
        [label]="t()('purchaseFlow')"
        [stages]="stages()"
        current="need"
      />
      <p>{{ t()('orderPurchasingIntro') }}</p>
      @if (availability(); as current) {
        @if (current.blocked) {
          <p class="notice" role="status">
            {{ t()('orderPurchasingBlocked') }}
          </p>
        }
        @if (current.orderState === 'cancelled') {
          <p>{{ t()('orderPurchasingCancelled') }}</p>
        }
        @if (current.parts.length) {
          <erp-table-scroll labelledBy="order-purchasing">
            <table class="workspace-table" aria-labelledby="order-purchasing">
              <thead>
                <tr>
                  <th scope="col">{{ t()('orderPurchasingPart') }}</th>
                  @for (column of columns; track column) {
                    <th scope="col" class="number">{{ t()(column) }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (part of current.parts; track part.sku + part.revision) {
                  <tr>
                    <th scope="row" class="code">
                      {{ part.sku }}
                      @if (part.revision) {
                        / {{ part.revision }}
                      }
                    </th>
                    <td class="number">{{ pieces(part.needed) }}</td>
                    <td class="number">
                      {{
                        part.inStock === null
                          ? t()('orderPurchasingNotTracked')
                          : pieces(part.inStock)
                      }}
                    </td>
                    <td class="number">{{ pieces(part.available) }}</td>
                    <td class="number">{{ pieces(part.reserved) }}</td>
                    <td class="number">{{ pieces(part.drafted) }}</td>
                    <td class="number">{{ pieces(part.ordered) }}</td>
                    <td class="number missing">{{ pieces(part.missing) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
        @if (!anyMissing()) {
          <p>{{ t()('orderPurchasingNothingMissing') }}</p>
        } @else if (canPropose()) {
          <div class="actions">
            <button
              type="button"
              [attr.aria-expanded]="proposalOpen()"
              aria-controls="order-purchasing-proposal"
              [disabled]="busy()"
              (click)="propose()"
            >
              <svg lucideShoppingCart aria-hidden="true"></svg
              >{{ t()('orderPurchasingPropose') }}
            </button>
          </div>
        } @else {
          <p>{{ t()('orderPurchasingProposalDenied') }}</p>
        }
      }
      @if (readMessage(); as notice) {
        <erp-feedback
          [tone]="notice === 'busy' ? 'neutral' : 'error'"
          [message]="t()(notice)"
        />
      }
      @if (proposalOpen()) {
        <div id="order-purchasing-proposal" class="proposal">
          <h3>{{ t()('orderPurchasingProposal') }}</h3>
          <p id="order-purchasing-proposal-intro">
            {{ t()('orderPurchasingProposalIntro') }}
          </p>
          @if (proposal(); as current) {
            @for (
              order of current.purchaseOrders;
              track order.supplier.id + order.currency
            ) {
              <article class="supplier" [attr.aria-label]="order.supplier.name">
                <h4>
                  {{ order.supplier.name }}
                  <span class="code">{{ order.supplier.code }}</span>
                </h4>
                <p>
                  {{ t()('orderPurchasingExpected') }}:
                  {{ date(order.expectedDate) }} ·
                  {{ t()('orderPurchasingTotal') }}: {{ order.currency }}
                  {{ amount(order.total) }}
                </p>
                <ul>
                  @for (line of order.lines; track $index) {
                    <li>
                      {{ pieces(line.quantity) }} EA × {{ line.sku }} ·
                      {{ line.name }} · {{ t()('orderPurchasingUnitPrice') }}
                      {{ order.currency }} {{ unit(line.unitPrice)
                      }}{{ priceBasis(line.pricePer) }} ·
                      {{ t()('orderPurchasingNet') }} {{ order.currency }}
                      {{ amount(line.net) }} ·
                      {{ t()('orderPurchasingLeadTime') }}
                      {{ line.leadTimeDays }} {{ t()('orderPurchasingDays') }}
                    </li>
                  }
                </ul>
              </article>
            }
            @if (current.unresolved.length) {
              <h4>{{ t()('orderPurchasingUnresolved') }}</h4>
              <ul>
                @for (part of current.unresolved; track $index) {
                  <li>
                    {{ part.sku }}
                    @if (part.name) {
                      · {{ part.name }}
                    }
                    · {{ pieces(part.missing) }} EA:
                    {{ t()(reasonLabel(part.reason)) }}
                  </li>
                }
              </ul>
            }
            @if (!current.purchaseOrders.length) {
              <p>{{ t()('orderPurchasingNoProposal') }}</p>
            } @else if (canDraft()) {
              <div class="actions">
                <button
                  type="button"
                  class="primary"
                  aria-describedby="order-purchasing-proposal-intro"
                  [disabled]="busy()"
                  (click)="create()"
                >
                  <svg lucideFilePlus aria-hidden="true"></svg
                  >{{ t()('orderPurchasingCreate') }}
                </button>
              </div>
            }
          }
        </div>
      }
      @if (writeMessage(); as notice) {
        <erp-feedback
          [tone]="notice === 'orderPurchasingCreating' ? 'neutral' : 'error'"
          [message]="t()(notice)"
        />
      }
      <h3 id="order-purchasing-orders">{{ t()('orderPurchasingOrders') }}</h3>
      @if (orders(); as list) {
        @if (!list.length) {
          <p>{{ t()('orderPurchasingNoOrders') }}</p>
        }
        <ul class="orders" aria-labelledby="order-purchasing-orders">
          @for (order of list; track order.id) {
            <li>
              <strong>{{ order.number ?? t()('orderPurchasingDraft') }}</strong>
              · {{ order.supplier.name }} ·
              <erp-status-label [tone]="tone(order)">{{
                t()(stateLabel(order))
              }}</erp-status-label>
              @if (order.overdue) {
                <erp-status-label tone="error">{{
                  t()('orderPurchasingOverdue')
                }}</erp-status-label>
              }
              · {{ t()('orderPurchasingExpected') }}
              {{ date(order.expectedDate) }} · {{ order.currency }}
              {{ amount(order.total) }}
              @if (order.cancellation; as cancellation) {
                <br />{{ t()('orderPurchasingCancelReason') }}:
                {{ cancellation.reason }}
              }
              @if (order.confirmation; as confirmation) {
                <br />{{ t()('orderPurchasingConfirmedDate') }}
                {{ date(confirmation.deliveryDate) }}
                @if (confirmation.supplierReference; as reference) {
                  · {{ t()('orderPurchasingSupplierReference') }}:
                  <bdi>{{ reference }}</bdi>
                }
              }
              @if (order.state !== 'draft' && order.state !== 'cancelled') {
                <ul class="received">
                  @for (line of order.lines; track $index) {
                    @if (line.received !== null) {
                      <li>
                        {{ line.sku }}:
                        {{
                          t()('orderPurchasingReceivedOf')
                            .replace('{received}', line.received)
                            .replace('{ordered}', line.quantity)
                        }}
                      </li>
                    }
                  }
                </ul>
              }
              @if (open(order) && (canConfirm() || canReceive())) {
                <span class="row-actions">
                  @if (canConfirm()) {
                    <button
                      type="button"
                      [disabled]="busy()"
                      (click)="toggle(order, 'confirm')"
                    >
                      <svg lucideCalendarCheck aria-hidden="true"></svg
                      >{{ t()('orderPurchasingConfirm') }}
                    </button>
                  }
                  @if (canReceive()) {
                    <button
                      type="button"
                      [disabled]="busy()"
                      (click)="toggle(order, 'receive')"
                    >
                      <svg lucidePackageCheck aria-hidden="true"></svg
                      >{{ t()('orderPurchasingReceive') }}
                    </button>
                  }
                </span>
              }
              @if (
                canIssue() &&
                order.state !== 'cancelled' &&
                order.state !== 'received'
              ) {
                <span class="row-actions">
                  @if (order.state === 'draft') {
                    <button
                      type="button"
                      [disabled]="busy()"
                      (click)="toggle(order, 'issue')"
                    >
                      <svg lucideSend aria-hidden="true"></svg
                      >{{ t()('orderPurchasingIssue') }}
                    </button>
                  }
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="toggle(order, 'cancel')"
                  >
                    <svg lucideBan aria-hidden="true"></svg
                    >{{ t()('orderPurchasingCancel') }}
                  </button>
                </span>
              }
              @if (pending()?.order === order) {
                @if (pending()?.mode === 'confirm') {
                  <div class="confirm">
                    <p id="order-purchasing-confirm-help">
                      {{ t()('orderPurchasingConfirmHelp') }}
                    </p>
                    <label>
                      {{ t()('orderPurchasingConfirmedDate') }}
                      <input type="date" [formControl]="deliveryDate" />
                    </label>
                    <label>
                      {{ t()('orderPurchasingSupplierReference') }}
                      <input [formControl]="supplierReference" maxlength="64" />
                    </label>
                    <button
                      type="button"
                      class="primary"
                      aria-describedby="order-purchasing-confirm-help"
                      [disabled]="busy()"
                      (click)="confirm(order)"
                    >
                      {{ t()('orderPurchasingConfirmSave') }}
                    </button>
                  </div>
                } @else if (pending()?.mode === 'receive') {
                  <div class="confirm">
                    <p id="order-purchasing-receive-help">
                      {{ t()('orderPurchasingReceiveHelp') }}
                    </p>
                    @if (receiptLines(); as lines) {
                      @for (line of lines; track line.lineId) {
                        <label>
                          {{ line.sku }}
                          @if (line.revision) {
                            / {{ line.revision }}
                          }
                          ·
                          {{
                            t()('orderPurchasingOpenOf')
                              .replace('{open}', line.open)
                              .replace('{ordered}', line.ordered)
                          }}
                          <input
                            inputmode="numeric"
                            [formControl]="line.control"
                            [attr.aria-describedby]="'order-purchasing-receive-help'"
                          />
                        </label>
                      }
                      @if (lines.length) {
                        <button
                          type="button"
                          class="primary"
                          aria-describedby="order-purchasing-receive-help"
                          [disabled]="busy()"
                          (click)="receive(order)"
                        >
                          {{ t()('orderPurchasingReceiveSave') }}
                        </button>
                      } @else {
                        <p>{{ t()('orderPurchasingNothingOpen') }}</p>
                      }
                    }
                  </div>
                } @else if (pending()?.mode === 'issue') {
                  <div class="confirm">
                    <p id="order-purchasing-issue-help">
                      {{ t()('orderPurchasingIssueHelp') }}
                    </p>
                    <button
                      type="button"
                      class="primary"
                      aria-describedby="order-purchasing-issue-help"
                      [disabled]="busy()"
                      (click)="issue(order)"
                    >
                      {{ t()('orderPurchasingIssueConfirm') }}
                    </button>
                  </div>
                } @else {
                  <div class="confirm">
                    <p id="order-purchasing-cancel-help">
                      {{ t()('orderPurchasingCancelHelp') }}
                    </p>
                    <label>
                      {{ t()('orderPurchasingCancelReason') }}
                      <input [formControl]="reason" maxlength="500" />
                    </label>
                    <button
                      type="button"
                      class="danger"
                      aria-describedby="order-purchasing-cancel-help"
                      [disabled]="busy()"
                      (click)="cancel(order)"
                    >
                      {{ t()('orderPurchasingCancelConfirm') }}
                    </button>
                  </div>
                }
              }
            </li>
          }
        </ul>
        @if (receipt(); as booked) {
          <section
            class="receipt"
            aria-labelledby="order-purchasing-receipt"
            aria-live="polite"
          >
            <h4 id="order-purchasing-receipt">
              {{ t()('orderPurchasingReceiptBooked') }}
            </h4>
            <ul>
              @for (line of booked.lines; track line.lineId) {
                <li>
                  {{ line.sku }}: {{ line.quantity }} EA ·
                  {{
                    t()('orderPurchasingReceivedOf')
                      .replace('{received}', line.receivedTotal)
                      .replace('{ordered}', line.ordered)
                  }}
                </li>
              }
            </ul>
            @if (booked.allocations.length) {
              <p>{{ t()('orderPurchasingServed') }}</p>
              <ul>
                @for (served of booked.allocations; track $index) {
                  <li>
                    <a
                      [routerLink]="[salesOrdersRoute, served.salesOrderId]"
                      [queryParams]="scopeQuery()"
                      >{{ t()('orderPurchasingServedOrder') }}</a
                    >
                    · {{ served.sku }}: {{ served.quantity }} EA
                    @if (served.deliveryDate) {
                      · {{ t()('orderPurchasingDeliveryDate') }}
                      {{ date(served.deliveryDate) }}
                    }
                  </li>
                }
              </ul>
            } @else {
              <p>{{ t()('orderPurchasingServedNone') }}</p>
            }
          </section>
        }
      } @else if (ordersMessage(); as notice) {
        <erp-feedback
          [tone]="notice === 'busy' ? 'neutral' : 'error'"
          [message]="t()(notice)"
        />
      }
    </section>
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    .number {
      text-align: end;
      white-space: nowrap;
    }
    .missing {
      font-weight: 600;
    }
    .notice {
      border-inline-start: 3px solid var(--warning, var(--accent));
      padding-inline-start: var(--space-2);
    }
    .code {
      color: var(--muted);
    }
    .proposal,
    .supplier {
      display: grid;
      gap: var(--space-2);
      margin-block: var(--space-3);
    }
    .supplier {
      border: 1px solid var(--edge);
      border-radius: var(--radius-sm);
      padding: var(--space-2) var(--space-3);
    }
    .supplier h4,
    .supplier p {
      margin: 0;
    }
    .orders {
      display: grid;
      gap: var(--space-2);
      padding-inline-start: var(--space-4);
    }
    .row-actions {
      display: inline-flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-inline-start: var(--space-2);
    }
    .confirm {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      margin-block: var(--space-2);
    }
    .confirm label {
      display: grid;
      gap: var(--space-1);
    }
    .received {
      margin: 0;
      padding-inline-start: var(--space-4);
    }
    .receipt {
      border: 1px solid var(--edge);
      border-radius: var(--radius-sm);
      padding: var(--space-2) var(--space-3);
    }
  `,
})
export class OrderPurchasing {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly orderId = input.required<string>();
  protected readonly columns = [
    'orderPurchasingNeeded',
    'orderPurchasingInStock',
    'orderPurchasingAvailable',
    'orderPurchasingReserved',
    'orderPurchasingDrafted',
    'orderPurchasingOrdered',
    'orderPurchasingMissing',
  ] as const;
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  private has(...names: string[]) {
    const held = this.permissions();
    return names.every((name) => held.includes(name));
  }
  protected readonly canPropose = computed(() =>
    this.has(grants.read, grants.reservation, grants.article, grants.partner),
  );
  protected readonly canDraft = computed(
    () => this.canPropose() && this.has(grants.draft),
  );
  protected readonly canIssue = computed(() =>
    this.has(grants.read, grants.issue),
  );
  protected readonly canConfirm = computed(() =>
    this.has(grants.read, grants.confirm),
  );
  protected readonly canReceive = computed(() =>
    this.has(grants.reservation, grants.receive),
  );
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly deliveryDate = new FormControl('', { nonNullable: true });
  protected readonly supplierReference = new FormControl('', {
    nonNullable: true,
  });
  protected readonly receiptLines = signal<
    (ReceiptLine & { control: FormControl<string> })[] | null
  >(null);
  protected readonly receipt = signal<PurchaseReceipt | null>(null);
  protected readonly availability = signal<Availability | null>(null);
  protected readonly readMessage = signal<Message | null>(null);
  protected readonly proposalOpen = signal(false);
  protected readonly proposal = signal<Proposal | null>(null);
  protected readonly orders = signal<OrderPurchaseOrder[] | null>(null);
  // The purchase this order needs, as Procurement reports its orders.
  protected readonly stages = computed(() => {
    const live = (this.orders() ?? []).filter(
      (order) => order.state !== 'cancelled' && order.state !== 'draft',
    );
    const scope = this.scopeQuery();
    const first = live[0];
    return purchaseProcess(this.t(), {
      need: { state: live.length ? 'done' : 'current' },
      'purchase-order': {
        link:
          first && scope && this.api.canReadPurchaseOrders()
            ? {
                route: [purchaseDirectoryRoute, first.number ?? first.id],
                queryParams: scope,
              }
            : null,
        state: live.length ? 'done' : undefined,
      },
      confirmation: {
        state: !live.length
          ? undefined
          : live.every((order) => order.confirmation)
            ? 'done'
            : 'current',
      },
      receipt: {
        state: !live.length
          ? undefined
          : live.every((order) => order.state === 'received')
            ? 'done'
            : live.some((order) => order.state === 'partly_received')
              ? 'current'
              : undefined,
      },
    });
  });
  protected readonly ordersMessage = signal<Message | null>(null);
  protected readonly writeMessage = signal<Message | null>(null);
  protected readonly busy = signal(false);
  protected readonly pending = signal<{
    order: OrderPurchaseOrder;
    mode: 'issue' | 'cancel' | 'confirm' | 'receive';
  } | null>(null);
  protected readonly reason = new FormControl('', { nonNullable: true });
  protected readonly anyMissing = computed(
    () =>
      this.availability()?.parts.some((part) => part.missing !== '0') ?? false,
  );
  private lifetime = new AbortController();
  // Reused only to repeat the same command after an unconfirmed answer.
  private retry: { key: string; id: string } | null = null;

  constructor() {
    effect(() => {
      const id = this.orderId();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.retry = null;
        this.proposalOpen.set(false);
        this.proposal.set(null);
        this.pending.set(null);
        this.receipt.set(null);
        this.writeMessage.set(null);
        void this.refresh(id);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private async refresh(id: string) {
    const signal = this.lifetime.signal;
    const headers = this.api.requestHeaders();
    this.availability.set(null);
    this.orders.set(null);
    this.readMessage.set('busy');
    this.ordersMessage.set('busy');
    const [availability, orders] = await Promise.all([
      readAvailability(id, headers, signal),
      listOrderPurchaseOrders({ salesOrderId: id }, headers, signal),
    ]);
    if (signal.aborted) return;
    if (availability.kind === 'ok') {
      this.availability.set(availability.value);
      this.readMessage.set(null);
    } else this.readMessage.set(readFailures[availability.kind]);
    if (orders.kind === 'ok') {
      this.orders.set(orders.value.items);
      this.ordersMessage.set(null);
    } else this.ordersMessage.set(readFailures[orders.kind]);
  }

  private commandId(key: string) {
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    return this.retry.id;
  }

  protected async propose() {
    if (this.proposalOpen()) {
      this.proposalOpen.set(false);
      return;
    }
    this.proposalOpen.set(true);
    await this.loadProposal();
  }

  private async loadProposal() {
    const signal = this.lifetime.signal;
    this.proposal.set(null);
    this.writeMessage.set(null);
    const result = await readProposal(
      this.orderId(),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'ok') this.proposal.set(result.value);
    else this.writeMessage.set(readFailures[result.kind]);
  }

  protected async create() {
    if (this.busy()) return;
    const id = this.orderId();
    const signal = this.lifetime.signal;
    const commandId = this.commandId(`drafts:${id}`);
    this.busy.set(true);
    this.writeMessage.set('orderPurchasingCreating');
    const result = await createDrafts(
      id,
      commandId,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.retry = null;
      this.writeMessage.set(null);
      this.proposalOpen.set(false);
      this.proposal.set(null);
      await this.refresh(id);
      return;
    }
    if (result.kind !== 'unknown') this.retry = null;
    if (result.kind === 'conflict') await this.loadProposal();
    this.writeMessage.set(writeFailures[result.kind]);
  }

  /** Issued or partly received: the supplier can confirm and goods arrive. */
  protected open(order: OrderPurchaseOrder) {
    return order.state === 'issued' || order.state === 'partly_received';
  }

  protected toggle(
    order: OrderPurchaseOrder,
    mode: 'issue' | 'cancel' | 'confirm' | 'receive',
  ) {
    const current = this.pending();
    const closing = current?.order === order && current.mode === mode;
    this.writeMessage.set(null);
    this.receipt.set(null);
    this.reason.setValue('');
    this.deliveryDate.setValue(
      order.confirmation?.deliveryDate ?? order.expectedDate,
    );
    this.supplierReference.setValue(
      order.confirmation?.supplierReference ?? '',
    );
    this.receiptLines.set(null);
    this.pending.set(closing ? null : { order, mode });
    if (!closing && mode === 'receive') void this.loadReceipts(order);
  }

  // Inventory's open quantity per line prefills what arrived.
  private async loadReceipts(order: OrderPurchaseOrder) {
    const signal = this.lifetime.signal;
    const result = await readReceipts(
      order.id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted || this.pending()?.order !== order) return;
    if (result.kind !== 'ok') {
      this.writeMessage.set(
        result.kind === 'missing'
          ? 'orderPurchasingNotInInventory'
          : readFailures[result.kind],
      );
      return;
    }
    this.receiptLines.set(
      result.value.lines
        .filter((line) => line.open !== '0')
        .map((line) => ({
          ...line,
          control: new FormControl(line.open, { nonNullable: true }),
        })),
    );
  }

  protected confirm(order: OrderPurchaseOrder) {
    const deliveryDate = this.deliveryDate.value;
    const supplierReference = this.supplierReference.value.trim() || null;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) ||
      (supplierReference !== null &&
        (!reasonPattern.test(supplierReference) ||
          supplierReference.length > 64))
    ) {
      this.writeMessage.set('orderPurchasingConfirmInvalid');
      return;
    }
    return this.command(
      `confirm:${order.id}:${order.revision}:${deliveryDate}:${supplierReference}`,
      (commandId, headers, signal) =>
        confirmOrderPurchaseOrder(
          order,
          commandId,
          { deliveryDate, supplierReference },
          headers,
          signal,
        ),
    );
  }

  protected async receive(order: OrderPurchaseOrder) {
    const lines = this.receiptLines() ?? [];
    const chosen = lines
      .map((line) => ({ line, pieces: line.control.value.trim() }))
      .filter(({ pieces }) => pieces !== '0' && pieces !== '');
    if (
      !chosen.length ||
      chosen.some(
        ({ line, pieces }) =>
          !/^[1-9]\d{0,6}$/.test(pieces) || +pieces > +line.open,
      )
    ) {
      this.writeMessage.set('orderPurchasingReceiveInvalid');
      return;
    }
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    const key = `receive:${order.id}:${chosen
      .map(({ line, pieces }) => `${line.lineId}=${pieces}`)
      .join(',')}`;
    this.busy.set(true);
    this.writeMessage.set(null);
    const result = await receiveGoods(
      order.id,
      this.commandId(key),
      chosen.map(({ line, pieces }) => ({ lineId: line.lineId, pieces })),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.writeMessage.set('orderPurchasingReceiveUnknown');
      return;
    }
    this.retry = null;
    this.pending.set(null);
    await this.refresh(this.orderId());
    if (result.kind === 'ok') this.receipt.set(result.value);
    else
      this.writeMessage.set(
        result.kind === 'conflict'
          ? 'orderPurchasingStale'
          : result.kind === 'missing'
            ? 'orderPurchasingNotInInventory'
            : result.kind === 'invalid'
              ? 'orderPurchasingReceiveTooMuch'
              : writeFailures[result.kind],
      );
  }

  protected issue(order: OrderPurchaseOrder) {
    return this.command(
      `issue:${order.id}:${order.revision}`,
      (commandId, headers, signal) =>
        issueOrderPurchaseOrder(order, commandId, headers, signal),
    );
  }

  protected cancel(order: OrderPurchaseOrder) {
    const reason = this.reason.value.trim();
    if (!reasonPattern.test(reason) || reason.length > 500) {
      this.writeMessage.set('orderPurchasingReasonRequired');
      return;
    }
    return this.command(
      `cancel:${order.id}:${order.revision}:${reason}`,
      (commandId, headers, signal) =>
        cancelOrderPurchaseOrder(order, commandId, reason, headers, signal),
    );
  }

  private async command(
    key: string,
    send: (
      commandId: string,
      headers: Record<string, string>,
      signal: AbortSignal,
    ) => Promise<PurchasingWrite<OrderPurchaseOrder>>,
  ) {
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.writeMessage.set(null);
    const result = await send(
      this.commandId(key),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.writeMessage.set('orderPurchasingUnknown');
      return;
    }
    this.retry = null;
    this.pending.set(null);
    // Saved, stale or refused: read the owner's figures again.
    await this.refresh(this.orderId());
    if (result.kind !== 'ok')
      this.writeMessage.set(
        result.kind === 'conflict'
          ? 'orderPurchasingStale'
          : writeFailures[result.kind],
      );
  }

  protected reasonLabel(reason: UnresolvedReason): Message {
    return `orderPurchasingReason_${reason}`;
  }

  protected stateLabel(order: OrderPurchaseOrder): Message {
    return orderStateLabels[order.state];
  }

  protected tone(order: OrderPurchaseOrder) {
    return orderStateTone(order);
  }

  protected pieces(value: string) {
    return new Intl.NumberFormat(this.preferences.locale()).format(+value);
  }

  protected amount(value: string) {
    return new Intl.NumberFormat(this.preferences.locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    }).format(+value);
  }

  protected readonly priceBasis = priceBasis;
  protected unit(value: string) {
    return new Intl.NumberFormat(this.preferences.locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    }).format(+value);
  }

  protected date(value: string) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
  }
}
