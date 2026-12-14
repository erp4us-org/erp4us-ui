import { validSku } from './bom-revision-api';
import type { Message } from './messages';
import type {
  StockRunCompletion,
  StockRunMovement,
  StockRunPosition,
  StockRunPosting,
} from './stock-run-api';
import {
  decodeJournal,
  decodeStock,
  warehouseRequest,
  warehousesPath,
  type Movement,
  type StockQuery,
  type WarehouseResult,
} from './warehouse-api';

export function stockRunReadNotice(
  result: WarehouseResult<unknown> | undefined,
  missing: Message,
): Message {
  if (!result) return 'stockRunReadFailed';
  switch (result.kind) {
    case 'denied':
      return 'stockRunDenied';
    case 'missing':
      return missing;
    case 'unavailable':
      return 'stockOwnerUnavailable';
    case 'stale':
      return 'warehouseStale';
    default:
      return 'stockRunReadFailed';
  }
}

export function postingMatches(
  completion: StockRunCompletion,
  posting: StockRunPosting,
) {
  return (
    posting.warehouse_id === completion.warehouse_id &&
    posting.location_id === completion.location_id &&
    posting.movements.length === completion.inputs.length + 1 &&
    posting.movements.some(
      (item) =>
        item.sku === completion.sku &&
        item.revision === completion.revision &&
        item.quantity === completion.good_output,
    ) &&
    completion.inputs.every((input) =>
      posting.movements.some(
        (item) =>
          item.sku === input.sku &&
          item.revision === input.revision &&
          item.quantity === `-${input.quantity}`,
      ),
    )
  );
}

export function readRunStock(
  position: StockRunPosition,
  item: Pick<StockQuery, 'sku' | 'revision'>,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const query = { ...item, location_id: position.location_id };
  const params = new URLSearchParams({
    sku: item.sku,
    location_id: position.location_id,
  });
  if (item.revision !== null) params.set('revision', item.revision);
  return warehouseRequest(
    `${warehousesPath}/${position.warehouse_id}/stock?${params}`,
    headers,
    signal,
    (value) => decodeStock(value, position.warehouse_id, query),
  );
}

function matchesMovement(
  row: Movement,
  posting: StockRunPosting,
  item: StockRunMovement,
) {
  const debit = item.quantity.startsWith('-');
  const endpoint = debit ? row.source : row.destination;
  return (
    row.kind === 'production-posting' &&
    row.references.movement_id === item.movement_id &&
    row.references.posting_id === posting.posting_id &&
    'sku' in row.item &&
    validSku(row.item.sku) &&
    row.item.sku === item.sku &&
    row.item.revision === item.revision &&
    row.warehouse_delta === item.quantity &&
    endpoint?.location_id === posting.location_id &&
    (!endpoint.warehouse_id ||
      endpoint.warehouse_id === posting.warehouse_id) &&
    (debit ? row.destination : row.source) === null
  );
}

export async function readRunJournal(
  posting: StockRunPosting,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<WarehouseResult<Movement[]>> {
  const rows: Movement[] = [];
  const remaining = new Map(
    posting.movements.map((item) => [item.movement_id, item]),
  );
  let after: string | null = null;
  // The owner has a warehouse journal cursor, with no exact movement lookup.
  for (let page = 0; page < 5; page++) {
    const query = new URLSearchParams({ limit: '50' });
    if (after) query.set('after', after);
    const result = await warehouseRequest(
      `${warehousesPath}/${posting.warehouse_id}/stock-movements?${query}`,
      headers,
      signal,
      decodeJournal,
    );
    if (result.kind !== 'ok') return result;
    for (const row of result.value.rows) {
      const item = remaining.get(row.references.movement_id ?? '');
      if (item && matchesMovement(row, posting, item)) {
        rows.push(row);
        remaining.delete(item.movement_id);
      }
    }
    after = result.value.next_after;
    if (!after || remaining.size === 0) break;
  }
  return { kind: 'ok', value: rows, status: 200 };
}
