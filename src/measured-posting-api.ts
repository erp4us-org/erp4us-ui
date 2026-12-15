import { readBoundedJson } from './bounded-json';
import {
  kgValue,
  measuredRevision,
  measuredSku,
  type MaterialPin,
  type MeasuredCompletion,
} from './measured-definition-api';

// Inventory posting of measured runs and exact KG pool balances (inventory
// v2, erp4us#609). The posting uses only Manufacturing's recorded actuals.
export const postingReadGrant = 'inventory.measured-run.read';
export const postingWriteGrant = 'inventory.measured-run.post';
const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface MeasuredPosting {
  postingId: string;
  postedAt: string;
  movements: { movementId: string; sku: string; quantity: string }[];
}
export interface ExactBalance {
  onHand: string;
  available: string;
  increment: string;
}

export type PostingResult =
  | { kind: 'ok'; value: MeasuredPosting }
  | {
      kind:
        | 'not-posted'
        | 'conflict'
        | 'denied'
        | 'invalid'
        | 'unverified'
        | 'unknown';
    };
export type BalanceResult =
  | { kind: 'ok'; value: ExactBalance }
  | { kind: 'absent' | 'denied' | 'unverified' | 'unavailable' };

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const exact = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const kg = (raw: unknown) => {
  const value = object(raw);
  return value &&
    exact(value, ['value', 'unit']) &&
    value['unit'] === 'KG' &&
    typeof value['value'] === 'string' &&
    kgValue.test(value['value'])
    ? value['value']
    : null;
};
const samePin = (raw: unknown, pin: MaterialPin) => {
  const value = object(raw);
  const item = object(value?.['item']);
  const increment = kg(value?.['stock_increment']);
  return (
    !!value &&
    !!item &&
    item['sku'] === pin.sku &&
    item['revision'] === pin.revision &&
    value['role'] === pin.role &&
    value['article_id'] === pin.articleId &&
    value['unit_roles_revision'] === pin.unitRolesRevision &&
    increment === pin.increment
  );
};

/** The posting must carry exactly the recorded run's materials and values. */
export function decodePosting(
  raw: unknown,
  completion: MeasuredCompletion,
): MeasuredPosting | null {
  const value = object(raw);
  if (
    !value ||
    !exact(value, [
      'run_id',
      'posting_id',
      'warehouse_id',
      'posted_at',
      'posted_by',
      'definition_sku',
      'definition_revision',
      'movements',
      'unexplained_variance',
    ]) ||
    value['run_id'] !== completion.runId ||
    value['warehouse_id'] !== completion.warehouseId ||
    value['definition_sku'] !== completion.definitionSku ||
    value['definition_revision'] !== completion.definitionRevision ||
    typeof value['posting_id'] !== 'string' ||
    !id.test(value['posting_id']) ||
    typeof value['posted_by'] !== 'string' ||
    !id.test(value['posted_by']) ||
    typeof value['posted_at'] !== 'string' ||
    Number.isNaN(Date.parse(value['posted_at'])) ||
    kg(value['unexplained_variance']) !== completion.variance ||
    !Array.isArray(value['movements']) ||
    value['movements'].length !== completion.materials.length
  )
    return null;
  const movements: MeasuredPosting['movements'] = [];
  for (const entry of value['movements']) {
    const movement = object(entry);
    const material = object(movement?.['material']);
    const pin = object(material?.['pin']);
    const sku = object(pin?.['item'])?.['sku'];
    const recorded = completion.materials.find(
      (actual) => actual.pin.sku === sku,
    );
    if (
      !movement ||
      !exact(movement, ['movement_id', 'material']) ||
      typeof movement['movement_id'] !== 'string' ||
      !id.test(movement['movement_id']) ||
      !material ||
      !exact(material, ['pin', 'quantity']) ||
      !recorded ||
      !samePin(material['pin'], recorded.pin) ||
      kg(material['quantity']) !== recorded.quantity ||
      movements.some((known) => known.sku === recorded.pin.sku)
    )
      return null;
    movements.push({
      movementId: movement['movement_id'],
      sku: recorded.pin.sku,
      quantity: recorded.quantity,
    });
  }
  return {
    postingId: value['posting_id'],
    postedAt: value['posted_at'],
    movements,
  };
}

const options = (signal: AbortSignal, timeout = 8000) =>
  ({
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
  }) satisfies RequestInit;

async function posting(
  completion: MeasuredCompletion,
  headers: Record<string, string>,
  signal: AbortSignal,
  post: boolean,
): Promise<PostingResult> {
  if (!id.test(completion.runId)) return { kind: 'invalid' };
  try {
    const response = await fetch(
      `/v2/inventory/measured-runs/${completion.runId}/posting`,
      // An empty body: Inventory reads the owner's measurements itself.
      {
        ...options(signal, post ? 15_000 : 8000),
        headers,
        method: post ? 'POST' : 'GET',
      },
    );
    if (response.status === 200 || response.status === 201) {
      const value = decodePosting(
        await readBoundedJson(response, 64 * 1024),
        completion,
      );
      return value ? { kind: 'ok', value } : { kind: 'unverified' };
    }
    await response.body?.cancel();
    switch (response.status) {
      case 404:
        return { kind: 'not-posted' };
      case 409:
        return { kind: 'conflict' };
      case 401:
      case 403:
        return { kind: 'denied' };
      case 400:
        return { kind: 'invalid' };
    }
  } catch {
    // Unknown outcome: read the posting by run ID or retry.
  }
  return { kind: 'unknown' };
}

export function readPosting(
  completion: MeasuredCompletion,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return posting(completion, headers, signal, false);
}

export function postMeasuredRun(
  completion: MeasuredCompletion,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return posting(completion, headers, signal, true);
}

export async function readExactBalance(
  warehouseId: string,
  pin: MaterialPin,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<BalanceResult> {
  if (
    !id.test(warehouseId) ||
    !measuredSku.test(pin.sku) ||
    (pin.revision !== null && !measuredRevision.test(pin.revision))
  )
    return { kind: 'unverified' };
  const query = new URLSearchParams({ sku: pin.sku });
  if (pin.revision !== null) query.set('revision', pin.revision);
  try {
    const response = await fetch(
      `/v2/inventory/warehouses/${warehouseId}/exact-stock?${query}`,
      { ...options(signal), headers },
    );
    if (response.status === 200) {
      const value = object(await readBoundedJson(response, 4096));
      const onHand = kg(value?.['on_hand']);
      const available = kg(value?.['available']);
      const increment = kg(value?.['increment']);
      return value &&
        exact(value, ['on_hand', 'available', 'increment']) &&
        onHand &&
        available &&
        increment === pin.increment
        ? { kind: 'ok', value: { onHand, available, increment } }
        : { kind: 'unverified' };
    }
    await response.body?.cancel();
    if (response.status === 404) return { kind: 'absent' };
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
  } catch {
    // Unavailable below.
  }
  return { kind: 'unavailable' };
}
