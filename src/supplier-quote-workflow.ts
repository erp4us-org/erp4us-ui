import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
} from '@angular/core';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import {
  previewPolicyVersionedSupplierQuote,
  previewSupplierQuote,
  readPolicyVersionedSupplierQuote,
  readSupplierQuote,
  reviewHalfUpSupplierQuote,
  sameQuoteEvidence,
  saveReviewedSupplierQuote,
  saveSupplierQuote,
  supplierQuoteRead,
  supplierQuoteWrite,
  type ReviewedHalfUpSupplierQuote,
  type SupplierQuoteCalculation,
  type SupplierQuoteCommand,
  type SupplierQuoteRounding,
  type SupplierQuoteTerms,
} from './supplier-quote-api';

export type SupplierQuoteView = 'legacy' | 'policy-versioned';
export type SupplierQuotePreview = SupplierQuoteView | 'half-up-save';
type QuoteEvidence = SupplierQuoteCalculation<SupplierQuoteRounding>;
export type SupplierQuoteReview =
  | { view: 'legacy'; calculation: SupplierQuoteCalculation }
  | { view: 'policy-versioned'; calculation: QuoteEvidence }
  | ({ view: 'half-up-save' } & ReviewedHalfUpSupplierQuote);

interface LegacyAttempt {
  view: 'legacy';
  id: string;
  command: SupplierQuoteCommand;
}
type HalfUpAttempt = { view: 'policy-versioned' } & ReviewedHalfUpSupplierQuote;
type Attempt = LegacyAttempt | HalfUpAttempt;

@Injectable({ providedIn: 'root' })
class PendingSupplierQuote {
  private readonly api = inject(ArticleApi);
  // Keep the retry key through route and scope changes in this verified session.
  private readonly legacy = linkedSignal(() => {
    this.api.credentialGeneration();
    this.api.freshCredential();
    return new Map<number, LegacyAttempt>();
  });
  private readonly reviewed = linkedSignal<HalfUpAttempt | undefined>(() => {
    this.api.scopedContext();
    this.api.freshCredential();
    return undefined;
  });
  readonly current = computed(
    () => this.reviewed() ?? this.legacy().get(this.api.selectedIndex()),
  );

  retain(attempt: Attempt) {
    if (attempt.view === 'policy-versioned') this.reviewed.set(attempt);
    else this.setLegacy(attempt);
  }

  clear(attempt: Attempt) {
    if (attempt.view === 'policy-versioned') this.reviewed.set(undefined);
    else this.setLegacy(undefined);
  }

  private setLegacy(attempt: LegacyAttempt | undefined) {
    const index = this.api.selectedIndex();
    this.legacy.update((previous) => {
      const next = new Map(previous);
      if (attempt) next.set(index, attempt);
      else next.delete(index);
      return next;
    });
  }
}

const failures = {
  denied: 'supplierQuoteDenied',
  unknown: 'supplierQuoteMissingRule',
  invalid: 'supplierQuoteInvalid',
  conflict: 'supplierQuoteConflict',
  unavailable: 'supplierQuoteUnavailable',
} as const satisfies Record<string, Message>;

@Injectable()
export class SupplierQuoteWorkflow {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly attempts = inject(PendingSupplierQuote);
  readonly reviewedSaveEnabled = computed(
    () => this.identity.available()?.supplierQuoteReviewedSave === true,
  );
  private readonly context = computed(() => ({
    scope: this.api.grant(),
    selection: this.api.scopedContext(),
    fresh: this.api.freshCredential(),
  }));
  private readonly lifetime = linkedSignal(() => {
    this.context();
    return new AbortController();
  });
  readonly canWrite = computed(
    () =>
      this.context().fresh &&
      supplierQuoteWrite.every((permission) =>
        this.context().scope?.permissions.includes(permission),
      ),
  );
  readonly canRead = computed(
    () =>
      this.context().fresh &&
      this.context().scope?.permissions.includes(supplierQuoteRead) === true,
  );
  readonly busy = linkedSignal(() => {
    this.context();
    return false;
  });
  readonly notice = linkedSignal({
    source: this.context,
    computation: (_, previous): Message | null =>
      previous ? 'supplierQuoteStaleScope' : null,
  });
  readonly saved = linkedSignal<{
    id: string;
    calculation: QuoteEvidence;
    view: SupplierQuoteView;
  } | null>(() => {
    this.context();
    return null;
  });
  readonly pending = computed(() => {
    const attempt = this.attempts.current();
    return attempt ? { id: attempt.id, view: attempt.view } : undefined;
  });

  constructor() {
    effect((onCleanup) => {
      const lifetime = this.lifetime();
      onCleanup(() => lifetime.abort());
    });
  }

