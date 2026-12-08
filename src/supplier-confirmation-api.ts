import { readBoundedJson } from './bounded-json';
import { timestamp } from './material-shortages-api';
import { receiptId, receiptPieces } from './purchase-receipt-api';
import {
  decodeReceiptTiming,
  type ReceiptTiming,
  type ReceiptTimingScope,
} from './purchase-receipt-timing-api';

export const supplierConfirmationRoute = '/supplier-confirmations';
export const supplierConfirmationWrite =
  'procurement.purchase-order.confirmation.write';

const object = (
  value: unknown,
  keyCount: number,
): value is Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length === keyCount;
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

const sourceLabels = {
  supplier_code: 'Supplier',
  purchase_order_id: 'Purchase order',
  purchase_line_id: 'Line',
  proposed_pieces: 'Quantity',
  proposed_delivery_date: 'Delivery date',
} satisfies Record<EvidenceField, string>;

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
  if (object(body, 3)) {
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
  throw new InvalidConfirmationEvidence();
}

function checkSource(
  fields: Record<EvidenceField, Field>,
  unrecognized: number[],
  lines: string[],
) {
  // Verify that the owner's evidence accounts for the submitted lines and
  // that every extracted value is backed by the line it cites.
  const cited = new Map<number, string>();
  const cite = (line: number, label: string) => {
    if (cited.has(line)) throw new InvalidConfirmationEvidence();
    cited.set(line, label);
  };
  for (const key of Object.keys(sourceLabels) as EvidenceField[]) {
    const evidence = fields[key];
    for (const line of evidence.source_lines) {
      cite(line, sourceLabels[key]);
      if (evidence.status === 'extracted') {
        const text = lines[line - 1];
        const value = text
          .slice(text.indexOf(':') + 1)
          .replace(/^[ \t]+|[ \t]+$/g, '');
        const expected =
          key === 'proposed_pieces' ? `${evidence.value} EA` : evidence.value;
        if (value !== expected) throw new InvalidConfirmationEvidence();
      }
    }
  }
  for (const line of unrecognized) cite(line, '');
  lines.forEach((raw, index) => {
    const text = raw.replace(/^[ \t]+|[ \t]+$/g, '');
    const colon = text.indexOf(':');
    const label = colon < 0 ? '' : text.slice(0, colon);
    const expected = !text
      ? undefined
      : Object.values(sourceLabels).some((known) => known === label)
        ? label
        : '';
    if (cited.get(index + 1) !== expected)
      throw new InvalidConfirmationEvidence();
  });
}

