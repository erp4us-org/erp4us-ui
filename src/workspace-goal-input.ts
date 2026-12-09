import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArrowRight,
  LucideChevronUp,
  LucideCornerDownLeft,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { exactArticleName } from './article-query';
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
import { WorkspaceIntentPilot } from './workspace-intent-pilot';

const examples = [
  ['article', 'workspaceGoalArticleExample'],
  ['purchase', 'workspaceGoalPurchaseExample'],
  ['confirmation', 'workspaceGoalConfirmationExample'],
  ['supplier-prices', 'supplierPricesGoal'],
  ['shortages', 'workspaceGoalShortagesExample'],
  ['saved-offers', 'workspaceSavedOffersExample'],
  ['bom-revision', 'bomGoal'],
  ['stock', 'workspaceGoalStockExample'],
] as const satisfies readonly (readonly [WorkspaceGoal['kind'], Message])[];

const clarifications = {
  'article-sku': { kind: 'article', message: 'workspaceGoalMissingSku' },
  'article-name': { kind: 'article', message: 'workspaceGoalMissingName' },
  'stock-threshold': {
    kind: 'stock',
    message: 'workspaceGoalMissingThreshold',
  },
} as const satisfies Record<
  MissingWorkspaceField,
  {
    kind: WorkspaceGoal['kind'];
    message: Message;
  }
>;
type Clarification = (typeof clarifications)[MissingWorkspaceField];

@Component({
  selector: 'erp-workspace-goal',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LucideArrowRight,
    LucideChevronUp,
    LucideCornerDownLeft,
    LucideSearch,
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
                  nameSearch() ? 'articleNameSearchHint' : 'articleSearchReady'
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
    const notice = this.notice();
    if (typeof notice !== 'object' || notice === null) return notice;
    return this.clarification()?.message ?? 'workspaceGoalDenied';
  });
  readonly invalidInput = computed(() => {
    const notice = this.notice();
    return (
      notice === 'workspaceGoalEmpty' ||
      notice === 'workspaceGoalClarify' ||
      this.clarification() !== null
    );
  });
  readonly availableExamples = computed(() =>
    examples.filter(([kind]) => this.navigation.allowsGoal(kind)),
  );

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.input.reset();
      this.notice.set(null);
      this.quoteOpened.set(false);
    });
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
    if (this.busy()) return;
    const text = this.input.value;
    if (!text.trim()) {
      this.notice.set('workspaceGoalEmpty');
      return;
    }
    const nameSearch = this.nameSearch();
    let goal = parseWorkspaceGoal(text, { allowBareSku: !nameSearch });
    const missing = goal ? null : missingWorkspaceField(text);
    if (!goal && !missing && nameSearch) {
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
}
