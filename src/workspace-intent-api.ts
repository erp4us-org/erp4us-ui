import type { Article } from './article-api';
import { exactArticleName, type ArticleQuery } from './article-query';
import {
  articleSearchEvidence,
  decodeArticle,
  decodeArticleMatches,
} from './article-search-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';
import {
  decodePlannedQuoteDiscovery,
  plannedQuoteEvidence,
  type PlannedQuoteFilters,
} from './planned-quote-api';
import {
  decodeStockAnswer,
  stockThresholdEvidence,
  stockThresholdValue,
  type StockResult,
} from './stock-threshold-api';
import { missingWorkspaceField, parseWorkspaceGoal } from './workspace-goal';
import {
  decodeWorkspaceQuoteProposal,
  type WorkspaceQuoteProposal,
} from './workspace-quote-proposal';

const path = '/v1/workspace/goals';
export type PilotMode = 'fixture' | 'gateway';
type Source = 'deterministic' | 'model';
type ArticleRead = { kind: 'article'; filter: ArticleQuery };
type StockRead = { kind: 'stock'; threshold: string };
export type PilotRead = (ArticleRead | StockRead) & { source: Source };
type SelectedIntent =
  | ((ArticleRead | (StockRead & { warehouse: string })) & {
      source: Source;
    })
  | { kind: 'quote'; source: 'model' };
type LiteralArticleRead = {
  kind: 'article_search_v1';
  source: 'deterministic';
};
type SavedOffersRead = {
  kind: 'saved-offers';
  source: 'deterministic';
  filters: PlannedQuoteFilters & { limit: number };
};
type Scope = { tenant_id: string; organization_id: string };
type Evidence = { source: Source; evidence: string };
type ArticleMatches = NonNullable<ReturnType<typeof decodeArticleMatches>>;

export type PilotResult =
  | (ArticleRead & Evidence & ArticleMatches)
  | { kind: 'article_search_v1'; matches: Article[]; truncated: boolean }
  | (StockRead &
      Evidence & {
        warehouse: string;
        answer: Extract<StockResult, { kind: 'answer' }> | null;
      })
  | { kind: 'quote'; proposal: WorkspaceQuoteProposal }
  | {
      kind: 'saved-offers';
      value: NonNullable<ReturnType<typeof decodePlannedQuoteDiscovery>>;
    }
  | { kind: 'notice'; message: Message };

function boundedQuestion(text: string): boolean {
  return (
    Boolean(text.trim()) &&
    !/\p{Cc}/u.test(text) &&
    new TextEncoder().encode(text).length <= 320
  );
}

export function pilotQuote(text: string): boolean {
  return (
    boundedQuestion(text) &&
    /^(?:review supplier quote|lieferantenangebot prüfen):\s*\S/iu.test(
      text.trim(),
    )
  );
}

// Keep this pilot slice to explicit, complete read questions. The gateway
// still interprets the question and the owner still authorizes the operation.
export function pilotRead(text: string): PilotRead | null {
  if (!boundedQuestion(text) || missingWorkspaceField(text)) return null;
  const classic = parseWorkspaceGoal(text);
  if (classic?.kind === 'article')
    return classic.filter.kind === 'name' || usableSku(classic.filter.value)
      ? { ...classic, source: 'deterministic' }
      : null;
  if (classic)
    return classic.kind === 'stock'
      ? { ...classic, source: 'deterministic' }
      : null;

  const question = text.trim();
  const literalSku =
    /^Could you pull up SKU ([A-Za-z0-9-]{1,32})(?: for me)?\??$/iu.exec(
      question,
    )?.[1] ??
    /^Welcher Artikel gehört zur SKU ([A-Za-z0-9-]{1,32})\??$/iu.exec(
      question,
    )?.[1];
  if (literalSku && usableSku(literalSku))
    return {
      kind: 'article',
      filter: { kind: 'sku', value: literalSku.toUpperCase() },
      source: 'model',
    };

  const threshold =
    /^List stock below ([0-9]{1,7}) pieces(?: for me)?[.?]?$/iu.exec(
      question,
    )?.[1] ??
    /^(?:Bitte zeig den )?Lagerbestand unter ([0-9]{1,7}) Stück(?: anzeigen)?[.?]?$/iu.exec(
      question,
    )?.[1];
  return stockThresholdValue(threshold)
    ? { kind: 'stock', threshold, source: 'model' }
    : null;
}

function usableSku(value: string): boolean {
  return /[a-z0-9]/i.test(value) && !/^(?:sku|please|bitte)$/i.test(value);
}

