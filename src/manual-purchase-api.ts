import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

export const manualDraftWrite = 'procurement.manual-draft.write';
export const manualDraftRead = 'procurement.manual-draft.read';
export const manualDraftRoute = '/purchase-drafts';
const draftPath = '/v1/procurement/manual-drafts';

export type PreviewInput =
  | { kind: 'text'; text: string }
  | { kind: 'exact_name'; name: string; quantity: number }
  | { kind: 'exact_sku'; sku: string; quantity: number }
  | { kind: 'free_text'; description: string; quantity: number };

type ArticleEvidence = { id: string; sku: string; name: string };
type MissingDetail = 'quantity' | 'unit' | 'supplier' | 'price';
export type Proposal = {
  draft_id: string;
  command: {
    command_id: string;
    expected_revision: 0;
    line: {
      description: string;
      quantity: string;
      unit: 'EA';
      price: null;
      supplier_id: null;
      source: null;
    };
  };
};
export type Preview = { quantity: string } & (
  | { status: 'exact_article'; article: ArticleEvidence; proposal: Proposal }
  | { status: 'free_text'; proposal: Proposal }
  | { status: 'no_match' }
  | { status: 'ambiguous'; candidates: ArticleEvidence[]; hasMore: boolean }
);
export type SavedDraft = {
  id: string;
  revision: number;
  description: string;
  quantity: string | null;
  unit: string | null;
  supplier: string | null;
  price: string | null;
  source: string | null;
  missing: MissingDetail[];
};

export class ManualPurchaseFailure extends Error {
  constructor(readonly status: number) {
    super('Manual purchase request failed');
  }
}

async function request(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(path, {
    headers:
      body === undefined
        ? headers
        : { ...headers, 'Content-Type': 'application/json' },
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (
    response.status !== 200 &&
    !(body !== undefined && response.status === 201)
  )
    throw new ManualPurchaseFailure(response.status);
  return readBoundedJson(response, 32768);
}

function invalid(): never {
  throw new Error('Invalid manual purchase response');
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return Object.fromEntries(Object.entries(value));
}

function matches(value: unknown, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value)) invalid();
  return value;
}

function text(value: unknown, limit: number): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    Array.from(value).length > limit ||
    /\p{Cc}/u.test(value)
  )
    invalid();
  return value;
}

const pieces = /^[1-9][0-9]{0,5}(?![\s\S])/;
const sku = /^[A-Z0-9-]{1,32}(?![\s\S])/;

export function isManualDraftId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    isArticleId(value) &&
    value === value.toLowerCase() &&
    value !== '00000000-0000-0000-0000-000000000000'
  );
}

function articleEvidence(value: unknown): ArticleEvidence {
  const article = record(value);
  if (!isManualDraftId(article['id'])) invalid();
  const revision = article['revision'];
  if (
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 4294967295
  )
    invalid();
  return {
    id: article['id'],
    sku: matches(article['sku'], sku),
    name: text(article['name'], 120),
  };
}

