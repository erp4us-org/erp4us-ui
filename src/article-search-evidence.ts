import { Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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
            @if (evidenceCurrent()) {
              <a
                [attr.href]="'/products/' + article.id"
                (click)="openEvidence($event, article.id)"
                (auxclick)="openEvidence($event, article.id)"
              >
                {{ article.sku }} — {{ article.name }}
              </a>
            } @else {
              <a [routerLink]="['/products', article.id]">
                {{ article.sku }} — {{ article.name }}
              </a>
            }
            @if (literalQuery() !== null) {
              <span> ({{ t()('revision') }} {{ article.revision }})</span>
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
  protected readonly t = inject(Preferences).t;
  readonly matches = input.required<readonly Article[]>();
  readonly hasMore = input.required<boolean>();
  readonly filter = input.required<ArticleQuery | null>();
  readonly scopeLabel = input.required<string>();
  readonly literalQuery = input<string | null>(null);
  readonly evidenceCurrent = input<() => boolean>();

  protected openEvidence(event: MouseEvent, id: string) {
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
    void this.router.navigate(['/products', id]);
  }
}
