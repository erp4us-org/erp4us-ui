import { ActionIcon } from './action-icon';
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
import { ArticleApi } from './article-api';
import { HlmButton } from '@spartan-ng/helm/button';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, PageHeading, StatusLabel, type Crumb } from './ui';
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
import { formatMoney } from './values';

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
    ActionIcon,
    HlmButton,
    Feedback,
    ModelCapabilityStatus,
    PageHeading,
    StatusLabel,
    WorkspaceModelPolicy,
  ],
  templateUrl: './workspace-models.html',
  styles: `
    .model-settings,
    .summary {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--content-gap);
      overflow-wrap: anywhere;
    }
    .summary {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    }
    .summary p {
      margin-block-start: var(--space-2);
    }
    .profiles {
      container-type: inline-size;
    }
    .profiles article {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr);
      align-items: center;
      gap: var(--space-1) var(--space-3);
      padding-block: var(--space-3);
      border-block-start: 1px solid var(--edge);
    }
    h3 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
    }
    .profile-name bdi,
    .profiles p,
    summary {
      font-size: 0.875rem;
      color: var(--muted);
    }
    details {
      grid-column: 1/-1;
    }
    summary {
      cursor: pointer;
    }
    .profile-actions {
      justify-self: end;
    }
    .entity-details:empty,
    .profile-actions:empty {
      display: none;
    }
    @container (max-width: 39rem) {
      .profiles article {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-2);
      }
      .profile-actions {
        justify-self: start;
      }
      summary,
      button {
        min-block-size: 44px;
        align-content: center;
      }
    }

    .entity-details {
      grid-template-columns: fit-content(50%) minmax(0, 1fr);
      margin-block: var(--space-2) 0;
      font-variant-numeric: tabular-nums;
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
  protected readonly diagnostics = this.scope;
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
    return formatMoney(this.preferences.locale(), amount);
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
