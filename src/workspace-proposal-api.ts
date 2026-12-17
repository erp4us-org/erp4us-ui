import { usersManageGrant } from './access-api';
import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';
import { importRoute, stockImportRoute } from './master-data-import-api';
import { isPurchaseOrderNumber } from './purchase-directory-api';
import { stockCorrectionRoute, stockSku } from './stock-correction-api';
import {
  calendarDate,
  supplierConfirmationWrite,
} from './supplier-confirmation-api';

// Commands the assistant prepared for confirmation (erp4us#643,
// contracts/openapi/registry-workspace-proposals-v1.yaml). Nothing is written
// before the person confirms; the owner checks its own permission then.
export type ProposalCommand =
  | 'supplier_confirmation'
  | 'add_user'
  | 'set_user_roles'
  | 'sales_quotation'
  | 'sales_order_from_quotation'
  | 'purchase_order_drafts'
  | 'goods_receipt'
  | 'shipment'
  | 'master_data_import'
  | 'stock_correction'
  | 'stock_import'
  | 'order_remainder_cancellation'
  | 'order_delivery_date';
export type ProposalStatus =
  'pending' | 'expired' | 'confirming' | 'confirmed' | 'rejected' | 'cancelled';
export type ProposalFact =
  | 'sku'
  | 'name'
  | 'quantity'
  | 'keeps'
  | 'deliveryDate'
  | 'ready'
  | 'open'
  | 'unitPrice'
  | 'net';
export type ProposalLine = { fact: ProposalFact; value: string }[];
type SupplierTerms = {
  date: string;
  quantity: string;
  unit: string;
  price: string;
  currency: string;
  per: string;
};
export type SupplierComparison = {
  item: string;
  ordered: SupplierTerms;
  confirmed: SupplierTerms;
};
export type ProposalParty = { role: 'customer' | 'supplier'; text: string };
export type ProposalGroup = {
  party: ProposalParty | null;
  lines: ProposalLine[];
  total: string | null;
  expected: string | null;
};
export type Proposal = {
  id: string;
  command: ProposalCommand;
  status: ProposalStatus;
  summary: string;
  permission: string;
  expiresAt: number;
  reference: string | null;
  party: ProposalParty | null;
  groups: ProposalGroup[];
  comparisons: SupplierComparison[];
  total: string | null;
};
export type ProposalCandidate = {
  resource: 'partner' | 'article';
  id: string;
  label: string;
  name: string;
};
// What a confirmation created, with a Workspace page where one exists.
export type ProposalOutcome = {
  firstPassword?: string;
  text: string | null;
  link: readonly [string, string] | null;
};
export type ConfirmResult =
  | {
      kind: 'confirmed';
      proposal: Proposal;
      replayed: boolean;
      outcome: ProposalOutcome;
    }
  | {
      kind: 'problem';
      status: number;
      title: string | null;
      detail: string | null;
    }
  | { kind: 'failed'; status: number };

const commands: readonly ProposalCommand[] = [
  'supplier_confirmation',
  'add_user',
  'set_user_roles',
  'sales_quotation',
  'sales_order_from_quotation',
  'purchase_order_drafts',
  'goods_receipt',
  'shipment',
  'master_data_import',
  'stock_correction',
  'stock_import',
  'order_remainder_cancellation',
  'order_delivery_date',
];
const statuses: readonly ProposalStatus[] = [
  'pending',
  'expired',
  'confirming',
  'confirmed',
  'rejected',
  'cancelled',
];

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, limit = 200): string | null {
  return typeof value === 'string' &&
    value.trim() &&
    Array.from(value).length <= limit &&
    !/[\u0000-\u001f\u007f]/.test(value)
    ? value
    : null;
}

