import { ApplicationHealth } from './application-health';
import { ModelCapabilityStatus } from './model-capability-status';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { LucideFlaskConical, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, PageHeading, Section, StatusLabel, type Crumb } from './ui';
import { WorkspaceModelPolicy } from './workspace-model-policy';
import {
  readModelStatus,
  testModelConnection,
  workspaceModelsGrant,
  type ModelProfile,
  type ModelRole,
  type ModelStatusResult,
  type ModelTestResult,
} from './workspace-models-api';

const profileReasons = {
  disabled: 'modelReasonDisabled',
  unrouted: 'modelReasonUnrouted',
  adapter_unavailable: 'modelReasonAdapterUnavailable',
  policy: 'modelReasonPolicy',
  missing_profile: 'modelReasonMissingProfile',
  unsupported_capability: 'modelReasonUnsupportedCapability',
  invalid_provider: 'modelReasonInvalidProvider',
  invalid_secret: 'modelReasonInvalidSecret',
  invalid_trust_anchor: 'modelReasonInvalidTrustAnchor',
  missing_embedding_settings: 'modelReasonMissingEmbeddingSettings',
  invalid_embedding_settings: 'modelReasonInvalidEmbeddingSettings',
  incompatible_index: 'modelReasonIncompatibleIndex',
  invalid_limits: 'aiModelsInvalidLimits',
  invalid_budget: 'aiModelsInvalidBudget',
  missing_ledger: 'aiModelsLedgerUnavailable',
  ledger_locked: 'aiModelsLedgerUnavailable',
  ledger_unsettled: 'aiModelsLedgerUnsettled',
  public_demo_paid_disabled: 'aiModelsDemoPaidDisabled',
  unknown_cost: 'aiModelsUnknownCost',
  invalid_price: 'aiModelsInvalidPrice',
} as const satisfies Record<NonNullable<ModelProfile['reason']>, Message>;

const budgetReasons = {
  invalid_budget: 'aiModelsInvalidBudget',
  not_persistent: 'aiModelsLedgerNotPersistent',
  ledger_missing: 'aiModelsLedgerUnavailable',
  ledger_locked: 'aiModelsLedgerUnavailable',
  ledger_unavailable: 'aiModelsLedgerUnavailable',
  ledger_unsettled: 'aiModelsLedgerUnsettled',
  ledger_uncertain: 'aiModelsLedgerUnsettled',
  month_rollover_pending: 'aiModelsMonthPending',
} as const satisfies Record<string, Message>;

const testNotices = {
  denied: 'aiModelsProbeDenied',
  unavailable: 'aiModelsProbeUnavailable',
  ineligible: 'aiModelsProbeIneligible',
  busy: 'aiModelsProbeBusy',
  loading: 'aiModelsProbeLoading',
  responded: 'aiModelsProbeResponded',
  timed_out: 'aiModelsProbeTimeout',
  rejected: 'aiModelsProbeRejected',
} as const satisfies Record<string, Message>;

type Status = ModelStatusResult | { kind: 'loading' };
type Probe = { role: ModelRole; result: ModelTestResult | { kind: 'loading' } };

