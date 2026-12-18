import { isArticleId } from './article-api';
import { articleSearchEvidence } from './article-search-api';
import type { Message } from './messages';
import {
  decodeAnswerTable,
  type AnswerTable,
} from './workspace-assistant-table';
import { partnerRead, partnersRoute } from './partner-api';
import {
  decodeCandidates,
  decodeProposal,
  type Proposal,
  type ProposalCandidate,
} from './workspace-proposal-api';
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
// A record the answer relies on. Only Workspace pages this UI routes to
// become links; every other reference stays plain text.
export type AssistantSource = {
  resource: string;
  text: string;
  link: readonly [string, string] | null;
};
// A document passage the answer cites (erp4us#675). Titles and snippets
// come from stored files: untrusted text, rendered as plain text only.
export type DocumentCitation = {
  documentId: string;
  version: number;
  // 1-based PDF page; null for formats without pages.
  page: number | null;
  title: string | null;
  snippet: string | null;
  mediaType: string | null;
};
// What a running goal is doing (erp4us#735), in a closed list of kinds.
export type AssistantStep = {
  id: string;
  kind: StepKind;
  count: number | null;
  state: 'running' | 'done';
};
const stepKinds = [
  'search_articles',
  'search_partners',
  'read_documents',
  'read_orders',
  'read_stock',
  'read_purchases',
  'prepare_proposal',
] as const;
type StepKind = (typeof stepKinds)[number] | 'other';

export function decodeAssistantStep(value: unknown): AssistantStep | null {
  if (
    !record(value) ||
    typeof value['id'] !== 'string' ||
    !/^[A-Za-z0-9_-]{1,40}$/.test(value['id']) ||
    typeof value['kind'] !== 'string' ||
    (value['state'] !== 'running' && value['state'] !== 'done') ||
    (value['count'] !== undefined &&
      (typeof value['count'] !== 'number' ||
        !Number.isInteger(value['count']) ||
        value['count'] < 0))
  )
    return null;
  const kind = value['kind'];
  return {
    id: value['id'],
    kind: (stepKinds as readonly string[]).includes(kind)
      ? (kind as StepKind)
      : 'other',
    count: typeof value['count'] === 'number' ? value['count'] : null,
    state: value['state'],
  };
}

export type AssistantResult =
  // Examples are questions the assistant can answer, to try instead.
  | { kind: 'notice'; message: Message; examples?: string[] }
  | { kind: 'deterministic'; evidence: Evidence[] }
  | {
      kind: 'answer';
      answer: string | null;
      evidence: Evidence[];
      sources: AssistantSource[];
      documents: DocumentCitation[];
      // An owner could not answer the document search; some were left out.
      documentsIncomplete: boolean;
      missingPermissions: string[];
      proposal: Proposal | null;
      candidates: ProposalCandidate[];
      table: AnswerTable | null;
    };

const articleGrant = 'master-data.article.read';
// Only Master Data reads become evidence links of their own. The steps of
// process and proposal tools carry their meaning in the answer text, its
// sources and its proposal.
const evidenceTools = new Set([
  'article_search',
  'article_by_sku',
  'article_get',
  'partner_search',
  'partner_get',
]);
// A typed owner tool (erp4us#725) names its service and tool as evidence,
// for example `master-data article_search`. Its table carries the result.
const typedEvidence =
  /^(?:registry|master-data|inventory|sales|procurement|manufacturing|documents) ([a-z][a-z_]{0,63})$/;
const sourceRoutes = /^\/(products|partners|sales\/orders)\/([0-9a-f-]{36})$/;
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

