import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Article } from './article-api';
import type { ArticleQuery } from './article-query';
import { Preferences } from './preferences';

@Component({
  selector: 'erp-article-search-evidence',
  imports: [RouterLink],
  template: `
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
    @if (filter(); as query) {
      <dl class="entity-details">
        <dt>{{ t()('articleSearchFilter') }}</dt>
        <dd>{{ t()(query.kind === 'sku' ? 'sku' : 'name') }}</dd>
        <dt>{{ t()('articleSearchValue') }}</dt>
        <dd>{{ query.value }}</dd>
        <dt>{{ t()('articleSearchScope') }}</dt>
        <dd>{{ scopeLabel() }}</dd>
      </dl>
    }
  `,
  styles: `
    .result-links {
      padding-inline-start: var(--space-4);
      font-weight: 600;
    }

    .entity-details {
      overflow-wrap: anywhere;
    }
  `,
})
export class ArticleSearchEvidence {
  protected readonly t = inject(Preferences).t;
  readonly matches = input.required<readonly Article[]>();
  readonly hasMore = input.required<boolean>();
  readonly filter = input.required<ArticleQuery | null>();
  readonly scopeLabel = input.required<string>();
}
