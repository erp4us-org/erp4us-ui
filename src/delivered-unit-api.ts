import { isSerialNumber } from './order-shipping-api';
import { ownerRead, type OwnerCall } from './owner-client';
import { receiptId } from './purchase-receipt-api';

// Delivered units ("as built", erp4us#753): Inventory keeps one immutable
// record per shipped serial number with the version that actually shipped and
// the parts recorded at delivery. Service and retrofits are appended as
// changes; the current state is the delivery plus those changes.
export const deliveredUnitsRoute = '/delivered-units';
export const deliveredUnitRead = 'inventory.instance.read';

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const instant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  /^\d{4}-\d{2}-\d{2}T/.test(value) &&
  !Number.isNaN(Date.parse(value));
const label = (value: unknown): value is string =>
  typeof value === 'string' && /^v\d{1,6}\.\d{1,6}$/.test(value);
const sku = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Z0-9-]{1,32}$/.test(value);

/** What a typed term must look like before the central search asks Inventory
 * for a serial number: one word with at least one digit. */
export const serialSearchTerm = (text: string) =>
  isSerialNumber(text) && !/\s/.test(text) && /\d/.test(text) ? text : null;

export interface DeliveredUnit {
  id: string;
  serial: string;
  sku: string;
  /** Missing on units shipped before versions were recorded. */
  articleId: string | null;
  version: { id: string; label: string } | null;
  customerId: string | null;
  orderId: string;
  shipmentId: string;
  shippedAt: string;
}

function decodeUnit(raw: unknown, serial: string): DeliveredUnit | null {
  if (!object(raw)) return null;
  const {
    instance_id,
    serial_number,
    article_id,
    version_id,
    version,
    customer_id,
    sales_order_id,
    shipment_id,
    shipped_at,
  } = raw;
  const versioned = version_id !== undefined;
  if (
    !receiptId(instance_id) ||
    serial_number !== serial ||
    !sku(raw['sku']) ||
    !receiptId(sales_order_id) ||
    !receiptId(shipment_id) ||
    !instant(shipped_at) ||
    (article_id !== undefined && !receiptId(article_id)) ||
    (versioned &&
      (article_id === undefined ||
        !receiptId(version_id) ||
        !label(version))) ||
    (customer_id !== undefined && !receiptId(customer_id))
  )
    return null;
  return {
    id: instance_id,
    serial,
    sku: raw['sku'] as string,
    articleId: (article_id as string | undefined) ?? null,
    version: versioned
      ? { id: version_id as string, label: version as string }
      : null,
    customerId: (customer_id as string | undefined) ?? null,
    orderId: sales_order_id,
    shipmentId: shipment_id,
    shippedAt: shipped_at,
  };
}

/** The delivered units with exactly this serial number (one per article). */
export function readDeliveredUnits(serial: string, call: OwnerCall) {
  const query = new URLSearchParams({ serial_number: serial });
  return ownerRead(`/v1/inventory/instances?${query}`, call, (raw) => {
    if (!object(raw) || !Array.isArray(raw['items'])) return null;
    if (raw['items'].length > 50) return null;
    const units = raw['items'].map((item) => decodeUnit(item, serial));
    return units.every(Boolean) &&
      new Set(units.map((unit) => unit?.id)).size === units.length
      ? (units as DeliveredUnit[])
      : null;
  });
}

export interface UnitPart {
  articleId: string;
  versionId: string;
  quantity: { value: string; unit: string };
  /** A numbered part that is itself a delivered unit. */
  unitId: string | null;
}

export interface UnitChange {
  revision: number;
  changedAt: string;
  changedBy: string;
  reason: string;
  removed: UnitPart[];
  installed: UnitPart[];
}

export interface UnitHistory {
  revision: number;
  delivered: UnitPart[];
  current: UnitPart[];
  changes: UnitChange[];
  nextAfter: number | null;
}

function decodeParts(raw: unknown): UnitPart[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 50) return null;
  const parts: UnitPart[] = [];
  for (const item of raw) {
    if (!object(item)) return null;
    const { article_id, version_id, quantity, instance_id } = item;
    if (
      !receiptId(article_id) ||
      !receiptId(version_id) ||
      !object(quantity) ||
      typeof quantity['value'] !== 'string' ||
      !/^(?:[1-9]\d{0,17}(?:\.\d{0,5}[1-9])?|0\.\d{0,5}[1-9])$/.test(
        quantity['value'],
      ) ||
      typeof quantity['unit'] !== 'string' ||
      !/^[A-Z][A-Z0-9_-]{0,15}$/.test(quantity['unit']) ||
      (instance_id !== undefined && !receiptId(instance_id))
    )
      return null;
    parts.push({
      articleId: article_id,
      versionId: version_id,
      quantity: { value: quantity['value'], unit: quantity['unit'] },
      unitId: (instance_id as string | undefined) ?? null,
    });
  }
  return parts;
}

function decodeChange(raw: unknown): UnitChange | null {
  if (!object(raw) || !object(raw['command'])) return null;
  const { revision, changed_at, changed_by, command } = raw;
  const removed = decodeParts(command['removed']);
  const installed = decodeParts(command['installed']);
  const reason = command['reason'];
  return Number.isSafeInteger(revision) &&
    (revision as number) >= 1 &&
    instant(changed_at) &&
    receiptId(changed_by) &&
    typeof reason === 'string' &&
    reason.length >= 1 &&
    reason.length <= 500 &&
    removed &&
    installed
    ? {
        revision: revision as number,
        changedAt: changed_at,
        changedBy: changed_by,
        reason,
        removed,
        installed,
      }
    : null;
}

/** The delivery record, the current parts and a page of recorded changes. */
export function readUnitHistory(unitId: string, call: OwnerCall, after = 0) {
  const query = after ? `?after_revision=${after}` : '';
  return ownerRead(
    `/v1/inventory/instances/${encodeURIComponent(unitId)}/changes${query}`,
    call,
    (raw): UnitHistory | null => {
      if (!object(raw) || !Array.isArray(raw['items'])) return null;
      const { revision, next_after_revision: next } = raw;
      const delivered = decodeParts(raw['delivered_components']);
      const current = decodeParts(raw['current_components']);
      const changes = raw['items'].slice(0, 26).map(decodeChange);
      return Number.isSafeInteger(revision) &&
        (revision as number) >= 0 &&
        raw['items'].length <= 25 &&
        delivered &&
        current &&
        changes.every(Boolean) &&
        (next === null || (Number.isSafeInteger(next) && (next as number) >= 1))
        ? {
            revision: revision as number,
            delivered,
            current,
            changes: changes as UnitChange[],
            nextAfter: next as number | null,
          }
        : null;
    },
  );
}
