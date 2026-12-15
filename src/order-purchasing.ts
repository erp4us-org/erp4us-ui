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
import {
  LucideBan,
  LucideFilePlus,
  LucideSend,
  LucideShoppingCart,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  cancelOrderPurchaseOrder,
  createDrafts,
  issueOrderPurchaseOrder,
  listOrderPurchaseOrders,
  orderPurchasingGrants as grants,
  readAvailability,
  readProposal,
  type Availability,
  type OrderPurchaseOrder,
  type Proposal,
  type PurchasingRead,
  type PurchasingWrite,
  type UnresolvedReason,
} from './order-purchasing-api';
import { Preferences } from './preferences';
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
    LucideFilePlus,
    LucideSend,
    LucideShoppingCart,
    ReactiveFormsModule,
    StatusLabel,
    TableScroll,
  ],
  template: `
    <section class="card" aria-labelledby="order-purchasing">
      <h2 id="order-purchasing">{{ t()('orderPurchasing') }}</h2>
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
                      {{ order.currency }} {{ unit(line.unitPrice) }} ·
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
              @if (canIssue() && order.state !== 'cancelled') {
                <span class="row-actions">
                  @if (order.state === 'draft') {
                    <button
                      type="button"
                      [disabled]="busy()"
                      (click)="open(order, 'issue')"
                    >
                      <svg lucideSend aria-hidden="true"></svg
                      >{{ t()('orderPurchasingIssue') }}
                    </button>
                  }
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="open(order, 'cancel')"
                  >
                    <svg lucideBan aria-hidden="true"></svg
                    >{{ t()('orderPurchasingCancel') }}
                  </button>
                </span>
              }
              @if (pending()?.order === order) {
                @if (pending()?.mode === 'issue') {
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
  protected readonly availability = signal<Availability | null>(null);
  protected readonly readMessage = signal<Message | null>(null);
  protected readonly proposalOpen = signal(false);
  protected readonly proposal = signal<Proposal | null>(null);
  protected readonly orders = signal<OrderPurchaseOrder[] | null>(null);
  protected readonly ordersMessage = signal<Message | null>(null);
  protected readonly writeMessage = signal<Message | null>(null);
  protected readonly busy = signal(false);
  protected readonly pending = signal<{
    order: OrderPurchaseOrder;
    mode: 'issue' | 'cancel';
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

  protected open(order: OrderPurchaseOrder, mode: 'issue' | 'cancel') {
    const current = this.pending();
    this.writeMessage.set(null);
    this.reason.setValue('');
    this.pending.set(
      current?.order === order && current.mode === mode
        ? null
        : { order, mode },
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
    return order.state === 'draft'
      ? 'orderPurchasingDraft'
      : order.state === 'issued'
        ? 'orderPurchasingIssued'
        : 'orderPurchasingCancelledState';
  }

  protected tone(order: OrderPurchaseOrder) {
    return order.state === 'issued'
      ? 'success'
      : order.state === 'cancelled'
        ? 'warning'
        : 'neutral';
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
