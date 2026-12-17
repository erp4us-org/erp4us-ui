import { ActionIcon } from './action-icon';
import { RecordList, RecordCell } from './record-list';
import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { ArticleApi } from './article-api';
import { Preferences } from './preferences';
import { Feedback, StatusLabel } from './ui';
import {
  editableModelRoles,
  eligibleModelProfile,
  readModelPolicy,
  replaceModelPolicy,
  workspaceModelPolicyWriteGrant,
  workspaceModelsGrant,
  type ModelPolicy,
  type ModelPolicyResult,
  type ModelPolicySelection,
  type ModelPolicyWriteResult,
} from './workspace-models-api';

type PolicyResult = ModelPolicyResult | { kind: 'loading' };
type WriteNotice =
  Exclude<ModelPolicyWriteResult['kind'], 'observed'> | 'saved' | 'saving';

@Component({
  selector: 'erp-workspace-model-policy',
  imports: [
    ActionIcon,
    RecordList,
    RecordCell,
    Feedback,
    HlmButton,
    HlmNativeSelectImports,
    HlmLabelImports,
    StatusLabel,
    ReactiveFormsModule,
  ],
  templateUrl: './workspace-model-policy.html',
  styles: `
    :host {
      display: block;
    }

    .card,
    form {
      display: grid;
      gap: var(--space-3);
      grid-template-columns: minmax(0, 1fr);
    }
    .policy-heading {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .policy-heading h2 {
      margin: 0;
    }
    .policy-heading .actions {
      margin-inline-start: auto;
    }
    .policy-revision code {
      overflow-wrap: anywhere;
    }
    .policy-revision {
      color: var(--muted);
      font-size: 0.875rem;
    }
    summary {
      cursor: pointer;
    }
    form {
      padding-block-start: var(--space-3);
      border-block-start: 1px solid var(--edge);
    }
    @media (max-width: 760px) {
      .policy-heading .actions {
        margin-inline-start: 0;
      }
      button,
      summary {
        min-block-size: 44px;
      }
      summary {
        align-content: center;
      }
    }

    button[aria-disabled='true'] {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .policy-choices > div {
      flex: 1 1 14rem;
      min-inline-size: 0;
    }

    .policy-choices hlm-native-select {
      display: block;
      margin-block-start: var(--space-1);
      inline-size: 100%;
    }

    .policy-enabled {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .policy-enabled input {
      inline-size: auto;
      margin: 0;
    }
  `,
})
export class WorkspaceModelPolicy {
  private readonly api = inject(ArticleApi);
  private readonly injector = inject(Injector);
  private readonly editButton =
    viewChild<ElementRef<HTMLButtonElement>>('editButton');
  private readonly enabled = viewChild<ElementRef<HTMLInputElement>>('enabled');
  readonly statusPending = input(false);
  protected readonly editing = signal(false);
  protected readonly reloadBlocked = computed(
    () =>
      this.editing() ||
      this.statusPending() ||
      this.result()?.kind === 'loading',
  );
  private readonly lifetime = new AbortController();
  private readonly scope = this.api.diagnosticsContext;
  private readonly reloadButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('reloadButton');
  private readonly snapshot = signal<{
    scope: AbortSignal;
    result: PolicyResult;
  } | null>(null);
  private readonly writeNotice = signal<{
    scope: AbortSignal;
    kind: WriteNotice;
  } | null>(null);
  readonly statusChanged = output<void>();
  readonly t = inject(Preferences).t;
  readonly roles = editableModelRoles;
  readonly form = inject(NonNullableFormBuilder).group({
    enabled: false,
    assistant: '',
    reasoning: '',
  });
  private readonly draft = toSignal(this.form.valueChanges, {
    initialValue: this.form.value,
  });
  readonly result = computed(() => {
    const snapshot = this.snapshot();
    return snapshot?.scope === this.scope() ? snapshot.result : null;
  });
  readonly policy = computed(() => {
    const result = this.result();
    return result?.kind === 'observed' ? result.policy : null;
  });
  readonly choices = computed(() => {
    const policy = this.policy();
    return policy
      ? {
          assistant: this.options(policy, 'assistant'),
          reasoning: this.options(policy, 'reasoning'),
        }
      : null;
  });
  readonly notice = computed(() => {
    const notice = this.writeNotice();
    return notice?.scope === this.scope() ? notice.kind : null;
  });
  readonly saving = computed(() => this.notice() === 'saving');
  readonly canEdit = computed(() =>
    this.authorized(workspaceModelPolicyWriteGrant),
  );
  private readonly selection = computed<ModelPolicySelection>(() => {
    const { enabled, assistant, reasoning } = this.draft();
    return {
      enabled: enabled === true,
      routes: {
        ...(assistant && { assistant }),
        ...(reasoning && { reasoning }),
      },
    };
  });
  readonly missingAssistant = computed(() => {
    const selection = this.selection();
    return selection.enabled && !selection.routes.assistant;
  });
  readonly canSave = computed(() => {
    const policy = this.policy();
    if (!policy || !this.canEdit() || this.saving() || this.missingAssistant())
      return false;
    const { enabled, routes } = this.selection();
    for (const role of this.roles) {
      const profileId = routes[role];
      if (profileId && !eligibleModelProfile(policy, role, profileId))
        return false;
    }
    return (
      policy.state === 'review_required' ||
      enabled !== (policy.saved?.enabled ?? false) ||
      this.roles.some((role) => routes[role] !== policy.saved?.routes[role])
    );
  });
  readonly roleLabels = {
    assistant: 'modelWorkspaceAssistant',
    reasoning: 'aiModelsReasoning',
  } as const;
  readonly policyLabels = {
    active: 'aiModelPolicyActive',
    disabled: 'aiModelPolicyDisabled',
    review_required: 'aiModelPolicyReviewRequired',
  } as const;
  readonly readLabels = {
    loading: 'aiModelPolicyLoading',
    denied: 'aiModelPolicyDenied',
    unavailable: 'aiModelPolicyUnavailable',
    host_managed: 'aiModelPolicyHostManaged',
  } as const;
  readonly writeLabels = {
    saving: 'aiModelPolicySaving',
    saved: 'aiModelPolicySaved',
    stale: 'aiModelPolicyStale',
    denied: 'aiModelPolicyWriteDenied',
    rejected: 'aiModelPolicyRejected',
    uncertain: 'aiModelPolicyUnconfirmed',
  } as const;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(() => {
      const scope = this.scope();
      const allowed = this.authorized(workspaceModelsGrant);
      untracked(() => {
        this.snapshot.set(null);
        this.editing.set(false);
        this.writeNotice.set(null);
        this.form.reset();
        if (allowed) void this.load(scope);
      });
    });
  }

  private authorized(permission: string): boolean {
    return (
      this.api.signedIn() &&
      this.api.grant()?.permissions.includes(permission) === true
    );
  }

  private options(
    policy: ModelPolicy,
    role: (typeof editableModelRoles)[number],
  ) {
    const eligible = policy.availableProfiles
      .filter((profile) => profile.eligibleRoles.includes(role))
      .map((profile) => profile.profileId);
    const saved = policy.saved?.routes[role];
    return {
      eligible,
      ineligible: saved && !eligible.includes(saved) ? saved : null,
    };
  }

  protected edit() {
    if (!this.policy() || !this.canEdit()) return;
    this.writeNotice.set(null);
    this.editing.set(true);
    afterNextRender(() => this.enabled()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected cancel() {
    const policy = this.policy();
    if (!policy || this.saving()) return;
    this.resetForm(policy);
    this.closeEditor();
  }

  private closeEditor() {
    this.editing.set(false);
    afterNextRender(() => this.editButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  reload() {
    if (!this.authorized(workspaceModelsGrant) || this.reloadBlocked()) return;
    this.writeNotice.set(null);
    void this.load(this.scope());
    this.statusChanged.emit();
  }

  private async load(scope: AbortSignal) {
    const signal = AbortSignal.any([scope, this.lifetime.signal]);
    this.snapshot.set({ scope, result: { kind: 'loading' } });
    const result = await readModelPolicy(this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    if (result.kind === 'observed') this.resetForm(result.policy);
    else this.form.reset();
    this.snapshot.set({ scope, result });
  }

  private resetForm(policy: ModelPolicy) {
    this.form.reset({
      enabled: policy.saved?.enabled ?? false,
      assistant: policy.saved?.routes.assistant ?? '',
      reasoning: policy.saved?.routes.reasoning ?? '',
    });
  }

  async save() {
    const policy = this.policy();
    if (
      !this.editing() ||
      !policy ||
      !this.canSave() ||
      !this.authorized(workspaceModelsGrant)
    )
      return;
    const scope = this.scope();
    const signal = AbortSignal.any([scope, this.lifetime.signal]);
    this.writeNotice.set({ scope, kind: 'saving' });
    const result = await replaceModelPolicy(
      policy.revision,
      this.selection(),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'observed') {
      this.resetForm(result.policy);
      this.snapshot.set({ scope, result });
      this.writeNotice.set({ scope, kind: 'saved' });
      this.closeEditor();
    } else {
      // Discard the revision and the draft. Reopening policy is a read, never a retry.
      this.reloadButton().nativeElement.focus();
      this.editing.set(false);
      this.snapshot.set(null);
      this.form.reset();
      this.writeNotice.set({ scope, kind: result.kind });
    }
    this.statusChanged.emit();
  }
}
