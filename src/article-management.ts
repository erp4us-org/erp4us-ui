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
import { LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, type Article } from './article-api';
import {
  articleImageRead,
  readArticleManagement,
  readPrimaryArticleImage,
  type ImageResult,
  type ManagementResult,
} from './article-management-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, StatusLabel } from './ui';

const lifecycleLabels = {
  draft: 'pimDraft',
  active: 'pimActive',
  phase_out: 'pimPhaseOut',
  obsolete: 'pimObsolete',
  blocked: 'pimBlocked',
} as const satisfies Record<string, Message>;
const standardLabels = {
  regular: 'pimRegular',
  standard_part: 'pimStandard',
  company_standard: 'pimCompanyStandard',
} as const satisfies Record<string, Message>;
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
  imports: [Feedback, StatusLabel, LucideRefreshCw],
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
            } @else {
              <erp-feedback [message]="t()(policyMessage())" />
              @if (policyMessage() === 'pimRevisionChanged') {
                <button type="button" (click)="reloadArticle.emit()">
                  <svg lucideRefreshCw aria-hidden="true"></svg
                  >{{ t()('retryArticle') }}
                </button>
              }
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
  protected readonly open = signal(false);
  protected readonly t = inject(Preferences).t;
  protected readonly lifecycleLabels = lifecycleLabels;
  protected readonly standardLabels = standardLabels;
  protected readonly useLabels = useLabels;
  protected readonly imageMessages = imageMessages;
  private readonly api = inject(ArticleApi);
  private readonly access = computed(() => {
    if (!this.open() || !this.api.canSearchArticles()) return null;
    return {
      article: this.article(),
      context: this.api.scopedContext(),
      imagesAllowed: this.api.grant()?.permissions.includes(articleImageRead),
    };
  });
  private readonly management = linkedSignal({
    source: this.access,
    computation: (): ManagementResult | null => null,
  });
  protected readonly image = linkedSignal({
    source: this.access,
    computation: (access): ImagePreview | null =>
      access && !access.imagesAllowed ? { kind: 'denied' } : null,
  });
  protected readonly facts = computed(() => {
    const outcome = this.management();
    return outcome?.kind === 'ready' &&
      outcome.facts.revision === this.article().revision
      ? outcome.facts
      : null;
  });
  protected readonly policyMessage = computed<Message>(() => {
    switch (this.management()?.kind) {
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
      void readArticleManagement(id, headers, signal).then((result) => {
        if (current()) this.management.set(result);
      });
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

  protected imageFailed(preview: ImagePreview) {
    if (preview === this.image()) this.image.set({ kind: 'unavailable' });
  }
}
