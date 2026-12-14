import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  NavigationEnd,
  NavigationStart,
  Router,
  RouterLink,
} from '@angular/router';
import {
  LucideArrowRight,
  LucideCornerDownLeft,
  LucideSearch,
  LucideSparkles,
} from '@lucide/angular';
import { filter, map, startWith } from 'rxjs';
import { ArticleApi } from './article-api';
import { readArticleCatalog } from './article-catalog-api';
import { exactArticleName } from './article-query';
import { ArticleSearchEvidence } from './article-search-evidence';
import { BrowserIdentity } from './browser-identity';
import { CapacityProof } from './capacity-proof';
import { CostForecastProof } from './cost-forecast-proof';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { QuoteEntryPreview } from './quote-entry-preview';
import { recordLinkScope, recordScopeQuery } from './record-links';
import { stockThresholdRoute } from './stock-threshold-api';
import {
  configuredSupplierQuoteWrite,
  supplierQuoteRead,
  supplierQuoteRoute,
  supplierQuoteWrite,
} from './supplier-quote-api';
import { ContextPanel } from './ui';
import { WorkspaceArticleEvidence } from './workspace-article-evidence';
import { WorkspaceAssistant } from './workspace-assistant';
import { validAssistantQuestion } from './workspace-assistant-api';
import {
  missingWorkspaceField,
  parseWorkspaceGoal,
  type WorkspaceGoal,
} from './workspace-goal';
import type { MissingWorkspaceField } from './workspace-goal';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { pilotQuote, pilotRead } from './workspace-intent-api';
import { WorkspaceIntentPilot } from './workspace-intent-pilot';
import {
  catalogSearchTerm,
  extendedSearchRoute,
  parseSearchOptions,
} from './workspace-search-state';

