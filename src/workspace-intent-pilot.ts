import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { LucideSearch, LucideSend } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { ArticleSearchEvidence } from './article-search-evidence';
import { BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { stockThresholdRoute } from './stock-threshold-api';
import { StockThresholdEvidence } from './stock-threshold-evidence';
import {
  articleSearchRoute,
  WorkspaceGoalNavigation,
} from './workspace-goal-navigation';
import {
  evaluateWorkspaceIntent,
  pilotRead,
  type PilotMode,
  type PilotResult,
} from './workspace-intent-api';

@Component({
  selector: 'erp-workspace-intent-pilot',
  imports: [
    ArticleSearchEvidence,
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
        <p id="pilot-disclosure">{{ t()('pilotDisclosure') }}</p>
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
            aria-describedby="pilot-disclosure"
            (click)="send()"
          >
            <svg lucideSend aria-hidden="true"></svg>
            {{ t()('pilotSend') }}
          </button>
          @if (context().read; as read) {
            <a
              class="button"
              [routerLink]="
                read.kind === 'stock' ? stockThresholdRoute : articleSearchRoute
              "
            >
              <svg lucideSearch aria-hidden="true"></svg>
              {{
                t()(
                  read.kind === 'stock'
                    ? 'workspaceGoalStockForm'
                    : 'workspaceGoalArticleForm'
                )
              }}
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
        }
      </section>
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
  protected readonly t = inject(Preferences).t;
  protected readonly articleSearchRoute = articleSearchRoute;
  protected readonly stockThresholdRoute = stockThresholdRoute;
  protected readonly warehouse = new FormControl('', { nonNullable: true });
  private readonly warehouseSelection = toSignal(this.warehouse.valueChanges, {
    initialValue: this.warehouse.value,
  });
  readonly question = input.required<string>();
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
        this.navigation.allowsGoal('stock')),
  );
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly context = computed(() => {
    const text = this.question();
    const read = this.enabled() ? pilotRead(text) : null;
    return {
      text,
      mode: this.mode(),
      scope: this.api.scopedContext(),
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
    const { read, warehouse } = this.context();
    return Boolean(
      read &&
      (read.kind === 'article' ||
        (warehouse && this.warehouseSelection() === warehouse)),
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

  protected async send() {
    const context = this.context();
    const { mode, read, text, warehouse } = context;
    const grant = this.api.grant();
    if (
      !mode ||
      !read ||
      !grant ||
      this.pending ||
      !this.api.credentialStillCurrent()
    )
      return;
    const selected =
      read.kind === 'article'
        ? read
        : warehouse && this.warehouse.value === warehouse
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