// Owner values stay exactly as reported: strings are shown verbatim.
function amount(value: unknown): string | null {
  if (typeof value === 'string') return text(value, 64);
  if (!record(value)) return null;
  const figure = text(value['amount'], 32);
  const currency = text(value['currency'], 8);
  if (!figure || !currency) return null;
  const per = record(value['per']) ? quantity(value['per']) : null;
  return per && per !== '1 EA'
    ? `${currency} ${figure} / ${per}`
    : `${currency} ${figure}`;
}

function quantity(value: unknown): string | null {
  if (typeof value === 'string') return text(value, 32);
  if (!record(value)) return null;
  const figure = text(value['value'], 32);
  const unit = text(value['unit'], 16);
  return figure && unit ? `${figure} ${unit}` : null;
}

function party(
  value: unknown,
  role: ProposalParty['role'],
): ProposalParty | null {
  if (!record(value)) return null;
  const name = text(value['name']);
  const code = text(value['code'], 64);
  if (!name && !code) return null;
  return {
    role,
    text: name && code ? `${name} (${code})` : (name ?? code ?? ''),
  };
}

function terms(value: unknown): SupplierTerms | null {
  if (!record(value)) return null;
  const { delivery_date: date, quantity, unit_price: price } = value;
  if (
    !calendarDate(date) ||
    !record(quantity) ||
    !record(price) ||
    !record(price['per'])
  )
    return null;
  const { value: count, unit } = quantity;
  const { amount, currency, per } = price;
  const basis = per['value'];
  return typeof count === 'string' &&
    /^[1-9]\d{0,17}$/.test(count) &&
    typeof unit === 'string' &&
    /^[A-Z][A-Z0-9_-]{0,15}$/.test(unit) &&
    typeof amount === 'string' &&
    /^(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/.test(amount) &&
    typeof currency === 'string' &&
    /^[A-Z]{3}$/.test(currency) &&
    per['unit'] === unit &&
    typeof basis === 'string' &&
    /^[1-9]\d{0,17}$/.test(basis)
    ? { date, quantity: count, unit, price: amount, currency, per: basis }
    : null;
}

// Only compare complete lines on the same basis as the purchase order.
function comparisons(lines: unknown): SupplierComparison[] | null {
  if (!Array.isArray(lines) || !lines.length || lines.length > 50) return null;
  const rows: SupplierComparison[] = [];
  for (const line of lines) {
    if (!record(line)) return null;
    const item = text(line['supplier_article_number']);
    const ordered = terms(line['ordered']);
    const confirmed = terms(line['confirmed']);
    if (
      !item ||
      !ordered ||
      !confirmed ||
      ordered.unit !== confirmed.unit ||
      ordered.currency !== confirmed.currency ||
      ordered.per !== confirmed.per
    )
      return null;
    rows.push({ item, ordered, confirmed });
  }
  return rows;
}

function line(value: unknown): ProposalLine | null {
  if (!record(value)) return null;
  const facts: ProposalLine = [];
  const add = (fact: ProposalFact, shown: string | null) => {
    if (shown) facts.push({ fact, value: shown });
  };
  add('sku', text(value['sku'], 64));
  add('name', text(value['name']));
  add('quantity', quantity(value['quantity'] ?? value['ordered']));
  // A cancelled rest: each line keeps what shipped (erp4us#710).
  add('keeps', quantity(value['shipped']));
  // A proposed delivery date per line (erp4us#715).
  if ('delivery_date' in value)
    add(
      'deliveryDate',
      value['delivery_date'] === null ? '—' : text(value['delivery_date'], 32),
    );
  add('ready', quantity(value['ready']));
  add('open', quantity(value['open'] ?? value['outstanding']));
  add('unitPrice', amount(value['unit_price']));
  add('net', amount(value['net']));
  return facts.length ? facts : null;
}

function lines(value: unknown): ProposalLine[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 64)
    .map(line)
    .filter((entry): entry is ProposalLine => entry !== null);
}

