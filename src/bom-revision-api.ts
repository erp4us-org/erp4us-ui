import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

export const bomRevisionRoute = '/bom-revisions';
export const bomRevisionCreate = 'manufacturing.bom-revision.create';
const revisions = '/v1/manufacturing/bom-revisions';

export interface RevisionPin {
  sku: string;
  revision: string;
}

interface ArticleSnapshot {
  sku: string;
  article_id: string;
  name: string;
}

export interface ComponentPin {
  sku: string;
  revision: string | null;
  pieces: number;
}

export interface CreateRevision extends RevisionPin {
  components: ComponentPin[];
}

export interface SavedRevision extends RevisionPin, ArticleSnapshot {
  components: (ComponentPin & ArticleSnapshot)[];
}

interface PreviewRequest extends RevisionPin {
  pieces: string;
}

interface GrossMaterial {
  sku: string;
  name: string;
  pieces: string;
  unit: 'EA';
}

export interface GrossPreview extends PreviewRequest {
  materials: GrossMaterial[];
}

export interface PlanningProduct extends RevisionPin {
  name: string;
}

export interface PlanningNode {
  sku: string;
  name: string;
  pieces: string;
  revision: string | null;
  children: PlanningNode[];
}

export interface MaterialPlan extends GrossPreview {
  tree: PlanningNode[];
}

export const validSku = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Z0-9-]{1,32}(?![\s\S])/.test(value);

export const validRevision = (value: unknown): value is string =>
  typeof value === 'string' &&
  value !== '.' &&
  value !== '..' &&
  /^[A-Za-z0-9._-]{1,32}(?![\s\S])/.test(value);

export const validOutputPieces = (value: string) =>
  /^(?:[1-9][0-9]{0,2}|1000)(?![\s\S])/.test(value);

export function exactRevisionPath({ sku, revision }: RevisionPin): string {
  return `${revisions}/${encodeURIComponent(sku)}/${encodeURIComponent(revision)}`;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function decodePlanningProducts(
  data: unknown,
): PlanningProduct[] | null {
  if (!Array.isArray(data)) return null;
  const products: PlanningProduct[] = [];
  const seen = new Set<string>();
  for (const item of data) {
    const row = record(item);
    if (!row) return null;
    const { sku, name, revision } = row;
    if (!validSku(sku) || !validRevision(revision) || typeof name !== 'string')
      return null;
    const key = `${sku}/${revision}`;
    if (seen.has(key)) return null;
    seen.add(key);
    products.push({ sku, name, revision });
  }
  return products;
}

function decodeArticleSnapshot(
  row: Record<string, unknown>,
): ArticleSnapshot | null {
  const { sku, article_id, name } = row;
  return validSku(sku) &&
    typeof article_id === 'string' &&
    isArticleId(article_id) &&
    typeof name === 'string'
    ? { sku, article_id, name }
    : null;
}

export function decodeSavedRevision(
  data: unknown,
  pin: RevisionPin,
): SavedRevision | null {
  const row = record(data);
  if (!row || row.revision !== pin.revision || row.sku !== pin.sku) return null;
  const output = decodeArticleSnapshot(row);
  if (
    !output ||
    !Array.isArray(row.components) ||
    row.components.length < 1 ||
    row.components.length > 32
  )
    return null;

  const components: SavedRevision['components'] = [];
  const seen = new Set([pin.sku]);
  for (const value of row.components) {
    const component = record(value);
    if (!component) return null;
    const article = decodeArticleSnapshot(component);
    const { pieces, revision } = component;
    if (
      !article ||
      seen.has(article.sku) ||
      (revision !== null && !validRevision(revision)) ||
      typeof pieces !== 'number' ||
      !Number.isInteger(pieces) ||
      pieces < 1 ||
      pieces > 1_000_000
    )
      return null;
    seen.add(article.sku);
    components.push({ ...article, pieces, revision });
  }
  return { ...output, revision: pin.revision, components };
}

// Manufacturing expands and sums whole pieces with checked u32 arithmetic.
function validGrossPieces(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[1-9]\d{0,9}$/.test(value) &&
    Number(value) <= 4_294_967_295
  );
}

function decodePreview(
  data: unknown,
  request: PreviewRequest,
): GrossPreview | null {
  const row = record(data);
  if (
    !row ||
    row.sku !== request.sku ||
    row.revision !== request.revision ||
    row.pieces !== request.pieces ||
    !Array.isArray(row.materials) ||
    !row.materials.length ||
    row.materials.length > 1024
  )
    return null;

  const materials: GrossMaterial[] = [];
  const seen = new Set<string>();
  for (const value of row.materials) {
    const material = record(value);
    if (!material) return null;
    const { sku, name, pieces, unit } = material;
    if (
      !validSku(sku) ||
      seen.has(sku) ||
      typeof name !== 'string' ||
      !validGrossPieces(pieces) ||
      unit !== 'EA'
    )
      return null;
    seen.add(sku);
    materials.push({ sku, name, pieces, unit });
  }
  return { ...request, materials };
}

export interface OwnerRequest {
  headers: Record<string, string>;
  signal: AbortSignal;
}

// Material needs displays the expansion as well as the owner's totals.
// Bound recursive rendering to Manufacturing's 16 levels and 1,024 edges.
export function decodeMaterialPlan(
  data: unknown,
  request: PreviewRequest,
): MaterialPlan | null {
  const preview = decodePreview(data, request);
  if (!preview) return null;
  let remaining = 1024;
  function branch(rows: unknown, level: number): PlanningNode[] | null {
    if (!Array.isArray(rows) || level > 16 || !rows.length) return null;
    const nodes: PlanningNode[] = [];
    for (const item of rows) {
      const row = record(item);
      if (!row || --remaining < 0) return null;
      const { sku, name, pieces, revision, children } = row;
      if (
        !validSku(sku) ||
        typeof name !== 'string' ||
        !validGrossPieces(pieces) ||
        (revision !== null && !validRevision(revision)) ||
        !Array.isArray(children) ||
        (revision === null && children.length)
      )
        return null;
      const nested = revision === null ? [] : branch(children, level + 1);
      if (!nested) return null;
      nodes.push({ sku, name, pieces, revision, children: nested });
    }
    return nodes;
  }
  const tree = branch(record(data)?.tree, 1);
  return tree ? { ...preview, tree } : null;
}

export function fetchBomEvidence(
  path: string,
  context: OwnerRequest,
  body?: CreateRevision | PreviewRequest,
): Promise<Response> {
  return fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...context.headers,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]),
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    mode: 'same-origin',
  });
}

export function createBomRevision(
  context: OwnerRequest,
  command: CreateRevision,
) {
  return fetchBomEvidence(revisions, context, command);
}

export async function readBomRevision(context: OwnerRequest, pin: RevisionPin) {
  const response = await fetchBomEvidence(exactRevisionPath(pin), context);
  return response.status === 200
    ? {
        status: 200,
        revision: decodeSavedRevision(
          await readBoundedJson(response, 32_768),
          pin,
        ),
      }
    : { status: response.status, revision: null };
}

export async function previewBomRevision(
  context: OwnerRequest,
  request: PreviewRequest,
) {
  const response = await fetchBomEvidence(
    '/v1/manufacturing/requirements:preview',
    context,
    request,
  );
  return response.status === 200
    ? {
        status: 200,
        preview: decodePreview(
          await readBoundedJson(response, 2_097_152),
          request,
        ),
      }
    : { status: response.status, preview: null };
}
