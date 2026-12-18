import { isSerialNumber } from './order-shipping-api';
import { ownerRead, ownerWrite, type OwnerCall } from './owner-client';
import { receiptId } from './purchase-receipt-api';

// Delivered units ("as built", erp4us#753): Inventory keeps one immutable
// record per shipped serial number with the version that actually shipped and
// the parts recorded at delivery. Service and retrofits are appended as
// changes; the current state is the delivery plus those changes.
export const deliveredUnitsRoute = '/delivered-units';
export const deliveredUnitRead = 'inventory.instance.read';
export const deliveredUnitChange = 'inventory.instance.change';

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

function decodeUnit(raw: unknown, serial?: string): DeliveredUnit | null {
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
    !isSerialNumber(serial_number) ||
    (serial !== undefined && serial_number !== serial) ||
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
    serial: serial_number,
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

/** Where-used: the delivered units that contain an article (or one of its
 * versions), directly or inside a numbered part, as delivered or now. */
export interface UnitsContaining {
  units: DeliveredUnit[];
  /** All matches; only the newest 50 are listed. */
  total: number;
}

export function findUnitsContaining(
  filter: { articleId: string; versionId: string | null; current: boolean },
  call: OwnerCall,
) {
  const query = new URLSearchParams({ contains_article_id: filter.articleId });
  if (filter.versionId) query.set('contains_version_id', filter.versionId);
  query.set('current', String(filter.current));
  return ownerRead(
    `/v1/inventory/instances?${query}`,
    call,
    (raw): UnitsContaining | null => {
      if (!object(raw) || !Array.isArray(raw['items'])) return null;
      if (raw['items'].length > 50) return null;
      const units = raw['items'].map((item) => decodeUnit(item));
      const total = raw['total'] ?? units.length;
      return units.every(Boolean) &&
        new Set(units.map((unit) => unit?.id)).size === units.length &&
        Number.isSafeInteger(total) &&
        (total as number) >= units.length
        ? { units: units as DeliveredUnit[], total: total as number }
        : null;
    },
  );
}

export const serviceKinds = [
  'maintenance',
  'repair',
  'part_replaced',
  'retrofit',
  'inspection',
] as const;
export type ServiceKind = (typeof serviceKinds)[number];

export interface UnitPart {
  articleId: string;
  versionId: string;
  quantity: { value: string; unit: string };
  /** A numbered part that is itself a delivered unit. */
  unitId: string | null;
  /** A numbered bought part's own number, e.g. a drive. */
  serial: string | null;
  /** Parts inside a numbered part (one level only). */
  components: UnitPart[];
}

export interface UnitChange {
  revision: number;
  changedAt: string;
  changedBy: string;
  reason: string;
  kind: ServiceKind | null;
  /** `YYYY-MM-DD`, the day of the work; null when only recorded. */
  performedOn: string | null;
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

const day = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

function decodeParts(raw: unknown, inner = false): UnitPart[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 50) return null;
  const parts: UnitPart[] = [];
  for (const item of raw) {
    if (!object(item)) return null;
    const { article_id, version_id, quantity, instance_id, serial_number } =
      item;
    // Only a numbered part holds parts, and only one level deep.
    const components =
      item['components'] === undefined ||
      (!inner && serial_number !== undefined)
        ? decodeParts(item['components'], true)
        : null;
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
      (instance_id !== undefined && !receiptId(instance_id)) ||
      (serial_number !== undefined && !isSerialNumber(serial_number)) ||
      !components
    )
      return null;
    parts.push({
      articleId: article_id,
      versionId: version_id,
      quantity: { value: quantity['value'], unit: quantity['unit'] },
      unitId: (instance_id as string | undefined) ?? null,
      serial: (serial_number as string | undefined) ?? null,
      components,
    });
  }
  return parts;
}

function decodeChange(raw: unknown): UnitChange | null {
  if (!object(raw) || !object(raw['command'])) return null;
  const { revision, changed_at, changed_by, command } = raw;
  const removed = decodeParts(command['removed']);
  const installed = decodeParts(command['installed']);
  const { reason, kind, performed_on } = command;
  return Number.isSafeInteger(revision) &&
    (revision as number) >= 1 &&
    instant(changed_at) &&
    receiptId(changed_by) &&
    typeof reason === 'string' &&
    reason.length >= 1 &&
    reason.length <= 500 &&
    (kind === undefined || serviceKinds.includes(kind as ServiceKind)) &&
    (performed_on === undefined || day(performed_on)) &&
    removed &&
    installed
    ? {
        revision: revision as number,
        changedAt: changed_at,
        changedBy: changed_by,
        reason,
        kind: (kind as ServiceKind | undefined) ?? null,
        performedOn: (performed_on as string | undefined) ?? null,
        removed,
        installed,
      }
    : null;
}

/** The delivery record, the current parts and a page of recorded changes. */
export function readUnitHistory(unitId: string, call: OwnerCall, after = 0) {
  const query = after ? `?after_revision=${after}` : '';
  return ownerRead(
    changesPath(unitId) + query,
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

const changesPath = (unitId: string) =>
  `/v1/inventory/instances/${encodeURIComponent(unitId)}/changes`;

export interface ServiceEntry {
  commandId: string;
  expectedRevision: number;
  reason: string;
  kind: ServiceKind;
  performedOn: string;
  removed: UnitPart[];
  installed: UnitPart[];
}

const encodePart = (part: UnitPart): Record<string, unknown> => ({
  article_id: part.articleId,
  version_id: part.versionId,
  quantity: part.quantity,
  ...(part.unitId ? { instance_id: part.unitId } : {}),
  ...(part.serial ? { serial_number: part.serial } : {}),
  ...(part.components.length
    ? { components: part.components.map(encodePart) }
    : {}),
});

/** Appends one service entry. A stale revision, a part that is no longer
 * installed or a number already in the unit answers `conflict`. */
export function recordServiceEntry(
  unitId: string,
  entry: ServiceEntry,
  call: OwnerCall,
) {
  return ownerWrite(
    changesPath(unitId),
    {
      command_id: entry.commandId,
      expected_revision: entry.expectedRevision,
      reason: entry.reason,
      kind: entry.kind,
      performed_on: entry.performedOn,
      ...(entry.removed.length
        ? { removed: entry.removed.map(encodePart) }
        : {}),
      ...(entry.installed.length
        ? { installed: entry.installed.map(encodePart) }
        : {}),
    },
    call,
    decodeChange,
  );
}
