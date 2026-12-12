import { decodeArticle, type Article } from './article-api';
import { readBoundedJson } from './bounded-json';

export type CatalogFilter =
  | { kind: 'browse'; skuPrefix: string; name: string }
  | { kind: 'search'; query: string };

export type ArticleSort = 'relevance' | 'sku' | 'name';
export type ArticlePosition = Pick<Article, 'sku' | 'name'>;

export type CatalogPage = {
  items: Article[];
  next: ArticlePosition | null;
  truncated: boolean;
  legacy?: true;
};

const pageSize = 20;
type CatalogResult =
  | { page: CatalogPage }
  | {
      error:
        | 'invalid'
        | 'denied'
        | 'unavailable'
        | 'listUnavailable'
        | 'catalogSortUnavailable';
    };

export async function readArticleCatalog(
  filter: CatalogFilter,
  after: ArticlePosition | null,
  sort: ArticleSort,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<CatalogResult> {
  const search = filter.kind === 'search';
  const params = new URLSearchParams({ limit: String(pageSize) });
  if (filter.kind === 'browse') {
    if (filter.skuPrefix) params.set('sku_prefix', filter.skuPrefix);
    if (filter.name) params.set('name', filter.name);
    if (sort === 'name') params.set('sort', sort);
    if (after) {
      params.set('after', after.sku);
      if (sort === 'name') params.set('after_name', after.name);
    }
  }
  try {
    const options = {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    } satisfies RequestInit;
    const post = (path: string, body: object) =>
      fetch(path, {
        ...options,
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    let response = search
      ? await post('/v1/articles:search-page', {
          query: filter.query,
          sort,
          limit: pageSize,
          after,
        })
      : await fetch(`/v1/articles?${params}`, { ...options, headers });
    const legacy =
      search && !after && (response.status === 404 || response.status === 405);
    if (legacy)
      response = await post('/v1/articles:search', {
        query: filter.query,
        limit: pageSize,
      });
    if (response.status === 401 || response.status === 403)
      return { error: 'denied' };
    if (!search && sort === 'name' && response.status === 400)
      return { error: 'catalogSortUnavailable' };
    if (response.status === 400 || response.status === 422)
      return { error: 'invalid' };
    if (response.status === 404 || response.status === 405)
      return { error: 'listUnavailable' };
    if (response.status !== 200) return { error: 'unavailable' };
    const value = await readBoundedJson(response, 64 * 1024);
    const page =
      search && !legacy
        ? decodeArticleSearchPage(
            value,
            pageSize,
            after,
            (raw) => scopedArticle(raw, headers),
            false,
          )
        : decodeCatalogPage(value, filter, after, sort, headers);
    return page ? { page } : { error: 'unavailable' };
  } catch {
    return { error: 'unavailable' };
  }
}

function scopedArticle(
  value: unknown,
  headers: Record<string, string>,
): Article | null {
  const article = decodeArticle(value);
  if (!article || !value || typeof value !== 'object') return null;
  if (
    ('tenant_id' in value && value.tenant_id !== headers['X-Erp4us-Tenant']) ||
    ('organization_id' in value &&
      value.organization_id !== headers['X-Erp4us-Organization'])
  )
    return null;
  return article;
}

export function decodeArticleSearchPage<T extends Article>(
  value: unknown,
  limit: number,
  after: ArticlePosition | null,
  decode: (candidate: unknown) => T | null,
  allowTruncated: boolean,
): { items: T[]; next: ArticlePosition | null; truncated: boolean } | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('items' in value) ||
    !Array.isArray(value.items) ||
    value.items.length > limit ||
    !('truncated' in value) ||
    typeof value.truncated !== 'boolean' ||
    (value.truncated && !allowTruncated) ||
    !('next_after' in value)
  )
    return null;
  const items: T[] = [];
  for (const raw of value.items) {
    const article = decode(raw);
    if (
      !article ||
      items.some(
        ({ id, sku }) =>
          id.toLowerCase() === article.id.toLowerCase() || sku === article.sku,
      )
    )
      return null;
    items.push(article);
  }
  const { next_after: position, truncated } = value;
  if (position === null) return { items, next: null, truncated };
  const last = items.at(-1);
  if (
    !position ||
    typeof position !== 'object' ||
    !('sku' in position) ||
    !('name' in position) ||
    !last ||
    items.length !== limit ||
    position.sku !== last.sku ||
    position.name !== last.name ||
    (after?.sku === last.sku && after.name === last.name)
  )
    return null;
  return { items, next: { sku: last.sku, name: last.name }, truncated };
}

function decodeCatalogPage(
  value: unknown,
  filter: CatalogFilter,
  after: ArticlePosition | null,
  sort: ArticleSort,
  headers: Record<string, string>,
): CatalogPage | null {
  if (!value || typeof value !== 'object') return null;
  let candidates: unknown;
  let next: unknown = null;
  let truncated = false;
  if (filter.kind === 'search') {
    if (!('matches' in value) || !('truncated' in value)) return null;
    if (typeof value.truncated !== 'boolean') return null;
    candidates = value.matches;
    truncated = value.truncated;
  } else {
    if (!('items' in value) || !('next_after' in value)) return null;
    candidates = value.items;
    next = value.next_after;
  }
  if (!Array.isArray(candidates) || candidates.length > pageSize) return null;
  const items: Article[] = [];
  const seen = new Set<string>();
  const skus = new Set<string>();
  let lastSku = after?.sku ?? '';
  for (const candidate of candidates) {
    const article = scopedArticle(candidate, headers);
    if (!article || seen.has(article.id.toLowerCase()) || skus.has(article.sku))
      return null;
    if (
      filter.kind === 'browse' &&
      ((sort !== 'name' && article.sku <= lastSku) ||
        (article.sku === after?.sku && article.name === after.name) ||
        !article.sku.startsWith(filter.skuPrefix) ||
        (filter.name && article.name !== filter.name))
    )
      return null;
    lastSku = article.sku;
    seen.add(article.id.toLowerCase());
    skus.add(article.sku);
    items.push(article);
  }
  if (next === null)
    return filter.kind === 'search'
      ? { items, next, truncated, legacy: true }
      : { items, next, truncated };
  const last = items.at(-1);
  return typeof next === 'string' &&
    last &&
    next === last.sku &&
    items.length === pageSize
    ? { items, next: { sku: last.sku, name: last.name }, truncated }
    : null;
}
