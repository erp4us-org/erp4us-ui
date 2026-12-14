import { receiptId } from './purchase-receipt-api';
import {
  decodeSettlement,
  warehouseItemRevision,
  warehouseSku,
} from './warehouse-api';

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

export function positivePieces(value: unknown): value is string {
  return (
    typeof value === 'string' && /^(?:[1-9]\d{0,2}|1000)(?![\s\S])/.test(value)
  );
}

export function pieces(value: unknown): value is string {
  return value === '0' || positivePieces(value);
}

export function layoutRevision(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2_147_483_647
  );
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
    !layoutRevision(warehouse_revision) ||
    typeof sku !== 'string' ||
    !warehouseSku.test(sku) ||
    typeof product_revision !== 'string' ||
    !warehouseItemRevision.test(product_revision) ||
    unit !== 'EA' ||
    !positivePieces(requested) ||
    !pieces(allocated) ||
    !pieces(shortage) ||
    Number(requested) !== Number(allocated) + Number(shortage)
  )
    return null;
  const locations = decodeCommitments(commitments, allocated);
  if (!locations) return null;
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

export function decodeCommitments(raw: unknown, held: string) {
  if (!Array.isArray(raw) || raw.length > 256) return null;
  const locations = new Map<string, string>();
  let total = 0;
  for (const commitment of raw) {
    if (!object(commitment)) return null;
    const { location_id, quantity } = commitment;
    if (
      !receiptId(location_id) ||
      !positivePieces(quantity) ||
      locations.has(location_id)
    )
      return null;
    locations.set(location_id, quantity);
    total += Number(quantity);
  }
  return total === Number(held) ? locations : null;
}

export type OrderAdmission = NonNullable<ReturnType<typeof decodeAdmission>>;

export type SettlementAction = 'release' | 'consume';

export function settlementPath(key: AdmissionKey) {
  return `${admissionPath(key)}/settlement`;
}

export function settlementCommand(
  admission: OrderAdmission,
  revision: number,
  action: SettlementAction,
  reason: string,
) {
  return {
    action,
    reason,
    warehouse_id: admission.warehouse_id,
    expected_warehouse_revision: revision,
    expected_order_revision: admission.order_revision,
    confirmation_event_id: admission.confirmation_event_id,
    commitments: Array.from(admission.locations, ([location_id, quantity]) => ({
      location_id,
      quantity,
    })),
  };
}

export type SettlementCommand = ReturnType<typeof settlementCommand>;

export function settlementEffect(
  location_id: string,
  quantity: string,
  action: SettlementAction,
) {
  const decrease = quantity === '0' ? '0' : `-${quantity}`;
  return {
    location_id,
    physical_delta: action === 'consume' ? decrease : '0',
    held_delta: decrease,
    free_delta: action === 'release' ? quantity : '0',
  };
}

export function decodeOrderSettlement(raw: unknown, admission: OrderAdmission) {
  if (!object(raw) || !object(raw['intent'])) return null;
  const { intent, effects } = raw;
  const terminal = decodeSettlement(
    { ...raw, action: intent['action'], reason: intent['reason'] },
    admission.allocated,
  );
  const revision = intent['expected_warehouse_revision'];
  if (
    !terminal ||
    !layoutRevision(revision) ||
    revision < admission.warehouse_revision
  )
    return null;

  const command = settlementCommand(
    admission,
    revision,
    terminal.action,
    terminal.reason,
  );
  const commitments = intent['commitments'];
  if (
    intent['warehouse_id'] !== command.warehouse_id ||
    intent['expected_order_revision'] !== command.expected_order_revision ||
    intent['confirmation_event_id'] !== command.confirmation_event_id ||
    !Array.isArray(commitments) ||
    commitments.length !== command.commitments.length ||
    !Array.isArray(effects) ||
    effects.length !== command.commitments.length
  )
    return null;

  const rows = command.commitments.map(({ location_id, quantity }) =>
    settlementEffect(location_id, quantity, terminal.action),
  );
  if (
    !command.commitments.every(({ location_id, quantity }, index) => {
      const commitment: unknown = commitments[index];
      return (
        object(commitment) &&
        commitment['location_id'] === location_id &&
        commitment['quantity'] === quantity
      );
    }) ||
    !rows.every((row, index) => {
      const effect: unknown = effects[index];
      return (
        object(effect) &&
        effect['location_id'] === row.location_id &&
        effect['physical_delta'] === row.physical_delta &&
        effect['held_delta'] === row.held_delta &&
        effect['free_delta'] === row.free_delta
      );
    })
  )
    return null;
  return { ...terminal, intent: command, effects: rows };
}

export function decodeOrderLifecycle(raw: unknown, key: AdmissionKey) {
  if (!object(raw)) return null;
  const admission = decodeAdmission(raw['admission'], key);
  const revision = raw['current_warehouse_revision'];
  if (
    !admission ||
    !layoutRevision(revision) ||
    revision < admission.warehouse_revision
  )
    return null;
  if (raw['settlement'] === null)
    return { admission, revision, settlement: null };
  const settlement = decodeOrderSettlement(raw['settlement'], admission);
  return settlement && settlement.intent.expected_warehouse_revision <= revision
    ? { admission, revision, settlement }
    : null;
}

export type OrderLifecycle = NonNullable<
  ReturnType<typeof decodeOrderLifecycle>
>;

export function sameAdmission(left: OrderAdmission, right: OrderAdmission) {
  const { locations: leftBins, ...leftEvidence } = left;
  const { locations: rightBins, ...rightEvidence } = right;
  return (
    JSON.stringify(leftEvidence) === JSON.stringify(rightEvidence) &&
    JSON.stringify([...leftBins]) === JSON.stringify([...rightBins])
  );
}
