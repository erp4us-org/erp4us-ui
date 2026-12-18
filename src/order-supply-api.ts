import { readBoundedJson } from './bounded-json';
import { receiptId, receiptPieces } from './purchase-receipt-api';

export interface LineReservation {
  requested: string;
  reserved: string;
  outstanding: string;
  unit: string;
  /** Since inventory-v1 1.21: what the line ordered (requested plus
   * shipped) and what has shipped; null from an older Inventory. */
  ordered: string | null;
  shipped: string | null;
}

export type LineReservationResult =
  | { kind: 'found'; reservation: LineReservation }
  | { kind: 'missing' | 'denied' | 'unavailable' };

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const quantity = (value: unknown): value is string =>
  value === '0' || receiptPieces(value);

/**
 * The Inventory reservation of one order line: how much is requested,
 * reserved and still outstanding. A 404 means Inventory has not admitted
 * the line yet; the UI does not retry here, the line status page does.
 */
export async function readLineReservation(
  order: string,
  line: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<LineReservationResult> {
  if (!receiptId(order) || !receiptId(line)) return { kind: 'unavailable' };
  try {
    const response = await fetch(
      `/v1/inventory/reservations/${order}/${line}`,
      {
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        cache: 'no-store',
        redirect: 'error',
      },
    );
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status !== 200) return { kind: 'unavailable' };
    const body = await readBoundedJson(response, 16 * 1024);
    if (!object(body)) return { kind: 'unavailable' };
    const { order_id, line_id, requested, reserved, outstanding, unit } = body;
    const { ordered, shipped } = body;
    const counted =
      quantity(ordered) &&
      quantity(shipped) &&
      Number(requested) + Number(shipped) === Number(ordered);
    if (
      order_id !== order ||
      line_id !== line ||
      !quantity(requested) ||
      !quantity(reserved) ||
      !quantity(outstanding) ||
      typeof unit !== 'string' ||
      !/^[A-Z]{1,8}(?![\s\S])/.test(unit) ||
      Number(requested) - Number(reserved) !== Number(outstanding)
    )
      return { kind: 'unavailable' };
    return {
      kind: 'found',
      reservation: {
        requested,
        reserved,
        outstanding,
        unit,
        ordered: counted ? ordered : null,
        shipped: counted ? shipped : null,
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}
