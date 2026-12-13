import { readBoundedJson } from './bounded-json';
import { receiptId, receiptPieces } from './purchase-receipt-api';

export const materialShortagesRoute = '/material-shortages';

export interface PlanSelection {
  order: string;
  line: string;
  plan: string;
}

export function exactPlan(
  order: unknown,
  line: unknown,
  plan: unknown,
): PlanSelection | null {
  return receiptId(order) && receiptId(line) && receiptId(plan)
    ? { order, line, plan }
    : null;
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const sku = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Z0-9-]{1,64}(?![\s\S])/.test(value);
const revision = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9._-]{1,32}(?![\s\S])/.test(value);

export interface Assembly {
  sku: string;
  revision: string;
}

interface Shortage {
  sku: string;
  requested: string;
  reserved: string;
  uncovered: string;
  parent_paths: Assembly[][] | null;
}

interface FrozenEvidence {
  product: Assembly;
  createdAt: string;
  sourceEventId: string;
  unit: 'EA';
  shortages: Shortage[];
}

export type ShortageResult =
  | { kind: 'historical'; evidence: FrozenEvidence }
  | { kind: 'denied' | 'missing' | 'stale' | 'unavailable' };

interface CurrentLeaf {
  sku: string;
  required: string;
  held: string;
  missing: string;
}

export type AllocationResult =
  | { kind: 'observed'; observedAt: string; leaves: CurrentLeaf[] }
  | {
      kind: 'partial';
      observedAt: string;
      reason: 'missing_structure' | 'not_waiting' | 'execution_started';
    }
  | { kind: 'denied' | 'stale' | 'unavailable' };

export const timestamp = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})(?![\s\S])/.test(
    value,
  ) &&
  Number.isFinite(Date.parse(value));

const balance = (value: unknown): value is string =>
  value === '0' || receiptPieces(value);

function materialPlanPath({ order, line }: PlanSelection) {
  return `/v1/inventory/reservations/${order}/${line}/material-plan`;
}

export function frozenShortagesPath(selection: PlanSelection) {
  return `${materialPlanPath(selection)}/${selection.plan}/shortages`;
}

function decodePath(value: unknown, root: Assembly): Assembly[] {
  if (!Array.isArray(value) || !value.length || value.length > 16)
    throw new Error('Invalid pinned path');
  const path = value.map((node: unknown) => {
    if (!object(node) || !sku(node['sku']) || !revision(node['revision']))
      throw new Error('Invalid pinned assembly');
    return { sku: node['sku'], revision: node['revision'] };
  });
  if (path[0].sku !== root.sku || path[0].revision !== root.revision)
    throw new Error('Pinned path does not start at the selected product');
  return path;
}

function decodeShortage(value: unknown, root: Assembly): Shortage {
  if (!object(value)) throw new Error('Invalid shortage');
  const { requested, reserved, uncovered, parent_paths } = value;
  const item = value['sku'];
  if (
    !sku(item) ||
    !receiptPieces(requested) ||
    !balance(reserved) ||
    !receiptPieces(uncovered) ||
    Number(requested) - Number(reserved) !== Number(uncovered)
  )
    throw new Error('Invalid historical quantities');
  if (
    parent_paths !== null &&
    (!Array.isArray(parent_paths) ||
      !parent_paths.length ||
      parent_paths.length > 256)
  )
    throw new Error('Invalid pinned paths');
  return {
    sku: item,
    requested,
    reserved,
    uncovered,
    parent_paths:
      parent_paths?.map((path: unknown) => decodePath(path, root)) ?? null,
  };
}

