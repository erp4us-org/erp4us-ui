import { purchaseOrderRead } from './article-api';
import { readBoundedJson } from './bounded-json';
import { readPurchaseDirectory } from './purchase-directory-api';

// Per-article business context for the catalog: stock from Inventory and
// issued purchase orders from Procurement. Each part is read only with its
// own grant; unknown stays unknown, a confirmed zero shows as zero.

export const stockDirectoryRead = 'inventory.warehouse-stock.directory.read';
export { purchaseOrderRead };

export type Part<T> =
  | { state: 'loading' | 'denied' | 'unavailable' | 'restricted' }
  | { state: 'known'; value: T };

export interface StockFigure {
  available: number;
  physical: number | null;
  warehouses: number;
}

export interface OrderFigure {
  pieces: number;
  orders: number;
  more: boolean;
  lastPrice: { amount: string; currency: string; number: string | null } | null;
}

const PAGE = 50;
const MAX_STOCK_PAGES = 4;

function commonPrefix(values: readonly string[]) {
  if (!values.length) return '';
  let prefix = values[0];
  for (const value of values)
    while (!value.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
}

const count = (value: unknown): number | null =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,9})$/.test(value)
    ? Number(value)
    : null;

async function stockPage(
  query: URLSearchParams,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const response = await fetch(`/v1/inventory/stock?${query}`, {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 401 || response.status === 403) return 'denied';
  if (response.status !== 200) {
    await response.body?.cancel();
    return 'unavailable';
  }
  const body = (await readBoundedJson(response, 256 * 1024)) as {
    rows?: unknown;
    next_after?: unknown;
  } | null;
  if (!body || !Array.isArray(body.rows)) return 'unavailable';
  return {
    rows: body.rows as Record<string, unknown>[],
    next: typeof body.next_after === 'string' ? body.next_after : null,
  };
}

// Reads the stock directory by the shared SKU prefix of the visible rows.
export async function readStock(
  skus: readonly string[],
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Map<string, Part<StockFigure>>> {
  const result = new Map<string, Part<StockFigure>>();
  const wanted = new Set(skus);
  const totals = new Map<string, StockFigure & { ids: Set<string> }>();
  const prefix = commonPrefix([...wanted]);
  const fail = (state: 'denied' | 'unavailable') => {
    for (const sku of wanted) result.set(sku, { state });
    return result;
  };
  let after: string | null = null;
  let last = '';
  let complete = false;
  try {
    for (let page = 0; page < MAX_STOCK_PAGES; page++) {
      const query = new URLSearchParams({ limit: String(PAGE) });
      if (prefix) query.set('sku_prefix', prefix);
      if (after) query.set('after', after);
      const read = await stockPage(query, headers, signal);
      if (read === 'denied' || read === 'unavailable') return fail(read);
      for (const row of read.rows) {
        const sku = typeof row['sku'] === 'string' ? row['sku'] : '';
        last = sku;
        if (!wanted.has(sku)) continue;
        const available = count(row['available']);
        if (available === null) return fail('unavailable');
        const physical = count(row['physical']);
        const entry = totals.get(sku) ?? {
          available: 0,
          physical: 0,
          warehouses: 0,
          ids: new Set<string>(),
        };
        entry.available += available;
        entry.physical =
          entry.physical === null || physical === null
            ? null
            : entry.physical + physical;
        entry.ids.add(String(row['warehouse_id']));
        entry.warehouses = entry.ids.size;
        totals.set(sku, entry);
      }
      after = read.next;
      if (!after) {
        complete = true;
        break;
      }
    }
  } catch {
    return fail('unavailable');
  }
  // Rows come in SKU order; anything after the last row read is not covered.
  for (const sku of wanted) {
    const entry = totals.get(sku);
    if (!complete && sku >= last) result.set(sku, { state: 'unavailable' });
    else
      result.set(sku, {
        state: 'known',
        value: entry
          ? {
              available: entry.available,
              physical: entry.physical,
              warehouses: entry.warehouses,
            }
          : { available: 0, physical: 0, warehouses: 0 },
      });
  }
  return result;
}

export async function readOrders(
  sku: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Part<OrderFigure>> {
  const read = await readPurchaseDirectory(headers, signal, { sku }, null, 25);
  if (read.kind === 'denied') return { state: 'denied' };
  if (read.kind !== 'ready') return { state: 'unavailable' };
  let pieces = 0;
  let lastPrice: OrderFigure['lastPrice'] = null;
  let latest = '';
  for (const entry of read.items)
    for (const line of entry.order.lines) {
      if (line.sku !== sku) continue;
      pieces += count(line.pieces) ?? 0;
      if (entry.issuedAt > latest) {
        latest = entry.issuedAt;
        lastPrice = {
          amount: line.unit_price,
          currency: entry.currency,
          number: entry.number,
        };
      }
    }
  return {
    state: 'known',
    value: {
      pieces,
      orders: read.items.length,
      more: read.nextCursor !== null,
      lastPrice,
    },
  };
}

// Runs tasks with a small concurrency so a catalog page stays light.
export async function pooled<T>(
  items: readonly string[],
  limit: number,
  task: (item: string) => Promise<T>,
  done: (item: string, value: T) => void,
) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift())
        done(item, await task(item));
    }),
  );
}
