import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  readPurchaseSupply,
  type PurchaseSupplyResult,
} from './purchase-supply-api';
import { Feedback } from './ui';

type ReadState = { kind: 'busy' } | PurchaseSupplyResult;
const notices: Record<Exclude<ReadState['kind'], 'observed'>, Message> = {
  busy: 'purchaseSupplyLoading',
  denied: 'purchaseSupplyDenied',
  stale: 'purchaseSupplyStale',
  unavailable: 'purchaseSupplyUnavailable',
  missing: 'purchaseSupplyNoBatch',
  incomplete: 'purchaseSupplyIncomplete',
};

@Component({
  selector: 'erp-purchase-supply',
  imports: [Feedback, LucideSearch],
  templateUrl: './purchase-supply.html',
  styles: `
    .issued-lines {
      padding-inline-start: var(--space-5);
    }
    .issued-lines > li + li {
      margin-block-start: var(--space-3);
    }
    dd {
      margin-inline-start: 0;
      margin-block-end: var(--space-2);
    }
    summary {
      cursor: pointer;
      padding-block: var(--space-2);
      font-weight: 600;
    }
  `,
})
export class PurchaseSupply {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly prefs = inject(Preferences);
  private readonly destroyRef = inject(DestroyRef);
  readonly plan = input.required<string>();
  readonly sku = input.required<string>();
  readonly nettedAt = input.required<string>();
  readonly t = this.prefs.t;
  private readonly result = signal<ReadState | null>(null);
  readonly notice = computed(() => {
    const state = this.result();
    if (!state) return null;
    if (state.kind !== 'observed') return notices[state.kind];
    if (state.lines.length > 0) return 'purchaseSupplyBalancePartial';
    return state.hasRevisionedLines
      ? 'purchaseSupplyRevisionOnly'
      : 'purchaseSupplyNoLines';
  });
  readonly observed = computed(() => {
    const state = this.result();
    return state?.kind === 'observed' ? state : null;
  });
  readonly busy = computed(() => this.result()?.kind === 'busy');
  private readonly locale = computed(() =>
    this.prefs.locale() === 'de' ? 'de-DE' : 'en-US',
  );
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.locale(), {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }),
  );
  private readonly timeFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  private readonly piecesFormat = computed(
    () => new Intl.NumberFormat(this.locale()),
  );
  private pending?: AbortController;

  constructor() {
    this.destroyRef.onDestroy(() => this.pending?.abort());
  }

  formatDate(date: string): string {
    return this.dateFormat().format(Date.parse(date));
  }

  formatTime(timestamp: string): string {
    return this.timeFormat().format(Date.parse(timestamp));
  }

  formatPieces(pieces: string): string {
    return this.piecesFormat().format(Number(pieces));
  }

  async read() {
    if (
      this.busy() ||
      !this.identity.purchaseSupplyEvidence() ||
      !this.api.freshCredential() ||
      !this.api.credentialStillCurrent() ||
      !this.api.canReadPurchaseOrders()
    )
      return;

    const context = this.api.scopedContext();
    const configuration = this.identity.available();
    const selection = {
      plan: this.plan(),
      sku: this.sku(),
      nettedAt: this.nettedAt(),
    };
    const controller = new AbortController();
    this.pending = controller;
    this.result.set({ kind: 'busy' });
    const result = await readPurchaseSupply(
      selection,
      this.api.requestHeaders(),
      controller.signal,
    ).catch((): PurchaseSupplyResult => ({ kind: 'unavailable' }));
    if (
      !controller.signal.aborted &&
      context === this.api.scopedContext() &&
      configuration === this.identity.available() &&
      this.api.freshCredential() &&
      this.api.credentialStillCurrent() &&
      this.api.canReadPurchaseOrders()
    )
      this.result.set(result);
  }
}
