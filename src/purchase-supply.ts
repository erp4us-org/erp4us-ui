import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCalendarCheck, LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  readPurchaseSupply,
  type PurchaseSupplyResult,
  type SupplyLine,
} from './purchase-supply-api';
import {
  ConfirmationFailure,
  readSupplierConfirmation,
  supplierConfirmationRoute,
} from './supplier-confirmation-api';
import { Feedback } from './ui';

type ReadState = { kind: 'busy' } | PurchaseSupplyResult;
type LineDates =
  | {
      kind: 'verified';
      current: Awaited<ReturnType<typeof readSupplierConfirmation>>;
    }
  | { kind: 'busy' | 'denied' | 'missing' | 'stale' | 'unavailable' };
const lineNotices: Record<Exclude<LineDates['kind'], 'verified'>, Message> = {
  busy: 'purchaseSupplyDatesLoading',
  denied: 'purchaseSupplyDenied',
  missing: 'purchaseSupplyLineMissing',
  stale: 'purchaseSupplyLineStale',
  unavailable: 'purchaseSupplyDatesUnavailable',
};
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
  imports: [Feedback, LucideCalendarCheck, LucideSearch, RouterLink],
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
      overflow-wrap: anywhere;
    }
    .line-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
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
  readonly confirmationRoute = supplierConfirmationRoute;
  readonly lineNotices = lineNotices;
  private readonly dateReads = signal(new Map<string, LineDates>());
  readonly lineDates = this.dateReads.asReadonly();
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
  private canRead() {
    return (
      this.identity.purchaseSupplyEvidence() &&
      this.api.freshCredential() &&
      this.api.credentialStillCurrent() &&
      this.api.canReadPurchaseOrders()
    );
  }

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
    if (this.busy() || !this.canRead()) return;

    const selection = {
      plan: this.plan(),
      sku: this.sku(),
      nettedAt: this.nettedAt(),
    };
    this.pending?.abort();
    const controller = new AbortController();
    this.pending = controller;
    this.dateReads.set(new Map());
    this.result.set({ kind: 'busy' });
    await this.readInScope(
      controller.signal,
      (headers) =>
        readPurchaseSupply(selection, headers, controller.signal).catch(
          (): PurchaseSupplyResult => ({ kind: 'unavailable' }),
        ),
      (result) => this.result.set(result),
    );
  }

  async readLineDates(line: SupplyLine) {
    const signal = this.pending?.signal;
    if (
      !signal ||
      signal.aborted ||
      !this.canRead() ||
      !this.observed()?.lines.includes(line) ||
      this.lineDates().get(line.key)?.kind === 'busy'
    )
      return;

    const save = (result: LineDates) =>
      this.dateReads.update((states) => new Map(states).set(line.key, result));
    save({ kind: 'busy' });
    const plan = this.plan();
    await this.readInScope(
      signal,
      async (headers): Promise<LineDates> => {
        try {
          const current = await readSupplierConfirmation(
            plan,
            line,
            headers,
            signal,
          );
          const delivery = line.delivery;
          const revision =
            delivery.status === 'confirmed' ? delivery.revision : 0;
          const date = delivery.status === 'confirmed' ? delivery.date : null;
          return current.revision === revision &&
            current.confirmed_delivery_date === date
            ? { kind: 'verified', current }
            : { kind: 'stale' };
        } catch (error) {
          const status =
            error instanceof ConfirmationFailure ? error.status : null;
          if (status === 401 || status === 403) return { kind: 'denied' };
          if (status === 404) return { kind: 'missing' };
          if (status === 409) return { kind: 'stale' };
          return { kind: 'unavailable' };
        }
      },
      save,
    );
  }

  private async readInScope<T>(
    signal: AbortSignal,
    read: (headers: Record<string, string>) => Promise<T>,
    accept: (result: T) => void,
  ) {
    const context = this.api.scopedContext();
    const configuration = this.identity.available();
    const result = await read(this.api.requestHeaders());
    if (
      !signal.aborted &&
      context === this.api.scopedContext() &&
      configuration === this.identity.available() &&
      this.canRead()
    )
      accept(result);
  }
}
