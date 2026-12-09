import { isArticleId, type Article } from './article-api';
import type { ArticleQuery } from './article-query';

export function articleSearchPath(kind: ArticleQuery['kind']): string {
  return `/v1/articles:find-by-${kind}`;
}

export function articleSearchEvidence(filter: ArticleQuery): string {
  return `${articleSearchPath(filter.kind)}?${new URLSearchParams({ [filter.kind]: filter.value })}`;
}

export function decodeArticleMatches(
  value: unknown,
  filter: ArticleQuery,
): { matches: Article[]; hasMore: boolean } | null {
  if (filter.kind === 'sku') {
    const article = decodeArticle(value);
    return article?.sku === filter.value
      ? { matches: [article], hasMore: false }
      : null;
  }
  if (
    !value ||
    typeof value !== 'object' ||
    !('matches' in value) ||
    !Array.isArray(value.matches) ||
    value.matches.length > 5 ||
    !('hasMore' in value) ||
    typeof value.hasMore !== 'boolean' ||
    (value.hasMore && value.matches.length !== 5)
  )
    return null;

  const matches: Article[] = [];
  for (const candidate of value.matches) {
    const article = decodeArticle(candidate);
    const previous = matches.at(-1);
    if (
      !article ||
      article.name !== filter.value ||
      (previous && previous.sku >= article.sku) ||
      matches.some((item) => item.id.toLowerCase() === article.id.toLowerCase())
    )
      return null;
    matches.push(article);
  }
  return { matches, hasMore: value.hasMore };
}

export function decodeArticle(value: unknown): Article | null {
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
