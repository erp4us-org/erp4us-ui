import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import {
  LucideArrowRight,
  LucideChevronUp,
  LucideCornerDownLeft,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { exactArticleName } from './article-query';
import { ArticleSearchEvidence } from './article-search-evidence';
import { BrowserIdentity } from './browser-identity';
import { CapacityProof } from './capacity-proof';
import { CostForecastProof } from './cost-forecast-proof';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { QuoteEntryPreview } from './quote-entry-preview';
import { stockThresholdRoute } from './stock-threshold-api';
import {
  configuredSupplierQuoteWrite,
  supplierQuoteRead,
  supplierQuoteRoute,
  supplierQuoteWrite,
} from './supplier-quote-api';
import { missingWorkspaceField, parseWorkspaceGoal } from './workspace-goal';
import type { MissingWorkspaceField, WorkspaceGoal } from './workspace-goal';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import {
  evaluateWorkspaceIntent,
  pilotQuote,
  pilotRead,
  type PilotResult,
} from './workspace-intent-api';
import { WorkspaceIntentPilot } from './workspace-intent-pilot';

const examples = [
  ['article', 'workspaceGoalArticleExample'],
  ['article-classes', 'browseArticleClasses'],
  ['compose-class', 'classCompose'],
  ['classified-articles', 'findArticlesByClassification'],
  ['assign-classification', 'assignmentGoal'],
  ['partners', 'partnerGoal'],
  ['partners', 'partnerCustomerGoal'],
  ['partners', 'partnerSupplierGoal'],
  ['purchase', 'workspaceGoalPurchaseExample'],
  ['confirmation', 'workspaceGoalConfirmationExample'],
  ['supplier-prices', 'supplierPricesGoal'],
  ['shortages', 'workspaceGoalShortagesExample'],
  ['saved-offers', 'workspaceSavedOffersExample'],
  ['saved-shipment', 'workspaceSavedShipmentExample'],
  ['saved-run', 'workspaceSavedRunExample'],
  ['bom-revision', 'bomGoal'],
  ['stock', 'workspaceGoalStockExample'],
] as const satisfies readonly (readonly [WorkspaceGoal['kind'], Message])[];

const clarifications = {
  'article-sku': { kind: 'article', message: 'workspaceGoalMissingSku' },
  'article-name': { kind: 'article', message: 'workspaceGoalMissingName' },
  'partner-query': { kind: 'partners', message: 'partnerSearchInvalid' },
  'stock-threshold': {
    kind: 'stock',
    message: 'workspaceGoalMissingThreshold',
  },
  'shipment-selectors': {
    kind: 'saved-shipment',
    message: 'workspaceShipmentSelectors',
  },
  'run-selectors': {
    kind: 'saved-run',
    message: 'workspaceRunSelectors',
  },
} as const satisfies Record<
  MissingWorkspaceField,
  {
    kind: WorkspaceGoal['kind'];
    message: Message;
  }
>;
type Clarification = (typeof clarifications)[MissingWorkspaceField];
type LiteralResult = Extract<
  PilotResult,
  { kind: 'article_search_v1' | 'notice' }
>;

@Component({
  selector: 'erp-workspace-goal',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LucideArrowRight,
    LucideChevronUp,
    LucideCornerDownLeft,
    LucideSearch,
    ArticleSearchEvidence,
    WorkspaceIntentPilot,
    CostForecastProof,
    CapacityProof,
    QuoteEntryPreview,
  ],
  template: `
    <div class="goal-toggle">
      <button
        #toggle
        type="button"
        aria-controls="workspace-goal-entry"
        [attr.aria-expanded]="expanded()"
        (click)="toggleEntry()"
      >
        @if (expanded()) {
          <svg lucideChevronUp aria-hidden="true"></svg>
        } @else {
          <svg lucideSearch aria-hidden="true"></svg>
        }
        {{ t()(expanded() ? 'workspaceGoalHide' : 'workspaceGoalShow') }}
      </button>
    </div>
    <div id="workspace-goal-entry" [hidden]="!expanded()">
      <form (submit)="$event.preventDefault(); submit()">
        <label for="workspace-goal">{{ t()('workspaceGoalLabel') }}</label>
        <div class="goal-controls">
          <input
            #goalInput
            id="workspace-goal"
            [formControl]="input"
            maxlength="560"
            autocomplete="off"
            enterkeyhint="go"
            [readOnly]="busy()"
            [attr.aria-describedby]="
              noticeMessage()
                ? 'workspace-goal-hint workspace-goal-notice'
                : 'workspace-goal-hint'
            "
            [attr.aria-invalid]="invalidInput() || null"
            (input)="editQuery()"
            (keydown.escape)="collapse($event, toggle)"
          />
          <button type="submit" class="primary" [disabled]="busy()">
            <svg lucideArrowRight aria-hidden="true"></svg>
            {{ t()('workspaceGoalOpen') }}
          </button>
        </div>
        <p
          id="workspace-goal-notice"
          class="feedback"
          [class.error]="invalidInput()"
          aria-live="polite"
          aria-atomic="true"
        >
          @if (noticeMessage(); as message) {
            {{ t()(message) }}
          }
        </p>
        @if (literalAnswer(); as answer) {
          <section aria-labelledby="workspace-article-results">
            <h2 id="workspace-article-results">
              {{ t()('articleSearchResults') }}
            </h2>
            <erp-article-search-evidence
              [matches]="answer.matches"
              [hasMore]="false"
              [filter]="null"
              [literalQuery]="answer.query"
              [scopeLabel]="answer.scopeLabel"
              [evidenceCurrent]="literalEvidenceCurrent"
            />
          </section>
        }
        @if (clarification()?.kind === 'stock') {
          <a class="button" [routerLink]="stockRoute">
            <svg lucideSearch aria-hidden="true"></svg>
            {{ t()('workspaceGoalStockForm') }}
          </a>
        }
        <div class="goal-hint" id="workspace-goal-hint">
          @if (availableExamples().length) {
            @if (articleSearchAvailable()) {
              <span>{{
                t()(
                  literalSearchEnabled()
                    ? 'articleSearchLiteralHint'
                    : nameSearch()
                      ? 'articleNameSearchHint'
                      : 'articleSearchReady'
                )
              }}</span>
            }
            <span>{{ t()('workspaceGoalExamples') }}</span>
            <ul role="list">
              @for (example of availableExamples(); track example) {
                <li>
                  <button
                    type="button"
                    [disabled]="busy()"
                    (click)="useExample(example, goalInput)"
                  >
                    <svg lucideCornerDownLeft aria-hidden="true"></svg>
                    {{ t()(example[1]) }}
                  </button>
                </li>
              }
            </ul>
          } @else {
            {{ t()('workspaceGoalUnavailable') }}
          }
        </div>
      </form>
      <erp-workspace-intent-pilot [question]="question()" />
      <erp-cost-forecast-proof />
      <erp-capacity-proof />
      @if (supplierQuotesEnabled()) {
        <a class="button" [routerLink]="supplierQuotePath">
          <svg lucideArrowRight aria-hidden="true"></svg>
          {{ t()('supplierQuoteTitle') }}
        </a>
      }
      @if (quoteEnabled()) {
        <div class="quote-goal">
          <button
            type="button"
            aria-controls="workspace-quote"
            [attr.aria-expanded]="quoteOpened()"
            (click)="quoteOpened.set(!quoteOpened())"
          >
            <svg lucideSearch aria-hidden="true"></svg>
            {{ t()('quoteGoal') }}
          </button>
          <div id="workspace-quote" [hidden]="!quoteOpened()">
            @if (quoteOpened()) {
              <erp-quote-entry-preview />
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      flex: 1 1 100%;
      min-inline-size: 0;
    }

    .goal-toggle {
      display: flex;
      justify-content: flex-end;
      max-inline-size: 52rem;
      margin-inline: auto;
    }

    #workspace-goal-entry {
      margin-block-start: var(--space-2);
      padding: var(--content-gap);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      background: var(--accent-soft);
    }

    form {
      max-inline-size: 52rem;
      margin-inline: auto;
    }

    .quote-goal {
      max-inline-size: 52rem;
      margin: var(--space-3) auto 0;
    }

    .quote-goal button {
      max-inline-size: 100%;
      text-align: start;
    }

    label {
      margin: 0 0 var(--space-2);
      font-size: clamp(1.25rem, 3vw, 1.65rem);
      line-height: 1.25;
      font-weight: 700;
    }

    .goal-controls {
      display: flex;
      gap: var(--space-2);
    }

    input {
      min-inline-size: 0;
    }

    .goal-hint,
    ul {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-1) var(--space-2);
    }

    .goal-hint {
      margin-block-start: var(--space-2);
      color: var(--muted);
      font-size: 0.85rem;
    }

    ul {
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      max-inline-size: 100%;
    }

    .goal-hint button {
      text-align: start;
    }

    @media (max-width: 760px) {
      #workspace-goal-entry {
        padding: var(--space-3);
      }

      .goal-controls {
        flex-direction: column;
      }

      .goal-toggle button,
      .goal-controls > * {
        min-block-size: max(var(--control), 3rem);
      }
    }
  `,
})
export class WorkspaceGoalInput {
  private readonly api = inject(ArticleApi);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  protected readonly expanded = computed(
    () => this.preferences.workspaceInput() === 'open',
  );
  private readonly goalInput =
    viewChild<ElementRef<HTMLInputElement>>('goalInput');
  private readonly identity = inject(BrowserIdentity);
  protected readonly quoteEnabled = computed(
    () => this.identity.available()?.quantityPriceFixture === true,
  );
  protected readonly quoteOpened = signal(false);
  protected readonly supplierQuotePath = supplierQuoteRoute;
  protected readonly stockRoute = stockThresholdRoute;
  protected readonly nameSearch = this.navigation.onArticleNameSearch;
  protected readonly articleSearchAvailable = computed(() =>
    this.navigation.allowsGoal('article'),
  );
  protected readonly literalSearchEnabled = computed(
    () => this.identity.available()?.workspaceArticleSearch === true,
  );
  private readonly literalContext = computed(() => ({
    scope: this.api.scopedContext(),
    allowed: this.articleSearchAvailable(),
    enabled: this.literalSearchEnabled(),
  }));
  private readonly literalAttempt = signal<{
    context: ReturnType<WorkspaceGoalInput['literalContext']>;
    query: string;
    scopeLabel: string;
    result: LiteralResult | null;
  } | null>(null);
  private literalRequest?: AbortController;
  private readonly currentLiteralAttempt = computed(() => {
    const attempt = this.literalAttempt();
    return attempt?.context === this.literalContext() ? attempt : null;
  });
  protected readonly literalAnswer = computed(() => {
    const attempt = this.currentLiteralAttempt();
    return attempt?.result?.kind === 'article_search_v1'
      ? {
          ...attempt.result,
          query: attempt.query,
          scopeLabel: attempt.scopeLabel,
        }
      : null;
  });
  protected readonly literalEvidenceCurrent = () =>
    this.literalAnswer() !== null && this.api.credentialStillCurrent();
  protected readonly supplierQuotesEnabled = computed(() => {
    const permissions = this.api.grant()?.permissions ?? [];
    const config = this.identity.available();
    return (
      config?.supplierQuoteDrafts === true &&
      this.api.freshCredential() &&
      (permissions.includes(supplierQuoteRead) ||
        supplierQuoteWrite.every((permission) =>
          permissions.includes(permission),
        ) ||
        (config.supplierQuoteConfiguredUnits &&
          configuredSupplierQuoteWrite.every((permission) =>
            permissions.includes(permission),
          )))
    );
  });
  readonly input = new FormControl('', { nonNullable: true });
  protected readonly question = toSignal(this.input.valueChanges, {
    initialValue: this.input.value,
  });
  readonly busy = signal(false);
  readonly notice = signal<Message | Clarification | null>(null);
  readonly clarification = computed(() => {
    const notice = this.notice();
    return notice &&
      typeof notice !== 'string' &&
      this.navigation.allowsGoal(notice.kind)
      ? notice
      : null;
  });
  readonly noticeMessage = computed(() => {
    const attempt = this.currentLiteralAttempt();
    if (attempt) {
      const { result } = attempt;
      if (!result) return 'articleSearchPending';
      if (result.kind === 'notice') return result.message;
      if (result.truncated) return 'articleSearchIncomplete';
      return result.matches.length
        ? 'articleSearchFound'
        : 'articleSearchEmpty';
    }
    const notice = this.notice();
    if (typeof notice !== 'object' || notice === null) return notice;
    return this.clarification()?.message ?? 'workspaceGoalDenied';
  });
  readonly invalidInput = computed(() => {
    const notice = this.notice();
    return (
      notice === 'workspaceGoalEmpty' ||
      notice === 'workspaceGoalClarify' ||
      this.noticeMessage() === 'articleSearchInvalid' ||
      this.clarification() !== null
    );
  });
  readonly availableExamples = computed(() =>
    examples.filter(
      ([kind]) =>
        this.navigation.allowsGoal(kind) &&
        (kind !== 'article-classes' ||
          !this.navigation.allowsGoal('classified-articles')),
    ),
  );

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.input.reset();
      this.notice.set(null);
      this.quoteOpened.set(false);
    });
    effect(() => {
      const context = this.literalContext();
      untracked(() => {
        const attempt = this.literalAttempt();
        if (attempt && attempt.context !== context) {
          this.clearLiteralSearch();
          this.notice.set('articleSearchStale');
        }
      });
    });
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationStart) this.clearLiteralSearch();
      });
    inject(DestroyRef).onDestroy(() => this.literalRequest?.abort());
  }

  useExample(
    [kind, message]: (typeof examples)[number],
    field: HTMLInputElement,
  ) {
    if (this.busy() || !this.navigation.allowsGoal(kind)) return;
    this.input.setValue(this.t()(message));
    this.editQuery();
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }

  editQuery() {
    this.clearLiteralSearch();
    this.notice.set(null);
    this.navigation.editArticleQuery();
  }

  protected toggleEntry() {
    const opening = !this.expanded();
    this.preferences.workspaceInput.set(opening ? 'open' : 'closed');
    if (opening) {
      requestAnimationFrame(() => {
        if (this.expanded()) this.goalInput()?.nativeElement.focus();
      });
    }
  }

  protected collapse(event: Event, toggle: HTMLButtonElement) {
    if (event instanceof KeyboardEvent && event.isComposing) return;
    event.preventDefault();
    this.preferences.workspaceInput.set('closed');
    toggle.focus();
  }

  async submit() {
    if (this.busy() || this.literalRequest) return;
    const text = this.input.value;
    if (!text.trim()) {
      this.notice.set('workspaceGoalEmpty');
      return;
    }
    const literal = this.literalSearchEnabled();
    const nameSearch = this.nameSearch();
    let goal = parseWorkspaceGoal(text, {
      allowBareSku: !literal && !nameSearch,
    });
    const missing = goal ? null : missingWorkspaceField(text);
    if (
      literal &&
      !missing &&
      (goal?.kind === 'article' ||
        (!goal && !pilotQuote(text) && pilotRead(text)?.source !== 'model'))
    ) {
      await this.searchLiteral(goal?.filter.value ?? text.trim());
      return;
    }
    if (!literal && !goal && !missing && nameSearch) {
      const filter = exactArticleName(text);
      if (filter) goal = { kind: 'article', filter };
    }
    if (!goal) {
      this.notice.set(
        missing ? clarifications[missing] : 'workspaceGoalClarify',
      );
      return;
    }
    if (!this.navigation.allowsGoal(goal.kind)) {
      this.notice.set('workspaceGoalDenied');
      return;
    }
    const scope = this.api.scopedContext();
    this.notice.set(null);
    this.busy.set(true);
    let opened = false;
    try {
      opened = await this.navigation.open(goal);
    } catch {
      // Route failures must not expose the request.
    } finally {
      this.busy.set(false);
    }
    if (scope !== this.api.scopedContext()) return;
    if (!opened) this.notice.set('workspaceGoalNotOpened');
    else if (goal.kind !== 'article') this.input.reset();
  }

  private clearLiteralSearch() {
    this.literalRequest?.abort();
    this.literalRequest = undefined;
    this.literalAttempt.set(null);
  }

  private async searchLiteral(query: string) {
    this.clearLiteralSearch();
    this.notice.set(null);
    const context = this.literalContext();
    const grant = this.api.grant();
    if (!context.allowed || !grant) {
      this.notice.set('articleSearchDenied');
      return;
    }
    if (
      Array.from(query).length > 120 ||
      /\p{Cc}/u.test(query) ||
      !/[\p{L}\p{N}]/u.test(query)
    ) {
      this.notice.set('articleSearchInvalid');
      return;
    }

    const controller = new AbortController();
    this.literalRequest = controller;
    const attempt = { context, query, scopeLabel: this.api.scopeLabel(grant) };
    const isCurrent = () =>
      this.literalRequest === controller &&
      context === this.literalContext() &&
      this.api.credentialStillCurrent();
    this.literalAttempt.set({ ...attempt, result: null });
    try {
      const result = await evaluateWorkspaceIntent(
        'gateway',
        query,
        { kind: 'article_search_v1', source: 'deterministic' },
        grant,
        this.api.requestHeaders(),
        controller.signal,
        isCurrent,
      );
      if (isCurrent()) {
        this.literalAttempt.set({
          ...attempt,
          result:
            result.kind === 'article_search_v1' || result.kind === 'notice'
              ? result
              : { kind: 'notice', message: 'articleSearchUnavailable' },
        });
      }
    } finally {
      if (this.literalRequest === controller) this.literalRequest = undefined;
    }
  }
}
