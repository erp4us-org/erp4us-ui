import { readBoundedJson } from './bounded-json';
import {
  decodeSalesOrder,
  decodeSalesRow,
  requestSales,
  type SalesOrder,
} from './sales-api';
import type { QuotationLineInput } from './sales-quotation-api';

export const salesOrderChangeGrant = 'sales.order.change';
export const salesOrderCancelGrant = 'sales.order.cancel';

// A kept line by ID with its new quantity, or a new line priced like a
// quotation line (catalog price unless overridden).
export type OrderLineChange =
  { id: string; pieces: string; unit?: 'EA' | 'H' } | QuotationLineInput;
export type OrderChange = {
  deliveryDate?: string;
  // The complete line set to keep; lines left out are removed by Sales.
  lines?: OrderLineChange[];
};

export type OrderCommandResult =
  | { kind: 'saved'; revision: number }
  | {
      kind:
        'denied' | 'missing' | 'stale' | 'refused' | 'invalid' | 'unavailable';
    };

/** Change or cancel a draft or confirmed Sales order (erp4us#657). The
 * caller keeps the command ID for the same reviewed revision and body, so a
 * retry after a lost response returns the saved result instead of a second
 * command. The answer only counts when it is the same order one revision on. */
async function sendOrderCommand(
  id: string,
  segment: 'change' | 'cancellation' | 'remainder-cancellation',
  body: Record<string, unknown> & { expected_revision: number },
  expectedStatus: (status: string) => boolean,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OrderCommandResult> {
  try {
    const response = await requestSales(
      `/v1/sales/orders/${encodeURIComponent(id)}/${segment}`,
      headers,
      signal,
      body,
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 409) return { kind: 'stale' };
    if (response.status === 422) return { kind: 'refused' };
    if (response.status === 400 || response.status === 413)
      return { kind: 'invalid' };
    if (!response.ok) return { kind: 'unavailable' };
    const order = decodeSalesOrder(await readBoundedJson(response, 64 * 1024));
    return order?.id === id &&
      order.revision === body.expected_revision + 1 &&
      expectedStatus(order.status)
      ? { kind: 'saved', revision: order.revision }
      : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

export function changeSalesOrder(
  order: { id: string; revision: number; status: string },
  commandId: string,
  change: OrderChange,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return sendOrderCommand(
    order.id,
    'change',
    {
      command_id: commandId,
      expected_revision: order.revision,
      ...(change.deliveryDate ? { delivery_date: change.deliveryDate } : {}),
      ...(change.lines
        ? {
            lines: change.lines.map((line) =>
              'id' in line
                ? {
                    id: line.id,
                    quantity: { value: line.pieces, unit: line.unit ?? 'EA' },
                  }
                : line,
            ),
          }
        : {}),
    },
    (status) => status === order.status,
    headers,
    signal,
  );
}

export function cancelSalesOrder(
  order: { id: string; revision: number },
  commandId: string,
  reason: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return sendOrderCommand(
    order.id,
    'cancellation',
    {
      command_id: commandId,
      expected_revision: order.revision,
      reason,
    },
    (status) => status === 'cancelled',
    headers,
    signal,
  );
}

/** Cancel the open rest of a partly shipped order (erp4us#710). Without
 * `lines` every line shrinks to what was delivered; otherwise only the named
 * lines shrink to their new quantity. The order stays confirmed. */
export function cancelOrderRemainder(
  order: { id: string; revision: number },
  commandId: string,
  reason: string,
  lines: { id: string; quantity: string; unit: 'EA' | 'H' }[] | null,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return sendOrderCommand(
    order.id,
    'remainder-cancellation',
    {
      command_id: commandId,
      expected_revision: order.revision,
      reason,
      ...(lines
        ? {
            lines: lines.map((line) => ({
              id: line.id,
              quantity: { value: line.quantity, unit: line.unit },
            })),
          }
        : {}),
    },
    (status) => status === 'confirmed',
    headers,
    signal,
  );
}

export const serviceDoneGrant = 'sales.order.service-done';
export type ServiceDoneResult =
  | { kind: 'saved'; order: SalesOrder }
  | { kind: 'denied' | 'missing' | 'refused' | 'unavailable' };

/** Mark a service line of a confirmed order done (erp4us#684). No body and
 * no revision: marking a done line again returns the order as it is. */
export async function markServiceDone(
  orderId: string,
  lineId: string,
  orderNumber: string | null | undefined,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ServiceDoneResult> {
  try {
    const response = await fetch(
      `/v1/sales/orders/${encodeURIComponent(orderId)}/service-lines/${encodeURIComponent(lineId)}/done`,
      {
        method: 'POST',
        headers: { ...headers, Accept: 'application/json' },
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        cache: 'no-store',
        redirect: 'error',
      },
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 404) return { kind: 'missing' };
    if (response.status === 422) return { kind: 'refused' };
    if (!response.ok) return { kind: 'unavailable' };
    const order = decodeSalesRow(
      await readBoundedJson(response, 64 * 1024),
      orderNumber,
    );
    return order?.id === orderId
      ? { kind: 'saved', order }
      : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}
