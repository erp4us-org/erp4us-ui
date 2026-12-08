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
  type DeliveryReliabilityMode,
  type DeliveryReliabilityResult,
  type MatchedConfirmation,
  readDeliveryReliability,
} from './supplier-confirmation-api';
import { Feedback } from './ui';

type ReadState = DeliveryReliabilityResult | { kind: 'busy' };
const notices: Record<Exclude<ReadState['kind'], 'verified'>, Message> = {
  busy: 'deliveryReliabilityLoading',
  denied: 'supplierConfirmationDenied',
  missing: 'supplierConfirmationNotFound',
  invalid: 'deliveryReliabilityInvalid',
  stale: 'deliveryReliabilityStale',
  unavailable: 'deliveryReliabilityUnavailable',
};

@Component({
  selector: 'erp-delivery-reliability',
  imports: [Feedback, LucideSearch],
  templateUrl: './delivery-reliability.html',
  styleUrl: './procurement-review.css',
  styles: `
    section {
      margin-block-start: var(--space-4);
    }
    dd {
      margin-inline-start: 0;
      margin-block-end: var(--space-2);
      overflow-wrap: anywhere;
    }
  `,
})
export class DeliveryReliability {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly preferences = inject(Preferences);
  private readonly lifetime = new AbortController();
  private readonly state = signal<ReadState | null>(null);
  readonly plan = input.required<string>();
  readonly match = input.required<MatchedConfirmation>();
  readonly mode = input.required<DeliveryReliabilityMode>();
  readonly t = this.preferences.t;
  readonly busy = computed(() => this.state()?.kind === 'busy');
  readonly notice = computed(() => {
    const state = this.state();
    if (!state) return null;
    if (state.kind === 'verified') return 'deliveryReliabilityUnknown';
    if (this.mode() === 'joined') {
      if (state.kind === 'busy') return 'purchaseReceiptTimingLoading';
      if (state.kind === 'denied') return 'purchaseReceiptTimingDenied';
      if (state.kind === 'invalid') return 'purchaseReceiptTimingInvalid';
      if (state.kind === 'missing' || state.kind === 'unavailable')
        return 'purchaseReceiptTimingUnavailable';
    }
    return notices[state.kind];
  });
  readonly evidence = computed(() => {
    const state = this.state();
    return state?.kind === 'verified' ? state.evidence : null;
  });
  readonly timing = computed(() => {
    const state = this.state();
    return state?.kind === 'verified' ? state.timing : undefined;
  });
  readonly commitments = computed(() => {
    const evidence = this.evidence();
    return [
      { label: 'deliveryReliabilityOriginal', record: evidence?.original },
      { label: 'deliveryReliabilityLatest', record: evidence?.latest },
    ] as const;
  });
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }),
  );
  private readonly timeFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'medium',
        timeZone: 'UTC',
      }),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  formatDate(date: string): string {
    return this.dateFormat().format(Date.parse(date));
  }

  formatTime(timestamp: string): string {
    return this.timeFormat().format(Date.parse(timestamp));
  }

  async read() {
    const plan = this.plan();
    const match = this.match();
    const mode = this.mode();
    const scope = this.api.grant();
    const context = this.api.scopedContext();
    const isCurrent = () =>
      !this.lifetime.signal.aborted &&
      context === this.api.scopedContext() &&
      plan === this.plan() &&
      match === this.match() &&
      mode === this.mode() &&
      scope === this.api.grant() &&
      (mode === 'fixture'
        ? this.identity.deliveryReliabilityFixture()
        : this.identity.purchaseReceiptTiming() &&
          this.api.canReadReceiptAllocation() &&
          this.api.canDiscoverReceiptSource()) &&
      this.api.canReadPurchaseOrders() &&
      this.api.credentialStillCurrent();
    if (this.busy() || !scope || !isCurrent()) return;

    this.state.set({ kind: 'busy' });
    const result = await readDeliveryReliability(
      plan,
      match,
      this.api.requestHeaders(),
      this.lifetime.signal,
      isCurrent,
      mode === 'joined' ? { mode, scope } : { mode },
    );
    if (isCurrent()) this.state.set(result);
  }
}
