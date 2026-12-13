import { layoutRevision } from './order-admission-api';
import type { PartialOrderLine } from './partial-order-api';
import { receiptId } from './purchase-receipt-api';
import { warehousePieces, warehousesPath } from './warehouse-api';

export type ReplenishmentCommand = {
  movement_id: string;
  source_location_id: string;
  destination_location_id: string;
  expected_revision: number;
  destination_warehouse_id: string;
  destination_expected_revision: number;
  sku: string;
  revision: string;
  unit: 'EA';
  quantity: string;
  business_reference: string;
};

export function transferPath(warehouse: string) {
  return `${warehousesPath}/${warehouse}/stock-transfers`;
}

export function receiptJournalFragment(line: string, movement: string) {
  return `replenishment/${line}/${movement}`;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function endpoint(raw: unknown) {
  if (!object(raw)) return null;
  const { warehouse_id, location_id, warehouse_revision } = raw;
  return receiptId(warehouse_id) &&
    receiptId(location_id) &&
    layoutRevision(warehouse_revision)
    ? { warehouse_id, location_id, warehouse_revision }
    : null;
}

export function decodeReceiptPosting(
  raw: unknown,
  movement: string,
  item: Pick<PartialOrderLine, 'sku' | 'product_revision' | 'unit'>,
  warehouse: string,
  reference: string,
) {
  if (!object(raw)) return null;
  const source = endpoint(raw['source']);
  const destination = endpoint(raw['destination']);
  const { movement_id, quantity, recorded_at, actor } = raw;
  return movement_id === movement &&
    receiptId(actor) &&
    raw['sku'] === item.sku &&
    raw['revision'] === item.product_revision &&
    raw['unit'] === item.unit &&
    raw['business_reference'] === reference &&
    typeof quantity === 'string' &&
    warehousePieces.test(quantity) &&
    typeof recorded_at === 'string' &&
    Number.isFinite(Date.parse(recorded_at)) &&
    source &&
    destination?.warehouse_id === warehouse &&
    source.warehouse_id !== warehouse
    ? { movement_id, quantity, recorded_at, actor, source, destination }
    : null;
}

export function decodeReplenishment(
  raw: unknown,
  sourceWarehouse: string,
  command: ReplenishmentCommand,
  actor: string | undefined,
) {
  const entry = decodeReceiptPosting(
    raw,
    command.movement_id,
    {
      sku: command.sku,
      product_revision: command.revision,
      unit: command.unit,
    },
    command.destination_warehouse_id,
    command.business_reference,
  );
  return entry &&
    object(raw) &&
    raw['reason'] === null &&
    entry.actor === actor &&
    entry.quantity === command.quantity &&
    entry.source.warehouse_id === sourceWarehouse &&
    entry.source.location_id === command.source_location_id &&
    entry.source.warehouse_revision === command.expected_revision &&
    entry.destination.location_id === command.destination_location_id &&
    entry.destination.warehouse_revision ===
      command.destination_expected_revision
    ? entry
    : null;
}
