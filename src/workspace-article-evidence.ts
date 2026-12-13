import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideFileSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { ArticleSearchEvidence } from './article-search-evidence';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback } from './ui';
import {
  readWorkspaceArticleEvidence,
  type ArticleEvidenceResult,
} from './workspace-article-evidence-api';

@Component({
  selector: 'erp-workspace-article-evidence',
  imports: [ArticleSearchEvidence, Feedback, LucideFileSearch, RouterLink],
  template: `
    <section class="article-evidence" aria-labelledby="article-evidence-title">
      <h3 id="article-evidence-title">{{ t()('articleEvidenceTitle') }}</h3>
      <p id="article-evidence-instructions">{{ t()(instructions()) }}</p>
      @if (context().grant; as grant) {
        <p>
          <strong>{{ api.scopeLabel(grant) }}</strong>
        </p>
      }
      <button
        type="button"
        aria-describedby="article-evidence-instructions"
        [attr.aria-disabled]="
          !context().query || !context().grant || pending() || null
        "
        (click)="read()"
      >
        <svg lucideFileSearch aria-hidden="true"></svg>
        {{ t()('articleEvidenceOpen') }}
      </button>
      <erp-feedback [message]="status()" />
      @if (preview(); as result) {
        @if (references().length) {
          <p>{{ t()('articleEvidenceReread') }}</p>
          <ul class="references">
            @for (
              reference of references();
              track reference.id + ':' + reference.revision
            ) {
              <li>
                <a
                  [routerLink]="['/products', reference.id]"
                  [queryParams]="scopeQuery()"
                  (click)="checkLink($event)"
                  (auxclick)="checkLink($event)"
                >
                  @if (reference.article; as article) {
                    <bdi>{{ article.sku }} — {{ article.name }}</bdi>
                  } @else {
                    {{ t()('articleEvidenceArticle') }}
                    <code>{{ reference.id }}</code>
                  }
                </a>
                <div>
                  {{ t()('revision') }} {{ reference.revision }} ·
                  {{ t()('articleEvidenceObserved') }}
                  <time [attr.datetime]="reference.observedAt">{{
                    reference.observedLabel
                  }}</time>
                </div>
              </li>
            }
          </ul>
        }
        <details>
          <summary>{{ t()('articleEvidenceClassic') }}</summary>
          @if (result.classic.truncated || !result.classic.matches.length) {
            <p>
              {{
                t()(
                  result.classic.truncated
                    ? 'articleSearchIncomplete'
                    : 'articleSearchEmpty'
                )
              }}
            </p>
          }
          <erp-article-search-evidence
            [matches]="result.classic.matches"
            [hasMore]="false"
            [filter]="null"
            [scopeLabel]="''"
            [evidenceCurrent]="evidenceCurrent"
          />
        </details>
      }
    </section>
  `,
  styles: `
    .article-evidence {
      padding-block-end: var(--space-3);
      border-block-end: var(--border-width) solid var(--edge);
    }

    .article-evidence h3 {
      margin-block: 0 var(--space-2);
      font-size: 1rem;
    }

    .article-evidence button {
      max-inline-size: 100%;
      text-align: start;
    }

    .references {
      padding-inline-start: var(--space-4);
    }

    .references > li + li {
      margin-block-start: var(--space-2);
    }
  `,
})
export class WorkspaceArticleEvidence {
  protected readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly query = input.required<string | null>();
  protected readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    grant:
      this.api.signedIn() && this.api.canSearchArticles()
        ? this.api.grant()
        : undefined,
    query: this.query(),
  }));
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.context().grant),
  );
  private readonly attempt = signal<{
    context: ReturnType<WorkspaceArticleEvidence['context']>;
    result: ArticleEvidenceResult | null;
  } | null>(null);
  private request?: AbortController;
  private readonly current = computed(() => {
    const attempt = this.attempt();
    return attempt?.context === this.context() ? attempt : null;
  });
  protected readonly pending = computed(() => this.current()?.result === null);
  protected readonly preview = computed(() => {
    const result = this.current()?.result;
    return result && 'preview' in result ? result.preview : null;
  });
  protected readonly evidenceCurrent = () =>
    this.preview() !== null && this.api.credentialStillCurrent();
  protected readonly instructions = computed(() =>
    this.context().grant
      ? this.query()
        ? 'articleEvidenceIntro'
        : 'articleEvidenceInput'
      : 'articleEvidenceNeedsAccess',
  );
  protected readonly status = computed(() => {
    if (this.pending()) return this.t()('articleSearchPending');
    const result = this.current()?.result;
    if (!result) return '';
    if ('message' in result) return this.t()(result.message);
    const coverage = this.t()(result.preview.coverage);
    return result.preview.coverage === 'articleEvidenceComplete' &&
      !result.preview.references.length
      ? `${coverage} ${this.t()('articleEvidenceEmpty')}`
      : coverage;
  });
  protected readonly references = computed(() => {
    const preview = this.preview();
    if (!preview) return [];
    const format = new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'medium',
      timeZone: 'UTC',
    });
    return preview.references.map((reference) => ({
      ...reference,
      article: preview.classic.matches.find(
        ({ id, revision }) =>
          id === reference.id && revision === reference.revision,
      ),
      observedLabel: format.format(new Date(reference.observedAt)),
    }));
  });

  constructor() {
    effect(() => {
      const attempt = this.attempt();
      if (attempt && attempt.context !== this.context()) {
        this.request?.abort();
        this.attempt.set(null);
      }
    });
    inject(DestroyRef).onDestroy(() => this.request?.abort());
  }

  protected checkLink(event: MouseEvent) {
    if (!this.evidenceCurrent()) event.preventDefault();
  }

  protected async read() {
    const context = this.context();
    if (
      this.pending() ||
      !context.query ||
      !context.grant ||
      !this.api.credentialStillCurrent()
    )
      return;
    const controller = new AbortController();
    this.request?.abort();
    this.request = controller;
    this.attempt.set({ context, result: null });
    const isCurrent = () =>
      !controller.signal.aborted &&
      controller === this.request &&
      context === this.context() &&
      this.api.credentialStillCurrent();
    const result = await readWorkspaceArticleEvidence(
      context.query,
      context.grant,
      this.api.requestHeaders(),
      controller.signal,
      isCurrent,
    );
    if (isCurrent()) this.attempt.set({ context, result });
    if (this.request === controller) this.request = undefined;
  }
}
