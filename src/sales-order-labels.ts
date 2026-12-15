import { salesOrderRead } from './article-api';
import { readSalesDirectory } from './sales-directory-api';

/** "SO-00000012 · Atlas Handling" for each Sales order ID the reader may
 * see; orders Sales does not show are left out. At most 100 lookups. */
export async function readOrderLabels(
  ids: readonly string[],
  permissions: readonly string[],
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ReadonlyMap<string, string>> {
  if (!permissions.includes(salesOrderRead)) return new Map();
  const unique = [...new Set(ids)].slice(0, 100);
  const entries = await Promise.all(
    unique.map(async (id): Promise<[string, string] | null> => {
      const result = await readSalesDirectory(headers, signal, {
        field: 'order_id',
        value: id,
      });
      if (result.kind !== 'ready') return null;
      const row = result.page.items.find(
        (item) => item.order.id.toLowerCase() === id,
      );
      if (!row) return null;
      const label = [row.order.orderNumber, row.order.customer.name]
        .filter(Boolean)
        .join(' · ');
      return label ? [id, label] : null;
    }),
  );
  return new Map(entries.filter((entry) => entry !== null));
}