@Component({
  imports: [
    Feedback,
    ModelCapabilityStatus,
    PageHeading,
    Section,
    StatusLabel,
    WorkspaceModelPolicy,
    LucideFlaskConical,
    LucideRefreshCw,
  ],
  templateUrl: './workspace-models.html',
  styles: `
    .profiles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
      gap: var(--section-gap);
    }

    .profiles article {
      min-inline-size: 0;
      padding: var(--space-3);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
    }

    .entity-details {
      grid-template-columns: fit-content(50%) minmax(0, 1fr);
    }

    .entity-details :is(dt, dd) {
      overflow-wrap: anywhere;
    }
  `,
})
export class WorkspaceModels {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  private readonly lifetime = new AbortController();
  private readonly snapshot = signal<{
    scope: AbortSignal;
    result: Status;
  } | null>(null);
  private readonly test = signal<{ scope: AbortSignal; probe: Probe } | null>(
    null,
  );
  private readonly scope = this.api.diagnosticsContext;
  private readonly money = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 6,
        maximumFractionDigits: 6,
      }),
  );
  readonly health = inject(ApplicationHealth);
  readonly t = this.preferences.t;
  readonly crumbs: readonly Crumb[] = [
    { label: 'administration', route: '/administration' },
  ];
  readonly signedIn = this.api.signedIn;
  readonly grant = this.api.grant;
  readonly permitted = computed(
    () =>
      this.signedIn() &&
      this.grant()?.permissions.includes(workspaceModelsGrant),
  );
  readonly scopeLabel = computed(() => {
    const grant = this.grant();
    return grant && this.signedIn() ? this.api.scopeLabel(grant) : '';
  });
  readonly status = computed(() => {
    const snapshot = this.snapshot();
    return snapshot?.scope === this.scope() ? snapshot.result : null;
  });
  readonly probe = computed(() => {
    const test = this.test();
    return test?.scope === this.scope() ? test.probe : null;
  });
  readonly actionPending = computed(
    () =>
      this.status()?.kind === 'loading' ||
      this.probe()?.result.kind === 'loading',
  );
  readonly probeMessage = computed(() => {
    const result = this.probe()?.result;
    if (!result) return '';
    const key = result.kind === 'observed' ? result.observation : result.kind;
    return this.t()(testNotices[key]);
  });
  readonly roleLabels = {
    fast: 'aiModelsFast',
    assistant: 'modelWorkspaceAssistant',
    reasoning: 'aiModelsReasoning',
    embedding: 'modelEmbedding',
  } as const satisfies Record<ModelRole, Message>;
  readonly fileLabels = {
    not_configured: 'aiModelsFileNotConfigured',
    unchanged: 'aiModelsFileUnchanged',
    restart_required: 'aiModelsRestartRequired',
    unavailable: 'aiModelsFileUnavailable',
  } as const;
  readonly capabilityLabels = {
    text: 'aiModelsText',
    structured_proposal: 'aiModelsStructured',
    embedding: 'modelEmbedding',
  } as const;
  readonly profileReasons = profileReasons;
  readonly budgetReasons = budgetReasons;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(() => {
      const scope = this.scope();
      const permitted = this.permitted();
      untracked(() => {
        this.snapshot.set(null);
        this.test.set(null);
        if (permitted) void this.load(scope);
      });
    });
  }

  euro(amount: `${number}`) {
    const decimal = amount.indexOf('.');
    const integer = BigInt(amount.slice(0, decimal));
    const fraction = amount.slice(decimal + 1);
    return this.money()
      .formatToParts(integer)
      .map((part) => (part.type === 'fraction' ? fraction : part.value))
      .join('');
  }

  refresh() {
    if (!this.permitted() || this.actionPending()) return;
    void this.load(this.scope());
  }

  refreshAfterPolicy() {
    if (this.permitted()) void this.load(this.scope());
  }

  private async load(scope: AbortSignal) {
    const signal = AbortSignal.any([scope, this.lifetime.signal]);
    const pending = { scope, result: { kind: 'loading' } } as const;
    this.snapshot.set(pending);
    this.test.set(null);
    const result = await readModelStatus(this.api.requestHeaders(), signal);
    if (!signal.aborted && this.snapshot() === pending)
      this.snapshot.set({ scope, result });
  }

  async runConnectionTest(role: ModelRole) {
    const status = this.status();
    if (
      !this.permitted() ||
      this.actionPending() ||
      status?.kind !== 'observed' ||
      !status.status.effective?.profiles.some(
        (profile) => profile.role === role && profile.connectionTestAvailable,
      )
    )
      return;
    const scope = this.scope();
    const signal = AbortSignal.any([scope, this.lifetime.signal]);
    const pending = {
      scope,
      probe: { role, result: { kind: 'loading' } },
    } as const;
    this.test.set(pending);
    const result = await testModelConnection(
      role,
      this.api.requestHeaders(),
      signal,
    );
    if (!signal.aborted && this.test() === pending) {
      this.test.set({ scope, probe: { role, result } });
      if (result.kind === 'denied')
        this.snapshot.set({ scope, result: { kind: 'denied' } });
    }
  }
}
