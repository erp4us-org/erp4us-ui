import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { LucideRefreshCw } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { Preferences } from './preferences';
import type { PurchaseLine } from './purchase-batch-api';
import { receiptId } from './purchase-receipt-api';
import {
  readPurchaseReceiptStatus,
  type ReceiptStatusResult,
} from './purchase-receipt-status-api';
import { Feedback } from './ui';

type ReadState = ReceiptStatusResult | { kind: 'busy' };
const messages: Record<ReadState['kind'], Message> = {
  observed: 'purchaseReceiptStatusObserved',
  unknown: 'purchaseReceiptStatusUnknown',
  denied: 'purchaseDenied',
  missing: 'purchaseReceiptStatusMissing',
  unavailable: 'purchaseReceiptStatusUnavailable',
  stale: 'purchaseReceiptStatusStale',
  busy: 'busy',
};

@Component({
  selector: 'erp-purchase-receipt-status',
  imports: [HlmButtonImports, Feedback, LucideRefreshCw],
  template: `
    <p>
      <strong
        >{{ t()('purchaseReceiptStatusTitle') }} · {{ line().sku }}</strong
      >
    </p>
    @if (access()) {
      <button
        hlmBtn
        variant="outline"
        type="button"
        [attr.aria-label]="t()('purchaseReceiptStatusRead') + ': ' + line().sku"
        [attr.aria-disabled]="result()?.kind === 'busy' ? 'true' : null"
        (click)="read()"
      >
        <svg lucideRefreshCw aria-hidden="true"></svg>
        {{ t()('purchaseReceiptStatusRead') }}
      </button>
    }
    <erp-feedback [message]="notice()" />
    @if (result(); as status) {
      @if (status.kind === 'observed') {
        <dl>
          <div>
            <dt>{{ t()('purchaseOrderedQuantity') }}</dt>
            <dd>{{ formatPieces(status.ordered) }} EA</dd>
          </div>
          <div>
            <dt>{{ t()('purchaseReceiptStatusReceived') }}</dt>
            <dd>{{ formatPieces(status.received) }} EA</dd>
          </div>
          <div>
            <dt>{{ t()('purchaseReceiptStatusOpen') }}</dt>
            <dd>{{ formatPieces(status.open) }} EA</dd>
          </div>
        </dl>
        <p>{{ t()('purchaseReceiptStatusQuantities') }}</p>
        <p>
          {{ t()('purchaseReceiptStatusSequence') }}
          {{ quantity().format(status.sequence) }} ·
          {{ t()('purchaseReceiptStatusProjectedAt') }}
          <time [attr.datetime]="status.projectedAt">{{
            formatProjectionTime(status.projectedAt)
          }}</time>
        </p>
        <p>{{ t()('purchaseReceiptStatusProjection') }}</p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      margin-block: var(--space-4);
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    dd {
      margin-inline-start: 0;
      font-weight: 600;
    }
  `,
})
export class PurchaseReceiptStatus {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly preferences = inject(Preferences);
  readonly plan = input.required<string>();
  readonly order = input.required<string>();
  readonly line = input.required<PurchaseLine>();
  readonly issuedAt = input.required<string>();
  protected readonly t = this.preferences.t;
  protected readonly quantity = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  private readonly time = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'medium',
        timeZone: 'UTC',
      }),
  );
  protected readonly access = computed(() => {
    const context = this.api.scopedContext();
    const plan = this.plan();
    const order = this.order();
    const { purchase_line_id: line, pieces: ordered } = this.line();
    if (
      !this.identity.automationPurchaseReceiptStatus() ||
      !this.api.signedIn() ||
      !this.api.canReadPurchaseOrders() ||
      ![plan, order, line].every(receiptId)
    )
      return null;
    return { context, plan, order, line, ordered, issuedAt: this.issuedAt() };
  });
  private readonly request = signal<ReturnType<typeof this.access>>(null);
  protected readonly result = linkedSignal<
    ReturnType<typeof this.access>,
    ReadState | null
  >({ source: this.access, computation: () => null });
  protected readonly notice = computed(() => {
    const result = this.result();
    if (result) return this.t()(messages[result.kind]);
    if (!this.identity.automationPurchaseReceiptStatus())
      return this.t()('purchaseReceiptStatusDisabled');
    return '';
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      if (!access || this.request() !== access) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readPurchaseReceiptStatus(
        access,
        this.api.requestHeaders(),
        controller.signal,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        ) {
          this.result.set(result);
          this.request.set(null);
        }
      });
    });
  }

  protected read() {
    const access = this.access();
    if (
      !access ||
      !this.api.credentialStillCurrent() ||
      this.result()?.kind === 'busy'
    )
      return;
    this.result.set({ kind: 'busy' });
    this.request.set(access);
  }

  protected formatPieces(pieces: string) {
    return this.quantity().format(Number(pieces));
  }

  protected formatProjectionTime(projectedAt: string) {
    return this.time().format(Date.parse(projectedAt));
  }
}
