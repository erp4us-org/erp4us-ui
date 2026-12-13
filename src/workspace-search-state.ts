import type { ArticleSort, PimFilters } from './article-catalog-api';
import { lifecycles } from './article-pim';
import type { PartnerRole, PartnerSort } from './partner-api';

export const extendedSearchRoute = '/search/results';
export const searchCategories = ['all', 'articles', 'partners'] as const;
export type SearchCategory = (typeof searchCategories)[number];
export interface ArticleSearchSelection {
  query: string;
  filters: PimFilters;
  sort: ArticleSort;
}
export interface PartnerSearchSelection {
  text: string;
  role: PartnerRole | '';
  sort: PartnerSort;
}

export function catalogSearchTerm(value: string) {
  const query = value.trim();
  return [...query].length <= 120 &&
    !/\p{Cc}/u.test(value) &&
    /[\p{L}\p{N}]/u.test(query)
    ? query
    : null;
}

// Only compact catalog keywords and SKU-shaped references can be replayed.
// Phrases, prompts, addresses and token-shaped strings stay in memory.
export function bookmarkSearchTerm(query: string) {
  if (query.trim() !== query) return null;
  return /^(?:\p{L}[\p{Ll}\p{M}]{0,23})$/u.test(query) ||
    /^(?=[a-z\d-]{3,24}$)(?=[a-z\d-]*\d)[a-z]{1,6}(?:-[a-z\d]{1,8}){1,2}$/i.test(
      query,
    )
    ? query
    : null;
}

type SearchParams =
  | Pick<URLSearchParams, 'get' | 'getAll' | 'keys'>
  | {
      get(key: string): string | null;
      getAll(key: string): string[];
      readonly keys: readonly string[];
    };

export function parseSearchOptions(params: SearchParams) {
  const allowed = [
    'tenant',
    'organization',
    'q',
    'type',
    'lifecycle',
    'preferred',
    'articleSort',
    'role',
    'partnerSort',
  ];
  const keys =
    typeof params.keys === 'function' ? [...params.keys()] : params.keys;
  if (
    keys.some(
      (key) => !allowed.includes(key) || params.getAll(key).length !== 1,
    )
  )
    return null;

  const query = params.get('q');
  const type = params.get('type') ?? 'all';
  const lifecycle = params.get('lifecycle');
  const preferred = params.get('preferred');
  const articleSort = params.get('articleSort') ?? 'relevance';
  const role = params.get('role');
  const partnerSort = params.get('partnerSort') ?? 'code';
  const category = searchCategories.find((candidate) => candidate === type);
  const lifecycleFilter = lifecycles.find(
    (candidate) => candidate === lifecycle,
  );
  if (
    (query !== null && !bookmarkSearchTerm(query)) ||
    !category ||
    (lifecycle !== null && !lifecycleFilter) ||
    (preferred !== null && preferred !== 'yes' && preferred !== 'no') ||
    (articleSort !== 'relevance' &&
      articleSort !== 'sku' &&
      articleSort !== 'name') ||
    (role !== null && role !== 'customer' && role !== 'supplier') ||
    (partnerSort !== 'code' && partnerSort !== 'name')
  )
    return null;

  const article: Omit<ArticleSearchSelection, 'query'> = {
    filters: {
      lifecycle: lifecycleFilter,
      preferred: preferred === null ? undefined : preferred === 'yes',
    },
    sort: articleSort,
  };
  const partner: Omit<PartnerSearchSelection, 'text'> = {
    role: role ?? '',
    sort: partnerSort,
  };
  return { query, category, article, partner };
}

export function searchOptionParams(
  options: NonNullable<ReturnType<typeof parseSearchOptions>>,
) {
  const { query, category, article, partner } = options;
  const { lifecycle, preferred } = article.filters;
  return {
    ...(query ? { q: query } : {}),
    ...(category !== 'all' ? { type: category } : {}),
    ...(lifecycle ? { lifecycle } : {}),
    ...(preferred !== undefined ? { preferred: preferred ? 'yes' : 'no' } : {}),
    ...(article.sort !== 'relevance' ? { articleSort: article.sort } : {}),
    ...(partner.role ? { role: partner.role } : {}),
    ...(partner.sort !== 'code' ? { partnerSort: partner.sort } : {}),
  };
}
