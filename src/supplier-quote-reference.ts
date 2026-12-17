import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  type TemplateRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArticleApi, type Article } from './article-api';
import { exactArticleName } from './article-query';
import { BusinessReferenceSelect } from './business-reference-select';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  lookupQuoteArticle,
  lookupQuoteSuppliers,
} from './supplier-quote-references-api';
import { Feedback } from './ui';
import { SearchCenter, type ReferencePicker } from './search-center';

type Candidate = {
  id: string;
  code: string;
  name: string;
  article?: Article;
};

const maxCandidates = 5;

@Component({
  selector: 'erp-supplier-quote-reference',
  imports: [ActionIcon, BusinessReferenceSelect, Feedback, ReactiveFormsModule],
  templateUrl: './supplier-quote-reference.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }

    .reference-fields {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
      gap: var(--space-2);
    }

    input,
    select {
      inline-size: 100%;
    }
  `,
})
export class SupplierQuoteReference {
  private readonly api = inject(ArticleApi);
  readonly kind = input.required<'article' | 'supplier'>();
  readonly idControl = input.required<FormControl<string>>();
  readonly disabled = input(false);
  readonly allowManualId = input(true);
  protected readonly t = inject(Preferences).t;
  protected readonly article = computed(() => this.kind() === 'article');
  protected readonly allowed = computed(() =>
    this.article() ? this.api.canSearchArticles() : this.api.canReadPartners(),
  );
  protected readonly mode = new FormControl<'reference' | 'name'>('reference', {
    nonNullable: true,
  });
  protected readonly query = new FormControl('', { nonNullable: true });
  protected readonly choice = new FormControl('', { nonNullable: true });
  protected readonly matches = signal<readonly Candidate[]>([]);
  protected readonly selected = signal<Candidate | null>(null);
  readonly selectedReference = this.selected.asReadonly();
  protected readonly next = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<Message | null>(null);
  private readonly center = inject(SearchCenter);
  private readonly results =
    viewChild.required<TemplateRef<unknown>>('results');
  private picker?: ReferencePicker;
  private pending?: AbortController;

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.api.freshCredential();
      untracked(() => {
        this.close();
        this.selected.set(null);
        this.clearResults();
        this.query.reset();
        this.mode.reset();
      });
    });
    inject(DestroyRef).onDestroy(() => this.close());
  }

  protected open() {
    const mode = this.mode;
    const reference = this.article() ? 'sku' : 'quoteLookupCode';
    this.picker = {
      get label(): Message {
        return mode.value === 'name' ? 'quoteLookupName' : reference;
      },
      results: this.results(),
      search: (text) => {
        this.query.setValue(text);
        void this.search();
      },
      reset: () => this.clearResults(),
    };
    this.center.pick(this.picker);
  }

  private close() {
    if (this.picker) this.center.finish(this.picker);
    this.picker = undefined;
    this.pending?.abort();
  }

  private clearSelection() {
    this.selected.set(null);
    this.idControl().reset();
  }

  protected clearChoice() {
    this.clearSelection();
    this.clearResults();
  }

  protected clearResults() {
    this.pending?.abort();
    this.pending = undefined;
    this.matches.set([]);
    this.next.set(null);
    this.choice.reset();
    this.busy.set(false);
    this.notice.set(null);
  }

  private start() {
    if (
      this.disabled() ||
      !this.allowed() ||
      !this.api.credentialStillCurrent()
    )
      return null;
    const scope = this.api.scopedContext();
    this.pending?.abort();
    const controller = new AbortController();
    this.pending = controller;
    this.busy.set(true);
    const { signal } = controller;
    return {
      headers: this.api.requestHeaders(),
      signal,
      current: () =>
        !signal.aborted &&
        this.api.scopedContext() === scope &&
        this.allowed() &&
        this.api.credentialStillCurrent(),
    };
  }

  protected async search(after: string | null = null) {
    if (this.busy() || this.disabled()) return;
    if (!after) this.clearResults();
    const byName = this.mode.value === 'name';
    const text = this.query.value;
    const reference = text.trim();
    if (
      byName ? !exactArticleName(text) : !/^[A-Za-z0-9-]{1,32}$/.test(reference)
    ) {
      this.notice.set('quoteLookupInvalid');
      return;
    }
    const value = byName ? text : reference.toUpperCase();
    const request = this.start();
    if (!request) return;
    this.notice.set('articleSearchPending');
    const { headers, signal, current } = request;
    if (this.article()) {
      const result = await lookupQuoteArticle(
        { kind: byName ? 'name' : 'sku', value },
        headers,
        signal,
      );
      if (!current()) return;
      if (result.kind !== 'ready') return this.fail(result.kind);
      this.show(
        result.matches.map((article) => ({
          id: article.id,
          code: article.sku,
          name: article.name,
          article,
        })),
        result.hasMore,
        null,
        'articleSearchEmpty',
      );
    } else {
      const result = await lookupQuoteSuppliers(
        { kind: byName ? 'name' : 'code', value },
        headers,
        signal,
        after,
      );
      if (!current()) return;
      if (result.kind !== 'ready') return this.fail(result.kind);
      const matches = [...this.matches(), ...result.matches];
      if (new Set(matches.map(({ id }) => id)).size !== matches.length)
        return this.fail('failed');
      this.show(
        matches.slice(0, maxCandidates),
        matches.length > maxCandidates,
        matches.length > maxCandidates ? null : result.next,
        result.empty ? 'supplierPricesEmpty' : 'quoteLookupUnknown',
      );
    }
  }

  private show(
    matches: readonly Candidate[],
    more: boolean,
    next: string | null,
    empty: Message,
  ) {
    this.busy.set(false);
    this.matches.set(matches);
    this.next.set(next);
    this.notice.set(
      more
        ? 'quoteLookupTooMany'
        : matches.length > 1
          ? 'quoteLookupAmbiguous'
          : next
            ? 'quoteLookupPartial'
            : matches.length
              ? 'quoteLookupChoose'
              : empty,
    );
  }

  private fail(kind: 'denied' | 'unknown' | 'failed' | 'stale') {
    this.clearResults();
    const messages = {
      denied: 'quoteLookupDenied',
      unknown: 'quoteLookupUnknown',
      failed: 'quoteLookupFailed',
      stale: 'articleContinuationStale',
    } as const;
    this.notice.set(messages[kind]);
  }

  protected async useChoice() {
    if (this.busy()) return;
    const candidate = this.matches().find(
      (item) => item.id === this.choice.value,
    );
    if (!candidate) return;
    const request = this.start();
    if (!request) return;
    if (candidate.article) {
      this.notice.set('articleContinuationPending');
      // Exact-name rows omit scope. Recheck the selected SKU against the full
      // scoped record and reject a rename, changed revision or different ID.
      const result = await lookupQuoteArticle(
        { kind: 'sku', value: candidate.code },
        request.headers,
        request.signal,
      );
      if (!request.current()) return;
      if (this.choice.value !== candidate.id) {
        this.busy.set(false);
        this.notice.set('quoteLookupChoose');
        return;
      }
      if (result.kind !== 'ready')
        return this.fail(result.kind === 'unknown' ? 'stale' : result.kind);
      const article = result.matches[0];
      if (
        !article ||
        article.id !== candidate.id ||
        article.name !== candidate.name ||
        article.revision !== candidate.article.revision
      )
        return this.fail('stale');
    }
    this.selected.set(candidate);
    this.idControl().setValue(candidate.id);
    this.close();
    this.busy.set(false);
    this.notice.set(null);
  }
}
