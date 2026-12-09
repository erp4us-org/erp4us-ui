import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  resource,
  viewChild,
  type ElementRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  LucideCheck,
  LucideEye,
  LucideRefreshCw,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import {
  findPlannedQuotes,
  isTermsRevision,
  plannedQuoteLimit,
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
  type Supplier,
} from './procurement-terms-api';
import {
  readConfiguredSupplierQuote,
  supplierQuoteId,
  supplierQuoteRead,
  type ConfiguredQuoteCalculation,
} from './supplier-quote-api';
import { formatSupplierQuoteNet } from './supplier-quote-format';
import { SupplierQuoteReference } from './supplier-quote-reference';
import { TableScroll } from './table-scroll';
import { Feedback } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { evaluateWorkspaceIntent } from './workspace-intent-api';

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
    LucideEye,
    LucideRefreshCw,
    LucideSearch,
    NgTemplateOutlet,
    ReactiveFormsModule,
    SupplierQuoteReference,
    TableScroll,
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
    select {
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    h5,
    summary {
      overflow-wrap: anywhere;
    }
    dd {
      margin-inline-start: var(--space-3);
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: start;
      padding: var(--space-2);
      overflow-wrap: anywhere;
    }
  `,
})
export class PlannedQuotePanel {
  readonly draft = input.required<PurchaseDraft>();
  readonly termsRevision = input.required<number | null>();
  readonly suppliers = input<readonly Supplier[]>([]);
  readonly locked = input(false);
  readonly dirty = input(false);
  readonly reloadTerms = output<number | null>();

  protected readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  protected readonly goals = inject(WorkspaceGoalNavigation);
  private readonly preferences = inject(Preferences);
  private readonly injector = inject(Injector);
  private readonly reviewHeading =
    viewChild<ElementRef<HTMLElement>>('reviewHeading');
  private readonly linePicker =
    viewChild<ElementRef<HTMLSelectElement>>('linePicker');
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
  private readonly planView = computed(() => {
    const access = this.access();
    return access ? { ...access, draft: this.draft() } : null;
  });
  protected readonly view = computed(() => {
    const plan = this.planView();
    const control = new AbortController();
    return plan
      ? {
          ...plan,
          control,
          signal: control.signal,
          revision: this.termsRevision(),
        }
      : null;
  });
  readonly canSelect = computed(
    () =>
      !!this.view() &&
      (this.termsRevision() ?? 2_147_483_647) < 2_147_483_647 &&
      this.api.canEditProposalTerms() &&
      this.api.canSearchArticles() &&
      !!this.api
        .grant()
        ?.permissions.includes('master-data.article-unit-roles.read'),
  );
  readonly line = new FormControl('', { nonNullable: true });
  protected readonly supplierFilter = new FormControl('', {
    nonNullable: true,
  });
  protected readonly supplierLookup = viewChild(SupplierQuoteReference);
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
  private readonly supplierId = toSignal(this.supplierFilter.valueChanges, {
    initialValue: '',
  });
  protected readonly canReviewOffers = computed(
    () =>
      this.canSelect() &&
      !this.locked() &&
      !this.dirty() &&
      !this.blocksEdits() &&
      !!this.currentQuotes(),
  );
  protected readonly lookupContexts = computed(() => {
    const view = this.planView();
    const line = this.chosenLine();
    // Key the supplier picker to the line and verified view so its own
    // pending lookups are destroyed whenever either changes.
    return view && line ? [{ view, line }] : [];
  });
  private readonly discoveryContext = computed(() => {
    const context = this.lookupContexts()[0];
    const goal = this.goals.savedOffersGoal();
    const config = this.identity.available();
    return context && this.api.canSearchArticles()
      ? {
          ...context,
          supplier: this.supplierId(),
          question:
            config?.workspaceIntentGateway && !config.workspaceIntentFixture
              ? goal?.text
              : undefined,
        }
      : undefined;
  });
  private readonly discoveryRequest = linkedSignal({
    source: this.discoveryContext,
    computation: (): ReturnType<typeof this.discoveryContext> => undefined,
  });
  protected readonly discovery = resource({
    params: this.discoveryRequest,
    loader: async ({ params, abortSignal }) => {
      const { view, line, supplier, question } = params;
      if (!question)
        return findPlannedQuotes(
          { ...view, signal: abortSignal },
          view.draft,
          line,
          supplier,
        );
      const result = await evaluateWorkspaceIntent(
        'gateway',
        question,
        {
          kind: 'saved-offers',
          source: 'deterministic',
          filters: {
            plan_id: view.draft.plan_id,
            sku: line.sku,
            revision: line.revision,
            supplier_id: supplier || undefined,
            limit: plannedQuoteLimit,
          },
        },
        view.scope,
        view.headers,
        abortSignal,
        () =>
          this.discoveryContext() === params &&
          this.api.credentialStillCurrent(),
      );
      if (result.kind === 'saved-offers')
        return { kind: 'ready' as const, value: result.value };
      return result.kind === 'notice'
        ? result
        : { kind: 'unavailable' as const };
    },
  });
  protected readonly discoveredOffers = computed(() => {
    const result = this.discovery.value();
    return !this.discovery.isLoading() &&
      result?.kind === 'ready' &&
      result.value.quotes.length
      ? result.value.quotes
      : null;
  });
  protected readonly discoveryMessage = computed((): Message | null => {
    if (!this.api.canSearchArticles()) return 'plannedQuoteDiscoveryDenied';
    if (this.discovery.isLoading()) return 'busy';
    const result = this.discovery.value();
    if (!result) return null;
    if (result.kind === 'ready') {
      if (result.value.truncated) return 'plannedQuoteDiscoveryTruncated';
      return result.value.quotes.length
        ? 'plannedQuoteDiscoveryReady'
        : 'plannedQuoteDiscoveryEmpty';
    }
    if (result.kind === 'denied') return 'plannedQuoteDiscoveryDenied';
    if (result.kind === 'missing') return 'plannedQuoteDiscoveryMissing';
    if (result.kind === 'notice') return result.message;
    return 'plannedQuoteDiscoveryUnavailable';
  });
  readonly validId = computed(() => supplierQuoteId(this.idValue().trim()));
  private readonly reviewContext = computed(() => ({
    view: this.view(),
    line: this.chosenLine(),
    id: this.idValue().trim(),
  }));
  readonly historyRevision = computed(() => {
    const value = this.historyValue();
    return /^[1-9]\d{0,9}$/.test(value) && isTermsRevision(Number(value))
      ? Number(value)
      : null;
  });

  readonly current = resource({
    params: () => {
      const view = this.view();
      return view && view.revision !== null
        ? { ...view, revision: view.revision }
        : undefined;
    },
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
  private readonly review = linkedSignal({
    source: this.reviewContext,
    computation: (): Review | null => null,
  });
  protected readonly reviewed = this.review.asReadonly();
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
  private readonly historyContext = computed(() => ({
    view: this.view(),
    revision: this.historyRevision(),
  }));
  readonly history = linkedSignal({
    source: this.historyContext,
    computation: (): { revision: number; quotes: PlannedQuote[] } | null =>
      null,
  });
  readonly historyMessage = linkedSignal({
    source: this.historyContext,
    computation: (): Message | null => null,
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
    effect(() => {
      const goal = this.goals.savedOffersGoal();
      const picker = this.linePicker();
      if (goal && picker)
        afterNextRender(
          () => {
            if (
              goal === this.goals.savedOffersGoal() &&
              picker === this.linePicker()
            )
              picker.nativeElement.focus();
          },
          { injector: this.injector },
        );
    });
    effect(() => {
      this.planView();
      this.line.reset();
      this.supplierFilter.reset();
    });
    effect((onCleanup) => {
      const view = this.view();
      this.draftId.reset();
      this.historicalRevision.reset();
      if (view) onCleanup(() => view.control.abort());
    });
  }

  protected changeLine() {
    this.supplierFilter.reset();
    this.draftId.reset();
    this.message.set(null);
  }

  protected findSaved() {
    const context = this.discoveryContext();
    if (
      !context ||
      !this.api.credentialStillCurrent() ||
      this.discovery.isLoading()
    )
      return;
    if (context === this.discoveryRequest()) this.discovery.reload();
    else this.discoveryRequest.set(context);
  }

  protected supplierLabel(id: string, selected?: Supplier | null) {
    const supplier =
      selected?.id === id
        ? selected
        : this.suppliers().find((entry) => entry.id === id);
    return supplier ? `${supplier.code} · ${supplier.name}` : id;
  }

  protected reviewCandidate(id: string) {
    if (
      !this.canStart() ||
      !this.discoveredOffers()?.some((quote) => quote.draft_id === id)
    )
      return;
    this.draftId.setValue(id);
    void this.readDraft();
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
    const context = this.reviewContext();
    const { view, line, id } = context;
    if (!view || !line || !supplierQuoteId(id) || !this.canStart()) return;
    this.review.set(null);
    this.busy.set(true);
    this.message.set('busy');
    const result = await readConfiguredSupplierQuote(view, id);
    if (!this.isCurrent(view)) return;
    this.busy.set(false);
    if (context !== this.reviewContext()) {
      this.message.set(null);
    } else if (result.kind === 'ready') {
      this.review.set({ id, line, calculation: result.calculation });
      this.message.set('plannedQuoteReadReady');
      afterNextRender(
        () => {
          if (context === this.reviewContext())
            this.reviewHeading()?.nativeElement.focus();
        },
        { injector: this.injector },
      );
    } else {
      this.message.set(this.readMessage(result.kind));
    }
  }

  confirm() {
    const view = this.view(),
      review = this.reviewed();
    if (!view || view.revision === null || !review || !this.canStart()) return;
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

  protected canStart() {
    return (
      this.api.credentialStillCurrent() &&
      this.canReviewOffers() &&
      !this.busy()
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
