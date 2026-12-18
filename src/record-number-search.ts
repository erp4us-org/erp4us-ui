import type { Message } from './messages';
import {
  isPurchaseOrderNumber,
  purchaseDirectoryRoute,
  readPurchaseDirectory,
} from './purchase-directory-api';
import { isOrderNumber, salesOrdersRoute } from './sales-api';
import { readSalesDirectory } from './sales-directory-api';
import {
  isQuotationNumber,
  listQuotations,
  salesQuotationsRoute,
} from './sales-quotation-api';

type NumberKind = 'quotation' | 'sales-order' | 'purchase-order';
/** Hits by business number, and delivered units by exact serial number. */
export type RecordNumberKind = NumberKind | 'delivered-unit';

export interface RecordNumberQuery {
  kind: NumberKind;
  // What was typed, normalized: `SQ-0000` matches every number it starts.
  prefix: string;
  // The one number the digits name once padded, such as SQ-00000012.
  exact: string | null;
}

export interface RecordHit {
  kind: RecordNumberKind;
  number: string;
  detail: string;
  route: unknown[];
  query: Record<string, string>;
}

const kinds = {
  SQ: { kind: 'quotation', valid: isQuotationNumber },
  SO: { kind: 'sales-order', valid: isOrderNumber },
  PO: { kind: 'purchase-order', valid: isPurchaseOrderNumber },
} as const;

export const recordNumberTitles: Record<RecordNumberKind, Message> = {
  quotation: 'salesQuotations',
  'sales-order': 'salesOrders',
  'purchase-order': 'purchaseDirectory',
  'delivered-unit': 'deliveredUnits',
};

// Business numbers typed into the Workspace search: SQ-, SO- or PO- with
// none or some digits (a bare "so" stays a word). Digits with a non-zero one are padded to the owners'
// eight places, so `so-7` names SO-00000007.
export function recordNumberQuery(text: string): RecordNumberQuery | null {
  const match = /^(SQ|SO|PO)(?=[-0-9])-?([0-9]{0,19})$/iu.exec(text.trim());
  if (!match) return null;
  const code = match[1].toUpperCase() as keyof typeof kinds;
  const { kind, valid } = kinds[code];
  const digits = match[2];
  const padded = `${code}-${digits.padStart(8, '0')}`;
  return {
    kind,
    prefix: `${code}-${digits}`,
    exact: /[1-9]/u.test(digits) && valid(padded) ? padded : null,
  };
}

const shown = 4;

// Sales quotations filter by number prefix. Orders list numbers only exactly,
// so a prefix narrows their first page and the padded number is read exactly.
// Hits never claim a complete search.
export async function readRecordHits(
  query: RecordNumberQuery,
  can: Record<NumberKind, boolean>,
  scope: Record<string, string>,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<{ items: RecordHit[]; more: boolean }> {
  if (!can[query.kind]) return { items: [], more: false };
  const matches = (number: string | null | undefined): number is string =>
    !!number && (number === query.exact || number.startsWith(query.prefix));
  const hits: RecordHit[] = [];
  const add = (hit: RecordHit) => {
    if (!hits.some((known) => known.number === hit.number)) hits.push(hit);
  };
  let unread = false;
  if (query.kind === 'quotation') {
    const reads = await Promise.all([
      query.exact
        ? listQuotations(headers, signal, undefined, {
            quotation_number: query.exact,
          })
        : null,
      listQuotations(headers, signal, undefined, {
        number_prefix: query.prefix,
      }),
    ]);
    unread = reads[1].kind === 'ready' && reads[1].next !== null;
    for (const page of reads)
      if (page?.kind === 'ready')
        for (const item of page.items) {
          const number = item.issuance?.number;
          if (matches(number))
            add({
              kind: query.kind,
              number,
              detail: item.offer.customer.name,
              route: [salesQuotationsRoute, item.id],
              query: scope,
            });
        }
  } else if (query.kind === 'sales-order') {
    const reads = await Promise.all([
      query.exact
        ? readSalesDirectory(headers, signal, {
            field: 'order_number',
            value: query.exact,
          })
        : null,
      readSalesDirectory(headers, signal, null),
    ]);
    for (const read of reads)
      if (read?.kind === 'ready')
        for (const row of read.page.items) {
          const number = row.order.orderNumber;
          if (matches(number))
            add({
              kind: query.kind,
              number,
              detail: row.order.customer.name,
              route: [salesOrdersRoute, row.order.id],
              query:
                read.source === 'combined' || row.kind === 'partial-delivery'
                  ? { ...scope, kind: row.kind }
                  : scope,
            });
        }
  } else {
    const reads = await Promise.all([
      query.exact
        ? readPurchaseDirectory(
            headers,
            signal,
            { purchase_order_number: query.exact },
            null,
            1,
          )
        : null,
      readPurchaseDirectory(headers, signal, {}, null, 25),
    ]);
    for (const read of reads)
      if (read?.kind === 'ready')
        for (const item of read.items)
          if (matches(item.number))
            add({
              kind: query.kind,
              number: item.number,
              detail: item.order.supplier.name,
              route: [purchaseDirectoryRoute, item.number],
              query: scope,
            });
  }
  hits.sort(
    (a, b) =>
      Number(b.number === query.exact) - Number(a.number === query.exact) ||
      a.number.localeCompare(b.number),
  );
  return {
    items: hits.slice(0, shown),
    more: unread || hits.length > shown,
  };
}
