import { articles, directoryStock, warehouse } from './novamotion.mjs';

const root = '/v1/inventory/warehouses';
const detail = `${root}/${warehouse}`;
const store = {
  id: warehouse,
  code: 'ASSEMBLY',
  name: 'Assembly and distribution',
  active: true,
  revision: 1,
  linked_existing: true,
};
const quantity = (value) => ({ value: String(value), unit: 'EA' });

// Snapshot the remaining finished stations at scenario creation. A later
// catalog release must not relabel or add pieces to an existing balance.
export function releaseStock(versions) {
  const { sku, id } = articles.find((item) => item.sku === 'NM-PACKER');
  const layers = versions.shippedReleases(id).map((article_version, index) => ({
    article_version,
    in_stock: quantity(index === 0 ? 3 : 5),
    available: quantity(index === 0 ? 3 : 5),
  }));
  const rows = [
    ...directoryStock,
    { sku, revision: null, physical: '8', available: '8' },
  ]
    .sort((a, b) => a.sku.localeCompare(b.sku))
    .map(({ sku, revision, physical, available }) => ({
      warehouse_id: warehouse,
      location_id: null,
      sku,
      revision,
      unit: 'EA',
      physical,
      reserved: String(Number(physical) - Number(available)),
      available,
    }));
  return (path, query) => {
    const layout = (value) => ({
      permission: 'inventory.warehouse.read',
      value,
    });
    if (path === root)
      return layout({
        rows: store.code.startsWith(query.get('prefix') ?? '') ? [store] : [],
        next_after: null,
      });
    if (path === detail) return layout(store);
    if (path === `${detail}/locations`)
      return layout({
        warehouse_revision: store.revision,
        rows: [],
        next_after: null,
      });
    if (path === `${detail}/bin-usage`)
      return {
        permission: 'inventory.warehouse-stock.read',
        value: { warehouse_revision: store.revision, rows: [] },
      };
    if (path === `${detail}/stock-movements`)
      return {
        permission: 'inventory.warehouse-stock.journal.read',
        value: { rows: [], next_after: null },
      };
    if (path === '/v1/inventory/stock')
      return {
        permission: 'inventory.warehouse-stock.directory.read',
        value: {
          rows:
            (!query.has('warehouse_id') ||
              query.get('warehouse_id') === warehouse) &&
            !query.has('after')
              ? rows.filter((item) =>
                  item.sku.startsWith(query.get('sku_prefix') ?? ''),
                )
              : [],
          next_after: null,
        },
      };
    const article = path === '/v1/inventory/article-stock';
    if (!article && path !== `${detail}/stock`) return null;
    const revision = query.get(article ? 'product_revision' : 'revision');
    const row = rows.find(
      (item) => item.sku === query.get('sku') && item.revision === revision,
    );
    if (!article) {
      const total = row && {
        physical: row.physical,
        available: row.available,
        reserved: row.reserved,
      };
      return {
        permission: 'inventory.warehouse-stock.read',
        value:
          row && !query.has('location_id')
            ? {
                ...row,
                total,
                buckets: [{ ...total, location_id: null }],
              }
            : null,
      };
    }
    return {
      permission: 'inventory.reservation.read',
      value: row
        ? {
            sku: row.sku,
            product_revision: revision,
            warehouses: [
              {
                warehouse_id: warehouse,
                ...(row.sku === sku ? { versions: layers } : {}),
                in_stock: quantity(row.physical),
                available: quantity(row.available),
                reserved: quantity(row.reserved),
                outstanding: quantity(0),
                on_order: quantity(0),
                orders: [],
                purchase_orders: [],
              },
            ],
          }
        : null,
    };
  };
}