function reference(details: Record<string, unknown>): string | null {
  for (const [key, field] of [
    ['quotation', 'quotation_number'],
    ['sales_order', 'order_number'],
    ['purchase_order', 'purchase_order_number'],
  ] as const) {
    const holder = details[key];
    if (record(holder)) {
      const number = text(holder[field], 64);
      if (number) return number;
    }
  }
  return null;
}

export function decodeProposal(value: unknown): Proposal | null {
  if (!record(value)) return null;
  const { id, command, status, summary, details, permission, confirm } = value;
  const expires =
    typeof value['expires_at'] === 'string'
      ? Date.parse(value['expires_at'])
      : NaN;
  if (
    typeof id !== 'string' ||
    !isArticleId(id) ||
    !commands.includes(command as ProposalCommand) ||
    !statuses.includes(status as ProposalStatus) ||
    !text(summary, 2000) ||
    !record(details) ||
    typeof permission !== 'string' ||
    !/^[a-z][a-z-]*(\.[a-z-]+){1,3}$/.test(permission) ||
    !Number.isFinite(expires) ||
    confirm !== `/v1/workspace/proposals/${id}/confirmation`
  )
    return null;
  const comparison =
    command === 'supplier_confirmation' ? comparisons(details['lines']) : [];
  const number = reference(details);
  if (
    (command === 'add_user' || command === 'set_user_roles') &&
    permission !== usersManageGrant
  )
    return null;
  if (
    command === 'supplier_confirmation' &&
    (permission !== supplierConfirmationWrite ||
      !comparison ||
      !number ||
      !isPurchaseOrderNumber(number) ||
      !record(details['purchase_order']) ||
      details['purchase_order']['purchase_order_number'] !== number ||
      'customer' in details ||
      !party(details['supplier'], 'supplier') ||
      'purchase_orders' in details)
  )
    return null;
  const groups: ProposalGroup[] = Array.isArray(details['purchase_orders'])
    ? details['purchase_orders']
        .slice(0, 16)
        .filter(record)
        .map((order) => ({
          party: party(order['supplier'], 'supplier'),
          lines: lines(order['lines']),
          total: amount(order['total']),
          expected: text(order['expected_date'], 32),
        }))
    : [
        {
          party: null,
          lines:
            command === 'supplier_confirmation' ? [] : lines(details['lines']),
          total: null,
          // The order date a delivery date proposal sets.
          expected:
            command === 'order_delivery_date'
              ? text(details['delivery_date'], 32)
              : null,
        },
      ];
  return {
    id,
    command: command as ProposalCommand,
    status: status as ProposalStatus,
    summary: summary as string,
    permission,
    expiresAt: expires,
    reference: number,
    comparisons: comparison ?? [],
    party:
      party(details['customer'], 'customer') ??
      party(details['supplier'], 'supplier'),
    groups: groups.filter((group) => group.lines.length || group.party),
    total: amount(details['total']),
  };
}

export function decodeCandidates(value: unknown): ProposalCandidate[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 32) return null;
  const candidates: ProposalCandidate[] = [];
  for (const entry of value) {
    if (!record(entry)) return null;
    const { resource, id } = entry;
    const label = text(entry['label'], 64);
    const name = text(entry['name']);
    if (
      (resource !== 'partner' && resource !== 'article') ||
      typeof id !== 'string' ||
      !isArticleId(id) ||
      !label ||
      !name
    )
      return null;
    if (!candidates.some((known) => known.id === id))
      candidates.push({ resource, id, label, name });
  }
  return candidates;
}

// The owner's answer names the record it created or changed; Sales
// quotations and orders have Workspace pages.
function page(route: string, id: unknown): readonly [string, string] | null {
  return typeof id === 'string' && isArticleId(id) ? [route, id] : null;
}