  private start() {
    const context = this.context();
    if (
      !context.scope ||
      !context.fresh ||
      !this.api.credentialStillCurrent() ||
      this.busy()
    )
      return null;
    this.busy.set(true);
    this.notice.set('busy');
    this.saved.set(null);
    const { signal } = this.lifetime();
    return {
      scope: context.scope,
      headers: this.api.requestHeaders(),
      signal,
      current: () =>
        !signal.aborted &&
        this.context() === context &&
        this.api.credentialStillCurrent(),
    };
  }

  async preview(
    terms: SupplierQuoteTerms,
    view: SupplierQuotePreview,
  ): Promise<SupplierQuoteReview | null> {
    if (
      !this.canWrite() ||
      this.pending() ||
      (view === 'half-up-save' && !this.reviewedSaveEnabled())
    )
      return null;
    const context = this.start();
    if (!context) return null;
    const result = await this.requestReview(context, terms, view);
    if (!context.current()) return null;
    this.busy.set(false);
    if (result.kind !== 'ready') {
      this.notice.set(failures[result.kind]);
      return null;
    }
    this.notice.set(
      result.view === 'policy-versioned'
        ? 'supplierQuotePolicyReviewed'
        : 'supplierQuoteReviewed',
    );
    return result;
  }

  private async requestReview(
    context: NonNullable<ReturnType<SupplierQuoteWorkflow['start']>>,
    terms: SupplierQuoteTerms,
    view: SupplierQuotePreview,
  ) {
    switch (view) {
      case 'legacy':
        return { ...(await previewSupplierQuote(context, terms)), view };
      case 'policy-versioned':
        return {
          ...(await previewPolicyVersionedSupplierQuote(context, terms)),
          view,
        };
      case 'half-up-save':
        return {
          ...(await reviewHalfUpSupplierQuote(
            context,
            crypto.randomUUID(),
            terms,
          )),
          view,
        };
    }
  }

  async save(review?: SupplierQuoteReview) {
    const pending = this.attempts.current();
    if (
      !this.canWrite() ||
      (!pending && (!review || review.view === 'policy-versioned'))
    )
      return;
    if (
      (pending?.view === 'policy-versioned' ||
        review?.view === 'half-up-save') &&
      !this.reviewedSaveEnabled()
    )
      return;
    const context = this.start();
    if (!context) return;
    const attempt: Attempt | undefined =
      pending ??
      (review?.view === 'half-up-save'
        ? { ...review, view: 'policy-versioned' }
        : review?.view === 'legacy'
          ? {
              view: 'legacy',
              id: crypto.randomUUID(),
              command: {
                terms: review.calculation.terms,
                rule_id: review.calculation.pack_rule.rule_id,
                rule_revision: review.calculation.pack_rule.revision,
              },
            }
          : undefined);
    if (!attempt) return;
    this.attempts.retain(attempt);
    const result = await (attempt.view === 'legacy'
      ? saveSupplierQuote(context, attempt.id, attempt.command)
      : saveReviewedSupplierQuote(context, attempt));
    if (!context.current()) return;
    this.busy.set(false);
    if (result.kind === 'ready') {
      this.attempts.clear(attempt);
      this.saved.set({
        id: attempt.id,
        calculation: result.calculation,
        view: attempt.view,
      });
      this.notice.set('supplierQuoteSaved');
    } else {
      // A failure to confirm a write never creates a fresh retry key.
      if (
        result.kind === 'conflict' ||
        (attempt.view === 'policy-versioned' && result.kind === 'denied') ||
        (!pending && result.kind !== 'unavailable')
      ) {
        this.attempts.clear(attempt);
      }
      this.notice.set(
        result.kind === 'unavailable'
          ? 'supplierQuoteUncertain'
          : failures[result.kind],
      );
    }
  }

  async read(id: string, view: SupplierQuoteView) {
    if (!this.canRead()) return;
    const context = this.start();
    if (!context) return;
    const result = await (view === 'legacy'
      ? readSupplierQuote(context, id)
      : readPolicyVersionedSupplierQuote(context, id));
    if (!context.current()) return;
    this.busy.set(false);
    if (result.kind === 'ready') {
      const attempt = this.attempts.current();
      if (attempt?.id === id) {
        const matches =
          attempt.view === 'policy-versioned'
            ? sameQuoteEvidence(attempt, result.calculation)
            : view === 'legacy' &&
              attempt.command.rule_id ===
                result.calculation.pack_rule.rule_id &&
              attempt.command.rule_revision ===
                result.calculation.pack_rule.revision &&
              JSON.stringify(attempt.command.terms) ===
                JSON.stringify(result.calculation.terms);
        if (matches) this.attempts.clear(attempt);
      }
      this.saved.set({ id, calculation: result.calculation, view });
      this.notice.set('supplierQuoteReadBack');
    } else {
      this.notice.set(
        result.kind === 'unknown'
          ? 'supplierQuoteMissingDraft'
          : failures[result.kind],
      );
    }
  }
}
