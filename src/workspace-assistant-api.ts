import { isArticleId } from './article-api';
import { articleSearchEvidence } from './article-search-api';
import type { Message } from './messages';
import { partnerRead, partnersRoute } from './partner-api';
import {
  matchesScope,
  requestWorkspaceGoal,
  type WorkspaceIntentScope,
} from './workspace-intent-api';

type Grant = WorkspaceIntentScope & { permissions: readonly string[] };
type Catalog = '/products' | typeof partnersRoute;
type Reference = { id: string; code: string; name: string };
type Evidence = {
  catalog: Catalog;
  outcome: 'found' | 'no_match' | 'no_evidence' | 'rejected';
  records: Reference[];
  truncated: boolean;
};
export type AssistantResult =
  | { kind: 'notice'; message: Message }
  | { kind: 'deterministic'; evidence: Evidence[] }
  | { kind: 'model'; answer: string | null; evidence: Evidence[] };

const articleGrant = 'master-data.article.read';
const articleSearch = '/v1/articles:search';
const partnerSearch = '/v1/partners:search';
const clarifications: Readonly<Record<string, Message | undefined>> = {
  unsupported: 'assistantUnsupported',
  reorder: 'assistantUnsupported',
  article_filter: 'pilotArticleFilter',
  partner_filter: 'assistantUnsupported',
  threshold: 'assistantUnsupported',
  warehouse: 'assistantUnsupported',
  planned_purchase_line: 'assistantUnsupported',
  quote_terms: 'assistantUnsupported',
  quote_unavailable: 'assistantUnsupported',
  model_disabled: 'pilotModelDisabled',
  model_unavailable: 'pilotModelUnavailable',
  model_timed_out: 'pilotModelTimeout',
  model_budget: 'assistantBudget',
  model_invalid: 'assistantInvalid',
  assistant_limit: 'assistantLimit',
};
const httpNotices: Readonly<Record<number, Message | undefined>> = {
  400: 'assistantInputInvalid',
  401: 'pilotDenied',
  403: 'pilotDenied',
  404: 'pilotRouteUnavailable',
  405: 'pilotRouteUnavailable',
  408: 'pilotTimeout',
  413: 'assistantInputInvalid',
  415: 'assistantInvalid',
  422: 'assistantInputInvalid',
  429: 'pilotBusy',
  504: 'pilotTimeout',
};

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validAssistantQuestion(text: string): boolean {
  return (
    !!text.trim() &&
    !/\p{Cc}/u.test(text) &&
    new TextEncoder().encode(text).length <= 600
  );
}

// Evidence transport paths are never used as browser links. Only validated
// owner record references become existing, independently authorized routes.
function decodeEvidence(
  path: string,
  outcome: Evidence['outcome'],
  data: unknown,
  truncated: boolean,
  grant: Grant,
  tool?: string,
): Evidence | null {
  const search = path === articleSearch || path === partnerSearch;
  const [base, params] = path.split('?', 2);
  const exactField =
    base === '/v1/articles:find-by-sku'
      ? 'sku'
      : base === '/v1/articles:find-by-name'
        ? 'name'
        : null;
  const exactValue = exactField && new URLSearchParams(params).get(exactField);
  const pathId = /^\/v1\/(?:articles|partners)\/([0-9a-f-]+)$/.exec(path)?.[1];
  const partner = path === partnerSearch || path.startsWith('/v1/partners/');
  if (!grant.permissions.includes(partner ? partnerRead : articleGrant))
    return null;
  const expectedTool =
    path === articleSearch
      ? 'article_search'
      : path === partnerSearch
        ? 'partner_search'
        : exactField === 'sku'
          ? 'article_by_sku'
          : partner
            ? 'partner_get'
            : 'article_get';
  if (
    (tool && (tool !== expectedTool || exactField === 'name')) ||
    (!search &&
      !(pathId && isArticleId(pathId) && tool) &&
      !(
        exactField &&
        exactValue &&
        path === articleSearchEvidence({ kind: exactField, value: exactValue })
      ))
  )
    return null;

  const catalog = partner ? partnersRoute : '/products';
  if (outcome !== 'found' || (truncated && data === null))
    return data === null ? { catalog, outcome, records: [], truncated } : null;
  const multiple = search || exactField === 'name';
  const rows = multiple && record(data) ? data['matches'] : [data];
  if (
    !Array.isArray(rows) ||
    rows.length > 12 ||
    !matchesScope(data, grant, !tool && exactField === 'sku')
  )
    return null;
  const records: Reference[] = [];
  for (const row of rows) {
    if (
      !record(row) ||
      !matchesScope(row, grant, !tool && exactField === 'sku')
    )
      return null;
    const { id, name } = row;
    const code = row[partner ? 'code' : 'sku'];
    if (
      typeof id !== 'string' ||
      !isArticleId(id) ||
      typeof name !== 'string' ||
      !name.trim() ||
      Array.from(name).length > 200 ||
      typeof code !== 'string' ||
      !/^[A-Z0-9-]{1,32}$/.test(code) ||
      (pathId && id !== pathId) ||
      (exactField === 'sku' && code !== exactValue) ||
      (exactField === 'name' && name !== exactValue) ||
      records.some((entry) => entry.id === id)
    )
      return null;
    records.push({ id, name, code });
  }
  const limited =
    truncated ||
    (record(data) && (data['truncated'] === true || data['hasMore'] === true));
  return {
    catalog,
    outcome: !records.length && !limited ? 'no_match' : outcome,
    records,
    truncated: limited,
  };
}

