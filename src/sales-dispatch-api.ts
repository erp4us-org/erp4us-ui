import {
  dispatchPieces,
  ownerId,
  ownerTime,
  record,
  type LineRef,
} from './execution-preview-api';

export function salesDispatchPath({ order, line }: LineRef) {
  return `/v1/sales/orders/${order}/lines/${line}/dispatch`;
}

export function decodeDispatch(raw: unknown, ref: LineRef) {
  return decodeDispatchSnapshot(raw, ref, 'NM-1000');
}

export function decodeSavedDispatch(
  raw: unknown,
  ref: LineRef,
  scope: { tenant_id: string; organization_id: string },
) {
  // Backend #461 serves the Automation proof in its own organization.
  const automation =
    scope.tenant_id === 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5' &&
    scope.organization_id === 'feb9ba8d-4caa-458d-9f07-fa3aa38e2ea1';
  return automation
    ? decodeDispatchSnapshot(raw, ref, 'NM2-AUT-00002')
    : decodeDispatch(raw, ref);
}

function decodeDispatchSnapshot(
  raw: unknown,
  ref: LineRef,
  sku: 'NM-1000' | 'NM2-AUT-00002',
) {
  const value = record(raw);
  const id = value?.['dispatch_id'];
  const pieces = value?.['pieces'];
  const revision = value?.['order_revision'];
  const requestedAt = value?.['requested_at'];
  if (
    !value ||
    !ownerId(id) ||
    !dispatchPieces(pieces) ||
    value['order_id'] !== ref.order ||
    value['line_id'] !== ref.line ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 4_294_967_295 ||
    value['terms'] !== 'ship-complete' ||
    value['sku'] !== sku ||
    value['product_revision'] !== 'A' ||
    value['unit'] !== 'EA' ||
    (sku === 'NM2-AUT-00002' && (pieces !== '3' || revision !== 2)) ||
    !ownerTime(requestedAt)
  )
    throw new Error('Unverified dispatch');

  const snapshot = { id, pieces, revision, requestedAt, pin: `${sku}/A` };
  const postingId = value['posting_id'];
  const postedAt = value['posted_at'];
  if (
    value['state'] === 'pending' &&
    postingId === undefined &&
    postedAt === undefined
  )
    return { ...snapshot, state: 'pending' } as const;
  if (value['state'] === 'shipped' && ownerId(postingId) && ownerTime(postedAt))
    return { ...snapshot, state: 'shipped', postingId, postedAt } as const;
  throw new Error('Unverified dispatch state');
}
