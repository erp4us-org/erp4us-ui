import {
  admissionPath,
  decodeAdmission,
  decodeCommitments,
  layoutRevision,
  pieces,
  positivePieces,
  type AdmissionKey,
} from './order-admission-api';
import type { PartialOrderLine } from './partial-order-api';
import { receiptId } from './purchase-receipt-api';
import { warehouseRequest } from './warehouse-api';

export function fulfillmentPath(key: AdmissionKey) {
  return `${admissionPath(key)}/fulfillment`;
}

type Revisions = {
  expected_revision: number;
  expected_warehouse_revision: number;
};

export type FulfillmentCommand = Revisions &
  ({ action: 'allocate' } | { action: 'dispatch'; pieces: string });

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodePosition(raw: unknown, requested: string) {
  if (!object(raw)) return null;
  const { revision, shipped, held, backordered, commitments } = raw;
  if (
    !layoutRevision(revision) ||
    !pieces(shipped) ||
    !pieces(held) ||
    !pieces(backordered) ||
    Number(requested) !== Number(shipped) + Number(held) + Number(backordered)
  )
    return null;
  const locations = decodeCommitments(commitments, held);
  return locations ? { revision, shipped, held, backordered, locations } : null;
}

export function decodeFulfillment(
  raw: unknown,
  key: AdmissionKey,
  line: PartialOrderLine,
) {
  if (!object(raw)) return null;
  const admission = decodeAdmission(raw['admission'], key);
  const position = decodePosition(raw['position'], line.pieces);
  const layout = raw['current_warehouse_revision'];
  return admission &&
    position &&
    layoutRevision(layout) &&
    layout >= admission.warehouse_revision &&
    admission.sku === line.sku &&
    admission.product_revision === line.product_revision &&
    admission.requested === line.pieces
    ? { admission, position, layout }
    : null;
}

export type Fulfillment = NonNullable<ReturnType<typeof decodeFulfillment>>;

function decodeIntent(raw: unknown): FulfillmentCommand | null {
  if (!object(raw)) return null;
  const { expected_revision, expected_warehouse_revision, action, pieces } =
    raw;
  if (
    !layoutRevision(expected_revision) ||
    !layoutRevision(expected_warehouse_revision)
  )
    return null;
  const revisions = { expected_revision, expected_warehouse_revision };
  if (action === 'allocate' && pieces === undefined)
    return { ...revisions, action };
  if (action === 'dispatch' && positivePieces(pieces))
    return { ...revisions, action, pieces };
  return null;
}

export function decodeFulfillmentEntry(
  raw: unknown,
  commandId: string,
  requested: string,
) {
  if (!object(raw)) return null;
  const { command_id, actor, recorded_at, effects } = raw;
  const intent = decodeIntent(raw['intent']);
  const position = decodePosition(raw['position'], requested);
  if (
    command_id !== commandId ||
    !receiptId(actor) ||
    typeof recorded_at !== 'string' ||
    !Number.isFinite(Date.parse(recorded_at)) ||
    !intent ||
    !position ||
    position.revision !== intent.expected_revision + 1 ||
    !Array.isArray(effects) ||
    effects.length < 1 ||
    effects.length > 256
  )
    return null;
  const bins = new Map<string, string>();
  let moved = 0;
  for (const effect of effects) {
    if (!object(effect)) return null;
    const { location_id, physical_delta, held_delta, free_delta } = effect;
    if (!receiptId(location_id) || bins.has(location_id)) return null;
    const quantity =
      typeof held_delta === 'string' && intent.action === 'dispatch'
        ? held_delta.slice(1)
        : held_delta;
    if (!positivePieces(quantity)) return null;
    const negative = `-${quantity}`;
    if (
      intent.action === 'dispatch'
        ? held_delta !== negative ||
          physical_delta !== negative ||
          free_delta !== '0'
        : physical_delta !== '0' || free_delta !== negative
    )
      return null;
    bins.set(location_id, quantity);
    moved += Number(quantity);
  }
  if (
    moved > Number(requested) ||
    (intent.action === 'dispatch' &&
      (moved !== Number(intent.pieces) || moved > Number(position.shipped))) ||
    (intent.action === 'allocate' && moved > Number(position.held))
  )
    return null;
  return { command_id, actor, recorded_at, intent, position, bins, moved };
}

export function readFulfillment(
  key: AdmissionKey,
  line: PartialOrderLine,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return warehouseRequest(fulfillmentPath(key), headers, signal, (raw) =>
    decodeFulfillment(raw, key, line),
  );
}

export function fulfillmentJournalFragment(line: string, command: string) {
  return `fulfillment/${line}/${command}`;
}

export function fulfillmentJournalRef(fragment: string | null) {
  const [prefix, line, command, ...extra] = (fragment ?? '').split('/');
  return (prefix === 'fulfillment' || prefix === 'replenishment') &&
    receiptId(line) &&
    receiptId(command) &&
    !extra.length
    ? { kind: prefix, line, command }
    : null;
}
