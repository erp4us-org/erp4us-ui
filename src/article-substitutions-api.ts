import { isArticleId, validSku } from './article-api';
import {
  decodeArticleMatches,
  articleSearchEvidence,
} from './article-search-api';
import { lifecycles } from './article-pim';
import { pimRequest, type PimRead } from './article-pim-editor';
import { readBoundedJson } from './bounded-json';

export const substitutionRead = 'master-data.article-substitution.read';
export const substitutionWrite = 'master-data.article-substitution.write';
const relationLimit = 100;

export type Replacement = { id: string; sku: string; name: string };
export type Substitution = {
  article: Replacement;
  revision: number;
  status: 'approved' | 'withdrawn';
  preferred: boolean;
  usable: boolean;
  reason: string;
  applicability: string;
  from: string;
  until: string;
};
export type Substitutions = {
  outgoing: Substitution[];
  incoming: Substitution[];
  needsReplacement: boolean;
  incomingTruncated: boolean;
  outgoingAtLimit: boolean;
  recommendation: Replacement | undefined;
};

function record(raw: unknown) {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function decodeRelation(
  raw: unknown,
  subject: string,
  incoming: boolean,
): Substitution | null {
  const { substitution, article, usable_now } = record(raw);
  const { id, sku, name, lifecycle } = record(article);
  const {
    replaced_article_id,
    replacement_article_id,
    revision,
    status,
    preferred,
    reason,
    applicability,
    valid_from,
    valid_until,
  } = record(substitution);
  if (
    typeof id !== 'string' ||
    !isArticleId(id) ||
    id === subject ||
    typeof sku !== 'string' ||
    !validSku(sku) ||
    typeof name !== 'string' ||
    !name.trim() ||
    [...name].length > 120 ||
    !lifecycles.some((value) => lifecycle === value) ||
    replaced_article_id !== (incoming ? id : subject) ||
    replacement_article_id !== (incoming ? subject : id) ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    (status !== 'approved' && status !== 'withdrawn') ||
    typeof preferred !== 'boolean' ||
    typeof usable_now !== 'boolean' ||
    typeof reason !== 'string' ||
    (applicability != null && typeof applicability !== 'string') ||
    (valid_from != null && typeof valid_from !== 'string') ||
    (valid_until != null && typeof valid_until !== 'string')
  )
    return null;
  return {
    article: { id, sku, name },
    revision,
    status,
    preferred,
    usable: usable_now,
    reason,
    applicability: applicability ?? '',
    from: valid_from ?? '',
    until: valid_until ?? '',
  };
}

export async function readSubstitutions(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PimRead<Substitutions>> {
  try {
    const response = await fetch(
      `/v1/articles/${id}/substitutions?include_withdrawn=true`,
      pimRequest(headers, signal),
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (!response.ok) return { kind: 'unavailable' };
    // The pinned owner returns up to 100 rows in each direction, including
    // withdrawn rows, with up to 1,000 Unicode characters of notes per row.
    const payload = await readBoundedJson(response, 1024 * 1024);
    const {
      article_id,
      replaced_by,
      replaces,
      recommendation,
      needs_replacement,
      replaces_truncated,
    } = record(payload);
    if (
      article_id !== id ||
      !Array.isArray(replaced_by) ||
      !Array.isArray(replaces) ||
      replaced_by.length > relationLimit ||
      replaces.length > relationLimit ||
      typeof needs_replacement !== 'boolean' ||
      typeof replaces_truncated !== 'boolean'
    )
      return { kind: 'unavailable' };
    const outgoing: Substitution[] = [];
    const incoming: Substitution[] = [];
    for (const [source, target, reverse] of [
      [replaced_by, outgoing, false],
      [replaces, incoming, true],
    ] as const) {
      for (const raw of source) {
        const relation = decodeRelation(raw, id, reverse);
        if (
          !relation ||
          target.some(({ article }) => article.id === relation.article.id)
        )
          return { kind: 'unavailable' };
        target.push(relation);
      }
    }
    const recommended = outgoing.find(
      ({ article, usable }) =>
        usable && article.id === record(recommendation)['article_id'],
    )?.article;
    if (recommendation != null && !recommended) return { kind: 'unavailable' };
    return {
      kind: 'ready',
      value: {
        outgoing,
        incoming,
        needsReplacement: needs_replacement,
        incomingTruncated: replaces_truncated,
        outgoingAtLimit: replaced_by.length === relationLimit,
        recommendation: recommended,
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}

export async function findReplacement(
  sku: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PimRead<Replacement | null>> {
  const filter = { kind: 'sku', value: sku } as const;
  try {
    const response = await fetch(
      articleSearchEvidence(filter),
      pimRequest(headers, signal),
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'ready', value: null };
    if (response.status !== 200) return { kind: 'unavailable' };
    const value = await readBoundedJson(response, 16 * 1024);
    const raw = record(value);
    if (
      raw['tenant_id'] !== headers['X-Erp4us-Tenant'] ||
      raw['organization_id'] !== headers['X-Erp4us-Organization']
    )
      return { kind: 'unavailable' };
    const match = decodeArticleMatches(value, filter)?.matches[0];
    return match ? { kind: 'ready', value: match } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}
