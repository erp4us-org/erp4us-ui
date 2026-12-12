import { receiptId } from './purchase-receipt-api';
import { warehouseItemRevision, warehouseSku } from './warehouse-api';

export const admissionRead = 'inventory.reservation.read';

export interface AdmissionKey {
  order: string;
  line: string;
}

export interface AdmissionCommand {
  warehouse_id: string;
  expected_order_revision: number;
  expected_warehouse_revision: number;
}

export function admissionPath(key: AdmissionKey) {
  return `/v1/inventory/order-admissions/${key.order}/${key.line}`;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function positivePieces(value: unknown): value is string {
  return (
    typeof value === 'string' && /^(?:[1-9]\d{0,2}|1000)(?![\s\S])/.test(value)
  );
}

function pieces(value: unknown): value is string {
  return value === '0' || positivePieces(value);
}

export function decodeAdmission(raw: unknown, key: AdmissionKey) {
  if (!object(raw)) return null;
  const {
    order_id,
    line_id,
    order_revision,
    confirmation_event_id,
    warehouse_id,
    warehouse_revision,
    sku,
    product_revision,
    unit,
    requested,
    allocated,
    shortage,
    commitments,
  } = raw;
  if (
    order_id !== key.order ||
    line_id !== key.line ||
    order_revision !== 2 ||
    !receiptId(confirmation_event_id) ||
    !receiptId(warehouse_id) ||
    typeof warehouse_revision !== 'number' ||
    !Number.isInteger(warehouse_revision) ||
    warehouse_revision < 1 ||
    warehouse_revision > 2_147_483_647 ||
    typeof sku !== 'string' ||
    !warehouseSku.test(sku) ||
    typeof product_revision !== 'string' ||
    !warehouseItemRevision.test(product_revision) ||
    unit !== 'EA' ||
    !positivePieces(requested) ||
    !pieces(allocated) ||
    !pieces(shortage) ||
    Number(requested) !== Number(allocated) + Number(shortage) ||
    !Array.isArray(commitments) ||
    commitments.length > 256
  )
    return null;
  const locations = new Map<string, string>();
  let held = 0;
  for (const commitment of commitments) {
    if (!object(commitment)) return null;
    const { location_id, quantity } = commitment;
    if (
      !receiptId(location_id) ||
      !positivePieces(quantity) ||
      locations.has(location_id)
    )
      return null;
    locations.set(location_id, quantity);
    held += Number(quantity);
  }
  if (held !== Number(allocated)) return null;
  return {
    order_revision,
    confirmation_event_id,
    warehouse_id,
    warehouse_revision,
    sku,
    product_revision,
    unit,
    requested,
    allocated,
    shortage,
    locations,
  };
}

export type OrderAdmission = NonNullable<ReturnType<typeof decodeAdmission>>;
