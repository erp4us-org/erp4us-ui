import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  resource,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideCheck, LucideRefreshCw, LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import {
  isTermsRevision,
  readPlannedQuotes,
  selectPlannedQuote,
  type PlannedQuote,
  type SelectPlannedQuote,
} from './planned-quote-api';
import { Preferences } from './preferences';
import {
  shortageKey,
  type PurchaseDraft,
  type Shortage,
} from './procurement-terms-api';
import {
  readConfiguredSupplierQuote,
  supplierQuoteId,
  supplierQuoteRead,
  type ConfiguredQuoteCalculation,
} from './supplier-quote-api';
import { formatSupplierQuoteNet } from './supplier-quote-format';
import { Feedback } from './ui';

interface Review {
  id: string;
  line: Shortage;
  calculation: ConfiguredQuoteCalculation;
}

interface PendingSelection {
  command: SelectPlannedQuote;
  calculation: ConfiguredQuoteCalculation;
  acknowledgement?: PlannedQuote;
}

@Component({
  selector: 'erp-planned-quote',
  imports: [
    Feedback,
    LucideCheck,
    LucideRefreshCw,
    LucideSearch,
    NgTemplateOutlet,
    ReactiveFormsModule,
  ],
  templateUrl: './planned-quote.html',
  styles: `
    .quote-evidence {
      overflow-wrap: anywhere;
    }
    form {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block: var(--space-2);
    }
    label {
      display: grid;
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    dd {
      margin-inline-start: var(--space-3);
    }
  `,
})
export class PlannedQuotePanel {
  readonly draft = input.required<PurchaseDraft>();
  readonly termsRevision = input.required<number>();
  readonly locked = input(false);
  readonly dirty = input(false);
  readonly reloadTerms = output<number | null>();

  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly key = shortageKey;

  private readonly access = computed(() => {
    const scope = this.api.grant();
    this.api.scopedContext();
    if (
      !this.identity.available()?.plannedQuoteSelection ||
      !this.api.freshCredential() ||
      !this.api.canReadProposal() ||
      !scope?.permissions.includes(supplierQuoteRead)
    )
      return null;
    return {
      scope,
      headers: this.api.requestHeaders(),
    };
  });
  protected readonly view = computed(() => {
    const access = this.access();
    const control = new AbortController();
    return access
      ? {
          ...access,
          control,
          signal: control.signal,
          draft: this.draft(),
          revision: this.termsRevision(),
        }
      : null;
  });
  readonly canSelect = computed(
    () =>
      !!this.view() &&
      this.termsRevision() < 2_147_483_647 &&
      this.api.canEditProposalTerms() &&
      this.api.canSearchArticles() &&
      !!this.api
        .grant()
        ?.permissions.includes('master-data.article-unit-roles.read'),
  );
  readonly line = new FormControl('', { nonNullable: true });
  readonly draftId = new FormControl('', { nonNullable: true });
  readonly historicalRevision = new FormControl('', { nonNullable: true });
  private readonly lineValue = toSignal(this.line.valueChanges, {
    initialValue: '',
  });
  private readonly idValue = toSignal(this.draftId.valueChanges, {
    initialValue: '',
  });
  private readonly historyValue = toSignal(
    this.historicalRevision.valueChanges,
    { initialValue: '' },
  );
  readonly chosenLine = computed(() =>
    this.draft().lines.find((entry) => this.key(entry) === this.lineValue()),
  );
  readonly validId = computed(() => supplierQuoteId(this.idValue().trim()));
  readonly historyRevision = computed(() => {
    const value = this.historyValue();
    return /^[1-9]\d{0,9}$/.test(value) && isTermsRevision(Number(value))
      ? Number(value)
      : null;
  });

  readonly current = resource({
    params: () => this.view() ?? undefined,
    loader: ({ params, abortSignal }) =>
      readPlannedQuotes(
        { ...params, signal: abortSignal },
        params.draft,
        params.revision,
      ),
  });
  readonly currentQuotes = computed(() => {
    const result = this.current.value();
    return result?.kind === 'ready' ? result.value : null;
  });
  readonly review = linkedSignal<ReturnType<typeof this.view>, Review | null>({
    source: this.view,
    computation: () => null,
  });
  readonly reviewed = computed(() => {
    const review = this.review();
    return review?.line === this.chosenLine() &&
      review?.id === this.idValue().trim()
      ? review
      : null;
  });
  readonly pending = linkedSignal<
    ReturnType<typeof this.view>,
    PendingSelection | null
  >({
    source: this.view,
    computation: () => null,
  });
  readonly needsRefresh = linkedSignal({
    source: this.view,
    computation: () => false,
  });
  readonly busy = linkedSignal({ source: this.view, computation: () => false });
  readonly message = linkedSignal<ReturnType<typeof this.view>, Message | null>(
    {
      source: this.view,
      computation: () => null,
    },
  );
  readonly history = linkedSignal<
    { view: ReturnType<typeof this.view>; revision: number | null },
    { revision: number; quotes: PlannedQuote[] } | null
  >({
    source: () => ({ view: this.view(), revision: this.historyRevision() }),
    computation: () => null,
  });
  readonly historyMessage = linkedSignal<
    { view: ReturnType<typeof this.view>; revision: number | null },
    Message | null
  >({
    source: () => ({ view: this.view(), revision: this.historyRevision() }),
    computation: () => null,
  });

  readonly reviewOnly = computed(
    () =>
      this.currentQuotes()?.some((quote) => !quote.compatible_with_issuance) ??
      false,
  );
  readonly blocksEdits = computed(
    () => !!this.pending() || this.needsRefresh(),
  );
  readonly blocksApproval = computed(
    () =>
      !!this.view() &&
      (this.blocksEdits() || !this.currentQuotes() || this.reviewOnly()),
  );

