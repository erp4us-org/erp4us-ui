import { bomItems, integer, type BomDetailRecord } from './bom-explorer-api';
import { validRevision } from './bom-revision-api';
import { receiptId } from './purchase-receipt-api';
import {
  matches,
  object,
  recordedTime,
  warehousePieces,
  warehouseRequest,
} from './warehouse-api';

export const stockRunsRoute = '/manufacturing/stock-runs';
export const stockRunGrants = {
  read: 'manufacturing.stock-run.read',
  complete: 'manufacturing.stock-run.complete',
  unitRoles: 'master-data.article-unit-roles.read',
  posting: 'inventory.stock-run.read',
  post: 'inventory.stock-run.post',
} as const;

export function eligibleStockRunBom(bom: BomDetailRecord) {
  return (
    bom.status === 'released' &&
    bom.source === 'authored' &&
    bom.version >= 1 &&
    bom.lines.length >= 1 &&
    bom.lines.length <= 32
  );
}

const skuPattern = /^[A-Z0-9-]{1,32}(?![\s\S])/;
export const shortfallPattern = /^(?:0|[1-9][0-9]{0,5})(?![\s\S])/;
const deltaPattern = /^-?(?:[1-9][0-9]{0,5}|1000000)(?![\s\S])/;

export interface StockRunPosition {
  warehouse_id: string;
  location_id: string;
}

interface StockRunItem {
  sku: string;
  revision: string | null;
  quantity: string;
}

export interface StockRunActuals extends StockRunPosition {
  sku: string;
  revision: string;
  bom_version: number;
  unit: 'EA';
  planned_output: string;
  good_output: string;
  unexplained_shortfall: string;
  inputs: StockRunItem[];
}

interface UnitRolePin {
  sku: string;
  article_id: string;
  unit_roles_revision: number;
}

export interface StockRunCompletion extends StockRunActuals {
  recorded_by: string;
  unit_role_pins: UnitRolePin[];
}

export interface StockRunMovement extends StockRunItem {
  movement_id: string;
}

export interface StockRunPosting extends StockRunPosition {
  posting_id: string;
  posted_by: string;
  posted_at: string;
  movements: StockRunMovement[];
}

export function sameStockRunActuals(
  left: StockRunActuals,
  right: StockRunActuals,
) {
  return (
    left.sku === right.sku &&
    left.revision === right.revision &&
    left.bom_version === right.bom_version &&
    left.warehouse_id === right.warehouse_id &&
    left.location_id === right.location_id &&
    left.planned_output === right.planned_output &&
    left.good_output === right.good_output &&
    left.unexplained_shortfall === right.unexplained_shortfall &&
    left.inputs.length === right.inputs.length &&
    left.inputs.every((item) =>
      right.inputs.some(
        (candidate) =>
          item.sku === candidate.sku &&
          item.revision === candidate.revision &&
          item.quantity === candidate.quantity,
      ),
    )
  );
}

function decodeItem(
  value: unknown,
  quantityPattern: RegExp,
): StockRunItem | null {
  if (!object(value)) return null;
  const { sku, revision, quantity } = value;
  return matches(sku, skuPattern) &&
    (revision === null || validRevision(revision)) &&
    matches(quantity, quantityPattern)
    ? { sku, revision, quantity }
    : null;
}

function decodeUnitPin(value: unknown): UnitRolePin | null {
  if (!object(value)) return null;
  const { sku, article_id, unit_roles_revision } = value;
  return matches(sku, skuPattern) &&
    receiptId(article_id) &&
    integer(unit_roles_revision, 1)
    ? { sku, article_id, unit_roles_revision }
    : null;
}

type Headers = Record<string, string>;

function decodeCompletion(
  value: unknown,
  id: string,
  headers: Headers,
): StockRunCompletion | null {
  if (!object(value)) return null;
  const {
    run_id,
    tenant_id,
    organization_id,
    recorded_by,
    sku,
    revision,
    bom_version,
    warehouse_id,
    location_id,
    unit,
    planned_output,
    good_output,
    unexplained_shortfall,
  } = value;
  const inputs = bomItems(value['inputs'], 32, (item) =>
    decodeItem(item, warehousePieces),
  );
  const unit_role_pins = bomItems(value['unit_role_pins'], 33, decodeUnitPin);
  if (
    run_id !== id ||
    tenant_id !== headers['X-Erp4us-Tenant'] ||
    organization_id !== headers['X-Erp4us-Organization'] ||
    !receiptId(recorded_by) ||
    !matches(sku, skuPattern) ||
    !validRevision(revision) ||
    !integer(bom_version, 1) ||
    !receiptId(warehouse_id) ||
    !receiptId(location_id) ||
    unit !== 'EA' ||
    !matches(planned_output, warehousePieces) ||
    !matches(good_output, warehousePieces) ||
    !matches(unexplained_shortfall, shortfallPattern) ||
    Number(planned_output) - Number(good_output) !==
      Number(unexplained_shortfall) ||
    !inputs?.length ||
    new Set([sku, ...inputs.map((input) => input.sku)]).size !==
      inputs.length + 1 ||
    unit_role_pins?.length !== inputs.length + 1 ||
    ![sku, ...inputs.map((input) => input.sku)].every((item) =>
      unit_role_pins.some((pin) => pin.sku === item),
    )
  )
    return null;
  return {
    recorded_by,
    sku,
    revision,
    bom_version,
    warehouse_id,
    location_id,
    unit,
    planned_output,
    good_output,
    unexplained_shortfall,
    inputs,
    unit_role_pins,
  };
}

function decodeMovement(value: unknown): StockRunMovement | null {
  const item = decodeItem(value, deltaPattern);
  return item && object(value) && receiptId(value['movement_id'])
    ? { ...item, movement_id: value['movement_id'] }
    : null;
}

function decodePosting(value: unknown, id: string): StockRunPosting | null {
  if (!object(value)) return null;
  const {
    run_id,
    posting_id,
    warehouse_id,
    location_id,
    posted_at,
    posted_by,
    unit,
  } = value;
  const movements = bomItems(value['movements'], 33, decodeMovement);
  return run_id === id &&
    unit === 'EA' &&
    receiptId(posting_id) &&
    receiptId(warehouse_id) &&
    receiptId(location_id) &&
    receiptId(posted_by) &&
    recordedTime(posted_at) &&
    movements &&
    movements.length >= 2 &&
    new Set(movements.map((item) => item.movement_id)).size ===
      movements.length &&
    new Set(movements.map((item) => item.sku)).size === movements.length &&
    movements.filter((item) => !item.quantity.startsWith('-')).length === 1
    ? { posting_id, warehouse_id, location_id, posted_at, posted_by, movements }
    : null;
}

export function stockRunCompletion(
  id: string,
  headers: Headers,
  signal: AbortSignal,
  actuals?: StockRunActuals,
) {
  return warehouseRequest(
    `/v1/manufacturing/stock-runs/${id}/completion`,
    headers,
    signal,
    (value) => decodeCompletion(value, id, headers),
    actuals && { method: 'POST', body: actuals },
  );
}

export function stockRunPosting(
  id: string,
  headers: Headers,
  signal: AbortSignal,
  post = false,
) {
  return warehouseRequest(
    `/v1/inventory/stock-runs/${id}/posting`,
    headers,
    signal,
    (value) => decodePosting(value, id),
    post ? { method: 'POST' } : undefined,
  );
}