export async function previewManualPurchase(
  input: PreviewInput,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Preview> {
  const draft_id = crypto.randomUUID();
  const command_id = crypto.randomUUID();
  const response = record(
    await request('/v1/procurement/manual-draft-preview', headers, signal, {
      origin: 'manual',
      draft_id,
      command_id,
      input,
    }),
  );
  if (
    response['tenant_id'] !== headers['X-Erp4us-Tenant'] ||
    response['organization_id'] !== headers['X-Erp4us-Organization'] ||
    !isManualDraftId(response['actor_id']) ||
    response['unit'] !== 'EA'
  )
    invalid();
  const quantity = matches(response['quantity'], pieces);
  if (input.kind !== 'text' && quantity !== String(input.quantity)) invalid();
  const resolution = record(response['resolution']);
  const status = resolution['status'];
  if ((input.kind === 'free_text') !== (status === 'free_text')) invalid();
  switch (status) {
    case 'no_match':
      return { quantity, status };
    case 'ambiguous': {
      const candidates = resolution['candidates'];
      const hasMore = resolution['has_more'];
      if (
        !Array.isArray(candidates) ||
        candidates.length < 2 ||
        candidates.length > 5 ||
        typeof hasMore !== 'boolean' ||
        (hasMore && candidates.length !== 5)
      )
        invalid();
      const articles = candidates.map(articleEvidence);
      if (
        input.kind === 'exact_name' &&
        articles.some((article) => article.name !== input.name)
      )
        invalid();
      return {
        quantity,
        status,
        candidates: articles,
        hasMore,
      };
    }
    case 'exact_article':
    case 'free_text': {
      const proposal = record(resolution['proposal']);
      const command = record(proposal['command']);
      const line = record(command['line']);
      const missing = proposal['missing_details'];
      const description = text(line['description'], 240);
      if (
        proposal['draft_id'] !== draft_id ||
        command['command_id'] !== command_id ||
        command['expected_revision'] !== 0 ||
        line['quantity'] !== quantity ||
        line['unit'] !== 'EA' ||
        line['price'] !== null ||
        line['supplier_id'] !== null ||
        line['source'] !== null ||
        !Array.isArray(missing) ||
        missing.length !== 2 ||
        missing[0] !== 'supplier' ||
        missing[1] !== 'price'
      )
        invalid();
      const create: Proposal = {
        draft_id,
        command: {
          command_id,
          expected_revision: 0,
          line: {
            description,
            quantity,
            unit: 'EA',
            price: null,
            supplier_id: null,
            source: null,
          },
        },
      };
      if (status === 'free_text') {
        if (input.kind !== 'free_text' || description !== input.description)
          invalid();
        return { quantity, status, proposal: create };
      }
      const article = articleEvidence(resolution['article']);
      if (
        article.name !== description ||
        (input.kind === 'exact_name' && article.name !== input.name) ||
        (input.kind === 'exact_sku' && article.sku !== input.sku)
      )
        invalid();
      return { quantity, status, article, proposal: create };
    }
    default:
      return invalid();
  }
}

function decodeDraft(value: unknown, id: string): SavedDraft {
  const draft = record(value);
  const line = record(draft['line']);
  const revision = draft['revision'];
  if (
    draft['draft_id'] !== id ||
    draft['status'] !== 'draft' ||
    draft['cost_attribution'] !== 'unsupported' ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 2147483647
  )
    invalid();
  const description = text(line['description'], 240);
  const quantity =
    line['quantity'] === null
      ? null
      : matches(
          line['quantity'],
          /^(?:[1-9][0-9]{0,5}(?:\.[0-9]{0,2}[1-9])?|0\.[0-9]{0,2}[1-9])(?![\s\S])/,
        );
  const unit =
    line['unit'] === null
      ? null
      : matches(line['unit'], /^[A-Z][A-Z0-9_-]{0,15}(?![\s\S])/);
  let supplier = null;
  if (line['supplier'] !== null) {
    const snapshot = record(line['supplier']);
    if (!isManualDraftId(snapshot['id'])) invalid();
    supplier = `${matches(snapshot['code'], sku)} — ${text(snapshot['name'], 120)}`;
  }
  let price = null;
  if (line['price'] !== null) {
    const exact = record(line['price']);
    if (exact['currency'] !== 'EUR') invalid();
    price = `${matches(exact['unit_price'], /^(?:0|[1-9][0-9]{0,6})\.[0-9]{2}(?![\s\S])/)} EUR`;
  }
  let source = null;
  if (line['source'] !== null) {
    const reference = record(line['source']);
    if (reference['kind'] !== 'quote_reference' && reference['kind'] !== 'url')
      invalid();
    source = text(reference['value'], reference['kind'] === 'url' ? 2048 : 240);
  }
  const missing: MissingDetail[] = [];
  if (quantity === null) missing.push('quantity');
  if (unit === null) missing.push('unit');
  if (supplier === null) missing.push('supplier');
  if (price === null) missing.push('price');
  const reported = draft['missing_details'];
  if (
    !Array.isArray(reported) ||
    reported.length !== missing.length ||
    !missing.every((detail) => reported.includes(detail))
  )
    invalid();
  return {
    id,
    revision,
    description,
    quantity,
    unit,
    supplier,
    price,
    source,
    missing,
  };
}

export async function saveManualPurchase(
  { draft_id, command }: Proposal,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<SavedDraft> {
  const draft = decodeDraft(
    await request(`${draftPath}/${draft_id}`, headers, signal, command),
    draft_id,
  );
  if (
    draft.revision !== 1 ||
    draft.description !== command.line.description ||
    draft.quantity !== command.line.quantity ||
    draft.unit !== command.line.unit ||
    draft.price !== null ||
    draft.supplier !== null ||
    draft.source !== null
  )
    invalid();
  return draft;
}

export async function reopenManualPurchase(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<SavedDraft> {
  return decodeDraft(await request(`${draftPath}/${id}`, headers, signal), id);
}
