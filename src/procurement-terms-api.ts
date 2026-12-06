import { readBoundedJson } from './bounded-json';
import { receiptId, receiptPieces } from './purchase-receipt-api';
import {
  decodeRequestedDelivery,
  type RequestedDelivery,
} from './supplier-confirmation-api';

export interface Shortage {
  sku: string;
  revision: string | null;
  unit: string;
  pieces: string;
}

export interface PurchaseDraft {
  proposal_id: string;
  plan_id: string;
  order_id: string;
  line_id: string;
  status: 'draft';
  lines: Shortage[];
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
}

export interface Terms {
  proposal_id: string;
  plan_id: string;
  status: 'draft';
  revision: number;
  currency: 'EUR';
  total: string;
  lines: (Shortage & {
    supplier: Supplier;
    unit_price: string;
    line_total: string;
    requested_delivery: RequestedDelivery | null;
  })[];
}

export const shortageKey = (line: Pick<Shortage, 'sku' | 'revision'>) =>
  `${line.sku}/${line.revision ?? ''}`;
export const unitPrice = /^(?:0|[1-9][0-9]{0,6})\.[0-9]{2}(?![\s\S])/;
const amount = /^(?:0|[1-9][0-9]{0,14})\.[0-9]{2}(?![\s\S])/;

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const matches = (value: unknown, pattern: RegExp): value is string =>
  typeof value === 'string' && pattern.test(value);

function decodeLine(
  body: unknown,
  termsRevision: number,
): Terms['lines'][number] {
  if (!object(body)) throw new Error('Invalid purchase terms line');
  const { sku, revision, unit, pieces, supplier, unit_price, line_total } =
    body;
  const request = decodeRequestedDelivery(body['requested_delivery']);
  if (
    !matches(sku, /^[A-Z0-9-]{1,64}(?![\s\S])/) ||
    (revision !== null &&
      !matches(revision, /^[A-Za-z0-9._-]{1,32}(?![\s\S])/)) ||
    unit !== 'EA' ||
    !receiptPieces(pieces) ||
    !object(supplier) ||
    !receiptId(supplier['id']) ||
    !matches(supplier['code'], /^[A-Z0-9-]{1,32}(?![\s\S])/) ||
    typeof supplier['name'] !== 'string' ||
    supplier['name'].trim() === '' ||
    Array.from(supplier['name']).length > 120 ||
    !matches(unit_price, unitPrice) ||
    !matches(line_total, amount) ||
    (request !== null && request.terms_revision > termsRevision)
  )
    throw new Error('Invalid purchase terms line');
  return {
    sku,
    revision,
    unit,
    pieces,
    supplier: {
      id: supplier['id'],
      code: supplier['code'],
      name: supplier['name'],
    },
    unit_price,
    line_total,
    requested_delivery: request,
  };
}

export async function readVerifiedTerms(
  response: Response,
  draft: PurchaseDraft,
  expectedRevision?: number,
): Promise<Terms> {
  // Partial responses and a v1 payload without explicit date evidence are invalid.
  if (response.status !== 200) throw new Error('Purchase terms unavailable');
  const body = await readBoundedJson(response, 64 * 1024);
  if (!object(body)) throw new Error('Invalid purchase terms');
  const { proposal_id, plan_id, status, revision, currency, total, lines } =
    body;
  if (
    proposal_id !== draft.proposal_id ||
    plan_id !== draft.plan_id ||
    status !== 'draft' ||
    currency !== 'EUR' ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 2_147_483_647 ||
    (expectedRevision !== undefined && revision !== expectedRevision) ||
    !matches(total, amount) ||
    !Array.isArray(lines) ||
    lines.length < 1 ||
    lines.length > 32 ||
    lines.length !== draft.lines.length
  )
    throw new Error('Invalid purchase terms reference');

  const shortages = new Map(
    draft.lines.map((line) => [shortageKey(line), line]),
  );
  const reviewedLines = lines.map((row: unknown) => {
    const line = decodeLine(row, revision);
    const key = shortageKey(line);
    const shortage = shortages.get(key);
    if (shortage?.unit !== line.unit || shortage.pieces !== line.pieces)
      throw new Error('Purchase terms do not match exact shortages');
    shortages.delete(key);
    return line;
  });
  if (shortages.size !== 0) throw new Error('Incomplete purchase terms');
  return {
    proposal_id,
    plan_id,
    status,
    revision,
    currency,
    total,
    lines: reviewedLines,
  };
}
