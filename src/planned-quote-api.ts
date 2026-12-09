import { readBoundedJson } from './bounded-json';
import {
  shortageKey,
  type PurchaseDraft,
  type Shortage,
} from './procurement-terms-api';
import {
  decodeConfiguredQuoteCalculation,
  decodeConfiguredQuoteSummary,
  supplierQuoteId,
  type ConfiguredQuoteCalculation,
  type ConfiguredQuoteSummary,
  type SupplierQuoteContext,
} from './supplier-quote-api';

export interface SelectPlannedQuote extends Pick<Shortage, 'sku' | 'revision'> {
  command_id: string;
  expected_revision: number;
  quote_draft_id: string;
}

export interface PlannedQuote extends Pick<Shortage, 'sku' | 'revision'> {
  terms_revision: number;
  quote_draft_id: string;
  calculation: ConfiguredQuoteCalculation;
  compatible_with_issuance: boolean;
}

type Result<T> =
  | { kind: 'ready'; value: T }
  | { kind: 'denied' | 'missing' | 'invalid' | 'conflict' | 'unavailable' };

export const isTermsRevision = (value: number) =>
  Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;

export const plannedQuoteLimit = 20;

export interface PlannedQuoteFilters extends Pick<
  Shortage,
  'sku' | 'revision'
> {
  plan_id: string;
  supplier_id?: string;
  limit?: number;
}

const proposalPath = (plan: string) =>
  `/v1/procurement/proposals/by-plan/${encodeURIComponent(plan)}`;

export function plannedQuoteEvidence(filters: PlannedQuoteFilters): string {
  const query = new URLSearchParams({ sku: filters.sku });
  if (filters.revision !== null) query.set('revision', filters.revision);
  if (filters.supplier_id) query.set('supplier_id', filters.supplier_id);
  if (filters.limit !== undefined) query.set('limit', String(filters.limit));
  return `${proposalPath(filters.plan_id)}/configured-quote-drafts?${query}`;
}

export function decodePlannedQuoteDiscovery(
  data: unknown,
  filters: PlannedQuoteFilters,
) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { items, truncated } = data as Record<string, unknown>;
  const limit = filters.limit ?? plannedQuoteLimit;
  if (
    !Array.isArray(items) ||
    items.length > limit ||
    typeof truncated !== 'boolean' ||
    (truncated && items.length !== limit)
  )
    return null;
  const quotes: ConfiguredQuoteSummary[] = [];
  for (const item of items as unknown[]) {
    const quote = decodeConfiguredQuoteSummary(item);
    const previous = quotes.at(-1);
    if (
      !quote ||
      (filters.supplier_id && quote.supplier_id !== filters.supplier_id) ||
      (previous &&
        (previous.draft_id >= quote.draft_id ||
          previous.article_id !== quote.article_id))
    )
      return null;
    quotes.push(quote);
  }
  return { quotes, truncated };
}

function decode(
  data: unknown,
  context: SupplierQuoteContext,
  draft: PurchaseDraft,
  termsRevision: number,
): PlannedQuote {
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new Error('Invalid configured quote selection');
  const {
    plan_id,
    terms_revision,
    sku,
    revision,
    quote_draft_id,
    calculation,
    compatible_with_issuance,
  } = data as Record<string, unknown>;
  const evidence = decodeConfiguredQuoteCalculation(calculation, context.scope);
  if (
    plan_id !== draft.plan_id ||
    terms_revision !== termsRevision ||
    typeof sku !== 'string' ||
    (revision !== null && typeof revision !== 'string') ||
    !draft.lines.some(
      (line) => line.sku === sku && line.revision === revision,
    ) ||
    !supplierQuoteId(quote_draft_id) ||
    !evidence ||
    typeof compatible_with_issuance !== 'boolean'
  )
    throw new Error('Invalid configured quote reference or evidence');
  return {
    terms_revision,
    sku,
    revision,
    quote_draft_id,
    calculation: evidence,
    compatible_with_issuance,
  };
}

async function request<T>(
  context: SupplierQuoteContext,
  path: string,
  read: (response: Response) => Promise<T>,
  command?: SelectPlannedQuote,
): Promise<Result<T>> {
  try {
    const response = await fetch(path, {
      method: command ? 'POST' : 'GET',
      headers: {
        ...context.headers,
        ...(command ? { 'Content-Type': 'application/json' } : {}),
      },
      body: command ? JSON.stringify(command) : undefined,
      signal: AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      mode: 'same-origin',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 400) return { kind: 'invalid' };
    if (response.status === 409) return { kind: 'conflict' };
    if (response.status !== 200 && !(command && response.status === 201))
      return { kind: 'unavailable' };
    return { kind: 'ready', value: await read(response) };
  } catch {
    return { kind: 'unavailable' };
  }
}

export function findPlannedQuotes(
  context: SupplierQuoteContext,
  draft: PurchaseDraft,
  line: Shortage,
  supplierId: string,
) {
  const filters = {
    plan_id: draft.plan_id,
    sku: line.sku,
    revision: line.revision,
    supplier_id: supplierId || undefined,
  };
  return request(context, plannedQuoteEvidence(filters), async (response) => {
    const data = await readBoundedJson(response, plannedQuoteLimit * 2048);
    const result = decodePlannedQuoteDiscovery(data, filters);
    if (!result) throw new Error('Invalid configured quote list');
    return result;
  });
}

export function readPlannedQuotes(
  context: SupplierQuoteContext,
  draft: PurchaseDraft,
  termsRevision: number,
) {
  return request(
    context,
    `${proposalPath(draft.plan_id)}/terms/configured-quote?terms_revision=${termsRevision}`,
    async (response) => {
      const data = await readBoundedJson(response, 32 * 16_384);
      if (!Array.isArray(data) || data.length > draft.lines.length)
        throw new Error('Invalid configured quote history');
      const selections = data.map((item: unknown) =>
        decode(item, context, draft, termsRevision),
      );
      if (new Set(selections.map(shortageKey)).size !== selections.length)
        throw new Error('Duplicate configured quote line');
      return selections;
    },
  );
}

export function selectPlannedQuote(
  context: SupplierQuoteContext,
  draft: PurchaseDraft,
  command: SelectPlannedQuote,
  reviewed: ConfiguredQuoteCalculation,
) {
  return request(
    context,
    `${proposalPath(draft.plan_id)}/terms/configured-quote`,
    async (response) => {
      const selection = decode(
        await readBoundedJson(response, 16_384),
        context,
        draft,
        command.expected_revision + 1,
      );
      if (
        selection.sku !== command.sku ||
        selection.revision !== command.revision ||
        selection.quote_draft_id !== command.quote_draft_id ||
        JSON.stringify(selection.calculation) !== JSON.stringify(reviewed)
      )
        throw new Error('Unexpected quote selection acknowledgement');
      return selection;
    },
    command,
  );
}