const clarifications = {
  unsupported: 'pilotUnsupported',
  reorder: 'pilotReorder',
  article_filter: 'pilotArticleFilter',
  threshold: 'workspaceGoalMissingThreshold',
  warehouse: 'stockChooseWarehouse',
  model_disabled: 'pilotModelDisabled',
  model_unavailable: 'pilotModelUnavailable',
  model_timed_out: 'pilotModelTimeout',
  model_budget: 'pilotModelBudget',
  model_invalid: 'pilotModelInvalid',
  quote_terms: 'supplierQuoteAssistAmbiguous',
  quote_unavailable: 'supplierQuoteAssistUnavailable',
} as const satisfies Record<string, Message>;

const httpNotices: Readonly<Record<number, Message | undefined>> = {
  400: 'pilotUnsupported',
  401: 'pilotDenied',
  403: 'pilotDenied',
  408: 'pilotTimeout',
  413: 'pilotUnsupported',
  415: 'pilotInvalidEvidence',
  422: 'stockOversize',
  429: 'pilotBusy',
  504: 'pilotTimeout',
};

function notice(message: Message): PilotResult {
  return { kind: 'notice', message };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// SKU answers include both verified owner scope IDs. The name projection and
// stock representation omit them; those are scoped by the request and owner.
// Reject contradictory scope annotations wherever the pilot reads evidence.
function matchesScope(value: unknown, scope: Scope, required = false): boolean {
  return (
    record(value) &&
    (value['tenant_id'] === scope.tenant_id ||
      (!required && !('tenant_id' in value))) &&
    (value['organization_id'] === scope.organization_id ||
      (!required && !('organization_id' in value)))
  );
}

function decodeLiteralArticles(
  value: Record<string, unknown>,
  scope: Scope,
): PilotResult {
  const invalid = notice('pilotInvalidEvidence');
  const { kind, source, evidence, data } = value;
  if (source !== 'deterministic' || evidence !== '/v1/articles:search')
    return invalid;
  const fieldCount = Object.keys(value).length;
  if (kind === 'no_match' && fieldCount === 3)
    return { kind: 'article_search_v1', matches: [], truncated: false };
  if (
    kind !== 'answer' ||
    fieldCount !== 4 ||
    !record(data) ||
    !matchesScope(data, scope)
  )
    return invalid;

  const { matches: candidates, truncated } = data;
  if (
    typeof truncated !== 'boolean' ||
    !Array.isArray(candidates) ||
    candidates.length > 10 ||
    (!truncated && candidates.length === 0)
  )
    return invalid;

  const matches: Article[] = [];
  for (const candidate of candidates) {
    const article = decodeArticle(candidate);
    if (
      !article ||
      !exactArticleName(article.name) ||
      article.revision > 4_294_967_295 ||
      !matchesScope(candidate, scope) ||
      matches.some(
        ({ id, sku }) =>
          id.toLowerCase() === article.id.toLowerCase() || sku === article.sku,
      )
    )
      return invalid;
    matches.push(article);
  }
  return { kind: 'article_search_v1', matches, truncated };
}

function decodeResult(
  value: unknown,
  read: SelectedIntent | SavedOffersRead | LiteralArticleRead,
  scope: Scope,
): PilotResult {
  const invalid = notice('pilotInvalidEvidence');
  if (!record(value)) return invalid;
  if (read.kind === 'article_search_v1')
    return decodeLiteralArticles(value, scope);
  const { kind, source, evidence, data, reason } = value;
  const fieldCount = Object.keys(value).length;
  if (read.kind === 'saved-offers') {
    if (
      kind === 'clarification' &&
      fieldCount === 2 &&
      reason === 'planned_purchase_line'
    )
      return notice('workspaceSavedOffersChooseLine');
    if (
      kind !== 'answer' ||
      fieldCount !== 4 ||
      source !== read.source ||
      evidence !== plannedQuoteEvidence(read.filters) ||
      !matchesScope(data, scope) ||
      !record(data) ||
      !Array.isArray(data['items']) ||
      !data['items'].every((item: unknown) => matchesScope(item, scope))
    )
      return invalid;
    const offers = decodePlannedQuoteDiscovery(data, read.filters);
    return offers ? { kind: 'saved-offers', value: offers } : invalid;
  }
  if (kind === 'clarification')
    return fieldCount === 2 &&
      typeof reason === 'string' &&
      Object.hasOwn(clarifications, reason)
      ? notice(clarifications[reason as keyof typeof clarifications])
      : invalid;
  if (read.kind === 'quote') {
    const proposal = decodeWorkspaceQuoteProposal(value);
    return proposal ? { kind: 'quote', proposal } : invalid;
  }
  if (source !== read.source) return invalid;
  if (fieldCount !== (kind === 'answer' ? 4 : 3)) return invalid;

  if (read.kind === 'article') {
    if (evidence !== articleSearchEvidence(read.filter)) return invalid;
    if (kind === 'no_match' && read.filter.kind === 'sku')
      return { ...read, evidence, matches: [], hasMore: false };
    if (kind !== 'answer' || !record(data)) return invalid;
    if (!matchesScope(data, scope, read.filter.kind === 'sku')) return invalid;
    if (
      read.filter.kind === 'name' &&
      Array.isArray(data['matches']) &&
      !data['matches'].every((item: unknown) => matchesScope(item, scope))
    )
      return invalid;
    const matches = decodeArticleMatches(data, read.filter);
    return matches ? { ...read, evidence, ...matches } : invalid;
  }

  if (evidence !== stockThresholdEvidence(read.warehouse, read.threshold))
    return invalid;
  if (kind === 'no_stock_evidence') return { ...read, evidence, answer: null };
  if (
    kind !== 'answer' ||
    !record(data) ||
    !matchesScope(data, scope) ||
    (Array.isArray(data['rows']) &&
      !data['rows'].every((row: unknown) => matchesScope(row, scope)))
  )
    return invalid;
  const answer = decodeStockAnswer(data, read.warehouse, read.threshold);
  if (answer.kind === 'stale') return notice('stockStale');
  return answer.kind === 'answer' ? { ...read, evidence, answer } : invalid;
}

export async function evaluateWorkspaceIntent(
  mode: PilotMode,
  text: string,
  read: SelectedIntent | SavedOffersRead | LiteralArticleRead,
  scope: Scope,
  headers: Record<string, string>,
  abort: AbortSignal,
  isCurrent: () => boolean,
): Promise<PilotResult> {
  const deadline = AbortSignal.timeout(10_000);
  const signal = AbortSignal.any([abort, deadline]);
  const options = {
    cache: 'no-store',
    credentials: 'omit',
    mode: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  } as const;
  const endpoint = new URL(path, location.origin);
  const [marker, version] =
    mode === 'fixture'
      ? ['X-Erp4us-Workspace-Intent-Fixture', '1']
      : ['X-Erp4us-Workspace-Intent-Contract', 'read-v1'];
  const routeUnavailable = notice(
    mode === 'fixture'
      ? 'pilotFixtureRouteUnavailable'
      : 'pilotRouteUnavailable',
  );
  let probe: Response;
  try {
    // Platform supplies the live marker at the trusted same-origin ingress;
    // Registry itself has a POST-only route. Fixture markers are independent.
    probe = await fetch(endpoint, { ...options, method: 'HEAD' });
  } catch {
    return deadline.aborted ? notice('pilotTimeout') : routeUnavailable;
  }
  if (
    probe.status !== 204 ||
    probe.headers.get(marker) !== version ||
    signal.aborted ||
    !isCurrent()
  )
    return routeUnavailable;

  try {
    const response = await fetch(endpoint, {
      ...options,
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        allow_model: read.source === 'model',
        ...(read.kind === 'article_search_v1' ? { mode: read.kind } : {}),
        ...(read.kind === 'stock' ? { warehouse_id: read.warehouse } : {}),
        ...(read.kind === 'saved-offers'
          ? { planned_purchase_line: read.filters }
          : {}),
      }),
    });
    if (read.kind === 'article_search_v1') {
      if (response.status === 401 || response.status === 403)
        return notice('articleSearchDenied');
      if (response.status === 422) return notice('articleSearchInvalid');
      if (response.status !== 200) return notice('articleSearchUnavailable');
    }
    if (read.kind === 'saved-offers') {
      if (response.status === 404) return notice('workspaceSavedOffersMissing');
      if (response.status === 401 || response.status === 403)
        return notice('plannedQuoteDiscoveryDenied');
      if (response.status === 503)
        return notice('plannedQuoteDiscoveryUnavailable');
    }
    if (response.status === 404 || response.status === 405)
      return routeUnavailable;
    if (response.status !== 200)
      return notice(httpNotices[response.status] ?? 'pilotUnavailable');
    if (
      response.headers
        .get('Content-Type')
        ?.split(';', 1)[0]
        .trim()
        .toLowerCase() !== 'application/json'
    )
      return notice('pilotInvalidEvidence');
    let value: unknown;
    try {
      value = await readBoundedJson(response, 257 * 1024);
    } catch {
      return notice(deadline.aborted ? 'pilotTimeout' : 'pilotInvalidEvidence');
    }
    return decodeResult(value, read, scope);
  } catch {
    return notice(deadline.aborted ? 'pilotTimeout' : 'pilotUnavailable');
  }
}
