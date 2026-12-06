import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  ActivatedRoute,
  NavigationStart,
  Router,
  RouterLink,
} from '@angular/router';
import { LucideFilter, LucideSearch, LucideX } from '@lucide/angular';
import { ArticleApi, isArticleId, type Article } from './article-api';
import {
  exactArticleName,
  parseArticleContinuation,
  parseArticleQuery,
  type ArticleQuery,
} from './article-query';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

const continuationLifetime = 120_000;

interface Continuation {
  candidates: readonly Article[];
  expiresAt: number;
  elapsedDeadline: number;
  scope: ReturnType<ArticleApi['scopedContext']>;
}

function decodeArticle(value: unknown): Article | null {
  if (!value || typeof value !== 'object') return null;
  const article = value as Partial<Article>;
  if (
    typeof article.id !== 'string' ||
    !isArticleId(article.id) ||
    typeof article.sku !== 'string' ||
    !/^[A-Z0-9-]{1,32}$/.test(article.sku) ||
    typeof article.name !== 'string' ||
    typeof article.revision !== 'number' ||
    !Number.isSafeInteger(article.revision) ||
    article.revision < 1
  )
    return null;
  return {
    id: article.id,
    sku: article.sku,
    name: article.name,
    revision: article.revision,
  };
}

@Component({
  imports: [
    Feedback,
    PageHeading,
    ReactiveFormsModule,
    RouterLink,
    LucideSearch,
    LucideFilter,
    LucideX,
  ],
  template: `
    <erp-page-heading
      [title]="t()(searchLabel)"
      [description]="t()('articleSearchIntro')"
    />
    @if (allowed()) {
      <section class="card form-width">
        @if (interpreted()) {
          <h2>{{ t()('articleSearchResults') }}</h2>
        }
        <erp-feedback [message]="t()(notice())" />
        @if (matches().length) {
          <ul class="result-links">
            @for (article of matches(); track article.id) {
              <li>
                <a [routerLink]="['/products', article.id]">
                  {{ article.sku }} — {{ article.name }}
                </a>
              </li>
            }
          </ul>
        }
        @if (hasMore()) {
          <p>{{ t()('articleSearchMore') }}</p>
        }
        @if (interpreted(); as filter) {
          <dl class="entity-details">
            <dt>{{ t()('articleSearchFilter') }}</dt>
            <dd>{{ t()(filter.kind === 'sku' ? 'sku' : 'name') }}</dd>
            <dt>{{ t()('articleSearchValue') }}</dt>
            <dd>{{ filter.value }}</dd>
            <dt>{{ t()('articleSearchScope') }}</dt>
            <dd>{{ scopeLabel() }}</dd>
          </dl>
        }
        @if (continuation(); as origin) {
          <section
            #continuationPanel
            aria-labelledby="article-continuation-heading"
            (keydown.escape)="clearContinuation()"
          >
            <h2 id="article-continuation-heading">
              {{ t()('articleContinuationOrigin') }}: {{ interpreted()?.value }}
            </h2>
            <form (submit)="$event.preventDefault(); continueWithPhrase()">
              <label for="article-follow-up">{{
                t()('articleFollowUp')
              }}</label>
              <input
                id="article-follow-up"
                [formControl]="followUp"
                maxlength="64"
                autocomplete="off"
                aria-describedby="article-follow-up-hint"
              />
              <small id="article-follow-up-hint">{{
                t()('articleFollowUpHint')
              }}</small>
              <div class="actions">
                <button type="submit">
                  <svg lucideFilter aria-hidden="true"></svg>
                  {{ t()('articleFollowUpSubmit') }}
                </button>
              </div>
            </form>
            <form (submit)="$event.preventDefault(); narrow(selection.value)">
              <label for="article-sku-selection">{{
                t()('articleSelectSku')
              }}</label>
              <select id="article-sku-selection" [formControl]="selection">
                <option value="">{{ t()('articleSelectPlaceholder') }}</option>
                @for (article of origin.candidates; track article.id) {
                  <option [value]="article.sku">{{ article.sku }}</option>
                }
              </select>
              <div class="actions">
                <button type="submit" [disabled]="!selection.value">
                  <svg lucideFilter aria-hidden="true"></svg>
                  {{ t()('articleSelectionSubmit') }}
                </button>
                <button type="button" (click)="clearContinuation()">
                  <svg lucideX aria-hidden="true"></svg>
                  {{ t()('articleContinuationClear') }}
                </button>
              </div>
            </form>
            @if (confirmed(); as article) {
              <p>{{ t()('revision') }}: {{ article.revision }}</p>
            }
          </section>
        }
        <form
          [class.after-results]="interpreted()"
          (submit)="$event.preventDefault(); search()"
        >
          <label for="article-query">{{
            t()(nameOnly ? 'name' : searchLabel)
          }}</label>
          <input
            #searchInput
            id="article-query"
            [formControl]="query"
            maxlength="320"
            autocomplete="off"
            aria-describedby="article-query-hint"
          />
          <small id="article-query-hint">
            {{ t()(nameOnly ? 'articleNameSearchHint' : 'articleSearchHint') }}
          </small>
          <div class="actions">
            <button type="submit" class="primary">
              <svg lucideSearch aria-hidden="true"></svg>
              {{ t()('articleSearchSubmit') }}
            </button>
          </div>
        </form>
      </section>
    } @else {
      <p role="status">{{ t()('articleSearchDenied') }}</p>
    }
  `,
  styles: `
    .result-links {
      padding-inline-start: var(--space-4);
      font-weight: 600;
    }

    .after-results {
      border-block-start: var(--border-width) solid var(--edge);
      margin-block-start: var(--space-4);
      padding-block-start: var(--space-4);
    }
  `,
})
export class ArticleSearch {
  private readonly api = inject(ArticleApi);
  readonly nameOnly =
    inject(ActivatedRoute).snapshot.data['exactName'] === true;
  readonly searchLabel = this.nameOnly ? 'articleNameSearch' : 'articleSearch';
  readonly t = inject(Preferences).t;
  readonly query = new FormControl('', { nonNullable: true });
  readonly followUp = new FormControl('', { nonNullable: true });
  readonly selection = new FormControl('', { nonNullable: true });
  readonly allowed = this.api.canSearchArticles;
  readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly interpreted = signal<ArticleQuery | null>(null);
  readonly matches = signal<Article[]>([]);
  readonly hasMore = signal(false);
  private readonly readyNotice = this.nameOnly
    ? 'articleNameSearchHint'
    : 'articleSearchReady';
  readonly notice = signal<Message>(this.readyNotice);
  readonly continuation = signal<Continuation | null>(null);
  readonly confirmed = computed(() =>
    this.notice() === 'articleContinuationConfirmed' ? this.matches()[0] : null,
  );
  private readonly searchInput =
    viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly continuationPanel =
    viewChild<ElementRef<HTMLElement>>('continuationPanel');
  private scope = this.api.scopedContext();
  private access = this.allowed();
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private pending?: AbortController;

