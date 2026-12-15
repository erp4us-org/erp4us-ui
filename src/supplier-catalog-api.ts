import { readBoundedJson } from './bounded-json';

// Supplier catalogue bindings (master-data v1). Bindings are immutable.
export const supplierCatalogImportGrant = 'master-data.supplier-catalog.import';
export const articleReadGrant = 'master-data.article.read';
export const maxBindings = 20;
export const articleSku = /^[A-Z0-9-]{1,32}$/;
const uuid =
  /^(?!0{8}-0{4}-0{4}-0{4}-0{12}$)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface BoundArticle {
  id: string;
  sku: string;
  name: string;
}

export type ArticleLookup =
  | { kind: 'found'; article: BoundArticle }
  | { kind: 'missing' | 'denied' | 'invalid' | 'unavailable' };

export type BindingImport =
  | { kind: 'recorded' }
  | {
      kind: 'conflict' | 'rejected' | 'not-found' | 'denied' | 'unavailable';
    };

export interface Binding {
  supplierId: string;
  value: string;
  articleId: string;
}

const options = (signal: AbortSignal) =>
  ({
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  }) satisfies RequestInit;

export async function findArticleBySku(
  sku: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ArticleLookup> {
  if (!articleSku.test(sku)) return { kind: 'invalid' };
  try {
    const response = await fetch(
      `/v1/articles:find-by-sku?${new URLSearchParams({ sku })}`,
      { ...options(signal), headers },
    );
    if (response.status === 200) {
      const body = await readBoundedJson(response, 64 * 1024);
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return { kind: 'unavailable' };
      const { id, sku: found, name } = body as Record<string, unknown>;
      // Only the exact, case-sensitive SKU identifies the Article.
      return typeof id === 'string' &&
        uuid.test(id) &&
        found === sku &&
        typeof name === 'string' &&
        name.length > 0
        ? { kind: 'found', article: { id, sku, name } }
        : { kind: 'unavailable' };
    }
    await response.body?.cancel();
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 400) return { kind: 'invalid' };
  } catch {
    // Network failures and invalid bodies stay unavailable.
  }
  return { kind: 'unavailable' };
}

export async function importSupplierBindings(
  bindings: Binding[],
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<BindingImport> {
  if (
    bindings.length < 1 ||
    bindings.length > maxBindings ||
    bindings.some(
      ({ supplierId, articleId }) =>
        !uuid.test(supplierId) || !uuid.test(articleId),
    )
  )
    return { kind: 'rejected' };
  try {
    const response = await fetch('/v1/supplier-catalog:import', {
      ...options(signal),
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ bindings }),
    });
    await response.body?.cancel();
    switch (response.status) {
      case 204:
        return { kind: 'recorded' };
      case 409:
        return { kind: 'conflict' };
      case 404:
        return { kind: 'not-found' };
      case 401:
      case 403:
        return { kind: 'denied' };
      case 400:
      case 413:
      case 415:
      case 422:
        return { kind: 'rejected' };
    }
  } catch {
    // Unknown outcome: the operator can retry; identical retries do not write.
  }
  return { kind: 'unavailable' };
}