function issuedLine(body: unknown) {
  if (!object(body, 7)) return null;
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
    !object(supplier, 3) ||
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
export interface RequestedDelivery {
  date: string;
  actor_id: string;
  terms_revision: number;
}
interface ConfirmationState {
  revision: number;
  requested_delivery: RequestedDelivery | null;
  confirmed_delivery_date: string | null;
}

type Resolution =
  | { status: 'incomplete_references' | 'no_match' }
  | {
      status: 'matched';
      line: IssuedLine;
      quantity_differs: boolean | null;
      current: ConfirmationState;
    };

export type MatchedConfirmation = Extract<Resolution, { status: 'matched' }>;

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

export class InvalidConfirmationEvidence extends Error {
  constructor() {
    super('Invalid supplier confirmation evidence');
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

const ordersPath = (version: 'v1' | 'v2', plan: string) =>
  `/${version}/procurement/proposals/by-plan/${plan}/purchase-orders`;
type LineReference = Pick<IssuedLine, 'purchase_order_id' | 'purchase_line_id'>;
const purchaseLinePath = (line: LineReference) =>
  `/${line.purchase_order_id}/lines/${line.purchase_line_id}`;
export const confirmationPath = (plan: string, line: IssuedLine) =>
  `${ordersPath('v1', plan)}${purchaseLinePath(line)}/supplier-confirmation`;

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
  if (
    response.status !== 200 &&
    !(response.status === 201 && body && 'command_id' in body)
  )
    throw new InvalidConfirmationEvidence();
  return readBoundedJson(response, 16_384);
}

export async function previewSupplierConfirmation(
  plan: string,
  text: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ConfirmationPreview> {
  const body = await request(
    `${ordersPath('v2', plan)}/confirmation-preview`,
    headers,
    signal,
    { text },
  );
  if (
    !object(body, 2) ||
    !object(body['review'], 3) ||
    body['review']['plan_id'] !== plan
  )
    throw new InvalidConfirmationEvidence();
  const { extracted, resolution } = body['review'];
  const lines = evidenceLines(text);
  const lineCount = lines.length;
  if (
    !object(extracted, 6) ||
    !sourceLines(extracted['unrecognized_lines'], lineCount)
  )
    throw new InvalidConfirmationEvidence();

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
  const evidence = {
    fields,
    unrecognizedLines: extracted['unrecognized_lines'],
  };
  checkSource(fields, evidence.unrecognizedLines, lines);
  const hasReferences =
    fields.supplier_code.value !== null &&
    fields.purchase_order_id.value !== null &&
    fields.purchase_line_id.value !== null;
  if (object(resolution, 1)) {
    const status = hasReferences ? 'no_match' : 'incomplete_references';
    if (
      body['current_confirmation'] !== null ||
      resolution['status'] !== status
    )
      throw new InvalidConfirmationEvidence();
    return { ...evidence, resolution: { status } };
  }
  if (!object(resolution, 3) || resolution['status'] !== 'matched')
    throw new InvalidConfirmationEvidence();
  const line = issuedLine(resolution['line']);
  const pieces = fields.proposed_pieces.value;
  if (
    !line ||
    fields.supplier_code.value !== line.supplier.code ||
    fields.purchase_order_id.value !== line.purchase_order_id ||
    fields.purchase_line_id.value !== line.purchase_line_id
  )
    throw new InvalidConfirmationEvidence();
  const quantityDiffers =
    pieces === null ? null : pieces !== line.ordered_pieces;
  if (resolution['quantity_differs'] !== quantityDiffers)
    throw new InvalidConfirmationEvidence();
  return {
    ...evidence,
    resolution: {
      status: 'matched',
      line,
      quantity_differs: quantityDiffers,
      current: confirmationState(body['current_confirmation']),
    },
  };
}

const maxRevision = 2_147_483_647;

function isRevision(value: unknown, minimum: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= maxRevision
  );
}

export function decodeRequestedDelivery(
  body: unknown,
): RequestedDelivery | null {
  if (body === null) return null;
  if (!object(body, 3)) throw new InvalidConfirmationEvidence();
  const { date, actor_id, terms_revision } = body;
  if (
    !calendarDate(date) ||
    !receiptId(actor_id) ||
    !isRevision(terms_revision, 1)
  )
    throw new InvalidConfirmationEvidence();
  return { date, actor_id, terms_revision };
}

function confirmationState(body: unknown): ConfirmationState {
  if (!object(body, 3)) throw new InvalidConfirmationEvidence();
  const { revision, confirmed_delivery_date, requested_delivery } = body;
  if (
    !isRevision(revision, 0) ||
    (confirmed_delivery_date !== null &&
      !calendarDate(confirmed_delivery_date)) ||
    (revision === 0) !== (confirmed_delivery_date === null)
  )
    throw new InvalidConfirmationEvidence();
  return {
    revision,
    confirmed_delivery_date,
    requested_delivery: decodeRequestedDelivery(requested_delivery),
  };
}

export async function readSupplierConfirmation(
  plan: string,
  line: LineReference,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ConfirmationState> {
  const path = `${ordersPath('v2', plan)}${purchaseLinePath(line)}/supplier-confirmation`;
  return confirmationState(await request(path, headers, signal));
}

function sameRequestedDelivery(
  first: RequestedDelivery | null,
  second: RequestedDelivery | null,
) {
  return (
    first?.date === second?.date &&
    first?.actor_id === second?.actor_id &&
    first?.terms_revision === second?.terms_revision
  );
}

export async function verifySupplierConfirmation(
  plan: string,
  match: MatchedConfirmation,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<void> {
  const current = await readSupplierConfirmation(
    plan,
    match.line,
    headers,
    signal,
  );
  if (
    !sameRequestedDelivery(
      current.requested_delivery,
      match.current.requested_delivery,
    )
  )
    throw new InvalidConfirmationEvidence();
  if (
    current.revision !== match.current.revision ||
    current.confirmed_delivery_date !== match.current.confirmed_delivery_date
  )
    throw new ConfirmationFailure(409);
}

interface RecordedCommitment {
  revision: number;
  confirmed_delivery_date: string;
  recorded_at: string;
  actor_id: string;
  command_id: string;
}

interface DeliveryReliability {
  batchId: string;
  requested: RequestedDelivery | null;
  original: RecordedCommitment | null;
  latest: RecordedCommitment | null;
}

export type DeliveryReliabilityResult =
  | {
      kind: 'verified';
      evidence: DeliveryReliability;
      timing?: ReceiptTiming | null;
    }
  | { kind: 'denied' | 'missing' | 'invalid' | 'stale' | 'unavailable' };

function decodeCommitment(body: unknown): RecordedCommitment | null {
  if (body === null) return null;
  if (!object(body, 5)) throw new InvalidConfirmationEvidence();
  const {
    revision,
    confirmed_delivery_date,
    recorded_at,
    actor_id,
    command_id,
  } = body;
  if (
    !isRevision(revision, 1) ||
    !calendarDate(confirmed_delivery_date) ||
    !timestamp(recorded_at) ||
    !/(?:Z|\+00:00)$/.test(recorded_at) ||
    new Date(recorded_at).toISOString().slice(0, 19) !==
      recorded_at.slice(0, 19) ||
    !receiptId(actor_id) ||
    !receiptId(command_id)
  )
    throw new InvalidConfirmationEvidence();
  return {
    revision,
    confirmed_delivery_date,
    recorded_at,
    actor_id,
    command_id,
  };
}

export function decodeDeliveryReliability(
  body: unknown,
  plan: string,
  match: MatchedConfirmation,
): DeliveryReliabilityResult {
  if (!object(body, 9)) throw new InvalidConfirmationEvidence();
  const { batch_id, unavailable_sources } = body;
  const line = issuedLine(body['line']);
  const expected = match.line;
  if (
    body['plan_id'] !== plan ||
    !receiptId(batch_id) ||
    !line ||
    line.purchase_order_id !== expected.purchase_order_id ||
    line.purchase_line_id !== expected.purchase_line_id ||
    line.sku !== expected.sku ||
    line.revision !== expected.revision ||
    line.ordered_pieces !== expected.ordered_pieces ||
    line.supplier.id !== expected.supplier.id ||
    line.supplier.code !== expected.supplier.code ||
    line.supplier.name !== expected.supplier.name ||
    body['assessment_version'] !== 1 ||
    body['status'] !== 'unknown' ||
    !Array.isArray(unavailable_sources) ||
    unavailable_sources.length !== 2 ||
    unavailable_sources[0] !== 'accepted_receipt_timeline_at_cutoff' ||
    unavailable_sources[1] !== 'business_date_cutoff'
  )
    throw new InvalidConfirmationEvidence();

  const requested = decodeRequestedDelivery(body['requested_delivery']);
  const original = decodeCommitment(body['original_confirmation']);
  const latest = decodeCommitment(body['latest_confirmation']);
  if (
    !sameRequestedDelivery(requested, match.current.requested_delivery) ||
    (original === null) !== (latest === null) ||
    (original !== null && original.revision !== 1) ||
    (original &&
      latest?.revision === 1 &&
      (original.confirmed_delivery_date !== latest.confirmed_delivery_date ||
        original.recorded_at !== latest.recorded_at ||
        original.actor_id !== latest.actor_id ||
        original.command_id !== latest.command_id))
  )
    throw new InvalidConfirmationEvidence();
  if (
    (latest?.revision ?? 0) !== match.current.revision ||
    (latest?.confirmed_delivery_date ?? null) !==
      match.current.confirmed_delivery_date
  )
    return { kind: 'stale' };
  return {
    kind: 'verified',
    evidence: { batchId: batch_id, requested, original, latest },
  };
}

const reliabilityFixtureMarker = 'X-Erp4us-Delivery-Reliability-Fixture';

export type DeliveryReliabilityMode = 'fixture' | 'joined';

export async function readDeliveryReliability(
  plan: string,
  match: MatchedConfirmation,
  headers: Record<string, string>,
  lifetime: AbortSignal,
  isCurrent: () => boolean,
  access: { mode: 'fixture' } | { mode: 'joined'; scope: ReceiptTimingScope },
): Promise<DeliveryReliabilityResult> {
  const { line } = match;
  if (
    !receiptId(plan) ||
    !receiptId(line.purchase_order_id) ||
    !receiptId(line.purchase_line_id)
  )
    return { kind: 'invalid' };
  const commitmentPath = `${ordersPath('v2', plan)}${purchaseLinePath(line)}/delivery-reliability`;
  const path =
    access.mode === 'joined'
      ? `${commitmentPath}/receipt-timing`
      : commitmentPath;
  const options = {
    signal: AbortSignal.any([lifetime, AbortSignal.timeout(10_000)]),
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  } satisfies RequestInit;
  try {
    // The alpha proxy and the real owner never emit this test-only marker.
    if (access.mode === 'fixture') {
      const probe = await fetch(path, { ...options, method: 'HEAD' });
      if (
        probe.status !== 204 ||
        probe.headers.get(reliabilityFixtureMarker) !== '1'
      )
        return { kind: 'unavailable' };
    }
    if (!isCurrent()) return { kind: 'stale' };

    const response = await fetch(path, { ...options, headers });
    if (!isCurrent()) {
      void response.body?.cancel().catch(() => {});
      return { kind: 'stale' };
    }
    if (response.status !== 200) void response.body?.cancel().catch(() => {});
    switch (response.status) {
      case 200:
        if (
          access.mode === 'fixture' &&
          response.headers.get(reliabilityFixtureMarker) !== '1'
        ) {
          void response.body?.cancel().catch(() => {});
          return { kind: 'unavailable' };
        }
        try {
          const body = await readBoundedJson(
            response,
            access.mode === 'joined' ? 36 * 1024 : 4096,
          );
          if (access.mode === 'fixture')
            return decodeDeliveryReliability(body, plan, match);
          if (!object(body, 2)) return { kind: 'invalid' };
          const result = decodeDeliveryReliability(
            body['commitment_evidence'],
            plan,
            match,
          );
          if (result.kind !== 'verified') return result;
          return {
            ...result,
            timing: decodeReceiptTiming(
              body['receipt_timing'],
              access.scope,
              plan,
              line,
            ),
          };
        } catch {
          return { kind: 'invalid' };
        }
      case 401:
      case 403:
        return { kind: 'denied' };
      case 404:
        return { kind: 'missing' };
      case 400:
      case 206:
        return { kind: 'invalid' };
      default:
        return { kind: 'unavailable' };
    }
  } catch {
    return { kind: 'unavailable' };
  }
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
    !object(body, 5) ||
    body['command_id'] !== command.command_id ||
    body['revision'] !== command.expected_revision + 1 ||
    body['revision'] > maxRevision ||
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
