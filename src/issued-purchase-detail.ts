import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, purchaseOrderRead } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { isPurchaseRecordId, readPurchaseBatch } from './purchase-batch-api';
import { PurchaseBatchEvidence } from './purchase-batch-evidence';
import { recordLinkScope, recordScopeStatus } from './record-links';
import { Feedback, PageHeading } from './ui';

type ReadResult = Awaited<ReturnType<typeof readPurchaseBatch>>;

@Component({
  imports: [
    HlmButtonImports,
    Feedback,
    LucideRefreshCw,
    PageHeading,
    PurchaseBatchEvidence,
  ],
  template: `
    <erp-page-heading
      [title]="t()('purchaseIssued')"
      [description]="t()('purchaseLocalOnly')"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (status === 'purchaseReviewUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="retryRead()">
          <svg lucideRefreshCw aria-hidden="true"></svg>
          {{ t()('purchaseCheckBatch') }}
        </button>
      }
    }
    @if (batch(); as issued) {
      <section
        class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
      >
        <p>{{ t()('shortagesPlanId') }}: {{ issued.plan_id }}</p>
        <erp-purchase-batch-evidence [batch]="issued" />
      </section>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
  `,
})
export class IssuedPurchaseDetail {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const [, planSegment, batchSegment] = this.path();
    const plan = planSegment?.path;
    const batchId = batchSegment?.path;
    const scope = this.scope();
    if (
      !isPurchaseRecordId(plan) ||
      !isPurchaseRecordId(batchId) ||
      !scope ||
      scope === 'invalid' ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'purchaseIssuedSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      purchaseOrderRead,
    );
    if (error) return { error };
    return {
      plan: plan.toLowerCase(),
      batchId: batchId.toLowerCase(),
      context: this.api.scopedContext(),
    };
  });
  private readonly retry = signal(0);
  private readonly result = linkedSignal<
    ReturnType<IssuedPurchaseDetail['access']>,
    ReadResult | null
  >({
    source: this.access,
    computation: () => null,
  });
  protected readonly batch = computed(() => {
    const result = this.result();
    return result?.kind === 'issued' ? result.batch : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'issued':
        return null;
      case 'missing':
        return 'purchaseBatchMissing';
      case 'denied':
        return 'purchaseDenied';
      case 'unavailable':
        return 'purchaseReviewUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.plan || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readPurchaseBatch({
        plan: access.plan,
        headers: this.api.requestHeaders(),
        signal: controller.signal,
      }).then((result) => {
        if (
          controller.signal.aborted ||
          this.access() !== access ||
          !this.api.credentialStillCurrent()
        )
          return;
        // The owner reads by plan; the bookmark also pins the immutable batch.
        this.result.set(
          result.kind === 'issued' && result.batch.batch_id !== access.batchId
            ? { kind: 'missing' }
            : result,
        );
      });
    });
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }
}
