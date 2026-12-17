import { listColumns } from './list-columns';

const catalogColumns = [
  'status',
  'stock',
  'ordered',
  'price',
  'standard',
  'images',
] as const;
export type CatalogColumn = (typeof catalogColumns)[number];

export function articleColumns() {
  return listColumns<CatalogColumn>(() => ({
    list: 'articles',
    available: catalogColumns,
    defaults: ['status', 'stock', 'ordered', 'price'],
  }));
}
