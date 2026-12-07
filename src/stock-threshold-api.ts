import { readBoundedJson } from './bounded-json';
import { timestamp } from './material-shortages-api';
import { receiptId, receiptPieces } from './purchase-receipt-api';

export const stockThresholdRoute = '/stock-threshold';
export const stockThresholdPermission = 'inventory.stock-threshold.read';
export const stockThresholdValue = receiptPieces;

export interface StockWarehouse {
  tenant_id: string;
  organization_id: string;
  warehouse_id: string;
}

export function decodeStockWarehouse(value: unknown): StockWarehouse | null {
  if (!record(value)) return null;
  const { tenant_id, organization_id, warehouse_id } = value;
  return receiptId(tenant_id) &&
    receiptId(organization_id) &&
    receiptId(warehouse_id)
    ? { tenant_id, organization_id, warehouse_id }
    : null;
}

interface StockRow {
  sku: string;
  revision: string | null;
  available: number;
  onHand: { physical: number; held: number } | null;
}

export type StockResult =
  | { kind: 'answer'; observedAt: string; expiresAt: number; rows: StockRow[] }
  | {
      kind:
        'missing' | 'denied' | 'oversize' | 'stale' | 'unavailable' | 'failed';
    };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pieces(value: unknown): number | null {
  return typeof value === 'string' &&
    /^(?:0|[1-9][0-9]{0,9})(?![\s\S])/.test(value) &&
    Number(value) <= 2_147_483_647
    ? Number(value)
    : null;
}

function decodeRow(value: unknown, threshold: number): StockRow | null {
  if (!record(value)) return null;
  const { sku, revision, available, physical, held } = value;
  const free = pieces(available);
  if (
    typeof sku !== 'string' ||
    !/^[A-Z0-9-]{1,64}(?![\s\S])/.test(sku) ||
    (revision !== null &&
      (typeof revision !== 'string' ||
        !/^[A-Za-z0-9._-]{1,32}(?![\s\S])/.test(revision))) ||
    free === null ||
    free >= threshold
  )
    return null;
  if (!('physical' in value) && !('held' in value))
    return { sku, revision, available: free, onHand: null };
  const onHand = pieces(physical);
  const reserved = pieces(held);
  return onHand !== null && reserved !== null && free + reserved === onHand
    ? {
        sku,
        revision,
        available: free,
        onHand: { physical: onHand, held: reserved },
      }
    : null;
}

export function decodeStockAnswer(
  value: unknown,
  warehouse: string,
  threshold: string,
): StockResult {
  if (
    !record(value) ||
    value['warehouse_id'] !== warehouse ||
    value['unit'] !== 'EA' ||
    value['threshold'] !== threshold ||
    !timestamp(value['observed_at']) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value['observed_at']) ||
    !Array.isArray(value['rows']) ||
    value['rows'].length > 256
  )
    return { kind: 'failed' };

  const observedAt = value['observed_at'];
  const observed = Date.parse(observedAt);
  if (new Date(observed).toISOString().replace('.000Z', 'Z') !== observedAt)
    return { kind: 'failed' };
  // The owner measures freshness in whole seconds. A small allowance for
  // clock skew avoids rejecting an otherwise fresh, slightly future timestamp.
  const now = Date.now();
  const expiresAt = Math.min(observed, now) + 31_000;
  if (now >= expiresAt || observed > now + 5_000) return { kind: 'stale' };

  const maximum = Number(threshold);
  const rows: StockRow[] = [];
  const seen = new Set<string>();
  for (const raw of value['rows']) {
    const row = decodeRow(raw, maximum);
    if (!row) return { kind: 'failed' };
    const key = `${row.sku}/${row.revision ?? ''}`;
    const previous = rows.at(-1);
    if (seen.has(key) || (previous && compareRows(previous, row) >= 0))
      return { kind: 'failed' };
    seen.add(key);
    rows.push(row);
  }
  return { kind: 'answer', observedAt, expiresAt, rows };
}

function compareRows(a: StockRow, b: StockRow): number {
  if (a.available !== b.available) return a.available - b.available;
  // Both identifiers are ASCII; the owner sorts bytewise, null revision first.
  if (a.sku !== b.sku) return a.sku < b.sku ? -1 : 1;
  const left = a.revision ?? '';
  const right = b.revision ?? '';
  return left === right ? 0 : left < right ? -1 : 1;
}

export async function readStockThreshold(
  warehouse: string,
  threshold: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<StockResult> {
  try {
    const response = await fetch(stockThresholdEvidence(warehouse, threshold), {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    switch (response.status) {
      case 200:
        return decodeStockAnswer(
          await readBoundedJson(response, 128 * 1024),
          warehouse,
          threshold,
        );
      case 401:
      case 403:
        return { kind: 'denied' };
      case 404:
        return { kind: 'missing' };
      case 422:
        return { kind: 'oversize' };
      case 503:
        return { kind: 'unavailable' };
      default:
        return { kind: 'failed' };
    }
  } catch {
    return { kind: 'failed' };
  }
}

export function stockThresholdEvidence(
  warehouse: string,
  threshold: string,
): string {
  const query = new URLSearchParams({ unit: 'EA', threshold });
  return `/v1/inventory/warehouses/${warehouse}/stock-threshold?${query}`;
}
