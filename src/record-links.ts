import { isArticleId } from './article-api';

interface RecordScope {
  tenant_id: string;
  organization_id: string;
}

export function recordScopeQuery(scope: RecordScope | undefined) {
  return scope
    ? { tenant: scope.tenant_id, organization: scope.organization_id }
    : undefined;
}

interface ScopeParameters {
  has(name: string): boolean;
  getAll(name: string): string[];
}

export function recordLinkScope(params: ScopeParameters) {
  if (!params.has('tenant') && !params.has('organization')) return null;
  const [tenant, ...otherTenants] = params.getAll('tenant');
  const [organization, ...otherOrganizations] = params.getAll('organization');
  return tenant &&
    organization &&
    !otherTenants.length &&
    !otherOrganizations.length &&
    isArticleId(tenant) &&
    isArticleId(organization)
    ? { tenant, organization }
    : 'invalid';
}

export function recordReturnTarget(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 240) return null;
  if (
    [
      '/products',
      '/products/search-by-name',
      '/search',
      '/sales/orders',
    ].includes(value)
  )
    return value;
  const [path, query, ...extra] = value.split('?');
  if (extra.length) return null;
  const segments = path.split('/');
  const article =
    segments.length === 3 &&
    segments[0] === '' &&
    segments[1] === 'products' &&
    isArticleId(segments[2]);
  const reservation =
    segments.length === 6 &&
    segments[0] === '' &&
    segments[1] === 'sales' &&
    segments[2] === 'orders' &&
    isArticleId(segments[3]) &&
    segments[4] === 'reservations' &&
    isArticleId(segments[5]);
  if (!article && !reservation) return null;
  if (query === undefined) return path;
  const params = new URLSearchParams(query);
  const scope = recordLinkScope(params);
  if (!scope || scope === 'invalid' || params.size !== 2) return null;
  return `${path}?${new URLSearchParams(scope)}`;
}
