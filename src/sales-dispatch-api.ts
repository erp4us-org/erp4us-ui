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
    value['sku'] !== 'NM-1000' ||
    value['product_revision'] !== 'A' ||
    value['unit'] !== 'EA' ||
    !ownerTime(requestedAt)
  )
    throw new Error('Unverified dispatch');

  const snapshot = { id, pieces, revision, requestedAt, pin: 'NM-1000/A' };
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