const examples = [
  ['article', 'workspaceGoalArticleExample'],
  ['article-classes', 'browseArticleClasses'],
  ['compose-class', 'classCompose'],
  ['classified-articles', 'findArticlesByClassification'],
  ['assign-classification', 'assignmentGoal'],
  ['partners', 'partnerGoal'],
  ['partners', 'partnerCustomerGoal'],
  ['sales-orders', 'salesWorkspaceGoal'],
  ['partners', 'partnerSupplierGoal'],
  ['purchase', 'workspaceGoalPurchaseExample'],
  ['confirmation', 'workspaceGoalConfirmationExample'],
  ['supplier-prices', 'supplierPricesGoal'],
  ['shortages', 'workspaceGoalShortagesExample'],
  ['saved-offers', 'workspaceSavedOffersExample'],
  ['saved-shipment', 'workspaceSavedShipmentExample'],
  ['saved-run', 'workspaceSavedRunExample'],
  ['bom-revision', 'bomGoal'],
  ['bom-explorer', 'bomFindGoal'],
  ['stock', 'workspaceGoalStockExample'],
  ['kanban', 'kanbanGoal'],
  ['warehouses', 'warehouseGoalExample'],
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
type LiteralResult = Awaited<ReturnType<typeof readArticleCatalog>>;
const goalPrefix =
  /^(?:find|show|browse|compose|assign|record|explain|(?:re)?order|which|finde|zeige|durchsuche|erfasse|erkläre|bestell(?:e)?|welche|kundenaufträge finden)(?:\s|$)/iu;

function requestedArticleTerm(text: string) {
  const command = /^([\p{L}\d][\p{L}\d .-]{0,80}) suchen[.!]?$/iu.exec(
    text.trim(),
  );
  if (!command) return null;
  const term = command[1].trim();
  return catalogSearchTerm(/^motoren$/iu.test(term) ? 'motor' : term);
}

@Component({
  selector: 'erp-workspace-goal',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LucideArrowRight,
    LucideCornerDownLeft,
    LucideSearch,
    LucideSparkles,
    ArticleSearchEvidence,
    WorkspaceAssistant,
    WorkspaceArticleEvidence,
    WorkspaceIntentPilot,
    CostForecastProof,
    CapacityProof,
    QuoteEntryPreview,
    ContextPanel,
  ],
  template: `
    <div
      class="goal-entry"
      (keydown.escape)="dismiss($event, goalInput, toggle)"
      (focusout)="leaveSearch($event)"
    >
      <form
        role="search"
        [attr.aria-label]="t()('shellWorkspaceGoal')"
        (submit)="$event.preventDefault(); submit()"
      >
        <label class="sr-only" for="workspace-goal">{{
          t()('workspaceGoalLabel')
        }}</label>
        <div class="goal-controls">
          <input
            #goalInput
            id="workspace-goal"
            [formControl]="input"
            [attr.maxlength]="
              assistantEnabled() && allowAssistance() ? 600 : 560
            "
            autocomplete="off"
            enterkeyhint="go"
            [placeholder]="t()('workspaceGoalPlaceholder')"
            [readOnly]="busy()"
            [attr.aria-describedby]="
              noticeMessage()
                ? 'workspace-goal-instructions workspace-goal-notice'
                : 'workspace-goal-instructions'
            "
            [attr.aria-invalid]="invalidInput() || null"
            (focus)="interacting.set(true)"
            (click)="interacting.set(true)"
            (input)="editQuery()"
          />
          <button
            type="submit"
            class="primary"
            [disabled]="busy() || assistant()?.working()"
            [attr.aria-label]="t()('workspaceGoalOpen')"
            [attr.title]="t()('workspaceGoalOpen')"
          >
            <svg lucideSearch aria-hidden="true"></svg>
          </button>
          <button
            #toggle
            type="button"
            aria-controls="workspace-goal-entry"
            [attr.aria-expanded]="expanded()"
            [attr.aria-label]="t()('workspaceConversation')"
            [attr.title]="t()('workspaceConversation')"
            (click)="toggleEntry()"
          >
            <svg lucideSparkles aria-hidden="true"></svg>
          </button>
        </div>
        <span class="sr-only" id="workspace-goal-instructions">{{
          t()(
            literalSearchEnabled() ? 'articleSearchLiteralHint' : 'catalogQuery'
          )
        }}</span>
      </form>
      <div
        class="search-popup"
        [class.assistant-open]="
          (assistantEnabled() || articleEvidenceEnabled()) && expanded()
        "
        [class.populated]="
          expanded() ||
          noticeMessage() ||
          currentLiteralAttempt() ||
          showExamples()
        "
      >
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
            @if (answer.legacy) {
              <p>{{ t()('catalogLegacySearch') }}</p>
            }
          </section>
        }
        @if (currentLiteralAttempt(); as attempt) {
          <a
            class="button full-search"
            [routerLink]="searchRoute"
            [queryParams]="navigation.searchParams(attempt.query)"
            [info]="navigation.searchInfo(attempt.query)"
          >
            <svg lucideArrowRight aria-hidden="true"></svg>
            {{ t()('showAllSearchResults') }}
          </a>
        }
        @if (clarification()?.kind === 'stock') {
          <a class="button" [routerLink]="stockRoute">
            <svg lucideSearch aria-hidden="true"></svg>
            {{ t()('workspaceGoalStockForm') }}
          </a>
        }
        @if (showExamples()) {
          <div class="goal-hint">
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
          </div>
        }
        <section
          erpContextPanel
          id="workspace-goal-entry"
          headingId="workspace-conversation-heading"
          [title]="t()('workspaceConversation')"
          [closeLabel]="t()('shellClose')"
          [hidden]="!expanded()"
          (dismissed)="closeEntry(toggle)"
        >
          @if (articleEvidenceEnabled() && expanded()) {
            <erp-workspace-article-evidence [query]="evidenceQuery()" />
          }
          @if (assistantEnabled()) {
            <label>
              <input
                type="checkbox"
                [checked]="allowAssistance()"
                (change)="setAssistance($event)"
              />
              {{ t()('assistantSessionConsent') }}
            </label>
            <erp-workspace-assistant
              [open]="expanded()"
              (example)="fillAssistantExample(goalInput)"
              (focusPrompt)="goalInput.focus()"
              (cleared)="input.reset(); startAssistance(); goalInput.focus()"
            />
          } @else if (expanded() && legacyPilotEnabled()) {
            <erp-workspace-intent-pilot
              [question]="question()"
              (completed)="remember($event)"
            />
          }
          @if (history().length) {
            <details>
              <summary>{{ t()('assistantRecentGoals') }}</summary>
              <ol class="history">
                @for (entry of history(); track entry) {
                  <li>
                    <bdi>{{ entry.text }}</bdi> — {{ t()(entry.message) }}
                  </li>
                }
              </ol>
            </details>
          }
          <ng-content />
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
        </section>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }

    .goal-entry {
      position: relative;
    }

    .search-popup.populated {
      position: absolute;
      left: 50%;
      transform: translateX(-50%);
      inset-block-start: 100%;
      inline-size: min(42rem, calc(100vw - 2 * var(--shell-inline)));
      max-block-size: min(60dvb, 30rem);
      overflow: auto;
      overflow-wrap: anywhere;
      z-index: 3;
      margin-block-start: var(--space-2);
      padding: var(--content-gap);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius);
      background: var(--surface);
      box-shadow: var(--elevation);
    }

    .search-popup:not(.populated) {
      position: absolute;
      inline-size: 0;
      block-size: 0;
      overflow: hidden;
    }

    .search-popup.assistant-open {
      max-block-size: min(66dvb, 36rem);
    }

    .search-popup .feedback:empty {
      display: none;
    }

    .full-search {
      margin-block-start: var(--space-2);
    }

    .history {
      padding-inline-start: var(--space-5);
    }

    .quote-goal {
      max-inline-size: 52rem;
      margin: var(--space-3) auto 0;
    }

    .quote-goal button {
      max-inline-size: 100%;
      text-align: start;
    }

    .goal-controls {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      padding: var(--space-1);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius-lg);
      background: var(--nav);
    }

    .goal-controls > button {
      padding-inline: var(--space-2);
    }

    .goal-controls > button:last-child {
      border-color: transparent;
      color: var(--accent);
      background: var(--accent-soft);
    }

    .goal-controls > button[aria-expanded='true'] {
      border-color: var(--accent);
    }

    input {
      flex: 1;
      min-inline-size: 0;
      border-color: transparent;
      background: transparent;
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
      .search-popup.populated {
        padding: var(--space-3);
        max-block-size: min(58dvb, 30rem);
      }

      .goal-controls > * {
        min-block-size: max(var(--control), 3rem);
      }
    }
  `,
})
export class WorkspaceGoalInput {
  private readonly api = inject(ArticleApi);
  protected readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly router = inject(Router);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  protected readonly expanded = signal(false);
  protected readonly interacting = signal(false);
  protected readonly history = signal<
    readonly { text: string; message: Message }[]
  >([]);
  protected readonly showExamples = computed(
    () =>
      this.interacting() &&
      !this.expanded() &&
      !this.currentLiteralAttempt() &&
      this.availableExamples().length > 0,
  );
  private readonly identity = inject(BrowserIdentity);
  protected readonly assistantEnabled = computed(
    () => this.identity.available()?.workspaceAssistant === true,
  );
  protected readonly assistant = viewChild(WorkspaceAssistant);
  protected readonly allowAssistance = signal(false);
  protected readonly legacyPilotEnabled = computed(() => {
    const config = this.identity.available();
    return (
      !!config?.workspaceIntentFixture !== !!config?.workspaceIntentGateway
    );
  });
  protected readonly articleEvidenceEnabled = computed(
    () => this.identity.available()?.workspaceArticleEvidence === true,
  );
  protected readonly quoteEnabled = computed(
    () => this.identity.available()?.quantityPriceFixture === true,
  );
  protected readonly quoteOpened = signal(false);
  protected readonly supplierQuotePath = supplierQuoteRoute;
  protected readonly stockRoute = stockThresholdRoute;
  protected readonly searchRoute = extendedSearchRoute;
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
  protected readonly currentLiteralAttempt = computed(() => {
    const attempt = this.literalAttempt();
    return attempt?.context === this.literalContext() ? attempt : null;
  });
  protected readonly literalAnswer = computed(() => {
    const attempt = this.currentLiteralAttempt();
    return attempt?.result && 'page' in attempt.result
      ? {
          matches: attempt.result.page.items.slice(0, 5),
          query: attempt.query,
          scopeLabel: attempt.scopeLabel,
          legacy: attempt.result.page.legacy,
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
  protected readonly evidenceQuery = computed(() => {
    const text = this.question();
    return !parseWorkspaceGoal(text) &&
      !missingWorkspaceField(text) &&
      this.isCatalogTerm(text)
      ? catalogSearchTerm(text)
      : null;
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
      if ('error' in result) {
        if (result.error === 'denied') return 'articleSearchDenied';
        if (result.error === 'invalid') return 'articleSearchInvalid';
        return 'articleSearchUnavailable';
      }
      if (result.page.truncated) return 'articleSearchIncomplete';
      return result.page.items.length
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
    const activeSearch = toSignal(
      this.router.events.pipe(
        filter(
          (event): event is NavigationEnd => event instanceof NavigationEnd,
        ),
        map((event) => event.urlAfterRedirects),
        startWith(this.router.url),
        map((url) => {
          const tree = this.router.parseUrl(url);
          const path = tree.root.children['primary']?.segments
            .map(({ path }) => path)
            .join('/');
          return path === extendedSearchRoute.slice(1)
            ? tree.queryParamMap
            : null;
        }),
      ),
    );
    const bookmark = computed(() => {
      const params = activeSearch();
      const selected = recordScopeQuery(this.api.grant());
      if (!params || !selected || !this.navigation.canOpenSearch()) return null;
      const scope = recordLinkScope(params);
      return scope &&
        scope !== 'invalid' &&
        scope.tenant_id === selected.tenant.toLowerCase() &&
        scope.organization_id === selected.organization.toLowerCase()
        ? (parseSearchOptions(params)?.query ?? null)
        : null;
    });
    effect(() => {
      this.api.scopedContext();
      this.input.reset();
      this.notice.set(null);
      this.quoteOpened.set(false);
      this.history.set([]);
      this.allowAssistance.set(false);
      this.expanded.set(false);
      this.interacting.set(false);
    });
    effect(() => {
      const term = bookmark();
      if (term !== null) this.input.setValue(term);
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
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.clearLiteralSearch();
        this.notice.set(null);
        this.interacting.set(false);
        this.expanded.set(false);
      }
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
    this.interacting.set(true);
    this.clearLiteralSearch();
    this.notice.set(null);
    this.navigation.editArticleQuery();
  }

  protected toggleEntry() {
    this.interacting.set(false);
    this.expanded.update((open) => !open);
  }

  protected fillAssistantExample(field: HTMLInputElement) {
    this.input.setValue(this.t()('assistantExample'));
    this.editQuery();
    field.focus();
  }

  protected startAssistance() {
    this.notice.set(null);
    this.clearLiteralSearch();
  }

  protected setAssistance(event: Event) {
    const consent =
      event.target instanceof HTMLInputElement && event.target.checked;
    this.allowAssistance.set(consent);
    if (!consent) this.assistant()?.cancel();
  }

  protected closeEntry(toggle: HTMLButtonElement) {
    this.expanded.set(false);
    toggle.focus();
    this.interacting.set(false);
  }

  protected leaveSearch(event: FocusEvent) {
    if (
      event.currentTarget instanceof HTMLElement &&
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    )
      return;
    this.interacting.set(false);
  }

  protected dismiss(
    event: Event,
    input: HTMLInputElement,
    toggle: HTMLButtonElement,
  ) {
    if (
      event.defaultPrevented ||
      (event instanceof KeyboardEvent && event.isComposing)
    )
      return;
    if (!this.expanded() && !this.interacting() && !this.noticeMessage())
      return;
    event.preventDefault();
    if (this.expanded()) {
      this.closeEntry(toggle);
    } else {
      input.focus();
    }
    this.interacting.set(false);
    this.notice.set(null);
    this.clearLiteralSearch();
  }

  protected remember(entry: { text: string; message: Message }) {
    if (this.api.credentialStillCurrent())
      this.history.update((history) => [entry, ...history].slice(0, 10));
  }

  async submit() {
    if (this.busy() || this.assistant()?.working()) return;
    const preview = this.currentLiteralAttempt();
    const text = this.input.value;
    const requestedTerm = requestedArticleTerm(text);
    if (preview && preview.query === (requestedTerm ?? text.trim())) {
      await this.openSearch(preview.query);
      return;
    }
    if (this.literalRequest) return;
    if (!text.trim()) {
      this.notice.set('workspaceGoalEmpty');
      return;
    }
    const literal = this.literalSearchEnabled();
    const nameSearch = this.nameSearch();
    let goal = parseWorkspaceGoal(text, {
      allowBareSku:
        !literal &&
        !nameSearch &&
        /^(?=.*\d)[a-z\d]+-[a-z\d-]+$/i.test(text.trim()),
    });
    const missing = goal ? null : missingWorkspaceField(text);
    if (!goal && !missing && requestedTerm) {
      await this.searchLiteral(requestedTerm);
      return;
    }
    const catalogTerm = !goal && !missing && this.isCatalogTerm(text);
    if (
      literal &&
      catalogTerm &&
      (this.articleSearchAvailable() || !this.navigation.canOpenSearch())
    ) {
      await this.searchLiteral(text.trim());
      return;
    }
    if (!literal && !goal && !missing && nameSearch) {
      const filter = exactArticleName(text);
      if (filter) goal = { kind: 'article', filter };
    }
    if (!goal && catalogTerm) {
      const query = catalogSearchTerm(text);
      if (query) {
        await this.openSearch(query);
        return;
      }
    }
    if (!goal) {
      if (
        !missing &&
        !pilotQuote(text) &&
        this.assistantEnabled() &&
        this.allowAssistance() &&
        validAssistantQuestion(text)
      ) {
        this.startAssistance();
        this.expanded.set(true);
        await this.assistant()?.ask(text);
        return;
      }
      this.notice.set(
        missing ? clarifications[missing] : 'workspaceGoalClarify',
      );
      return;
    }
    await this.openGoal(goal, text);
  }

  private isCatalogTerm(text: string) {
    return (
      !goalPrefix.test(text.trim()) &&
      !text.trimEnd().endsWith('?') &&
      !pilotQuote(text) &&
      pilotRead(text)?.source !== 'model'
    );
  }

  private async openSearch(query: string) {
    if (
      !this.navigation.canOpenSearch() ||
      !this.api.credentialStillCurrent()
    ) {
      this.notice.set('workspaceGoalDenied');
      return;
    }
    const scope = this.api.scopedContext();
    this.busy.set(true);
    try {
      if (await this.navigation.openSearch(query)) {
        if (scope === this.api.scopedContext())
          this.remember({ text: query, message: 'workspaceHistoryOpened' });
        return;
      }
    } catch {
      // Route failures must not expose the request.
    } finally {
      this.busy.set(false);
    }
    if (scope === this.api.scopedContext())
      this.notice.set('workspaceGoalNotOpened');
  }

  protected async openGoal(goal: WorkspaceGoal, text: string) {
    if (this.busy()) return;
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
    else {
      this.remember({ text, message: 'workspaceHistoryOpened' });
      this.expanded.set(false);
      if (goal.kind !== 'article') this.input.reset();
    }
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
    if (!catalogSearchTerm(query)) {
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
      const result = await readArticleCatalog(
        { kind: 'search', query },
        null,
        'relevance',
        this.api.requestHeaders(),
        controller.signal,
      );
      if (isCurrent()) {
        this.literalAttempt.set({
          ...attempt,
          result,
        });
        const message = this.noticeMessage();
        if (message) this.remember({ text: query, message });
      }
    } finally {
      if (this.literalRequest === controller) this.literalRequest = undefined;
    }
  }
}
