import { ownerRead, type OwnerCall } from './owner-client';
import { receiptId, receiptPieces } from './purchase-receipt-api';

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export function inventoryRelease(raw: unknown) {
  if (!object(raw)) return null;
  const { article_id, version_id, label } = raw;
  return receiptId(article_id) &&
    receiptId(version_id) &&
    typeof label === 'string' &&
    label.length <= 16 &&
    /^v[1-9]\d*\.(?:0|[1-9]\d*)$/.test(label)
    ? { articleId: article_id, id: version_id, label }
    : null;
}

function pieces(raw: unknown) {
  if (!object(raw) || raw['unit'] !== 'EA') return undefined;
  const value = raw['value'];
  return value === '0' || receiptPieces(value) ? Number(value) : undefined;
}

function balance(raw: Record<string, unknown>) {
  const physical = raw['in_stock'] === null ? null : pieces(raw['in_stock']);
  const available = pieces(raw['available']);
  return physical !== undefined &&
    available !== undefined &&
    (physical === null || physical >= available)
    ? { physical, available }
    : null;
}

export interface StockRelease {
  id: string;
  label: string;
  articleId: string;
  physical: number | null;
  available: number;
}

// Inventory's version layers belong to the warehouse pool. A bin, a different
// revision or an order's compatible quantity cannot supply this breakdown.
function releases(pool: Record<string, unknown>) {
  const total = balance(pool);
  if (!total) return null;
  const rows: StockRelease[] = [];
  const versions = pool['versions'];
  if (versions === undefined) return { total, rows };
  if (!Array.isArray(versions) || !versions.length) return null;
  const ids = new Set<string>();
  const labels = new Set<string>();
  let physical: number | null = 0;
  let available = 0;
  for (const layer of versions) {
    if (!object(layer)) return null;
    const release = inventoryRelease(layer['article_version']);
    const quantities = balance(layer);
    if (
      !release ||
      !quantities ||
      (quantities.physical === null) !== (total.physical === null) ||
      ids.has(release.id) ||
      labels.has(release.label) ||
      (rows.length && release.articleId !== rows[0].articleId)
    )
      return null;
    ids.add(release.id);
    labels.add(release.label);
    available += quantities.available;
    physical =
      physical === null || quantities.physical === null
        ? null
        : physical + quantities.physical;
    rows.push({ ...release, ...quantities });
  }
  return available === total.available && physical === total.physical
    ? { total, rows }
    : null;
}

export function readArticleStock(
  sku: string,
  revision: string | null,
  call: OwnerCall,
) {
  const query = new URLSearchParams({ sku });
  if (revision) query.set('product_revision', revision);
  return ownerRead(`/v1/inventory/article-stock?${query}`, call, (raw) => {
    if (
      !object(raw) ||
      raw['sku'] !== sku ||
      raw['product_revision'] !== revision ||
      !Array.isArray(raw['warehouses']) ||
      !raw['warehouses'].length ||
      raw['warehouses'].length > 10
    )
      return null;
    const result = new Map<string, NonNullable<ReturnType<typeof releases>>>();
    for (const warehouse of raw['warehouses']) {
      if (!object(warehouse)) return null;
      const id = warehouse['warehouse_id'];
      const pool = releases(warehouse);
      if (!receiptId(id) || result.has(id) || !pool) return null;
      result.set(id, pool);
    }
    return result;
  });
}
