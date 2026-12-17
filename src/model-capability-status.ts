import { ActionIcon } from './action-icon';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ArticleApi } from './article-api';
import { HlmButton } from '@spartan-ng/helm/button';
import { MODEL_HEALTH_PATH, readPreview } from './diagnostics-preview-api';
import type { Message } from './messages';
import { Preferences } from './preferences';

const REASONS = {
  disabled: 'modelReasonDisabled',
  unrouted: 'modelReasonUnrouted',
  policy: 'modelReasonPolicy',
  missing_profile: 'modelReasonMissingProfile',
  unsupported_capability: 'modelReasonUnsupportedCapability',
  invalid_provider: 'modelReasonInvalidProvider',
  invalid_secret: 'modelReasonInvalidSecret',
  invalid_trust_anchor: 'modelReasonInvalidTrustAnchor',
  missing_embedding_settings: 'modelReasonMissingEmbeddingSettings',
  invalid_embedding_settings: 'modelReasonInvalidEmbeddingSettings',
  incompatible_index: 'modelReasonIncompatibleIndex',
  adapter_unavailable: 'modelReasonAdapterUnavailable',
} as const satisfies Record<string, Message>;

type CapabilityStatus =
  | { label: 'modelUnknown' | 'modelUsableLocally'; reason?: never }
  | {
      label: 'modelNotConfigured' | 'modelConfiguredUnusable';
      reason: (typeof REASONS)[keyof typeof REASONS] | 'modelReasonUnknown';
    };

type ModelHealth =
  | { kind: 'idle' | 'loading' | 'denied' | 'unavailable' }
  | {
      kind: 'observed';
      chat: CapabilityStatus;
      embedding: CapabilityStatus;
      assistant?: CapabilityStatus;
    };

const NOTICES = {
  idle: 'modelStatusIdle',
  loading: 'modelStatusLoading',
  denied: 'modelStatusDenied',
  unavailable: 'modelStatusUnavailable',
} as const satisfies Record<Exclude<ModelHealth['kind'], 'observed'>, Message>;

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function capabilityStatus(value: unknown): CapabilityStatus {
  const { configured, usable, reason } = object(value) ?? {};
  if (configured === true && usable === true && reason === null)
    return { label: 'modelUsableLocally' };
  if (
    typeof configured !== 'boolean' ||
    usable !== false ||
    typeof reason !== 'string'
  )
    return { label: 'modelUnknown' };

  // Only render reviewed reason categories, never arbitrary response text.
  return {
    label: configured ? 'modelConfiguredUnusable' : 'modelNotConfigured',
    reason: Object.hasOwn(REASONS, reason)
      ? REASONS[reason as keyof typeof REASONS]
      : 'modelReasonUnknown',
  };
}

@Component({
  imports: [ActionIcon, HlmButton],
  selector: 'erp-model-capability-status',
  template: `
    <section class="card" aria-labelledby="model-capabilities-title">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="m-0" id="model-capabilities-title">
          {{ t()('modelCapabilities') }}
        </h2>
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-disabled]="status().kind === 'loading' ? 'true' : null"
          (click)="checkStatus()"
        >
          <erp-action-icon action="review" />
          {{ t()('modelCheckStatus') }}
        </button>
      </div>
      <div role="status" aria-atomic="true">
        @let result = status();
        @if (result.kind === 'observed') {
          <dl class="entity-details">
            <dt>{{ t()('modelChat') }}</dt>
            <dd>
              {{ t()(result.chat.label) }}
              @if (result.chat.reason; as reason) {
                — {{ t()(reason) }}
              }
            </dd>
            @if (result.assistant; as assistant) {
              <dt>{{ t()('modelWorkspaceAssistant') }}</dt>
              <dd>
                {{ t()(assistant.label) }}
                @if (assistant.reason; as reason) {
                  — {{ t()(reason) }}
                }
              </dd>
            }
            <dt>{{ t()('modelEmbedding') }}</dt>
            <dd>
              {{ t()(result.embedding.label) }}
              @if (result.embedding.reason; as reason) {
                — {{ t()(reason) }}
              }
            </dd>
          </dl>
        } @else {
          <p>{{ t()(notices[result.kind]) }}</p>
        }
      </div>
    </section>
  `,
})
export class ModelCapabilityStatus {
  private readonly api = inject(ArticleApi);
  private readonly lifetime = new AbortController();
  private readonly requestSignal = AbortSignal.any([
    this.api.diagnosticsContext(),
    this.lifetime.signal,
  ]);
  private readonly result = signal<ModelHealth>({ kind: 'idle' });
  readonly status = this.result.asReadonly();
  readonly t = inject(Preferences).t;
  readonly notices = NOTICES;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  async checkStatus() {
    if (
      this.requestSignal.aborted ||
      !this.api.canReadHealth() ||
      this.status().kind === 'loading'
    )
      return;
    this.result.set({ kind: 'loading' });
    const reply = await readPreview(
      MODEL_HEALTH_PATH,
      this.api.bearerHeaders(),
      this.requestSignal,
    );
    if (this.requestSignal.aborted) return;
    if (reply.kind !== 'ok') {
      this.result.set({
        kind: reply.kind === 'denied' ? 'denied' : 'unavailable',
      });
      return;
    }

    // Legacy top-level fields have different semantics; never infer rows from them.
    const capabilities = object(object(reply.body)?.['capabilities']);
    this.result.set({
      kind: 'observed',
      chat: capabilityStatus(capabilities?.['chat']),
      embedding: capabilityStatus(capabilities?.['embedding']),
      assistant:
        capabilities && Object.hasOwn(capabilities, 'assistant')
          ? capabilityStatus(capabilities['assistant'])
          : undefined,
    });
  }
}
