import { readBoundedJson } from './bounded-json';
import { receiptId, receiptPieces } from './purchase-receipt-api';

export const supplierConfirmationRoute = '/supplier-confirmations';
export const supplierConfirmationWrite =
  'procurement.purchase-order.confirmation.write';

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const code = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Z0-9-]{1,32}(?![\s\S])/.test(value);
export const calendarDate = (value: unknown): value is string => {
  if (
    typeof value !== 'string' ||
    !/^(?!0000)\d{4}-\d{2}-\d{2}(?![\s\S])/.test(value)
  )
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

export const confirmationFieldValidators = {
  supplier_code: code,
  purchase_order_id: receiptId,
  purchase_line_id: receiptId,
  proposed_pieces: receiptPieces,
  proposed_delivery_date: calendarDate,
};
export type EvidenceField = keyof typeof confirmationFieldValidators;

type Field =
  | { status: 'extracted'; value: string; source_lines: number[] }
  | {
      status: 'missing' | 'invalid' | 'ambiguous';
      value: null;
      source_lines: number[];
    };

function sourceLines(value: unknown, lineCount: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.every(
      (line, index) =>
        Number.isInteger(line) &&
        line >= 1 &&
        line <= lineCount &&
        (index === 0 || line > value[index - 1]),
    )
  );
}

function field(key: EvidenceField, body: unknown, lineCount: number): Field {
  if (object(body)) {
    const { status, value, source_lines } = body;
    if (sourceLines(source_lines, lineCount)) {
      if (
        status === 'extracted' &&
        source_lines.length === 1 &&
        confirmationFieldValidators[key](value)
      )
        return { status, value, source_lines };
      if (
        value === null &&
        ((status === 'missing' && source_lines.length === 0) ||
          (status === 'invalid' && source_lines.length === 1) ||
          (status === 'ambiguous' && source_lines.length >= 2))
      )
        return { status, value, source_lines };
    }
  }
  throw new Error('Invalid supplier confirmation field');
}

function issuedLine(body: unknown) {
  if (!object(body)) return null;
  const {
    purchase_order_id,
    purchase_line_id,
    supplier,
    sku,
    revision,
    unit,
    ordered_pieces,
  } = body;
  if (
    !receiptId(purchase_order_id) ||
    !receiptId(purchase_line_id) ||
    !object(supplier) ||
    !receiptId(supplier['id']) ||
    !code(supplier['code']) ||
    typeof supplier['name'] !== 'string' ||
    !supplier['name'].trim() ||
    Array.from(supplier['name']).length > 120 ||
    typeof sku !== 'string' ||
    !/^[A-Z0-9-]{1,64}(?![\s\S])/.test(sku) ||
    (revision !== null &&
      (typeof revision !== 'string' ||
        !/^[A-Za-z0-9._-]{1,32}(?![\s\S])/.test(revision))) ||
    unit !== 'EA' ||
    !receiptPieces(ordered_pieces)
  )
    return null;
  return {
    purchase_order_id,
    purchase_line_id,
    supplier: {
      id: supplier['id'],
      code: supplier['code'],
      name: supplier['name'],
    },
    sku,
    revision,
    unit,
    ordered_pieces,
  };
}

type IssuedLine = NonNullable<ReturnType<typeof issuedLine>>;
interface ConfirmationState {
  revision: number;
  confirmed_delivery_date: string | null;
}

type Resolution =
  | { status: 'incomplete_references' | 'no_match' }
  | {
      status: 'matched';
      line: IssuedLine;
      quantity_differs: boolean | null;
    };

export interface ConfirmationPreview {
  fields: Record<EvidenceField, Field>;
  unrecognizedLines: number[];
  resolution: Resolution;
}

export interface ConfirmationCommand {
  command_id: string;
  expected_revision: number;
  supplier_id: string;
  supplier_code: string;
  confirmed_pieces: string;
  confirmed_delivery_date: string;
  source_excerpt: string;
}

export interface ConfirmationResult {
  revision: number;
  previous_confirmed_delivery_date: string | null;
  confirmed_delivery_date: string;
}

export class ConfirmationFailure extends Error {
  constructor(readonly status: number) {
    super(`Supplier confirmation request failed (${status})`);
  }
}

function evidenceLines(text: string): string[] {
  return text.replace(/\r?\n$/, '').split(/\r?\n/);
}

