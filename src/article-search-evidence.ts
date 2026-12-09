import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink, type UrlTree } from '@angular/router';
import { ArticleApi, type Article } from './article-api';
import type { ArticleQuery } from './article-query';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';

@Component({
  selector: 'erp-article-search-evidence',
  imports: [RouterLink],
  template: `
    @if (matches().length) {
      <ul class="result-links">
        @for (result of links(); track result.article.id) {
          <li>
            @if (evidenceCurrent()) {
              <a
                [attr.href]="result.href"
                (click)="openEvidence($event, result.target)"
                (auxclick)="openEvidence($event, result.target)"
              >
                {{ result.article.sku }} — {{ result.article.name }}
              </a>
            } @else {
              <a [routerLink]="result.target">
                {{ result.article.sku }} — {{ result.article.name }}
              </a>
            }
            @if (literalQuery() !== null) {
              <span>
                ({{ t()('revision') }} {{ result.article.revision }})</span
              >
            }
          </li>
        }
      </ul>
    }
    @if (hasMore()) {
      <p>{{ t()('articleSearchMore') }}</p>
    }
    @if (filter(); as query) {
      <dl class="entity-details">
        <dt>{{ t()('articleSearchFilter') }}</dt>
        <dd>{{ t()(query.kind === 'sku' ? 'sku' : 'name') }}</dd>
        <dt>{{ t()('articleSearchValue') }}</dt>
        <dd>{{ query.value }}</dd>
        <dt>{{ t()('articleSearchScope') }}</dt>
        <dd>{{ scopeLabel() }}</dd>
      </dl>
    } @else if (literalQuery() !== null) {
      <dl class="entity-details">
        <dt>{{ t()('articleSearchQuery') }}</dt>
        <dd>{{ literalQuery() }}</dd>
        <dt>{{ t()('articleSearchScope') }}</dt>
        <dd>{{ scopeLabel() }}</dd>
      </dl>
    }
  `,
  styles: `
    .result-links {
      padding-inline-start: var(--space-4);
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .entity-details {
      overflow-wrap: anywhere;
    }
  `,
})
export class ArticleSearchEvidence {
  private readonly router = inject(Router);
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  readonly matches = input.required<readonly Article[]>();
  readonly hasMore = input.required<boolean>();
  readonly filter = input.required<ArticleQuery | null>();
  readonly scopeLabel = input.required<string>();
  readonly literalQuery = input<string | null>(null);
  readonly evidenceCurrent = input<() => boolean>();
  protected readonly links = computed(() => {
    const queryParams = recordScopeQuery(this.api.grant());
    return this.matches().map((article) => {
      const target = this.router.createUrlTree(['/products', article.id], {
        queryParams,
      });
      return { article, target, href: this.router.serializeUrl(target) };
    });
  });

  protected openEvidence(event: MouseEvent, target: UrlTree) {
    if (!this.evidenceCurrent()?.()) {
      event.preventDefault();
      return;
    }
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    void this.router.navigateByUrl(target);
  }
}