function outcome(command: ProposalCommand, body: unknown): ProposalOutcome {
  const value = record(body) ? body : {};
  switch (command) {
    case 'sales_quotation':
      return {
        text: text(value['quotation_number'], 64),
        link: page('/sales/quotations', value['id']),
      };
    case 'sales_order_from_quotation':
      return {
        text: text(value['order_number'], 64),
        link: page('/sales/orders', value['id']),
      };
    case 'order_remainder_cancellation':
    case 'order_delivery_date':
      return { text: null, link: page('/sales/orders', value['id']) };
    case 'purchase_order_drafts':
    case 'shipment':
      return {
        text: text(value['delivery_note_number'], 64),
        link: page('/sales/orders', value['sales_order_id']),
      };
    case 'master_data_import':
      return { text: null, link: page(importRoute, value['id']) };
    case 'stock_import':
      return { text: null, link: page(stockImportRoute, value['id']) };
    case 'stock_correction': {
      // Corrections are listed per article.
      const sku = value['sku'];
      return {
        text: null,
        link:
          typeof sku === 'string' && stockSku.test(sku)
            ? [stockCorrectionRoute, sku]
            : null,
      };
    }
    default:
      return { text: null, link: null };
  }
}

function request(
  method: 'GET' | 'POST' | 'DELETE',
  headers: Record<string, string>,
  signal: AbortSignal,
): RequestInit {
  return {
    method,
    headers,
    cache: 'no-store',
    credentials: 'omit',
    mode: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  };
}

function isJson(response: Response, type: string): boolean {
  return response.headers.get('Content-Type')?.split(';')[0]?.trim() === type;
}

export async function confirmProposal(
  proposal: Proposal,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ConfirmResult> {
  let response: Response;
  try {
    response = await fetch(
      `/v1/workspace/proposals/${proposal.id}/confirmation`,
      request('POST', headers, signal),
    );
  } catch {
    return { kind: 'failed', status: 0 };
  }
  try {
    if (response.status === 200 || response.status === 201) {
      const value = await readBoundedJson(response, 256 * 1024);
      if (!record(value) || !record(value['result']))
        return { kind: 'failed', status: 0 };
      const confirmed = decodeProposal(value['proposal']);
      if (
        !confirmed ||
        confirmed.id !== proposal.id ||
        confirmed.command !== proposal.command ||
        confirmed.status !== 'confirmed' ||
        typeof value['replayed'] !== 'boolean' ||
        (confirmed.command === 'supplier_confirmation' &&
          (confirmed.reference !== proposal.reference ||
            value['result']['service'] !== 'procurement' ||
            value['result']['status'] !== 200)) ||
        ((confirmed.command === 'add_user' ||
          confirmed.command === 'set_user_roles') &&
          (value['result']['service'] !== 'registry' ||
            value['result']['status'] !==
              (confirmed.command === 'add_user' ? 201 : 200)))
      )
        return { kind: 'failed', status: 0 };
      const body = value['result']['body'];
      const result = outcome(confirmed.command, body);
      if (
        confirmed.command === 'add_user' &&
        value['replayed'] === false &&
        record(body) &&
        typeof body['first_password'] === 'string'
      )
        result.firstPassword = body['first_password'];
      return {
        kind: 'confirmed',
        proposal: confirmed,
        replayed: value['replayed'] === true,
        outcome: result,
      };
    }
    if (isJson(response, 'application/problem+json')) {
      const problem = await readBoundedJson(response, 16 * 1024);
      return {
        kind: 'problem',
        status: response.status,
        title: record(problem) ? text(problem['title']) : null,
        detail: record(problem) ? text(problem['detail'], 1000) : null,
      };
    }
    void response.body?.cancel().catch(() => undefined);
    return { kind: 'failed', status: response.status };
  } catch {
    return { kind: 'failed', status: 0 };
  }
}

export async function cancelProposal(
  proposal: Proposal,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<number> {
  try {
    const response = await fetch(
      `/v1/workspace/proposals/${proposal.id}`,
      request('DELETE', headers, signal),
    );
    void response.body?.cancel().catch(() => undefined);
    return response.status;
  } catch {
    return 0;
  }
}