function decodeStep(value: unknown, grant: Grant): Evidence | null {
  if (!record(value)) return null;
  const { tool, evidence, data, data_truncated: truncated, outcome } = value;
  if (
    typeof tool !== 'string' ||
    typeof evidence !== 'string' ||
    typeof truncated !== 'boolean' ||
    (outcome !== 'found' &&
      outcome !== 'no_match' &&
      outcome !== 'no_evidence' &&
      outcome !== 'rejected')
  )
    return null;
  // The Registry emits an empty evidence path when an owner rejects search.
  if (
    outcome === 'rejected' &&
    evidence === '' &&
    data === null &&
    (tool === 'article_search' || tool === 'partner_search')
  )
    return decodeEvidence(
      tool === 'article_search' ? articleSearch : partnerSearch,
      outcome,
      data,
      truncated,
      grant,
      tool,
    );
  return decodeEvidence(evidence, outcome, data, truncated, grant, tool);
}

function decodeAnswer(value: unknown, grant: Grant): AssistantResult {
  const invalid = { kind: 'notice', message: 'assistantInvalid' } as const;
  if (!record(value)) return invalid;
  const { kind, source, answer, grounding, steps, evidence, data, reason } =
    value;
  if (kind === 'clarification' && typeof reason === 'string') {
    const message =
      Object.hasOwn(clarifications, reason) && clarifications[reason];
    return message ? { kind: 'notice', message } : invalid;
  }
  if (
    source === 'deterministic' &&
    (kind === 'answer' || kind === 'no_match') &&
    typeof evidence === 'string'
  ) {
    const result = decodeEvidence(
      evidence,
      kind === 'answer' ? 'found' : 'no_match',
      kind === 'answer' ? data : null,
      false,
      grant,
    );
    return result ? { kind: 'deterministic', evidence: [result] } : invalid;
  }
  if (
    kind !== 'assistant_answer' ||
    source !== 'model' ||
    !(grounding === 'withheld'
      ? answer === null
      : grounding === 'verified' &&
        typeof answer === 'string' &&
        answer.trim()) ||
    !Array.isArray(steps) ||
    steps.length === 0 ||
    steps.length > 6
  )
    return invalid;
  const results: Evidence[] = [];
  for (const step of steps) {
    const decoded = decodeStep(step, grant);
    if (!decoded) return invalid;
    results.push(decoded);
  }
  return {
    kind: 'model',
    answer: typeof answer === 'string' ? answer : null,
    evidence: results,
  };
}

export async function askWorkspaceAssistant(
  question: string,
  grant: Grant,
  headers: Record<string, string>,
  signal: AbortSignal,
  isCurrent: () => boolean,
): Promise<AssistantResult> {
  const result = await requestWorkspaceGoal(
    'assistant',
    { text: question, mode: 'assistant_v1', allow_model: true },
    headers,
    signal,
    isCurrent,
  );
  if ('value' in result) return decodeAnswer(result.value, grant);
  return {
    kind: 'notice',
    message:
      'message' in result
        ? result.message
        : (httpNotices[result.status] ?? 'pilotUnavailable'),
  };
}
