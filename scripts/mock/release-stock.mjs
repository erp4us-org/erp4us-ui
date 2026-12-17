import { articles, warehouse } from './novamotion.mjs';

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
  const balance = { physical: '8', reserved: '0', available: '8' };
  const row = {
    warehouse_id: warehouse,
    location_id: null,
    sku,
    revision: null,
    unit: 'EA',
    ...balance,
  };
  const pool = {
    warehouse_id: warehouse,
    versions: layers,
    in_stock: quantity(8),
    available: quantity(8),
    reserved: quantity(0),
    outstanding: quantity(0),
    on_order: quantity(0),
    orders: [],
    purchase_orders: [],
  };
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
    if (path === '/v1/inventory/stock' && query.has('warehouse_id'))
      return {
        permission: 'inventory.warehouse-stock.directory.read',
        value: {
          rows:
            query.get('warehouse_id') === warehouse &&
            sku.startsWith(query.get('sku_prefix') ?? '')
              ? [row]
              : [],
          next_after: null,
        },
      };
    if (path === `${detail}/stock`)
      return {
        permission: 'inventory.warehouse-stock.read',
        value:
          query.get('sku') === sku &&
          !query.has('revision') &&
          !query.has('location_id')
            ? {
                ...row,
                total: balance,
                buckets: [{ ...balance, location_id: null }],
              }
            : null,
      };
    if (path === '/v1/inventory/article-stock')
      return {
        permission: 'inventory.reservation.read',
        value:
          query.get('sku') === sku && !query.has('product_revision')
            ? { sku, product_revision: null, warehouses: [pool] }
            : null,
      };
    return null;
  };
}
