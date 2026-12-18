import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { PurchaseOrderChanges } from './purchase-order-changes';
import { SupplierTermsTable } from './supplier-terms-table';
import { FirstPassword } from './administration-access';
import {
  purchaseProcess,
  salesProcess,
  type PurchaseStep,
  type SalesStep,
} from './process-stages';
import { ProcessStrip } from './process-strip';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { importRoute, stockImportRoute } from './master-data-import-api';
import { stockCorrectionRoute } from './stock-correction-api';
import { Preferences } from './preferences';
import { Values } from './values';
import { recordScopeQuery } from './record-links';
import {
  cancelProposal,
  confirmProposal,
  type ConfirmResult,
  type Proposal,
  type ProposalFact,
  type ProposalOutcome,
} from './workspace-proposal-api';

type State =
  | { kind: 'open'; notice: Message | null }
  | { kind: 'working'; action: 'confirm' | 'cancel' }
  | { kind: 'confirmed'; replayed: boolean; outcome: ProposalOutcome }
  | { kind: 'cancelled' }
  | { kind: 'refused'; title: string | null; detail: string | null }
  | { kind: 'closed'; notice: Message };

const facts: Readonly<Record<ProposalFact, Message>> = {
  sku: 'assistantFactSku',
  name: 'assistantFactName',
  quantity: 'assistantFactQuantity',
  keeps: 'assistantFactKeeps',
  deliveryDate: 'assistantFactDeliveryDate',
  ready: 'assistantFactReady',
  open: 'assistantFactOpen',
  unitPrice: 'assistantFactUnitPrice',
  net: 'assistantFactNet',
};
const commandTitles: Readonly<Record<Proposal['command'], Message>> = {
  supplier_confirmation: 'assistantSupplierConfirmation',
  add_user: 'accessAddUser',
  set_user_roles: 'accessSaveRoles',
  sales_quotation: 'assistantProposalQuotation',
  sales_order_from_quotation: 'assistantProposalOrder',
  purchase_order_drafts: 'assistantProposalPurchase',
  goods_receipt: 'assistantProposalReceipt',
  shipment: 'assistantProposalShipment',
  master_data_import: 'assistantProposalImport',
  stock_correction: 'assistantProposalStockCorrection',
  stock_import: 'assistantProposalStockImport',
  order_remainder_cancellation: 'assistantProposalRemainder',
  order_delivery_date: 'assistantProposalDeliveryDate',
};
// Commands whose decision reads better in business words than Confirm/Cancel.
const decisionLabels: Partial<
  Record<Proposal['command'], { confirm: Message; cancel: Message }>
> = {
  order_remainder_cancellation: {
    confirm: 'remainderConfirm',
    cancel: 'remainderKeep',
  },
  order_delivery_date: {
    confirm: 'assistantDeliverySet',
    cancel: 'remainderKeep',
  },
};
const outcomeLinks: Readonly<Record<string, Message>> = {
  '/sales/quotations': 'assistantProposalOpenQuotation',
  '/sales/orders': 'assistantProposalOpenOrder',
  [importRoute]: 'assistantProposalOpenImport',
  [stockImportRoute]: 'assistantProposalOpenImport',
  [stockCorrectionRoute]: 'assistantProposalOpenStock',
};
/** One prepared command: what it does, its facts and the person's decision.
 * Nothing is written until Confirm; the owner then checks its own grants. */
