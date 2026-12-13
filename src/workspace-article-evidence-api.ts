import { decodeArticle, isArticleId, type Article } from './article-api';
import type { Message } from './messages';
import {
  matchesScope,
  requestWorkspaceGoal,
  type WorkspaceIntentScope,
} from './workspace-intent-api';

const coverageMessages = {
  complete: 'articleEvidenceComplete',
  incomplete: 'articleEvidenceIncomplete',
  disabled: 'articleEvidenceDisabled',
  unavailable: 'articleEvidenceUnavailable',
} as const satisfies Record<string, Message>;

type ClassicResult = { matches: Article[]; truncated: boolean };
type EvidenceReference = {
  id: string;
  revision: number;
  observedAt: string;
};
type EvidencePreview = {
  classic: ClassicResult;
  coverage: (typeof coverageMessages)[keyof typeof coverageMessages];
  references: EvidenceReference[];
};
export type ArticleEvidenceResult =
  { preview: EvidencePreview } | { message: Message };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodeClassic(
  value: unknown,
  scope: WorkspaceIntentScope,
): ClassicResult | null {
  if (
    !isRecord(value) ||
    !matchesScope(value, scope) ||
    value['source'] !== 'deterministic' ||
    value['evidence'] !== '/v1/articles:search'
  )
    return null;
  const { kind, data } = value;
  if (kind === 'no_match' && data === undefined)
    return { matches: [], truncated: false };
  if (kind !== 'answer' || !isRecord(data) || !matchesScope(data, scope))
    return null;
  const { matches, truncated } = data;
  if (
    !Array.isArray(matches) ||
    matches.length > 10 ||
    typeof truncated !== 'boolean' ||
    (!matches.length && !truncated)
  )
    return null;
  const articles: Article[] = [];
  for (const match of matches) {
    const article = decodeArticle(match);
    if (
      !article ||
      !matchesScope(match, scope) ||
      articles.some(({ id }) => id.toLowerCase() === article.id.toLowerCase())
    )
      return null;
    articles.push(article);
  }
  return { matches: articles, truncated };
}

function decodeReference(
  value: unknown,
  scope: WorkspaceIntentScope,
): EvidenceReference | null {
  if (!isRecord(value) || !matchesScope(value, scope)) return null;
  const {
    article_id: id,
    revision,
    source,
    profile,
    observed_at_unix_seconds: observed,
  } = value;
  if (
    (profile !== 'catalog' && profile !== 'service_parts') ||
    typeof id !== 'string' ||
    !isArticleId(id) ||
    id !== id.toLowerCase() ||
    id === '00000000-0000-0000-0000-000000000000' ||
    source !== `/v1/articles/${id}` ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 0xffffffff ||
    typeof observed !== 'number' ||
    !Number.isSafeInteger(observed) ||
    observed < 0 ||
    observed > 253402300799
  )
    return null;
  return { id, revision, observedAt: new Date(observed * 1000).toISOString() };
}

function decodePreview(
  value: unknown,
  scope: WorkspaceIntentScope,
): EvidencePreview | null {
  if (
    !isRecord(value) ||
    !matchesScope(value, scope) ||
    value['kind'] !== 'article_evidence'
  )
    return null;
  const { classical, retrieval } = value;
  const classic = decodeClassic(classical, scope);
  if (!classic || !isRecord(retrieval) || !matchesScope(retrieval, scope))
    return null;
  const { coverage, items } = retrieval;
  if (
    (coverage !== 'complete' &&
      coverage !== 'incomplete' &&
      coverage !== 'disabled' &&
      coverage !== 'unavailable') ||
    !Array.isArray(items) ||
    items.length > 5 ||
    ((coverage === 'disabled' || coverage === 'unavailable') && items.length)
  )
    return null;
  const references: EvidenceReference[] = [];
  for (const item of items) {
    const reference = decodeReference(item, scope);
    if (
      !reference ||
      references.some(
        ({ id, revision }) =>
          id === reference.id && revision === reference.revision,
      )
    )
      return null;
    references.push(reference);
  }
  return { classic, coverage: coverageMessages[coverage], references };
}

export async function readWorkspaceArticleEvidence(
  query: string,
  scope: WorkspaceIntentScope,
  headers: Record<string, string>,
  signal: AbortSignal,
  isCurrent: () => boolean,
): Promise<ArticleEvidenceResult> {
  const result = await requestWorkspaceGoal(
    'article-evidence',
    { text: query, mode: 'article_evidence_v1', allow_model: false },
    headers,
    signal,
    isCurrent,
  );
  if ('value' in result) {
    const preview = decodePreview(result.value, scope);
    return preview ? { preview } : { message: 'articleEvidenceInvalid' };
  }
  if ('message' in result) {
    if (result.message === 'pilotInvalidEvidence')
      return { message: 'articleEvidenceInvalid' };
    if (result.message === 'pilotTimeout') return result;
    return { message: 'articleEvidenceRequestUnavailable' };
  }
  if (result.status === 401 || result.status === 403)
    return { message: 'articleSearchDenied' };
  if (result.status === 413 || result.status === 422)
    return { message: 'articleSearchInvalid' };
  return { message: 'articleEvidenceRequestUnavailable' };
}