function decodeEvidence(
  body: unknown,
  selection: PlanSelection,
  materialPlanPath: string,
): FrozenEvidence {
  if (!object(body)) throw new Error('Invalid frozen material evidence');
  const { created_at, source_event_id, shortages, unit, product_revision } =
    body;
  const productSku = body['sku'];
  if (
    body['basis'] !== 'frozen_net_plan' ||
    body['order_id'] !== selection.order ||
    body['line_id'] !== selection.line ||
    body['plan_id'] !== selection.plan ||
    body['material_plan_path'] !== materialPlanPath ||
    body['current_allocation'] !== 'not_evaluated' ||
    body['expected_open_purchase_supply'] !== 'not_evaluated' ||
    unit !== 'EA' ||
    !sku(productSku) ||
    !revision(product_revision) ||
    !receiptId(source_event_id) ||
    !timestamp(created_at) ||
    !Array.isArray(shortages) ||
    shortages.length > 256
  )
    throw new Error('Invalid frozen material evidence');
  const product = { sku: productSku, revision: product_revision };
  const rows = shortages.map((row: unknown) => decodeShortage(row, product));
  if (rows.some((row, index) => index > 0 && rows[index - 1].sku >= row.sku))
    throw new Error('Invalid shortage order or duplicate material');
  return {
    product,
    createdAt: created_at,
    sourceEventId: source_event_id,
    unit,
    shortages: rows,
  };
}

export async function readFrozenShortages(
  selection: PlanSelection,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ShortageResult> {
  const path = materialPlanPath(selection);
  const response = await fetch(frozenShortagesPath(selection), {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 401 || response.status === 403)
    return { kind: 'denied' };
  if (response.status === 404) return { kind: 'missing' };
  if (response.status === 409) return { kind: 'stale' };
  if (!response.ok) return { kind: 'unavailable' };
  // The pinned owner bounds the entire tree to 256 nodes and 16 levels.
  const body = await readBoundedJson(response, 1024 * 1024);
  return {
    kind: 'historical',
    evidence: decodeEvidence(body, selection, path),
  };
}

function decodeCurrentLeaf(value: unknown): CurrentLeaf {
  if (!object(value)) throw new Error('Invalid leaf allocation');
  const { required_pieces, held_pieces, missing_pieces } = value;
  const item = value['sku'];
  if (
    !sku(item) ||
    !receiptPieces(required_pieces) ||
    !balance(held_pieces) ||
    !balance(missing_pieces) ||
    Number(required_pieces) - Number(held_pieces) !== Number(missing_pieces)
  )
    throw new Error('Invalid allocation quantities');
  return {
    sku: item,
    required: required_pieces,
    held: held_pieces,
    missing: missing_pieces,
  };
}

function decodeAllocation(
  body: unknown,
  selection: PlanSelection,
  historical: FrozenEvidence,
): AllocationResult {
  if (!object(body)) throw new Error('Invalid allocation evidence');
  const { observed_at, allocation } = body;
  if (
    body['order_id'] !== selection.order ||
    body['line_id'] !== selection.line ||
    body['plan_id'] !== selection.plan ||
    body['sku'] !== historical.product.sku ||
    body['product_revision'] !== historical.product.revision ||
    body['unit'] !== historical.unit ||
    !timestamp(observed_at) ||
    !object(allocation)
  )
    throw new Error('Unverified allocation evidence');
  // The owner records the observation to second precision.
  if (
    Date.parse(observed_at) <
    Math.floor(Date.parse(historical.createdAt) / 1000) * 1000
  )
    return { kind: 'stale' };

  if (allocation['state'] === 'unavailable' && !('leaves' in allocation)) {
    const reason = allocation['reason'];
    if (
      reason === 'missing_structure' ||
      reason === 'not_waiting' ||
      reason === 'execution_started'
    )
      return { kind: 'partial', reason, observedAt: observed_at };
  }
  const leaves = allocation['leaves'];
  if (
    allocation['state'] !== 'observed' ||
    'reason' in allocation ||
    !Array.isArray(leaves) ||
    leaves.length > 256
  )
    throw new Error('Invalid allocation state');
  const rows = leaves.map(decodeCurrentLeaf);
  if (rows.some((row, index) => index > 0 && rows[index - 1].sku >= row.sku))
    throw new Error('Invalid allocation order or duplicate material');
  return { kind: 'observed', observedAt: observed_at, leaves: rows };
}

export async function readCurrentAllocation(
  selection: PlanSelection,
  historical: FrozenEvidence,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<AllocationResult> {
  const path = `${materialPlanPath(selection)}/${selection.plan}/current-leaf-allocation`;
  const response = await fetch(path, {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 401 || response.status === 403)
    return { kind: 'denied' };
  if (response.status === 409) return { kind: 'stale' };
  if (!response.ok) return { kind: 'unavailable' };
  return decodeAllocation(
    await readBoundedJson(response, 128 * 1024),
    selection,
    historical,
  );
}
