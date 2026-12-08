import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
} from '@angular/core';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  previewPolicyVersionedSupplierQuote,
  previewSupplierQuote,
  readPolicyVersionedSupplierQuote,
  readSupplierQuote,
  saveSupplierQuote,
  supplierQuoteRead,
  supplierQuoteWrite,
  type SupplierQuoteCalculation,
  type SupplierQuoteCommand,
  type SupplierQuoteRounding,
  type SupplierQuoteTerms,
} from './supplier-quote-api';

export type SupplierQuoteView = 'legacy' | 'policy-versioned';
type QuoteEvidence = SupplierQuoteCalculation<SupplierQuoteRounding>;

interface Attempt {
  id: string;
  command: SupplierQuoteCommand;
}

@Injectable({ providedIn: 'root' })
class PendingSupplierQuote {
  private readonly api = inject(ArticleApi);
  // Keep the retry key through route and scope changes in this verified session.
  private readonly attempts = linkedSignal(() => {
    this.api.credentialGeneration();
    this.api.freshCredential();
    return new Map<number, Attempt>();
  });
  readonly current = computed(() =>
    this.attempts().get(this.api.selectedIndex()),
  );

  set(attempt: Attempt | undefined) {
    const index = this.api.selectedIndex();
    this.attempts.update((previous) => {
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
  private readonly attempts = inject(PendingSupplierQuote);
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
  readonly pending = this.attempts.current;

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

  async preview(terms: SupplierQuoteTerms, view: SupplierQuoteView) {
    if (!this.canWrite() || this.pending()) return null;
    const context = this.start();
    if (!context) return null;
    const result = await (view === 'legacy'
      ? previewSupplierQuote(context, terms)
      : previewPolicyVersionedSupplierQuote(context, terms));
    if (!context.current()) return null;
    this.busy.set(false);
    this.notice.set(
      result.kind === 'ready'
        ? view === 'legacy'
          ? 'supplierQuoteReviewed'
          : 'supplierQuotePolicyReviewed'
        : failures[result.kind],
    );
    return result.kind === 'ready' ? result.calculation : null;
  }

  async save(review?: QuoteEvidence) {
    if (review && review.rounding.revision !== 1) return;
    const pending = this.pending();
    if (!this.canWrite() || (!pending && !review)) return;
    const context = this.start();
    if (!context) return;
    const attempt =
      pending ??
      (review && {
        id: crypto.randomUUID(),
        command: {
          terms: review.terms,
          rule_id: review.pack_rule.rule_id,
          rule_revision: review.pack_rule.revision,
        },
      });
    if (!attempt) return;
    this.attempts.set(attempt);
    const result = await saveSupplierQuote(
      context,
      attempt.id,
      attempt.command,
    );
    if (!context.current()) return;
    this.busy.set(false);
    if (result.kind === 'ready') {
      this.attempts.set(undefined);
      this.saved.set({
        id: attempt.id,
        calculation: result.calculation,
        view: 'legacy',
      });
      this.notice.set('supplierQuoteSaved');
    } else {
      // A failure to confirm a write never creates a fresh retry key.
      if (
        result.kind === 'conflict' ||
        (!pending && result.kind !== 'unavailable')
      ) {
        this.attempts.set(undefined);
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
      const attempt = this.pending();
      if (
        view === 'legacy' &&
        attempt?.id === id &&
        attempt.command.rule_id === result.calculation.pack_rule.rule_id &&
        attempt.command.rule_revision ===
          result.calculation.pack_rule.revision &&
        JSON.stringify(attempt.command.terms) ===
          JSON.stringify(result.calculation.terms)
      ) {
        this.attempts.set(undefined);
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