  constructor() {
    effect((onCleanup) => {
      const view = this.view();
      this.line.reset();
      this.draftId.reset();
      this.historicalRevision.reset();
      if (view) onCleanup(() => view.control.abort());
    });
  }

  label(line: Pick<Shortage, 'sku' | 'revision'>) {
    return `${line.sku} · ${line.revision ?? this.t()('plannedQuoteNoPin')}`;
  }

  decimal(value: string) {
    return value.replace('.', this.preferences.locale() === 'de' ? ',' : '.');
  }

  net(calculation: ConfiguredQuoteCalculation) {
    return formatSupplierQuoteNet(
      calculation,
      this.preferences.locale() === 'de' ? ',' : '.',
      this.t(),
    );
  }

  readMessage(
    kind:
      'denied' | 'missing' | 'unavailable' | 'invalid' | 'conflict' | 'unknown',
  ): Message {
    if (kind === 'denied') return 'supplierQuoteDenied';
    if (kind === 'missing' || kind === 'unknown') return 'plannedQuoteMissing';
    return 'supplierQuoteUnavailable';
  }

  async readDraft() {
    const view = this.view(),
      line = this.chosenLine(),
      id = this.idValue().trim();
    if (!view || !line || !supplierQuoteId(id) || !this.canStart()) return;
    this.review.set(null);
    this.busy.set(true);
    this.message.set('busy');
    const result = await readConfiguredSupplierQuote(view, id);
    if (!this.isCurrent(view)) return;
    this.busy.set(false);
    if (line !== this.chosenLine() || id !== this.idValue().trim()) {
      this.message.set(null);
    } else if (result.kind === 'ready') {
      this.review.set({ id, line, calculation: result.calculation });
      this.message.set('plannedQuoteReadReady');
    } else {
      this.message.set(this.readMessage(result.kind));
    }
  }

  confirm() {
    const view = this.view(),
      review = this.reviewed();
    if (!view || !review || !this.canStart()) return;
    const { sku, revision } = review.line;
    const pending = {
      command: {
        command_id: crypto.randomUUID(),
        expected_revision: view.revision,
        sku,
        revision,
        quote_draft_id: review.id,
      },
      calculation: review.calculation,
    };
    this.pending.set(pending);
    void this.finish(view, pending, false);
  }

  retry() {
    const view = this.view(),
      pending = this.pending();
    if (view && pending && !this.busy() && this.canSelect() && !this.locked())
      void this.finish(view, pending, true);
  }

  async readHistory() {
    const view = this.view(),
      revision = this.historyRevision();
    if (
      !view ||
      !revision ||
      !this.isCurrent(view) ||
      this.historyMessage() === 'busy'
    )
      return;
    this.history.set(null);
    this.historyMessage.set('busy');
    const result = await readPlannedQuotes(view, view.draft, revision);
    if (!this.isCurrent(view) || this.historyRevision() !== revision) return;
    this.historyMessage.set(
      result.kind === 'ready' ? null : this.readMessage(result.kind),
    );
    if (result.kind === 'ready')
      this.history.set({ revision, quotes: result.value });
  }

  private canStart() {
    return (
      this.api.credentialStillCurrent() &&
      this.canSelect() &&
      !this.locked() &&
      !this.dirty() &&
      !this.busy() &&
      !this.blocksEdits() &&
      !!this.currentQuotes()
    );
  }

  private isCurrent(view: NonNullable<ReturnType<typeof this.view>>) {
    return (
      !view.signal.aborted &&
      this.view() === view &&
      this.api.credentialStillCurrent()
    );
  }

  private async finish(
    view: NonNullable<ReturnType<typeof this.view>>,
    pending: PendingSelection,
    retrying: boolean,
  ) {
    if (!this.isCurrent(view)) return;
    this.busy.set(true);
    this.message.set('busy');
    let acknowledgement = pending.acknowledgement;
    if (!acknowledgement) {
      const result = await selectPlannedQuote(
        view,
        view.draft,
        pending.command,
        pending.calculation,
      );
      if (!this.isCurrent(view)) return;
      if (result.kind !== 'ready') {
        this.busy.set(false);
        if (
          result.kind === 'unavailable' ||
          (retrying && result.kind === 'denied')
        ) {
          this.message.set(
            result.kind === 'denied'
              ? 'plannedQuoteRetryDenied'
              : 'plannedQuoteUncertain',
          );
          return;
        }
        this.pending.set(null);
        this.review.set(null);
        this.needsRefresh.set(
          result.kind === 'conflict' || result.kind === 'missing',
        );
        this.message.set(
          result.kind === 'conflict'
            ? 'plannedQuoteConflict'
            : result.kind === 'invalid'
              ? 'plannedQuoteInvalid'
              : this.readMessage(result.kind),
        );
        return;
      }
      acknowledgement = result.value;
      this.pending.set({ ...pending, acknowledgement });
    }
    const revision = acknowledgement.terms_revision;
    const frozen = await readPlannedQuotes(view, view.draft, revision);
    if (!this.isCurrent(view)) return;
    this.busy.set(false);
    if (
      frozen.kind !== 'ready' ||
      !frozen.value.some(
        (quote) => JSON.stringify(quote) === JSON.stringify(acknowledgement),
      )
    ) {
      this.message.set(
        frozen.kind === 'denied'
          ? 'supplierQuoteDenied'
          : 'plannedQuoteUnverified',
      );
      return;
    }
    this.reloadTerms.emit(revision);
  }
}
