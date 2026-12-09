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
  configuredSupplierQuoteWrite,
  previewPolicyVersionedSupplierQuote,
  previewSupplierQuote,
  readConfiguredSupplierQuote,
  readPolicyVersionedSupplierQuote,
  readSupplierQuote,
  reviewConfiguredSupplierQuote,
  reviewHalfUpSupplierQuote,
  sameQuoteEvidence,
  saveConfiguredSupplierQuote,
  saveReviewedSupplierQuote,
  saveSupplierQuote,
  supplierQuoteRead,
  supplierQuoteWrite,
  type ConfiguredQuoteCalculation,
  type ReviewedHalfUpSupplierQuote,
  type SupplierQuoteCalculation,
  type SupplierQuoteCommand,
  type SupplierQuoteEvidence,
  type SupplierQuoteRounding,
  type SupplierQuoteTerms,
} from './supplier-quote-api';

export type SupplierQuoteView =
  'legacy' | 'policy-versioned' | 'configured-units';
export type SupplierQuotePreview = SupplierQuoteView | 'half-up-save';
type ConfiguredReview = {
  view: 'configured-units';
} & ReviewedHalfUpSupplierQuote<ConfiguredQuoteCalculation>;
export type SupplierQuoteReview =
  | { view: 'legacy'; calculation: SupplierQuoteCalculation }
  | {
      view: 'policy-versioned';
      calculation: SupplierQuoteCalculation<SupplierQuoteRounding>;
    }
  | ({ view: 'half-up-save' } & ReviewedHalfUpSupplierQuote)
  | ConfiguredReview;

interface LegacyAttempt {
  view: 'legacy';
  id: string;
  command: SupplierQuoteCommand;
}
type HalfUpAttempt = { view: 'policy-versioned' } & ReviewedHalfUpSupplierQuote;
type ReviewedAttempt = HalfUpAttempt | ConfiguredReview;
type Attempt = LegacyAttempt | ReviewedAttempt;

@Injectable({ providedIn: 'root' })
class PendingSupplierQuote {
  private readonly api = inject(ArticleApi);
  // Keep the retry key through route and scope changes in this verified session.
  private readonly legacy = linkedSignal(() => {
    this.api.credentialGeneration();
    this.api.freshCredential();
    return new Map<number, LegacyAttempt>();
  });
  private readonly reviewed = linkedSignal<ReviewedAttempt | undefined>(() => {
    this.api.scopedContext();
    this.api.freshCredential();
    return undefined;
  });
  readonly current = computed(
    () => this.reviewed() ?? this.legacy().get(this.api.selectedIndex()),
  );

  retain(attempt: Attempt) {
    if (attempt.view === 'legacy') this.setLegacy(attempt);
    else this.reviewed.set(attempt);
  }

