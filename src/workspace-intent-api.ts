import { readEventStream } from './event-stream';
import type { ArticleQuery } from './article-query';
import {
  articleSearchEvidence,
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
// Registry answers an assistant question within 60 s (erp4us#819).
export const assistantDeadlineMs = 75_000;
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
type SavedOffersRead = {
  kind: 'saved-offers';
  source: 'deterministic';
  filters: PlannedQuoteFilters & { limit: number };
};
export type WorkspaceIntentScope = {
  tenant_id: string;
  organization_id: string;
};
type Evidence = { source: Source; evidence: string };
type ArticleMatches = NonNullable<ReturnType<typeof decodeArticleMatches>>;

export type PilotResult =
  | (ArticleRead & Evidence & ArticleMatches)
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
export function matchesScope(
  value: unknown,
  scope: WorkspaceIntentScope,
  required = false,
): boolean {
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
  read: SelectedIntent | SavedOffersRead,
  scope: WorkspaceIntentScope,
): PilotResult {
  const invalid = notice('pilotInvalidEvidence');
  if (!record(value)) return invalid;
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
  read: SelectedIntent | SavedOffersRead,
  scope: WorkspaceIntentScope,
  headers: Record<string, string>,
  abort: AbortSignal,
  isCurrent: () => boolean,
): Promise<PilotResult> {
  const result = await requestWorkspaceGoal(
    mode,
    {
      text,
      allow_model: read.source === 'model',
      ...(read.kind === 'stock' ? { warehouse_id: read.warehouse } : {}),
      ...(read.kind === 'saved-offers'
        ? { planned_purchase_line: read.filters }
        : {}),
    },
    headers,
    abort,
    isCurrent,
  );
  if ('value' in result) return decodeResult(result.value, read, scope);
  if ('message' in result) return notice(result.message);
  const { status } = result;
  if (read.kind === 'saved-offers') {
    if (status === 404) return notice('workspaceSavedOffersMissing');
    if (status === 401 || status === 403)
      return notice('plannedQuoteDiscoveryDenied');
    if (status === 503) return notice('plannedQuoteDiscoveryUnavailable');
  }
  if (status === 404 || status === 405)
    return notice(
      mode === 'fixture'
        ? 'pilotFixtureRouteUnavailable'
        : 'pilotRouteUnavailable',
    );
  return notice(httpNotices[status] ?? 'pilotUnavailable');
}

export async function requestWorkspaceGoal(
  mode: PilotMode | 'assistant',
  body: object,
  headers: Record<string, string>,
  abort: AbortSignal,
  isCurrent: () => boolean,
  // Steps a running goal reports while it works (erp4us#735); without a
  // listener, or when Registry answers with JSON, the answer comes at once.
  onStep?: (step: unknown) => void,
): Promise<{ value: unknown } | { message: Message } | { status: number }> {
  // A timer rather than AbortSignal.timeout, so the deadline follows the
  // page clock. The assistant waits past Registry's own 60 s deadline.
  const expiry = new AbortController();
  const deadline = expiry.signal;
  const timer = setTimeout(
    () => expiry.abort(new DOMException('Deadline', 'TimeoutError')),
    mode === 'assistant' ? assistantDeadlineMs : 10_000,
  );
  try {
    return await sendWorkspaceGoal(
      mode,
      body,
      headers,
      AbortSignal.any([abort, deadline]),
      deadline,
      isCurrent,
      onStep,
    );
  } finally {
    clearTimeout(timer);
  }
}

async function sendWorkspaceGoal(
  mode: PilotMode | 'assistant',
  body: object,
  headers: Record<string, string>,
  signal: AbortSignal,
  deadline: AbortSignal,
  isCurrent: () => boolean,
  onStep?: (step: unknown) => void,
): Promise<{ value: unknown } | { message: Message } | { status: number }> {
  const options = {
    cache: 'no-store',
    credentials: 'omit',
    mode: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  } as const;
  const endpoint = new URL(path, location.origin);
  const [marker, version] = {
    fixture: ['X-Erp4us-Workspace-Intent-Fixture', '1'],
    assistant: ['X-Erp4us-Workspace-Assistant-Contract', 'assistant-v1'],
    gateway: ['X-Erp4us-Workspace-Intent-Contract', 'read-v1'],
  }[mode];
  const routeUnavailable = {
    message:
      mode === 'fixture'
        ? 'pilotFixtureRouteUnavailable'
        : 'pilotRouteUnavailable',
  } as const;
  let probe: Response;
  try {
    // Platform supplies the live marker at the trusted same-origin ingress;
    // Registry itself has a POST-only route. Fixture markers are independent.
    probe = await fetch(endpoint, { ...options, method: 'HEAD' });
  } catch {
    return deadline.aborted ? { message: 'pilotTimeout' } : routeUnavailable;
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
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        ...(onStep ? { Accept: 'text/event-stream, application/json' } : {}),
      },
      body: JSON.stringify(body),
    });
    if (response.status !== 200) return { status: response.status };
    const type = response.headers
      .get('Content-Type')
      ?.split(';', 1)[0]
      .trim()
      .toLowerCase();
    if (onStep && type === 'text/event-stream')
      return await readSteps(response, onStep, isCurrent).catch(() => ({
        message: deadline.aborted ? 'pilotTimeout' : 'pilotInvalidEvidence',
      }));
    if (type !== 'application/json') return { message: 'pilotInvalidEvidence' };
    try {
      return { value: await readBoundedJson(response, 257 * 1024) };
    } catch {
      return {
        message: deadline.aborted ? 'pilotTimeout' : 'pilotInvalidEvidence',
      };
    }
  } catch {
    return { message: deadline.aborted ? 'pilotTimeout' : 'pilotUnavailable' };
  }
}

// The answer arrives as the last event; an error event carries a problem.
async function readSteps(
  response: Response,
  onStep: (step: unknown) => void,
  isCurrent: () => boolean,
): Promise<{ value: unknown } | { message: Message } | { status: number }> {
  let outcome:
    { value: unknown } | { message: Message } | { status: number } | null =
    null;
  await readEventStream(response, 512 * 1024, ({ event, data }) => {
    if (outcome) return;
    const value = JSON.parse(data) as unknown;
    if (event === 'step') {
      if (isCurrent()) onStep(value);
    } else if (event === 'result') outcome = { value };
    else if (event === 'error') {
      const status =
        value !== null &&
        typeof value === 'object' &&
        'status' in value &&
        typeof value.status === 'number'
          ? value.status
          : 502;
      outcome = { status };
    }
  });
  return outcome ?? { message: 'pilotInvalidEvidence' };
}
