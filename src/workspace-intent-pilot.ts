import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { LucideArrowRight, LucideSearch, LucideSend } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { ArticleSearchEvidence } from './article-search-evidence';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { stockThresholdRoute } from './stock-threshold-api';
import { StockThresholdEvidence } from './stock-threshold-evidence';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import {
  evaluateWorkspaceIntent,
  pilotQuote,
  pilotRead,
  type PilotMode,
  type PilotResult,
} from './workspace-intent-api';

@Component({
  selector: 'erp-workspace-intent-pilot',
  imports: [
    ArticleSearchEvidence,
    LucideArrowRight,
    LucideSearch,
    LucideSend,
    ReactiveFormsModule,
    RouterLink,
    StockThresholdEvidence,
  ],
  template: `
    @if (enabled()) {
      <section aria-labelledby="pilot-title">
        <h2 id="pilot-title">
          {{ t()(mode() === 'fixture' ? 'pilotFixtureTitle' : 'pilotTitle') }}
        </h2>
        @if (mode() === 'gateway') {
          <p>{{ t()('workspaceAiUnverified') }}</p>
        }
        <p id="pilot-disclosure">{{ t()('pilotDisclosure') }}</p>
        @if (quoteEnabled()) {
          <p id="pilot-quote-disclosure">
            {{ t()('supplierQuoteAssistDisclosure') }}
            <br />
            <code>{{ t()('supplierQuoteAssistExample') }}</code>
          </p>
        }
        @if (context().read?.kind === 'stock') {
          <label for="pilot-warehouse">{{ t()('stockWarehouse') }}</label>
          <select
            id="pilot-warehouse"
            required
            [formControl]="warehouse"
            (change)="clear()"
          >
            <option value="">{{ t()('stockChooseWarehouse') }}</option>
            <option [value]="context().warehouse">
              {{ context().warehouse }}
            </option>
          </select>
        }
        <div class="actions">
          <button
            type="button"
            [disabled]="!canSend() || current()?.kind === 'loading'"
            [attr.aria-describedby]="
              context().quote ? 'pilot-quote-disclosure' : 'pilot-disclosure'
            "
            (click)="send()"
          >
            <svg lucideSend aria-hidden="true"></svg>
            {{ t()(context().quote ? 'supplierQuoteAssistSend' : 'pilotSend') }}
          </button>
          @if (context().read?.kind === 'stock') {
            <a class="button" [routerLink]="stockThresholdRoute">
              <svg lucideSearch aria-hidden="true"></svg>
              {{ t()('workspaceGoalStockForm') }}
            </a>
          }
        </div>
        <p role="status" aria-atomic="true">
          @if (message(); as status) {
            {{ t()(status) }}
          }
        </p>
        @if (current(); as result) {
          @if (result.kind === 'article' || result.kind === 'stock') {
            <p>
              {{
                t()(
                  result.source === 'model'
                    ? 'pilotModelSource'
                    : 'pilotDeterministicSource'
                )
              }}
            </p>
            <p>
              {{
                t()(
                  result.kind === 'article'
                    ? 'pilotArticleEvidence'
                    : 'pilotStockEvidence'
                )
              }}
              <code>{{ result.evidence }}</code>
            </p>
            @if (result.kind === 'article') {
              <erp-article-search-evidence
                [matches]="result.matches"
                [hasMore]="result.hasMore"
                [filter]="result.filter"
                [scopeLabel]="scopeLabel()"
                [evidenceCurrent]="evidenceCurrent"
              />
            } @else {
              <erp-stock-threshold-evidence
                headingId="pilot-stock-answer"
                [warehouse]="result.warehouse"
                [threshold]="result.threshold"
                [answer]="result.answer"
                [evidenceCurrent]="evidenceCurrent"
              />
            }
          }
          @if (result.kind === 'quote') {
            @let proposal = result.proposal;
            @let unknown = t()('quoteUnknown');
            <h3>{{ t()('supplierQuoteAssistTitle') }}</h3>
            <dl>
              <dt>{{ t()('quoteOriginalQuantity') }}</dt>
              <dd>
                @if (proposal.quantity; as quantity) {
                  {{ localize(quantity.value) }} {{ quantity.unit }}
                } @else {
                  {{ unknown }}
                }
              </dd>
              <dt>{{ t()('quoteOriginalPrice') }}</dt>
              <dd>
                {{ proposal.currency ?? unknown }}
                {{ localize(proposal.amount) ?? unknown }}
                {{ t()('quotePer') }} {{ localize(proposal.basis) ?? unknown }}
                {{ proposal.priceUnit ?? unknown }}
              </dd>
              <dt>{{ t()('supplierQuoteAssistPack') }}</dt>
              <dd>{{ localize(proposal.reportedPackSize) ?? unknown }}</dd>
              <dt>{{ t()('supplierQuoteAssistMissing') }}</dt>
              <dd>
                <ul>
                  @for (label of proposal.missing; track label) {
                    <li>{{ t()(label) }}</li>
                  }
                </ul>
              </dd>
            </dl>
            <button type="button" (click)="transfer()">
              <svg lucideArrowRight aria-hidden="true"></svg>
              {{ t()('supplierQuoteAssistTransfer') }}
            </button>
          }
        }
      </section>
    } @else {
      <p>{{ t()('workspaceAiUnavailable') }}</p>
    }
  `,
  styles: `
    section {
      max-inline-size: 52rem;
      margin: var(--content-gap) auto 0;
      border-block-start: var(--border-width) solid var(--edge);
      padding-block-start: var(--space-3);
    }

    .actions {
      margin-block-start: var(--space-3);
    }

    select {
      max-inline-size: 100%;
    }

    code {
      overflow-wrap: anywhere;
    }
  `,
})
export class WorkspaceIntentPilot {
  private readonly api = inject(ArticleApi);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly identity = inject(BrowserIdentity);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly stockThresholdRoute = stockThresholdRoute;
  protected readonly warehouse = new FormControl('', { nonNullable: true });
  private readonly warehouseSelection = toSignal(this.warehouse.valueChanges, {
    initialValue: this.warehouse.value,
  });
  readonly question = input.required<string>();
  readonly completed = output<{
    text: string;
    message: Message;
  }>();
  protected readonly mode = computed<PilotMode | null>(() => {
    const config = this.identity.available();
    if (config?.workspaceIntentFixture === config?.workspaceIntentGateway)
      return null;
    return config?.workspaceIntentFixture ? 'fixture' : 'gateway';
  });
  protected readonly enabled = computed(
    () =>
      this.mode() !== null &&
      (this.navigation.allowsGoal('article') ||
        this.navigation.allowsGoal('stock') ||
        this.quoteEnabled()),
  );
  protected readonly quoteEnabled = computed(() =>
    this.navigation.allowsGoal('supplier-quote'),
  );
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly context = computed(() => {
    const text = this.question();
    const quote = this.quoteEnabled() && pilotQuote(text);
    const read = this.enabled() && !quote ? pilotRead(text) : null;
    return {
      text,
      mode: this.mode(),
      scope: this.api.scopedContext(),
      quote,
      read: read && this.navigation.allowsGoal(read.kind) ? read : null,
      warehouse: this.navigation.stockWarehouse(),
    };
  });
  private readonly attempt = signal<{
    context: ReturnType<WorkspaceIntentPilot['context']>;
    result: { kind: 'loading' } | PilotResult;
  } | null>(null);
  protected readonly current = computed(() => {
    const attempt = this.attempt();
    return attempt?.context === this.context() ? attempt.result : null;
  });
  protected readonly evidenceCurrent = () => {
    const result = this.current();
    return (
      (result?.kind === 'article' || result?.kind === 'stock') &&
      this.api.credentialStillCurrent()
    );
  };
  protected readonly canSend = computed(() => {
    const { quote, read, warehouse } = this.context();
    return (
      quote ||
      Boolean(
        read &&
        (read.kind === 'article' ||
          (warehouse && this.warehouseSelection() === warehouse)),
      )
    );
  });
  protected readonly message = computed(() => {
    const result = this.current();
    switch (result?.kind) {
      case 'loading':
        return 'pilotLoading';
      case 'notice':
        return result.message;
      case 'article':
        return result.matches.length
          ? 'articleSearchFound'
          : 'articleSearchEmpty';
      case 'stock':
        if (!result.answer) return 'stockMissing';
        return result.answer.rows.length ? 'stockMatches' : 'stockEmpty';
      case 'quote':
        return 'supplierQuoteAssistTitle';
      default:
        return null;
    }
  });
  private pending?: AbortController;
  private expiry?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.context();
      this.clear();
      this.warehouse.reset();
    });
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationStart) {
          this.clear();
          this.warehouse.reset();
        }
      });
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  protected clear() {
    this.pending?.abort();
    this.pending = undefined;
    clearTimeout(this.expiry);
    this.attempt.set(null);
  }

  protected localize(value: string | null) {
    return this.preferences.locale() === 'de'
      ? value?.replace('.', ',')
      : value;
  }

  protected async transfer() {
    const result = this.current();
    if (result?.kind !== 'quote' || !this.quoteEnabled()) return;
    const scope = this.api.scopedContext();
    try {
      if (
        await this.navigation.open({
          kind: 'supplier-quote',
          proposal: result.proposal,
        })
      )
        return;
    } catch {
      // Route failures must not expose the proposal.
    }
    if (scope === this.api.scopedContext())
      this.attempt.set({
        context: this.context(),
        result: { kind: 'notice', message: 'workspaceGoalNotOpened' },
      });
  }

  protected async send() {
    const context = this.context();
    const { mode, quote, read, text, warehouse } = context;
    const grant = this.api.grant();
    if (!mode || !grant || this.pending || !this.api.credentialStillCurrent())
      return;
    const selected = quote
      ? ({ kind: 'quote', source: 'model' } as const)
      : read?.kind === 'article'
        ? read
        : read && warehouse && this.warehouse.value === warehouse
          ? { ...read, warehouse }
          : null;
    if (!selected) return;
    this.clear();
    const controller = new AbortController();
    this.pending = controller;
    const isCurrent = () =>
      this.pending === controller &&
      context === this.context() &&
      this.api.credentialStillCurrent();
    this.attempt.set({ context, result: { kind: 'loading' } });
    const result = await evaluateWorkspaceIntent(
      mode,
      text,
      selected,
      grant,
      this.api.requestHeaders(),
      controller.signal,
      isCurrent,
    );
    if (!isCurrent()) return;
    this.pending = undefined;
    this.attempt.set({ context, result });
    this.completed.emit({
      text,
      message:
        result.kind === 'notice'
          ? 'workspaceHistoryAssistIncomplete'
          : 'workspaceHistoryAssistAnswered',
    });
    if (result.kind === 'stock' && result.answer)
      this.expiry = setTimeout(
        () =>
          this.attempt.set({
            context,
            result: { kind: 'notice', message: 'stockStale' },
          }),
        Math.max(0, result.answer.expiresAt - Date.now()),
      );
  }
}