  constructor() {
    effect(() => this.syncAccess());
    this.query.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.resetAnswer();
    });
    this.followUp.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.cancelNarrowing();
    });
    this.selection.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.cancelNarrowing();
    });
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationStart) this.resetAnswer();
      });
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (this.nameOnly || goal?.kind !== 'article') return;
        this.syncAccess();
        const { filter } = goal;
        this.query.setValue(
          filter.kind === 'sku'
            ? filter.value
            : `Find article named "${filter.value}"`,
        );
        void this.searchFilter(filter);
      });
    inject(DestroyRef).onDestroy(() => {
      this.pending?.abort();
      clearTimeout(this.expiryTimer);
    });
  }

  search() {
    this.syncAccess();
    const value = this.query.value;
    return this.searchFilter(
      this.nameOnly ? exactArticleName(value) : parseArticleQuery(value),
    );
  }

  private syncAccess() {
    const scope = this.api.scopedContext();
    const access = this.allowed();
    if (this.scope === scope && this.access === access) return;
    this.scope = scope;
    this.access = access;
    untracked(() => this.resetAnswer());
    this.query.reset('', { emitEvent: false });
  }

  private resetAnswer(notice: Message = this.readyNotice) {
    this.pending?.abort();
    this.pending = undefined;
    clearTimeout(this.expiryTimer);
    this.continuation.set(null);
    this.followUp.reset('', { emitEvent: false });
    this.selection.reset('', { emitEvent: false });
    this.matches.set([]);
    this.hasMore.set(false);
    this.interpreted.set(null);
    this.notice.set(notice);
  }

  clearContinuation() {
    this.closeContinuation(this.readyNotice);
  }

  private closeContinuation(notice: Message) {
    const restoreFocus = this.continuationPanel()?.nativeElement.contains(
      document.activeElement,
    );
    this.resetAnswer(notice);
    if (restoreFocus) this.searchInput()?.nativeElement.focus();
  }

  private cancelNarrowing() {
    if (!this.continuation()) return;
    this.pending?.abort();
    this.pending = undefined;
    if (this.confirmed()) this.matches.set([]);
    this.notice.set('articleContinuationChoose');
  }

  continueWithPhrase() {
    return this.narrow(parseArticleContinuation(this.followUp.value));
  }

  async narrow(sku: string | null) {
    this.syncAccess();
    const origin = this.continuation();
    if (!origin || !this.api.credentialStillCurrent()) return;
    const expired = () =>
      Date.now() >= origin.expiresAt ||
      performance.now() >= origin.elapsedDeadline;
    if (expired()) {
      this.closeContinuation('articleContinuationExpired');
      return;
    }
    this.cancelNarrowing();
    const candidate = origin.candidates.find((article) => article.sku === sku);
    if (!candidate) {
      this.notice.set(
        sku ? 'articleContinuationUnshown' : 'articleContinuationUnsupported',
      );
      return;
    }
    const controller = new AbortController();
    this.pending = controller;
    this.matches.set([]);
    this.hasMore.set(false);
    this.notice.set('articleContinuationPending');

    const result = await this.api.get(candidate.id, controller.signal);
    if (
      !this.isCurrent(controller, origin.scope) ||
      this.continuation() !== origin
    )
      return;
    if (expired()) {
      this.closeContinuation('articleContinuationExpired');
      return;
    }
    this.pending = undefined;
    if ('error' in result) {
      if (result.error === 'denied')
        this.closeContinuation('articleSearchDenied');
      else if (result.error === 'missing')
        this.closeContinuation('articleContinuationStale');
      else this.notice.set('articleSearchUnavailable');
      return;
    }
    const { article } = result;
    if (
      article.id !== candidate.id ||
      article.sku !== candidate.sku ||
      article.name !== candidate.name ||
      article.revision !== candidate.revision
    ) {
      this.closeContinuation('articleContinuationStale');
      return;
    }
    this.matches.set([article]);
    this.notice.set('articleContinuationConfirmed');
  }

  private isCurrent(controller: AbortController, scope: Continuation['scope']) {
    return (
      this.pending === controller &&
      !controller.signal.aborted &&
      this.allowed() &&
      this.api.credentialStillCurrent() &&
      this.api.scopedContext() === scope
    );
  }

  private async searchFilter(filter: ArticleQuery | null) {
    this.resetAnswer();
    if (!this.allowed() || !this.api.credentialStillCurrent()) return;
    if (!filter) {
      this.notice.set(
        this.nameOnly ? 'articleNameSearchInvalid' : 'articleSearchUnsupported',
      );
      return;
    }
    const controller = new AbortController();
    this.pending = controller;
    const context = this.api.scopedContext();
    const headers = this.api.requestHeaders();
    const current = () => this.isCurrent(controller, context);
    const path = '/v1/articles:find-by-' + filter.kind;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    const options = {
      headers,
      cache: 'no-store',
      redirect: 'error',
      signal,
    } as const;
    this.interpreted.set(filter);
    this.notice.set('articleSearchPending');
    try {
      const probe = await fetch(path, { ...options, method: 'HEAD' });
      if (!current()) return;
      if (probe.status !== 204) {
        this.fail(probe.status);
        return;
      }
      const parameters = new URLSearchParams({ [filter.kind]: filter.value });
      const response = await fetch(path + '?' + parameters, options);
      if (!current()) return;
      if (response.status === 404 && filter.kind === 'sku') {
        this.notice.set('articleSearchEmpty');
        return;
      }
      if (response.status !== 200) {
        this.fail(response.status);
        return;
      }
      const value = await readBoundedJson(response, 32768);
      if (!current()) return;
      if (filter.kind === 'sku') {
        const article = decodeArticle(value);
        if (!article || article.sku !== filter.value)
          throw new Error('Invalid Article response');
        this.matches.set([article]);
      } else {
        const result = value as { matches?: unknown; hasMore?: unknown } | null;
        if (
          !result ||
          !Array.isArray(result.matches) ||
          result.matches.length > 5 ||
          typeof result.hasMore !== 'boolean' ||
          (result.hasMore && result.matches.length !== 5)
        )
          throw new Error('Invalid Article search response');
        const matches: Article[] = [];
        for (const candidate of result.matches) {
          const article = decodeArticle(candidate);
          const previous = matches.at(-1);
          if (
            !article ||
            article.name !== filter.value ||
            (previous && previous.sku >= article.sku) ||
            matches.some(
              (item) => item.id.toLowerCase() === article.id.toLowerCase(),
            )
          )
            throw new Error('Invalid Article match');
          matches.push(article);
        }
        this.matches.set(matches);
        this.hasMore.set(result.hasMore);
        if (matches.length > 1) {
          this.continuation.set({
            candidates: matches,
            expiresAt: Date.now() + continuationLifetime,
            elapsedDeadline: performance.now() + continuationLifetime,
            scope: context,
          });
          this.expiryTimer = setTimeout(
            () => this.closeContinuation('articleContinuationExpired'),
            continuationLifetime,
          );
        }
      }
      this.notice.set(
        this.continuation()
          ? 'articleContinuationChoose'
          : this.matches().length
            ? 'articleSearchFound'
            : 'articleSearchEmpty',
      );
    } catch {
      if (current()) this.notice.set('articleSearchUnavailable');
    } finally {
      if (this.pending === controller) this.pending = undefined;
    }
  }

  private fail(status: number) {
    if (status === 401 || status === 403) {
      this.interpreted.set(null);
      this.notice.set('articleSearchDenied');
    } else {
      this.notice.set('articleSearchUnavailable');
    }
  }
}
