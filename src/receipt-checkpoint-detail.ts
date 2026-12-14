import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideListChecks, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { MasterDataGlossary } from './master-data-glossary';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { receiptRead, receiptSourceRead } from './purchase-receipt-api';
import { readSavedReceiptCheckpoint } from './purchase-receipt-checkpoint';
import {
  receiptCheckpointSelection,
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { Feedback, PageHeading } from './ui';

type ReadResult = Awaited<ReturnType<typeof readSavedReceiptCheckpoint>>;

@Component({
  imports: [
    Feedback,
    LucideListChecks,
    LucideRefreshCw,
    PageHeading,
    RouterLink,
  ],
  template: `
    <erp-page-heading
      [title]="t()('receiptCheckpointTitle')"
      [description]="t()('receiptCheckpointIntro')"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    }
    @if (checkpoint(); as saved) {
      @if (access().selection; as identity) {
        <section class="card" aria-labelledby="receipt-checkpoint-item">
          <h2 id="receipt-checkpoint-item">
            {{ saved.sku }}{{ saved.revision ? ' · ' + saved.revision : '' }}
          </h2>
          <dl>
            <dt>{{ t()('receiptCheckpointAccepted') }}</dt>
            <dd>{{ saved.acceptedPieces }} {{ saved.unit }}</dd>
            <dt>{{ t()('receiptSequence') }}</dt>
            <dd>{{ saved.sequence }}</dd>
            <dt>{{ t()('receiptCheckpointObserved') }}</dt>
            <dd>
              <time [attr.datetime]="saved.observedAt">{{
                dateFormat().format(parseDate(saved.observedAt))
              }}</time>
            </dd>
            <dt>{{ t()('shortagesPlanId') }}</dt>
            <dd>{{ identity.plan.plan }}</dd>
            <dt>{{ t()('purchaseOrderId') }}</dt>
            <dd>{{ identity.line.purchase_order_id }}</dd>
            <dt>{{ t()('purchaseLineId') }}</dt>
            <dd>{{ identity.line.purchase_line_id }}</dd>
          </dl>
          @if (api.canReadReservation()) {
            <a
              class="button"
              [routerLink]="[
                '/sales/orders',
                identity.plan.order,
                'reservations',
                identity.plan.line,
              ]"
              [queryParams]="scopeQuery()"
            >
              <svg lucideListChecks aria-hidden="true"></svg>
              {{ t()('reservationLink') }}
            </a>
          }
        </section>
      }
    }
    <p>{{ t()('receiptCheckpointBoundary') }}</p>
    @if (access().selection && message() !== 'busy') {
      <button type="button" (click)="retryRead()">
        <svg lucideRefreshCw aria-hidden="true"></svg>
        {{ t()('receiptCheckpointRefresh') }}
      </button>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--space-2);
    }
  `,
})
export class ReceiptCheckpointDetail {
  protected readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly parseDate = Date.parse;
  protected readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.scopeForLabel()),
  );
  private readonly scopeForLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? scope : undefined;
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scopeForLabel();
    return scope ? this.api.scopeLabel(scope) : null;
  });
  protected readonly access = computed(() => {
    const [, ...ids] = this.path();
    const selection = receiptCheckpointSelection(ids.map(({ path }) => path));
    const scope = this.scopeForLabel();
    if (
      !selection ||
      !scope ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'receiptCheckpointSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.canDiscoverReceiptSource() ? this.api.grant() : undefined,
      this.api
        .grants()
        .filter((grant) => grant.permissions.includes(receiptSourceRead)),
      receiptRead,
    );
    if (error) return { error };
    return { selection, scope, context: this.api.scopedContext() };
  });
  private readonly retry = signal(0);
  private readonly result = linkedSignal<
    ReturnType<ReceiptCheckpointDetail['access']>,
    ReadResult | null
  >({
    source: this.access,
    computation: () => null,
  });
  protected readonly checkpoint = computed(() => {
    const result = this.result();
    return result?.kind === 'verified' ? result.checkpoint : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'verified':
        return null;
      case 'denied':
        return 'receiptDenied';
      case 'missing':
        return 'receiptCheckpointMissing';
      case 'mismatch':
        return 'receiptCheckpointMismatch';
      case 'incomplete':
      case 'unavailable':
        return 'receiptCheckpointUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.selection || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readSavedReceiptCheckpoint(
        { ...access.selection, scope: access.scope },
        this.api.requestHeaders(),
        controller.signal,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
  selector: 'erp-receipt-checkpoint-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('receiptCheckpointHelp') }}</p>
    <p>{{ t()('receiptCheckpointBoundary') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision', 'stockUnit']" />
  `,
})
export class ReceiptCheckpointGuide {
  protected readonly t = inject(Preferences).t;
}
