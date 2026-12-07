import type { ArticleQuery } from './article-query';
import {
  articleSearchEvidence,
  decodeArticleMatches,
} from './article-search-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';
import {
  decodeStockAnswer,
  stockThresholdEvidence,
  stockThresholdValue,
  type StockResult,
} from './stock-threshold-api';
import { missingWorkspaceField, parseWorkspaceGoal } from './workspace-goal';

const path = '/v1/workspace/goals';
type ArticleRead = { kind: 'article'; filter: ArticleQuery };
type StockRead = { kind: 'stock'; threshold: string };
export type PilotRead = ArticleRead | StockRead;
type SelectedRead = ArticleRead | (StockRead & { warehouse: string });
type Scope = { tenant_id: string; organization_id: string };
type Source = 'deterministic' | 'model';
type Evidence = { source: Source; evidence: string };
type ArticleMatches = NonNullable<ReturnType<typeof decodeArticleMatches>>;

export type PilotResult =
  | (ArticleRead & Evidence & ArticleMatches)
  | (StockRead &
      Evidence & {
        warehouse: string;
        answer: Extract<StockResult, { kind: 'answer' }> | null;
      })
  | { kind: 'notice'; message: Message };

// Keep this fixture slice to explicit, complete read questions. The gateway
// still interprets the question and the owner still authorizes the operation.
export function pilotRead(text: string): PilotRead | null {
  if (
    !text.trim() ||
    /\p{Cc}/u.test(text) ||
    new TextEncoder().encode(text).length > 320 ||
    missingWorkspaceField(text)
  )
    return null;
  const classic = parseWorkspaceGoal(text);
  if (classic?.kind === 'article')
    return classic.filter.kind === 'name' || usableSku(classic.filter.value)
      ? classic
      : null;
  if (classic) return classic.kind === 'stock' ? classic : null;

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
    };

  const threshold =
    /^List stock below ([0-9]{1,7}) pieces(?: for me)?[.?]?$/iu.exec(
      question,
    )?.[1] ??
    /^(?:Bitte zeig den )?Lagerbestand unter ([0-9]{1,7}) Stück(?: anzeigen)?[.?]?$/iu.exec(
      question,
    )?.[1];
  return stockThresholdValue(threshold) ? { kind: 'stock', threshold } : null;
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

function decodeResult(
  value: unknown,
  read: SelectedRead,
  scope: Scope,
): PilotResult {
  const invalid = notice('pilotInvalidEvidence');
  if (!record(value)) return invalid;
  const { kind, source, evidence, data, reason } = value;
  const fieldCount = Object.keys(value).length;
  if (kind === 'clarification')
    return fieldCount === 2 &&
      typeof reason === 'string' &&
      Object.hasOwn(clarifications, reason)
      ? notice(clarifications[reason as keyof typeof clarifications])
      : invalid;
  if (source !== 'deterministic' && source !== 'model') return invalid;
  if (fieldCount !== (kind === 'answer' ? 4 : 3)) return invalid;

  if (read.kind === 'article') {
    if (
      evidence !== articleSearchEvidence(read.filter) ||
      (read.filter.kind === 'name' && source !== 'deterministic')
    )
      return invalid;
    if (kind === 'no_match' && read.filter.kind === 'sku')
      return { ...read, source, evidence, matches: [], hasMore: false };
    if (kind !== 'answer' || !record(data)) return invalid;
    if (!matchesScope(data, scope, read.filter.kind === 'sku')) return invalid;
    if (
      read.filter.kind === 'name' &&
      Array.isArray(data['matches']) &&
      !data['matches'].every((item: unknown) => matchesScope(item, scope))
    )
      return invalid;
    const matches = decodeArticleMatches(data, read.filter);
    return matches ? { ...read, source, evidence, ...matches } : invalid;
  }

  if (evidence !== stockThresholdEvidence(read.warehouse, read.threshold))
    return invalid;
  if (kind === 'no_stock_evidence')
    return { ...read, source, evidence, answer: null };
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
  return answer.kind === 'answer'
    ? { ...read, source, evidence, answer }
    : invalid;
}

export async function evaluateWorkspaceIntent(
  text: string,
  read: SelectedRead,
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
    redirect: 'error',
    signal,
  } as const;
  try {
    // Only the browser harness supplies this fixture marker. This preflight
    // never sends the question, bearer or scope to an unqualified route.
    const probe = await fetch(path, { ...options, method: 'HEAD' });
    if (
      probe.status !== 204 ||
      probe.headers.get('X-Erp4us-Workspace-Intent-Fixture') !== '1' ||
      !isCurrent()
    )
      return notice('pilotRouteUnavailable');

    const response = await fetch(path, {
      ...options,
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        allow_model: true,
        ...(read.kind === 'stock' ? { warehouse_id: read.warehouse } : {}),
      }),
    });
    if (response.status !== 200)
      return notice(httpNotices[response.status] ?? 'pilotUnavailable');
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
