import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideSearch } from '@lucide/angular';
import { ArticleApi, isArticleId, type Article } from './article-api';
import { parseArticleQuery, type ArticleQuery } from './article-query';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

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
    !Number.isSafeInteger(article.revision)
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
  imports: [PageHeading, ReactiveFormsModule, RouterLink, LucideSearch],
  template: `
    <erp-page-heading
      [title]="t()('articleSearch')"
      [description]="t()('articleSearchIntro')"
    />
    @if (allowed()) {
      <section class="card form-width">
        <form (submit)="$event.preventDefault(); search()">
          <label for="article-query">{{ t()('articleSearch') }}</label>
          <input
            id="article-query"
            [formControl]="query"
            maxlength="320"
            autocomplete="off"
            aria-describedby="article-query-hint"
          />
          <small id="article-query-hint">{{ t()('articleSearchHint') }}</small>
          <div class="actions">
            <button type="submit" class="primary">
              <svg lucideSearch aria-hidden="true"></svg>
              {{ t()('articleSearchSubmit') }}
            </button>
          </div>
        </form>
        <p role="status">{{ t()(notice()) }}</p>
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
        <ul>
          @for (article of matches(); track article.id) {
            <li>
              <a [routerLink]="['/products', article.id]">
                {{ article.sku }} — {{ article.name }}
              </a>
            </li>
          }
        </ul>
        @if (hasMore()) {
          <p>{{ t()('articleSearchMore') }}</p>
        }
      </section>
    } @else {
      <p role="status">{{ t()('articleSearchDenied') }}</p>
    }
  `,
})
export class ArticleSearch {
  private readonly api = inject(ArticleApi);
  readonly t = inject(Preferences).t;
  readonly query = new FormControl('', { nonNullable: true });
  readonly allowed = computed(
    () =>
      this.api.freshCredential() &&
      (this.api.grant()?.permissions.includes('master-data.article.read') ??
        false),
  );
  readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly interpreted = signal<ArticleQuery | null>(null);
  readonly matches = signal<Article[]>([]);
  readonly hasMore = signal(false);
  readonly notice = signal<Message>('articleSearchReady');
  private pending?: AbortController;

  constructor() {
    let scope = this.api.scopedContext();
    let allowed = this.allowed();
    effect(() => {
      const currentScope = this.api.scopedContext();
      const currentAccess = this.allowed();
      if (scope === currentScope && allowed === currentAccess) return;
      scope = currentScope;
      allowed = currentAccess;
      this.pending?.abort();
      this.interpreted.set(null);
      this.matches.set([]);
      this.hasMore.set(false);
      this.notice.set('articleSearchReady');
      this.query.reset();
    });
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (goal?.kind !== 'article') return;
        const { filter } = goal;
        this.query.setValue(
          filter.kind === 'sku'
            ? filter.value
            : `Find article named "${filter.value}"`,
        );
        void this.searchFilter(filter);
      });
    inject(DestroyRef).onDestroy(() => this.pending?.abort());
  }

  async search() {
    const filter = parseArticleQuery(this.query.value);
    await this.searchFilter(filter);
  }

  private async searchFilter(filter: ArticleQuery | null) {
    this.pending?.abort();
    this.matches.set([]);
    this.hasMore.set(false);
    this.interpreted.set(null);
    if (!this.allowed()) return;
    if (!filter) {
      this.notice.set('articleSearchUnsupported');
      return;
    }
    const controller = new AbortController();
    this.pending = controller;
    const context = this.api.scopedContext();
    const headers = this.api.requestHeaders();
    const current = () =>
      !controller.signal.aborted &&
      this.pending === controller &&
      this.allowed() &&
      this.api.credentialStillCurrent() &&
      this.api.scopedContext() === context;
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
      }
      this.notice.set(
        this.matches().length ? 'articleSearchFound' : 'articleSearchEmpty',
      );
    } catch {
      if (current()) this.notice.set('articleSearchUnavailable');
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
