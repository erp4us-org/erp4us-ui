import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  LucideClipboardCheck,
  LucidePencil,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, type Article } from './article-api';
import {
  articleImageRead,
  readArticleManagement,
  readPrimaryArticleImage,
  type ImageResult,
} from './article-management-api';
import {
  lifecycleLabels,
  lifecycles,
  standardKinds,
  standardLabels,
  type Lifecycle,
  type StandardKind,
} from './article-pim';
import { pimEditor } from './article-pim-editor';
import { ArticlePimReview } from './article-pim-review';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, StatusLabel } from './ui';

const useLabels = {
  allowed: 'pimUseAllowed',
  discouraged: 'pimUseDiscouraged',
  denied: 'pimUseDenied',
} as const satisfies Record<string, Message>;
const imageMessages = {
  denied: 'pimImageDenied',
  unavailable: 'pimImageUnavailable',
  noStorage: 'pimImageStorageUnavailable',
  empty: 'pimNoImage',
} as const satisfies Record<Exclude<ImageResult['kind'], 'ready'>, Message>;
type ImagePreview =
  | Exclude<ImageResult, { kind: 'ready' }>
  | { kind: 'ready'; url: string; alt: string };

@Component({
  selector: 'erp-article-management',
  imports: [
    ArticlePimReview,
    Feedback,
    ReactiveFormsModule,
    StatusLabel,
    LucideClipboardCheck,
    LucidePencil,
    LucideRefreshCw,
    LucideX,
  ],
  template: `
    <details #panel class="card" (toggle)="open.set(panel.open)">
      <summary>{{ t()('pimHeading') }}</summary>
      @if (open()) {
        <div class="pim-facts">
          <section aria-labelledby="pim-policy">
            <h2 id="pim-policy">{{ t()('pimPolicy') }}</h2>
            @if (facts(); as facts) {
              <dl class="entity-details">
                <dt>{{ t()('pimLifecycle') }}</dt>
                <dd>
                  <erp-status-label
                    [tone]="
                      facts.documentUse === 'denied'
                        ? 'error'
                        : facts.documentUse === 'discouraged'
                          ? 'warning'
                          : 'neutral'
                    "
                  >
                    {{ t()(lifecycleLabels[facts.lifecycle]) }}
                  </erp-status-label>
                  @if (facts.reason) {
                    <small
                      ><bdi>{{ facts.reason }}</bdi></small
                    >
                  }
                </dd>
                <dt>{{ t()('pimPreferred') }}</dt>
                <dd>
                  {{
                    t()(facts.preferred ? 'pimPreferredYes' : 'pimPreferredNo')
                  }}
                </dd>
                <dt>{{ t()('pimStandardKind') }}</dt>
                <dd>
                  {{ t()(standardLabels[facts.standardKind]) }}
                  @if (facts.references.length) {
                    <small
                      ><bdi>{{ facts.references.join(' · ') }}</bdi></small
                    >
                  }
                </dd>
                <dt>{{ t()('pimDocumentUse') }}</dt>
                <dd>{{ t()(useLabels[facts.documentUse]) }}</dd>
              </dl>
              @if (editor.draft(); as draft) {
                <erp-article-pim-review
                  [label]="draft.label"
                  [details]="draft.details"
                  (confirm)="save()"
                  (cancel)="editor.draft.set(null)"
                />
              } @else if (editor.canWrite() && !syncing()) {
                @if (mode(); as mode) {
                  <form [formGroup]="form" (ngSubmit)="review()">
                    @if (mode === 'lifecycle') {
                      <label for="pim-lifecycle">{{
                        t()('pimLifecycle')
                      }}</label>
                      <select id="pim-lifecycle" formControlName="lifecycle">
                        @for (value of lifecycles; track value) {
                          <option [value]="value">
                            {{ t()(lifecycleLabels[value]) }}
                          </option>
                        }
                      </select>
                      <p>{{ t()('pimLifecycleHint') }}</p>
                    } @else {
                      <label for="pim-standard">{{
                        t()('pimStandardKind')
                      }}</label>
                      <select id="pim-standard" formControlName="standardKind">
                        @for (value of standardKinds; track value) {
                          <option [value]="value">
                            {{ t()(standardLabels[value]) }}
                          </option>
                        }
                      </select>
                      <label for="pim-references">{{
                        t()('pimReferences')
                      }}</label>
                      <textarea
                        id="pim-references"
                        rows="3"
                        maxlength="245"
                        formControlName="references"
                      ></textarea>
                      @if (facts.lifecycle === 'active') {
                        <label
                          ><input
                            type="checkbox"
                            formControlName="preferred"
                          />{{ t()('pimPreferred') }}</label
                        >
                      }
                    }
                    <label for="pim-reason">{{ t()('pimReason') }}</label>
                    <textarea
                      id="pim-reason"
                      rows="2"
                      maxlength="500"
                      formControlName="reason"
                    ></textarea>
                    <div class="actions">
                      <button type="submit">
                        <svg lucideClipboardCheck aria-hidden="true"></svg
                        >{{ t()('pimReview') }}
                      </button>
                      <button type="button" (click)="cancelEdit()">
                        <svg lucideX aria-hidden="true"></svg
                        >{{ t()('cancel') }}
                      </button>
                    </div>
                    @if (invalid()) {
                      <erp-feedback
                        tone="error"
                        [message]="t()('pimInvalid')"
                      />
                    }
                  </form>
                } @else {
                  <div class="actions">
                    @if (canLifecycle() && facts.lifecycle !== 'obsolete') {
                      <button type="button" (click)="edit('lifecycle')">
                        <svg lucidePencil aria-hidden="true"></svg
                        >{{ t()('pimEditLifecycle') }}
                      </button>
                    }
                    @if (canPolicy()) {
                      <button type="button" (click)="edit('policy')">
                        <svg lucidePencil aria-hidden="true"></svg
                        >{{ t()('pimEditPolicy') }}
                      </button>
                    }
                  </div>
                }
              }
            } @else {
              <erp-feedback [message]="t()(policyMessage())" />
              @if (policyMessage() === 'pimRevisionChanged') {
                <button type="button" (click)="reloadArticle.emit()">
                  <svg lucideRefreshCw aria-hidden="true"></svg
                  >{{ t()('retryArticle') }}
                </button>
              } @else if (policyMessage() === 'pimPolicyUnavailable') {
                <button type="button" (click)="editor.refresh()">
                  <svg lucideRefreshCw aria-hidden="true"></svg
                  >{{ t()('retryArticle') }}
                </button>
              }
            }
            @if (editor.outcome(); as message) {
              <erp-feedback [message]="t()(message)" />
            }
          </section>
          <section aria-labelledby="pim-image">
            <h2 id="pim-image">{{ t()('pimPrimaryImage') }}</h2>
            @if (image(); as preview) {
              @if (preview.kind === 'ready') {
                <img
                  [src]="preview.url"
                  [alt]="preview.alt"
                  (error)="imageFailed(preview)"
                />
              } @else {
                <erp-feedback [message]="t()(imageMessages[preview.kind])" />
              }
            } @else {
              <erp-feedback [message]="t()('busy')" />
            }
          </section>
        </div>
      }
    </details>
  `,
  styles: `
    :host {
      display: block;
      margin-block: var(--section-gap);
    }
    summary {
      font-weight: 600;
      cursor: pointer;
      min-block-size: 24px;
    }
    .pim-facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
      gap: var(--content-gap);
      margin-block-start: var(--section-gap);
    }
    img {
      display: block;
      max-inline-size: min(100%, 16rem);
      max-block-size: 16rem;
      object-fit: contain;
    }
  `,
})
export class ArticleManagement {
  readonly article = input.required<Article>();
  readonly reloadArticle = output<void>();
  readonly refreshedArticle = output<Article>();
  protected readonly open = signal(false);
  protected readonly t = inject(Preferences).t;
  protected readonly lifecycleLabels = lifecycleLabels;
  protected readonly standardLabels = standardLabels;
  protected readonly standardKinds = standardKinds;
  protected readonly lifecycles = lifecycles;
  protected readonly useLabels = useLabels;
  protected readonly imageMessages = imageMessages;
  private readonly api = inject(ArticleApi);
  private readonly id = computed(() => (this.open() ? this.article().id : ''));
  protected readonly canLifecycle = computed(
    () =>
      !!this.api
        .grant()
        ?.permissions.includes('master-data.article-lifecycle.write'),
  );
  protected readonly canPolicy = computed(
    () =>
      !!this.api
        .grant()
        ?.permissions.includes('master-data.article-policy.write'),
  );
  // The two owner commands have independent grants, checked again at review and confirm.
  protected readonly editor = pimEditor(
    this.id,
    'master-data.article.read',
    () => this.canLifecycle() || this.canPolicy(),
    readArticleManagement,
  );
  protected readonly mode = linkedSignal({
    source: () => [this.id(), this.api.scopedContext()],
    computation: (): 'lifecycle' | 'policy' | null => null,
  });
  protected readonly syncing = linkedSignal({
    source: () => [this.id(), this.api.scopedContext()],
    computation: () => false,
  });
  protected readonly invalid = signal(false);
  protected readonly form = new FormGroup({
    lifecycle: new FormControl<Lifecycle>('active', { nonNullable: true }),
    standardKind: new FormControl<StandardKind>('regular', {
      nonNullable: true,
    }),
    preferred: new FormControl(false, { nonNullable: true }),
    references: new FormControl('', { nonNullable: true }),
    reason: new FormControl('', { nonNullable: true }),
  });
  private readonly access = computed(() => {
    if (!this.open() || !this.api.canSearchArticles()) return null;
    return {
      article: this.article(),
      context: this.api.scopedContext(),
      imagesAllowed: this.api.grant()?.permissions.includes(articleImageRead),
    };
  });
  protected readonly image = linkedSignal({
    source: this.access,
    computation: (access): ImagePreview | null =>
      access && !access.imagesAllowed ? { kind: 'denied' } : null,
  });
  protected readonly facts = computed(() => {
    const value = this.editor.value();
    return value?.revision === this.article().revision ? value : null;
  });
  protected readonly policyMessage = computed<Message>(() => {
    if (this.syncing()) return 'busy';
    switch (this.editor.result()?.kind) {
      case 'ready':
        return 'pimRevisionChanged';
      case 'denied':
        return 'pimPolicyDenied';
      case 'unavailable':
        return 'pimPolicyUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      if (!access || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      let url: string | undefined;
      onCleanup(() => {
        controller.abort();
        if (url) URL.revokeObjectURL(url);
      });
      const id = access.article.id.toLowerCase();
      const headers = this.api.requestHeaders();
      const { signal } = controller;
      const current = () =>
        !signal.aborted &&
        this.access() === access &&
        this.api.credentialStillCurrent();
      if (access.imagesAllowed) {
        void readPrimaryArticleImage(id, headers, signal).then((result) => {
          if (!current()) return;
          if (result.kind === 'ready') {
            url = URL.createObjectURL(result.blob);
            this.image.set({ kind: 'ready', url, alt: result.alt });
          } else this.image.set(result);
        });
      }
    });
  }