  clear(attempt: Attempt) {
    if (attempt.view === 'legacy') this.setLegacy(undefined);
    else this.reviewed.set(undefined);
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
  readonly configuredUnitsEnabled = computed(
    () => this.identity.available()?.supplierQuoteConfiguredUnits === true,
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
  readonly canWrite = computed(() => this.hasGrants(supplierQuoteWrite));
  readonly canWriteConfigured = computed(
    () =>
      this.configuredUnitsEnabled() &&
      this.hasGrants(configuredSupplierQuoteWrite),
  );
  private hasGrants(grants: readonly string[]) {
    const { fresh, scope } = this.context();
    return (
      fresh &&
      grants.every((permission) => scope?.permissions.includes(permission))
    );
  }
  canReview(view: SupplierQuotePreview) {
    if (view === 'configured-units') return this.canWriteConfigured();
    return (
      this.canWrite() && (view !== 'half-up-save' || this.reviewedSaveEnabled())
    );
  }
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
    calculation: SupplierQuoteEvidence;
    view: SupplierQuoteView;
  } | null>(() => {
    this.context();
    return null;
  });
  readonly pending = computed(() => {
    const attempt = this.attempts.current();
    return attempt ? { id: attempt.id, view: attempt.view } : undefined;
  });
  readonly canRetry = computed(() => {
    const attempt = this.pending();
    if (!attempt) return false;
    return this.canReview(
      attempt.view === 'policy-versioned' ? 'half-up-save' : attempt.view,
    );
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
    if (!this.canReview(view) || this.pending()) return null;
    const context = this.start();
    if (!context) return null;
    const result = await this.requestReview(context, terms, view);
    if (!context.current()) return null;
    this.busy.set(false);
    if (result.kind !== 'ready') {
      this.notice.set(
        view === 'configured-units' && result.kind === 'unknown'
          ? 'supplierQuoteMissingRoles'
          : view === 'configured-units' && result.kind === 'invalid'
            ? 'supplierQuoteConfiguredInvalid'
            : failures[result.kind],
      );
      return null;
    }
    this.notice.set(
      result.view === 'policy-versioned'
        ? 'supplierQuotePolicyReviewed'
        : result.view === 'configured-units'
          ? 'supplierQuoteConfiguredReviewed'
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
      case 'configured-units':
        return {
          ...(await reviewConfiguredSupplierQuote(
            context,
            crypto.randomUUID(),
            terms,
          )),
          view,
        };
    }
  }

  private newAttempt(review?: SupplierQuoteReview): Attempt | undefined {
    if (
      !review ||
      review.view === 'policy-versioned' ||
      !this.canReview(review.view)
    )
      return;
    if (review.view === 'configured-units') return review;
    if (review.view === 'half-up-save')
      return { ...review, view: 'policy-versioned' };
    const { terms, pack_rule } = review.calculation;
    return {
      view: 'legacy',
      id: crypto.randomUUID(),
      command: {
        terms,
        rule_id: pack_rule.rule_id,
        rule_revision: pack_rule.revision,
      },
    };
  }

  async save(review?: SupplierQuoteReview) {
    const pending = this.attempts.current();
    if (pending && !this.canRetry()) return;
    const attempt = pending ?? this.newAttempt(review);
    if (!attempt) return;
    const context = this.start();
    if (!context) return;
    this.attempts.retain(attempt);
    const result = await (attempt.view === 'legacy'
      ? saveSupplierQuote(context, attempt.id, attempt.command)
      : attempt.view === 'configured-units'
        ? saveConfiguredSupplierQuote(context, attempt)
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
    if (
      !this.canRead() ||
      (view === 'configured-units' && !this.configuredUnitsEnabled())
    )
      return;
    const context = this.start();
    if (!context) return;
    const result = await (view === 'legacy'
      ? readSupplierQuote(context, id)
      : view === 'configured-units'
        ? readConfiguredSupplierQuote(context, id)
        : readPolicyVersionedSupplierQuote(context, id));
    if (!context.current()) return;
    this.busy.set(false);
    const pending = this.attempts.current();
    const attempt =
      pending?.id === id && pending.view === view ? pending : undefined;
    if (result.kind === 'ready') {
      if (attempt) {
        const matches =
          attempt.view !== 'legacy'
            ? sameQuoteEvidence(attempt, result.calculation)
            : 'pack_rule' in result.calculation &&
              attempt.command.rule_id ===
                result.calculation.pack_rule.rule_id &&
              attempt.command.rule_revision ===
                result.calculation.pack_rule.revision &&
              JSON.stringify(attempt.command.terms) ===
                JSON.stringify(result.calculation.terms);
        if (matches) this.attempts.clear(attempt);
        else if (attempt.view === 'configured-units') {
          this.notice.set('supplierQuoteConfiguredReadMismatch');
          return;
        }
      }
      this.saved.set({ id, calculation: result.calculation, view });
      this.notice.set('supplierQuoteReadBack');
    } else {
      this.notice.set(
        result.kind === 'unknown'
          ? attempt?.view === 'configured-units'
            ? 'supplierQuoteConfiguredMissingPending'
            : 'supplierQuoteMissingDraft'
          : failures[result.kind],
      );
    }
  }
}
