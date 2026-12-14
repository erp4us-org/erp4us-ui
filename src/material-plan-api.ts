import { readBoundedJson } from './bounded-json';
import { type PlanSelection, timestamp } from './material-shortages-api';
import { receiptId, receiptPieces } from './purchase-receipt-api';

export const materialPlansRoute = '/material-plans';
export const materialPlanRead = 'inventory.material-plan.read';

interface PlanRow {
  sku: string;
  revision: string | null;
  requested: string;
  reserved: string;
  uncovered: string;
}

export interface MaterialPlan {
  id: string;
  order_id: string;
  line_id: string;
  production: PlanRow[];
  materials: PlanRow[];
}

interface SavedMaterialPlan extends MaterialPlan {
  sku: string;
  product_revision: string;
  warehouse_id: string;
  source_event_id: string;
  created_at: string;
}

type PlanResult =
  | { kind: 'found'; plan: SavedMaterialPlan }
  | { kind: 'denied' | 'missing' | 'stale' | 'unavailable' };

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const quantity = (value: unknown): value is string =>
  value === '0' || receiptPieces(value);

function decodeRows(value: unknown, limit: number): PlanRow[] {
  if (!Array.isArray(value) || value.length > limit)
    throw new Error('Invalid plan rows');
  const seen = new Set<string>();
  return value.map((row: unknown) => {
    if (!object(row)) throw new Error('Invalid plan row');
    const { sku, revision, requested, reserved, uncovered } = row;
    if (
      typeof sku !== 'string' ||
      !sku ||
      (revision !== null && (typeof revision !== 'string' || !revision)) ||
      !quantity(requested) ||
      !quantity(reserved) ||
      !quantity(uncovered) ||
      Number(requested) - Number(reserved) !== Number(uncovered)
    )
      throw new Error('Invalid plan quantities or item');
    const key = JSON.stringify([sku, revision]);
    if (seen.has(key)) throw new Error('Duplicate plan row');
    seen.add(key);
    return { sku, revision, requested, reserved, uncovered };
  });
}

// Without a plan id the line's current plan is read, as for a summary.
export async function readSavedMaterialPlan(
  selection: Omit<PlanSelection, 'plan'> & { plan?: string },
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PlanResult> {
  const { order, line, plan } = selection;
  try {
    const response = await fetch(
      `/v1/inventory/reservations/${order}/${line}/material-plan`,
      {
        method: 'GET',
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        cache: 'no-store',
        redirect: 'error',
      },
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status !== 200) return { kind: 'unavailable' };
    const body = await readBoundedJson(response, 512 * 1024);
    if (!object(body)) return { kind: 'unavailable' };
    const {
      id,
      order_id,
      line_id,
      sku,
      product_revision,
      warehouse_id,
      source_event_id,
      created_at,
      unit,
    } = body;
    if (
      !receiptId(id) ||
      order_id !== order ||
      line_id !== line ||
      typeof sku !== 'string' ||
      !sku ||
      typeof product_revision !== 'string' ||
      !product_revision ||
      !receiptId(warehouse_id) ||
      !receiptId(source_event_id) ||
      !timestamp(created_at) ||
      unit !== 'EA'
    )
      return { kind: 'unavailable' };
    if (plan !== undefined && id !== plan) return { kind: 'stale' };
    const production = decodeRows(body['production'], 257);
    const materials = decodeRows(body['materials'], 256);
    return {
      kind: 'found',
      plan: {
        id,
        order_id,
        line_id,
        sku,
        product_revision,
        warehouse_id,
        source_event_id,
        created_at,
        production,
        materials,
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}