  protected edit(mode: 'lifecycle' | 'policy') {
    const facts = this.facts();
    if (!facts || !this.editor.canWrite()) return;
    this.form.reset({
      lifecycle: facts.lifecycle,
      standardKind: facts.standardKind,
      preferred: facts.preferred,
      references: facts.references.join('\n'),
    });
    this.invalid.set(false);
    this.mode.set(mode);
  }

  protected cancelEdit() {
    this.form.reset();
    this.mode.set(null);
  }

  protected review() {
    const facts = this.facts();
    const mode = this.mode();
    if (!facts || !this.editor.canWrite() || !mode) return;
    const { lifecycle, standardKind, preferred, references, reason } =
      this.form.getRawValue();
    const note = reason.trim();
    const expected_revision = facts.revision;
    const revision = `${this.t()('revision')}: ${expected_revision}`;
    const codes = references
      .split('\n')
      .map((code) => code.trim().toUpperCase().replace(/ +/g, ' '))
      .filter(Boolean);
    this.invalid.set(true);
    if (mode === 'lifecycle') {
      if (
        !this.canLifecycle() ||
        lifecycle === facts.lifecycle ||
        (['phase_out', 'obsolete', 'blocked'].includes(lifecycle) && !note)
      )
        return;
      this.editor.draft.set({
        label: 'pimEditLifecycle',
        details: [
          this.article().sku,
          revision,
          this.t()(lifecycleLabels[lifecycle]),
          note,
          this.t()('pimLifecycleHint'),
        ].filter(Boolean),
        method: 'POST',
        suffix: '/change-lifecycle',
        json: { expected_revision, lifecycle, reason: note || undefined },
        matches: (value) =>
          value.revision === expected_revision + 1 &&
          value.lifecycle === lifecycle &&
          (lifecycle === 'active' || !value.preferred),
      });
    } else {
      const desiredPreferred = facts.lifecycle === 'active' && preferred;
      if (
        !this.canPolicy() ||
        codes.length > 5 ||
        new Set(codes).size !== codes.length ||
        codes.some(
          (code) => !/^[A-Z]{2,10} [A-Z0-9 .:/_+-]{1,32}$/.test(code),
        ) ||
        (standardKind === 'regular' && codes.length) ||
        (standardKind === 'standard_part' && !codes.length)
      )
        return;
      this.editor.draft.set({
        label: 'pimEditPolicy',
        details: [
          this.article().sku,
          revision,
          this.t()(standardLabels[standardKind]),
          ...codes,
          this.t()(desiredPreferred ? 'pimPreferredYes' : 'pimPreferredNo'),
          note,
        ].filter(Boolean),
        method: 'POST',
        suffix: '/set-policy',
        json: {
          expected_revision,
          standard_kind: standardKind,
          standard_references: codes,
          preferred: desiredPreferred,
          reason: note || undefined,
        },
        matches: (value) =>
          value.revision === expected_revision + 1 &&
          value.standardKind === standardKind &&
          value.preferred === desiredPreferred &&
          value.references.length === codes.length &&
          codes.every((code) => value.references.includes(code)),
      });
    }
    this.invalid.set(false);
  }

  protected async save() {
    const draft = this.editor.draft();
    const article = this.article();
    const context = this.api.scopedContext();
    if (
      !draft ||
      !this.facts() ||
      this.syncing() ||
      !(draft.label === 'pimEditLifecycle'
        ? this.canLifecycle()
        : this.canPolicy())
    )
      return;
    this.syncing.set(true);
    this.cancelEdit();
    const refreshed = await this.editor.save();
    if (
      this.api.scopedContext() !== context ||
      !this.open() ||
      this.article() !== article
    )
      return;
    if (refreshed && refreshed.revision !== article.revision) {
      const exact = await this.api.get(article.id);
      if (
        this.api.scopedContext() !== context ||
        !this.open() ||
        this.article() !== article
      )
        return;
      if ('article' in exact && exact.article.revision === refreshed.revision)
        this.refreshedArticle.emit(exact.article);
      else if (this.editor.outcome() === 'pimWriteSaved')
        this.editor.outcome.set('pimWriteUnconfirmed');
    }
    this.syncing.set(false);
  }

  protected imageFailed(preview: ImagePreview) {
    if (preview === this.image()) this.image.set({ kind: 'unavailable' });
  }
}
