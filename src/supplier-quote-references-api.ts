import {
  articleSearchEvidence,
  decodeArticleMatches,
} from './article-search-api';
import type { ArticleQuery } from './article-query';
import { readBoundedJson } from './bounded-json';
import { readPriceSuppliers } from './supplier-prices-api';

export async function lookupQuoteArticle(
  filter: ArticleQuery,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  try {
    const response = await fetch(articleSearchEvidence(filter), {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' } as const;
    if (response.status === 404 && filter.kind === 'sku')
      return { kind: 'unknown' } as const;
    if (response.status !== 200) return { kind: 'failed' } as const;
    const data = await readBoundedJson(response, 4096);
    if (
      filter.kind === 'sku' &&
      (!data ||
        typeof data !== 'object' ||
        !('tenant_id' in data) ||
        data.tenant_id !== headers['X-Erp4us-Tenant'] ||
        !('organization_id' in data) ||
        data.organization_id !== headers['X-Erp4us-Organization'])
    )
      return { kind: 'failed' } as const;
    const result = decodeArticleMatches(data, filter);
    return result
      ? { kind: 'ready' as const, ...result }
      : { kind: 'failed' as const };
  } catch {
    return { kind: 'failed' } as const;
  }
}

export async function lookupQuoteSuppliers(
  filter: { kind: 'code' | 'name'; value: string },
  headers: Record<string, string>,
  signal: AbortSignal,
  after: string | null,
) {
  const page = await readPriceSuppliers(headers, signal, after);
  if (page.kind !== 'ready') return page;
  const matches = page.items.filter(
    (item) => item[filter.kind] === filter.value,
  );
  // The list is ordered lexically by code; no later page can match once
  // the cursor has reached the requested code.
  const next =
    filter.kind === 'code' && page.next && page.next >= filter.value
      ? null
      : page.next;
  return {
    kind: 'ready' as const,
    matches,
    next,
    empty: !after && page.items.length === 0,
  };
}