export function boundedConfirmationExcerpt(text: string): boolean {
  return (
    /[^ \t\r\n]/.test(text) &&
    new TextEncoder().encode(text).length <= 4096 &&
    evidenceLines(text).length <= 32 &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]|\r(?!\n)/u.test(
      text,
    )
  );
}

const ordersPath = (plan: string) =>
  `/v1/procurement/proposals/by-plan/${plan}/purchase-orders`;
export const confirmationPath = (plan: string, line: IssuedLine) =>
  `${ordersPath(plan)}/${line.purchase_order_id}/lines/${line.purchase_line_id}/supplier-confirmation`;

async function request(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  body?: { text: string } | ConfirmationCommand,
): Promise<unknown> {
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: body
      ? { ...headers, 'Content-Type': 'application/json' }
      : headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new ConfirmationFailure(response.status);
  return readBoundedJson(response, 16_384);
}

export async function previewSupplierConfirmation(
  plan: string,
  text: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ConfirmationPreview> {
  const body = await request(
    `${ordersPath(plan)}/confirmation-preview`,
    headers,
    signal,
    { text },
  );
  if (!object(body) || body['plan_id'] !== plan)
    throw new Error('Invalid confirmation plan');
  const { extracted, resolution } = body;
  const lineCount = evidenceLines(text).length;
  if (
    !object(extracted) ||
    !object(resolution) ||
    !sourceLines(extracted['unrecognized_lines'], lineCount)
  )
    throw new Error('Invalid confirmation preview');

  const fields = {
    supplier_code: field(
      'supplier_code',
      extracted['supplier_code'],
      lineCount,
    ),
    purchase_order_id: field(
      'purchase_order_id',
      extracted['purchase_order_id'],
      lineCount,
    ),
    purchase_line_id: field(
      'purchase_line_id',
      extracted['purchase_line_id'],
      lineCount,
    ),
    proposed_pieces: field(
      'proposed_pieces',
      extracted['proposed_pieces'],
      lineCount,
    ),
    proposed_delivery_date: field(
      'proposed_delivery_date',
      extracted['proposed_delivery_date'],
      lineCount,
    ),
  };
  const { status, quantity_differs } = resolution;
  const evidence = {
    fields,
    unrecognizedLines: extracted['unrecognized_lines'],
  };
  if (status === 'incomplete_references' || status === 'no_match')
    return { ...evidence, resolution: { status } };
  const line = issuedLine(resolution['line']);
  if (status !== 'matched' || !line)
    throw new Error('Invalid issued line match');
  const pieces = fields.proposed_pieces.value;
  const quantityDiffers =
    pieces === null ? null : pieces !== line.ordered_pieces;
  if (
    fields.supplier_code.value !== line.supplier.code ||
    fields.purchase_order_id.value !== line.purchase_order_id ||
    fields.purchase_line_id.value !== line.purchase_line_id ||
    quantity_differs !== quantityDiffers
  )
    throw new Error('Invalid issued line match');
  return {
    ...evidence,
    resolution: {
      status,
      line,
      quantity_differs: quantityDiffers,
    },
  };
}

export async function readSupplierConfirmation(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ConfirmationState> {
  const body = await request(path, headers, signal);
  if (!object(body)) throw new Error('Invalid supplier confirmation state');
  const { revision, confirmed_delivery_date, requested_delivery_date } = body;
  if (
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 0 ||
    revision > 2_147_483_647 ||
    requested_delivery_date !== null ||
    (confirmed_delivery_date !== null &&
      !calendarDate(confirmed_delivery_date)) ||
    (revision === 0) !== (confirmed_delivery_date === null)
  )
    throw new Error('Invalid supplier confirmation revision');
  return { revision, confirmed_delivery_date };
}

export async function applySupplierConfirmation(
  path: string,
  command: ConfirmationCommand,
  previousDate: string | null,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ConfirmationResult> {
  const body = await request(path, headers, signal, command);
  if (
    !object(body) ||
    body['command_id'] !== command.command_id ||
    body['revision'] !== command.expected_revision + 1 ||
    body['revision'] > 2_147_483_647 ||
    body['previous_confirmed_delivery_date'] !== previousDate ||
    body['confirmed_delivery_date'] !== command.confirmed_delivery_date ||
    typeof body['recorded_at'] !== 'string' ||
    !Number.isFinite(Date.parse(body['recorded_at']))
  )
    throw new Error('Invalid supplier confirmation result');
  return {
    revision: body['revision'],
    previous_confirmed_delivery_date: previousDate,
    confirmed_delivery_date: command.confirmed_delivery_date,
  };
}
