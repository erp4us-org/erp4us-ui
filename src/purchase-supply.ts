import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { PlanSelection } from './material-shortages-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  readFixtureCheckpoint,
  type CheckpointResult,
  type ReceiptCheckpoint,
} from './purchase-receipt-checkpoint';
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
type CheckpointRead = CheckpointResult | { kind: 'busy' };
interface LineCheckpointRead {
  result: CheckpointRead | null;
  latest?: ReceiptCheckpoint;
}
const checkpointNotices: Record<
  Exclude<CheckpointRead['kind'], 'verified'>,
  Message
> = {
  busy: 'purchaseReceiptCheckpointLoading',
  denied: 'purchaseReceiptCheckpointDenied',
  missing: 'purchaseReceiptCheckpointMissing',
  stale: 'purchaseReceiptCheckpointStale',
  incomplete: 'purchaseReceiptCheckpointIncomplete',
  unavailable: 'purchaseReceiptCheckpointUnavailable',
};

@Component({
  selector: 'erp-purchase-supply',
  imports: [ActionIcon, HlmButtonImports, Feedback, RouterLink],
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
  readonly selection = input.required<PlanSelection>();
  readonly plan = computed(() => this.selection().plan);
  readonly sku = input.required<string>();
  readonly nettedAt = input.required<string>();
  readonly t = this.prefs.t;

  // Procurement records only the actor ID; the session names only the
  // current actor.
  recordedBy(id: string) {
    return id.toLowerCase() === this.api.actorId()?.toLowerCase()
      ? this.t()('recordedByYou')
      : this.t()('recordedByOther');
  }
  readonly confirmationRoute = supplierConfirmationRoute;
  readonly lineNotices = lineNotices;
  private readonly dateReads = signal(new Map<string, LineDates>());
  readonly lineDates = this.dateReads.asReadonly();
  readonly receiptFixture = this.identity.purchaseReceiptCheckpointFixture;
  readonly canReadCheckpoint = computed(
    () =>
      this.receiptFixture() &&
      this.api.canReadReceiptAllocation() &&
      this.api.canDiscoverReceiptSource(),
  );
  readonly checkpointNotices = checkpointNotices;
  private readonly checkpointReads = signal(
    new Map<string, LineCheckpointRead>(),
  );
  readonly lineCheckpoints = this.checkpointReads.asReadonly();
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
        timeStyle: 'short',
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
      (result) => {
        if (result.kind === 'observed') {
          // A fresh issuance read clears the displayed checkpoint, but cannot
          // make an older observation for the same immutable line current.
          const previous = this.checkpointReads();
          const retained = new Map<string, LineCheckpointRead>();
          for (const { key } of result.lines) {
            const latest = previous.get(key)?.latest;
            if (latest) retained.set(key, { result: null, latest });
          }
          this.checkpointReads.set(retained);
        }
        this.result.set(result);
      },
    );
  }

  async readCheckpoint(line: SupplyLine) {
    const signal = this.pending?.signal;
    const evidence = this.observed();
    const scope = this.api.grant();
    const previous = this.lineCheckpoints().get(line.key);
    if (
      !signal ||
      signal.aborted ||
      !scope ||
      !this.canRead() ||
      !this.canReadCheckpoint() ||
      !evidence?.lines.includes(line) ||
      previous?.result?.kind === 'busy'
    )
      return;

    const save = (result: CheckpointRead) =>
      this.checkpointReads.update((states) =>
        new Map(states).set(line.key, {
          result,
          latest:
            result.kind === 'verified' ? result.checkpoint : previous?.latest,
        }),
      );
    save({ kind: 'busy' });
    const selection = {
      scope,
      plan: this.selection(),
      line,
      issuedAt: evidence.issuedAt,
      nettedAt: this.nettedAt(),
    };
    await this.readInScope(
      signal,
      (headers) =>
        readFixtureCheckpoint(
          selection,
          headers,
          signal,
          previous?.latest,
        ).catch((): CheckpointResult => ({ kind: 'unavailable' })),
      save,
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