@Component({
  selector: 'erp-workspace-proposal',
  imports: [
    ActionIcon,
    FirstPassword,
    HlmButton,
    ProcessStrip,
    RouterLink,
    SupplierTermsTable,
  ],
  template: `
    @let item = proposal();
    @let current = state();
    <section
      class="proposal"
      [class.comparing]="item.comparisons.length > 0"
      [attr.aria-labelledby]="headingId"
    >
      <h4 [id]="headingId">{{ t()(commandTitles[item.command]) }}</h4>
      @if (process(); as bar) {
        <erp-process-strip
          [label]="bar.label"
          [parent]="bar.parent"
          [stages]="bar.stages"
          [current]="bar.current"
          [sticky]="false"
        />
      }
      @if (item.summary !== answer()) {
        <p dir="auto">{{ item.summary }}</p>
      }
      @if (item.party || item.reference) {
        <dl>
          @if (item.party; as party) {
            <dt>
              {{
                t()(
                  party.role === 'customer'
                    ? 'assistantFactCustomer'
                    : 'assistantFactSupplier'
                )
              }}
            </dt>
            <dd>
              <bdi>{{ party.text }}</bdi>
            </dd>
          }
          @if (item.reference; as reference) {
            <dt>{{ t()('assistantFactReference') }}</dt>
            <dd>
              <bdi>{{ reference }}</bdi>
            </dd>
          }
        </dl>
      }
      @for (comparison of item.comparisons; track $index) {
        <erp-supplier-terms-table [comparison]="comparison" />
      }
      @for (group of item.groups; track $index) {
        @if (group.party || group.expected || group.total) {
          <p class="group">
            @if (group.party; as party) {
              <bdi>{{ party.text }}</bdi>
            }
            @if (group.expected; as expected) {
              · {{ t()('assistantFactExpected') }} {{ expected }}
            }
            @if (group.total; as total) {
              · {{ t()('assistantFactTotal') }} {{ shown(total) }}
            }
          </p>
        }
        @if (group.lines.length) {
          <ul class="lines">
            @for (line of group.lines; track $index) {
              <li>
                @for (fact of line; track fact.fact) {
                  @if (!$first) {
                    ·
                  }
                  <span
                    >{{ t()(facts[fact.fact]) }}:
                    <bdi>{{ shown(fact.value) }}</bdi></span
                  >
                }
              </li>
            }
          </ul>
        }
      }
      @if (item.total; as total) {
        <p class="total">{{ t()('assistantFactTotal') }}: {{ shown(total) }}</p>
      }
      @switch (current.kind) {
        @case ('confirmed') {
          <p class="result" role="status">
            {{
              t()(
                current.replayed
                  ? 'assistantProposalReplayed'
                  : 'assistantProposalConfirmed'
              )
            }}
            @if (current.outcome.text; as reference) {
              <bdi>{{ reference }}</bdi>
            }
          </p>
          @if (current.outcome.firstPassword; as password) {
            <erp-first-password
              [password]="password"
              [label]="t()('accessNewPassword')"
            />
          }
          @if (current.outcome.link; as link) {
            <a
              class="button"
              [routerLink]="link"
              [queryParams]="scopeQuery()"
              (click)="checkLink($event)"
              ><erp-action-icon action="open" />
              {{ t()(outcomeLinks[link[0]]) }}
            </a>
          }
        }
        @case ('cancelled') {
          <p class="result" role="status">
            {{ t()('assistantProposalCancelled') }}
          </p>
        }
        @case ('refused') {
          <div class="result" role="alert">
            <p>{{ t()('assistantProposalRefused') }}</p>
            @if (current.title; as title) {
              <p dir="auto">{{ title }}</p>
            }
            @if (current.detail; as detail) {
              <p dir="auto">{{ detail }}</p>
            }
          </div>
        }
        @case ('closed') {
          <p class="result" role="status">{{ t()(current.notice) }}</p>
        }
        @default {
          <p class="note">
            {{ t()('assistantProposalNotSaved') }}
            {{ t()('assistantProposalValidUntil') }}
            <time [attr.datetime]="expiresIso()">{{ expiresText() }}</time>.
          </p>
          @if (current.kind === 'open' && current.notice; as notice) {
            <p class="result" role="alert">{{ t()(notice) }}</p>
          }
          <div class="actions">
            <button
              type="button"
              hlmBtn
              size="sm"
              [disabled]="current.kind === 'working'"
              (click)="confirm()"
            >
              <erp-action-icon action="confirm" />
              {{
                t()(
                  current.kind === 'working' && current.action === 'confirm'
                    ? 'assistantProposalConfirming'
                    : (decisions[item.command]?.confirm ??
                        'assistantProposalConfirm')
                )
              }}
            </button>
            <button
              type="button"
              hlmBtn
              size="sm"
              variant="outline"
              [disabled]="current.kind === 'working'"
              (click)="cancel()"
            >
              <erp-action-icon action="cancel" />
              {{
                t()(
                  decisions[item.command]?.cancel ?? 'assistantProposalCancel'
                )
              }}
            </button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .proposal {
      margin-block: var(--space-3);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      padding: var(--space-3);
    }

    .proposal h4 {
      margin-block-start: 0;
    }

    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: var(--space-1) var(--space-3);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .lines {
      padding-inline-start: var(--space-5);
    }

    .comparing h4 {
      margin-block-end: var(--space-2);
    }

    @media (width > 760px) {
      .comparing dl {
        grid-template-columns: max-content minmax(0, 1fr) max-content auto;
      }
    }

    .comparing .actions {
      margin-block-start: var(--space-2);
    }

    .total {
      font-weight: 600;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
  `,
})
export class WorkspaceProposal {
  private static next = 0;
  protected readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly proposal = input.required<Proposal>();
  // The answer usually is the summary; it is then not repeated.
  readonly answer = input<string | null>(null);
  protected readonly headingId = `workspace-proposal-${WorkspaceProposal.next++}`;
  protected readonly facts = facts;
  private readonly format = inject(Values).format;
  // An owner's plain amount (`EUR 2400.00`) in the reader's number format;
  // other values stay exactly as reported.
  protected shown(value: string) {
    const money = /^([A-Z]{3}) (\d{1,18}(?:\.\d{1,18})?)$/.exec(value);
    return money ? this.format().money(money[2], money[1]) : value;
  }
  protected readonly commandTitles = commandTitles;
  protected readonly decisions = decisionLabels;
  protected readonly outcomeLinks = outcomeLinks;
  protected readonly state = signal<State>({ kind: 'open', notice: null });
  private readonly grant = this.api.grant();
  private readonly purchases = inject(PurchaseOrderChanges);
  protected readonly scopeQuery = computed(() => recordScopeQuery(this.grant));
  // The step this proposal prepares, on the same bar as the process pages.
  // A confirmed record links its own page from the button below; the bar
  // links the Sales order it belongs to.
  protected readonly process = computed(() => {
    const t = this.t();
    const command = this.proposal().command;
    const current = this.state();
    const link = current.kind === 'confirmed' ? current.outcome.link : null;
    const scope = this.scopeQuery();
    const order =
      link && link[0] === '/sales/orders' && scope
        ? { route: [...link], queryParams: scope }
        : null;
    const sales = (step: SalesStep) => ({
      label: t('salesNavigation'),
      parent: undefined,
      current: step,
      stages: salesProcess(t, {
        [step]: { state: current.kind === 'confirmed' ? 'done' : 'current' },
        ...(step === 'order' ? {} : { order: { link: order } }),
      }),
    });
    const purchase = (step: PurchaseStep) => ({
      label: t('purchaseFlow'),
      parent: order ? { label: t('processBackToOrder'), ...order } : undefined,
      current: step,
      stages: purchaseProcess(t, {
        [step]: { state: current.kind === 'confirmed' ? 'done' : 'current' },
      }),
    });
    switch (command) {
      case 'sales_quotation':
        return sales('quotation');
      case 'sales_order_from_quotation':
      case 'order_remainder_cancellation':
      case 'order_delivery_date':
        return sales('order');
      case 'shipment':
        return sales('shipment');
      case 'purchase_order_drafts':
        return purchase('purchase-order');
      case 'supplier_confirmation':
        return purchase('confirmation');
      case 'goods_receipt':
        return purchase('receipt');
      default:
        return null;
    }
  });
  protected readonly expiresIso = computed(() =>
    new Date(this.proposal().expiresAt).toISOString(),
  );
  protected readonly expiresText = computed(() =>
    new Intl.DateTimeFormat(this.preferences.locale(), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(this.proposal().expiresAt),
  );
  private readonly abort = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.abort.abort());
  }

  protected checkLink(event: MouseEvent) {
    if (!this.current()) event.preventDefault();
  }

  // The credential and scope that prepared the proposal must still hold.
  private current(): boolean {
    return (
      !this.abort.signal.aborted &&
      this.api.credentialStillCurrent() &&
      this.api.grant() === this.grant
    );
  }

  protected async confirm() {
    if (this.state().kind !== 'open' || !this.current()) return;
    if (Date.now() >= this.proposal().expiresAt) {
      this.state.set({ kind: 'closed', notice: 'assistantProposalExpired' });
      return;
    }
    this.state.set({ kind: 'working', action: 'confirm' });
    const result = await confirmProposal(
      this.proposal(),
      this.api.requestHeaders(),
      this.abort.signal,
    );
    if (!this.current()) return;
    if (
      result.kind === 'confirmed' &&
      result.proposal.command === 'supplier_confirmation'
    )
      this.purchases.refresh();
    this.state.set(this.settle(result));
  }

  private settle(result: ConfirmResult): State {
    if (result.kind === 'confirmed')
      return {
        kind: 'confirmed',
        replayed: result.replayed,
        outcome: result.outcome,
      };
    // 503 or no answer: the outcome is unknown. Confirming again resends the
    // same command ID, which the owner applies at most once.
    if (result.status === 503 || result.status === 0)
      return { kind: 'open', notice: 'assistantProposalUnknown' };
    if (result.status === 429)
      return { kind: 'open', notice: 'assistantProposalBusy' };
    if (result.status === 410)
      return { kind: 'closed', notice: 'assistantProposalExpired' };
    // Owner refusals (403, 404, 409, 422) and this API's own 404 and 409 are
    // final for the proposal; their problem text says why.
    if (result.kind === 'problem')
      return { kind: 'refused', title: result.title, detail: result.detail };
    return {
      kind: 'closed',
      notice:
        result.status === 404
          ? 'assistantProposalGone'
          : 'assistantProposalFailed',
    };
  }

  protected async cancel() {
    if (this.state().kind !== 'open' || !this.current()) return;
    this.state.set({ kind: 'working', action: 'cancel' });
    const status = await cancelProposal(
      this.proposal(),
      this.api.requestHeaders(),
      this.abort.signal,
    );
    if (this.abort.signal.aborted) return;
    this.state.set(
      status === 204
        ? { kind: 'cancelled' }
        : status === 404
          ? { kind: 'closed', notice: 'assistantProposalGone' }
          : status === 409
            ? { kind: 'closed', notice: 'assistantProposalCancelConflict' }
            : { kind: 'open', notice: 'assistantProposalCancelFailed' },
    );
  }
}
