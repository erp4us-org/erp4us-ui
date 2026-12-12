import { decodeArticle, type Article } from './article-api';
import { readBoundedJson } from './bounded-json';

export type CatalogFilter =
  | { kind: 'browse'; skuPrefix: string; name: string }
  | { kind: 'search'; query: string };

export type CatalogPage = {
  items: Article[];
  next: string | null;
  truncated: boolean;
};

const pageSize = 20;

export async function readArticleCatalog(
  filter: CatalogFilter,
  after: string | null,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<
  | { page: CatalogPage }
  | { error: 'invalid' | 'denied' | 'unavailable' | 'listUnavailable' }
> {
  const search = filter.kind === 'search';
  const params = new URLSearchParams({ limit: String(pageSize) });
  if (filter.kind === 'browse') {
    if (filter.skuPrefix) params.set('sku_prefix', filter.skuPrefix);
    if (filter.name) params.set('name', filter.name);
    if (after) params.set('after', after);
  }
  try {
    const response = await fetch(
      search ? '/v1/articles:search' : `/v1/articles?${params}`,
      {
        method: search ? 'POST' : 'GET',
        headers: search
          ? { ...headers, 'Content-Type': 'application/json' }
          : headers,
        body: search
          ? JSON.stringify({ query: filter.query, limit: pageSize })
          : undefined,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      },
    );
    if (response.status === 401 || response.status === 403)
      return { error: 'denied' };
    if (response.status === 400 || response.status === 422)
      return { error: 'invalid' };
    if (response.status === 404 || response.status === 405)
      return { error: 'listUnavailable' };
    if (response.status !== 200) return { error: 'unavailable' };
    const value = await readBoundedJson(response, 64 * 1024);
    const page = decodePage(value, filter, after, headers);
    return page ? { page } : { error: 'unavailable' };
  } catch {
    return { error: 'unavailable' };
  }
}

function decodePage(
  value: unknown,
  filter: CatalogFilter,
  after: string | null,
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
  let lastSku = after ?? '';
  for (const candidate of candidates) {
    const article = decodeArticle(candidate);
    if (!article || seen.has(article.id.toLowerCase()) || skus.has(article.sku))
      return null;
    if (
      ('tenant_id' in candidate &&
        candidate.tenant_id !== headers['X-Erp4us-Tenant']) ||
      ('organization_id' in candidate &&
        candidate.organization_id !== headers['X-Erp4us-Organization'])
    )
      return null;
    if (
      filter.kind === 'browse' &&
      (article.sku <= lastSku ||
        !article.sku.startsWith(filter.skuPrefix) ||
        (filter.name && article.name !== filter.name))
    )
      return null;
    lastSku = article.sku;
    seen.add(article.id.toLowerCase());
    skus.add(article.sku);
    items.push(article);
  }
  if (next === null) return { items, next, truncated };
  return typeof next === 'string' &&
    next === lastSku &&
    items.length === pageSize
    ? { items, next, truncated }
    : null;
}