// A refused secondary read or a process tool step is valid but shows no
// evidence of its own (`'hidden'`); a malformed step makes the answer invalid.
function decodeStep(value: unknown, grant: Grant): Evidence | 'hidden' | null {
  if (!record(value)) return null;
  const { tool, evidence, data, data_truncated: truncated, outcome } = value;
  if (
    typeof tool !== 'string' ||
    typeof evidence !== 'string' ||
    typeof truncated !== 'boolean'
  )
    return null;
  if (
    outcome === 'forbidden' ||
    ((outcome === 'found' || outcome === 'no_match') &&
      typedEvidence.exec(evidence)?.[1] === tool) ||
    (!evidenceTools.has(tool) &&
      /^[a-z][a-z_]{0,63}$/.test(tool) &&
      ['found', 'no_match', 'no_evidence', 'rejected'].includes(
        outcome as string,
      ))
  )
    return 'hidden';
  if (
    outcome !== 'found' &&
    outcome !== 'no_match' &&
    outcome !== 'no_evidence' &&
    outcome !== 'rejected'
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

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const positive = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 1;
const citationKey = (citation: {
  documentId: string;
  version: number;
  page: number | null;
}) => `${citation.documentId}:${citation.version}:${citation.page ?? ''}`;

// A cited document passage; null when the entry is not a valid one.
function decodeDocumentSource(
  entry: Record<string, unknown>,
): DocumentCitation | null {
  const { id, label, version, page, api } = entry;
  if (
    typeof id !== 'string' ||
    !uuid.test(id) ||
    !positive(version) ||
    (page !== undefined && page !== null && !positive(page)) ||
    api !== `/v1/documents/${id}/versions/${version}`
  )
    return null;
  return {
    documentId: id.toLowerCase(),
    version,
    page: positive(page) ? page : null,
    title: typeof label === 'string' && label.trim() ? label : null,
    snippet: null,
    mediaType: null,
  };
}

// Passages of a `search_documents` step. Invalid entries are left out; the
// answer itself stays valid.
function decodePassages(step: unknown): {
  passages: DocumentCitation[];
  incomplete: boolean;
} {
  const none = { passages: [], incomplete: false };
  if (!record(step) || step['tool'] !== 'search_documents') return none;
  const data = step['data'];
  if (!record(data) || !Array.isArray(data['passages'])) return none;
  const passages: DocumentCitation[] = [];
  for (const entry of data['passages'].slice(0, 10)) {
    if (!record(entry)) continue;
    const {
      document_id: id,
      version,
      page,
      title,
      file_name: fileName,
      media_type: mediaType,
      snippet,
      download_grant_path: grantPath,
    } = entry;
    if (
      typeof id !== 'string' ||
      !uuid.test(id) ||
      !positive(version) ||
      (page !== null && !positive(page)) ||
      typeof snippet !== 'string' ||
      Array.from(snippet).length > 210 ||
      grantPath !== `/v1/documents/${id}/versions/${version}/download-grants`
    )
      continue;
    const name = [title, fileName].find(
      (value): value is string =>
        typeof value === 'string' &&
        !!value.trim() &&
        Array.from(value).length <= 200,
    );
    passages.push({
      documentId: id.toLowerCase(),
      version,
      page: positive(page) ? page : null,
      title: name ?? null,
      snippet: snippet.trim() || null,
      mediaType:
        typeof mediaType === 'string' &&
        /^[a-z]+\/[a-z0-9.+-]+$/.test(mediaType)
          ? mediaType
          : null,
    });
  }
  return { passages, incomplete: data['incomplete'] === true };
}

function decodeSources(
  value: unknown,
): { sources: AssistantSource[]; documents: DocumentCitation[] } | null {
  if (value === undefined) return { sources: [], documents: [] };
  if (!Array.isArray(value) || value.length > 64) return null;
  const sources: AssistantSource[] = [];
  const documents: DocumentCitation[] = [];
  for (const entry of value) {
    if (!record(entry)) return null;
    const { service, resource, id, label, api, ui } = entry;
    if (service === 'documents' && resource === 'document') {
      const document = decodeDocumentSource(entry);
      if (!document) return null;
      if (
        !documents.some((known) => citationKey(known) === citationKey(document))
      )
        documents.push(document);
      continue;
    }
    if (
      typeof service !== 'string' ||
      typeof resource !== 'string' ||
      !/^[a-z][a-z_-]{0,63}$/.test(resource) ||
      typeof id !== 'string' ||
      !id.trim() ||
      Array.from(id).length > 200 ||
      (label !== undefined &&
        (typeof label !== 'string' ||
          !label.trim() ||
          Array.from(label).length > 200)) ||
      typeof api !== 'string' ||
      !api.startsWith('/v1/') ||
      (ui !== undefined && typeof ui !== 'string')
    )
      return null;
    const route = typeof ui === 'string' ? sourceRoutes.exec(ui) : null;
    const target = route && isArticleId(route[2]) ? route : null;
    const text = typeof label === 'string' ? label : id;
    if (
      sources.some(
        (known) => known.resource === resource && known.text === text,
      )
    )
      continue;
    sources.push({
      resource,
      text,
      link: target ? [`/${target[1]}`, target[2]] : null,
    });
  }
  return { sources, documents };
}

// The cited passages with their snippets. A withheld answer cites nothing,
// so it lists the passages the search returned for the person to read.
function citeDocuments(
  cited: DocumentCitation[],
  steps: unknown[],
  withheld: boolean,
): { documents: DocumentCitation[]; documentsIncomplete: boolean } {
  const read = steps.map(decodePassages);
  const passages = new Map<string, DocumentCitation>();
  for (const passage of read.flatMap((step) => step.passages))
    if (!passages.has(citationKey(passage)))
      passages.set(citationKey(passage), passage);
  const documents =
    withheld && !cited.length
      ? [...passages.values()]
      : cited.map((citation) => {
          const passage = passages.get(citationKey(citation));
          return passage
            ? {
                ...citation,
                title: citation.title ?? passage.title,
                snippet: passage.snippet,
                mediaType: passage.mediaType,
              }
            : citation;
        });
  return {
    documents,
    documentsIncomplete: read.some((step) => step.incomplete),
  };
}

function decodePermissions(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (
    !Array.isArray(value) ||
    value.length > 16 ||
    !value.every(
      (entry) =>
        typeof entry === 'string' &&
        /^[a-z][a-z-]*(\.[a-z-]+){1,3}$/.test(entry),
    )
  )
    return null;
  return [...new Set(value as string[])];
}

function decodeAnswer(value: unknown, grant: Grant): AssistantResult {
  const invalid = { kind: 'notice', message: 'assistantInvalid' } as const;
  if (!record(value)) return invalid;
  const { kind, source, answer, grounding, steps, evidence, data, reason } =
    value;
  const cited = decodeSources(value['sources']);
  const missingPermissions = decodePermissions(value['missing_permissions']);
  const candidates = decodeCandidates(value['candidates']);
  const proposal =
    value['proposal'] === undefined ? null : decodeProposal(value['proposal']);
  const table = decodeAnswerTable(value['result']);
  if (kind === 'clarification' && typeof reason === 'string') {
    const message =
      Object.hasOwn(clarifications, reason) && clarifications[reason];
    const examples = Array.isArray(value['examples'])
      ? value['examples']
          .filter(
            (example): example is string =>
              typeof example === 'string' && validAssistantQuestion(example),
          )
          .slice(0, 3)
      : [];
    return message
      ? { kind: 'notice', message, ...(examples.length ? { examples } : {}) }
      : invalid;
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
    (source !== 'model' && source !== 'deterministic') ||
    !cited ||
    !missingPermissions ||
    !candidates ||
    table === 'invalid' ||
    (value['proposal'] !== undefined && (!proposal || candidates.length)) ||
    (proposal &&
      (proposal.command === 'supplier_confirmation' ||
        proposal.command === 'add_user' ||
        proposal.command === 'set_user_roles') &&
      (source !== 'deterministic' ||
        grounding !== 'verified' ||
        !grant.permissions.includes(proposal.permission))) ||
    !(grounding === 'withheld'
      ? source === 'model' && answer === null
      : grounding === 'verified' &&
        typeof answer === 'string' &&
        answer.trim()) ||
    !Array.isArray(steps) ||
    steps.length === 0 ||
    steps.length > 32
  )
    return invalid;
  const results: Evidence[] = [];
  for (const step of steps) {
    const decoded = decodeStep(step, grant);
    if (!decoded) return invalid;
    if (decoded !== 'hidden') results.push(decoded);
  }
  return {
    kind: 'answer',
    answer: typeof answer === 'string' ? answer : null,
    evidence: results,
    sources: cited.sources,
    ...citeDocuments(cited.documents, steps, grounding === 'withheld'),
    missingPermissions,
    proposal,
    candidates,
    table,
  };
}

export async function askWorkspaceAssistant(
  question: string,
  grant: Grant,
  headers: Record<string, string>,
  signal: AbortSignal,
  isCurrent: () => boolean,
  // An uploaded, checked import (erp4us#682); the answer proposes applying it.
  importId?: string,
  // The conversation, so a follow-up can refer to the last result.
  session?: string,
  onStep?: (step: AssistantStep) => void,
): Promise<AssistantResult> {
  const result = await requestWorkspaceGoal(
    'assistant',
    importId
      ? {
          text: question,
          mode: 'assistant_v1',
          allow_model: false,
          import_id: importId,
        }
      : {
          text: question,
          mode: 'assistant_v1',
          allow_model: true,
          ...(session ? { session_id: session } : {}),
        },
    headers,
    signal,
    isCurrent,
    onStep &&
      ((value) => {
        const step = decodeAssistantStep(value);
        if (step) onStep(step);
      }),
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
