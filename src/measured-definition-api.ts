import { readBoundedJson } from './bounded-json';

// Measured material definitions (manufacturing v2, erp4us#605/#607). Reads
// and the read-only requirement preview only.
export const measuredReadGrant = 'manufacturing.measured-run.read';
export const measuredSku = /^[A-Z0-9-]{1,32}$/;
export const measuredRevision = /^[A-Za-z0-9._-]{1,32}$/;
export const kgValue = /^(0|[1-9][0-9]{0,17})(\.[0-9]{0,5}[1-9])?$/;
const yieldValue = /^(1|0\.[0-9]{0,5}[1-9])$/;
const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type MaterialRole = 'input' | 'good_output' | 'stockable_residue';
export interface MaterialPin {
  sku: string;
  revision: string | null;
  role: MaterialRole;
  articleId: string;
  unitRolesRevision: number;
  increment: string;
}
export interface MeasuredDefinition {
  sku: string;
  revision: string;
  materials: MaterialPin[];
}
export interface MeasuredRequirement {
  plannedYield: string;
  target: string;
  input: MaterialPin;
  grossInput: string;
  roundedUp: boolean;
}

export type MeasuredRead<T> =
  | { kind: 'ok'; value: T }
  | {
      kind:
        | 'missing'
        | 'denied'
        | 'invalid'
        | 'no-yield'
        | 'rejected'
        | 'unverified'
        | 'unavailable';
    };

const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const exact = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const roles: readonly MaterialRole[] = [
  'input',
  'good_output',
  'stockable_residue',
];

function kg(raw: unknown): string | null {
  const value = object(raw);
  return value &&
    exact(value, ['value', 'unit']) &&
    value['unit'] === 'KG' &&
    typeof value['value'] === 'string' &&
    kgValue.test(value['value'])
    ? value['value']
    : null;
}

function decodePin(raw: unknown): MaterialPin | null {
  const value = object(raw);
  if (
    !value ||
    !exact(value, [
      'item',
      'role',
      'article_id',
      'unit_roles_revision',
      'stock_increment',
    ])
  )
    return null;
  const item = object(value['item']);
  const role = roles.find((known) => known === value['role']);
  const increment = kg(value['stock_increment']);
  const revision = item?.['revision'];
  const unitRoles = value['unit_roles_revision'];
  return item &&
    exact(item, ['sku', 'revision']) &&
    typeof item['sku'] === 'string' &&
    measuredSku.test(item['sku']) &&
    (revision === null ||
      (typeof revision === 'string' && measuredRevision.test(revision))) &&
    role &&
    typeof value['article_id'] === 'string' &&
    id.test(value['article_id']) &&
    Number.isInteger(unitRoles) &&
    (unitRoles as number) >= 1 &&
    (unitRoles as number) <= 2147483647 &&
    increment
    ? {
        sku: item['sku'],
        revision,
        role,
        articleId: value['article_id'],
        unitRolesRevision: unitRoles as number,
        increment,
      }
    : null;
}

export function decodeMeasuredDefinition(
  raw: unknown,
  sku: string,
  revision: string,
): MeasuredDefinition | null {
  const value = object(raw);
  if (
    !value ||
    !exact(value, ['sku', 'revision', 'released_by', 'materials']) ||
    value['sku'] !== sku ||
    value['revision'] !== revision ||
    typeof value['released_by'] !== 'string' ||
    !id.test(value['released_by']) ||
    !Array.isArray(value['materials']) ||
    value['materials'].length < 2 ||
    value['materials'].length > 25
  )
    return null;
  const materials: MaterialPin[] = [];
  for (const entry of value['materials']) {
    const pin = decodePin(entry);
    // One occurrence per SKU across all roles.
    if (!pin || materials.some((known) => known.sku === pin.sku)) return null;
    materials.push(pin);
  }
  const good = materials.filter((pin) => pin.role === 'good_output');
  // The path names the good output and its revision.
  return good.length === 1 &&
    good[0]?.sku === sku &&
    good[0].revision === revision &&
    materials.some((pin) => pin.role === 'input')
    ? { sku, revision, materials }
    : null;
}

export function decodeMeasuredRequirement(
  raw: unknown,
  definition: MeasuredDefinition,
  target: string,
): MeasuredRequirement | null {
  const value = object(raw);
  if (
    !value ||
    !exact(value, [
      'definition_sku',
      'definition_revision',
      'planned_yield',
      'target_output',
      'input',
      'gross_input',
      'rounded_up',
    ]) ||
    value['definition_sku'] !== definition.sku ||
    value['definition_revision'] !== definition.revision ||
    typeof value['planned_yield'] !== 'string' ||
    !yieldValue.test(value['planned_yield']) ||
    kg(value['target_output']) !== target ||
    typeof value['rounded_up'] !== 'boolean'
  )
    return null;
  const input = decodePin(value['input']);
  const gross = kg(value['gross_input']);
  const pinned = definition.materials.find(
    (pin) => pin.role === 'input' && pin.sku === input?.sku,
  );
  // The input must be the definition's own frozen input pin.
  return input &&
    gross &&
    pinned &&
    pinned.revision === input.revision &&
    pinned.articleId === input.articleId &&
    pinned.unitRolesRevision === input.unitRolesRevision &&
    pinned.increment === input.increment &&
    input.role === 'input'
    ? {
        plannedYield: value['planned_yield'],
        target,
        input,
        grossInput: gross,
        roundedUp: value['rounded_up'],
      }
    : null;
}

function definitionPath(sku: string, revision: string) {
  return `/v2/manufacturing/measured-definitions/${encodeURIComponent(sku)}/${encodeURIComponent(revision)}`;
}

async function request<T>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (raw: unknown) => T | null,
  body?: object,
): Promise<MeasuredRead<T>> {
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body
        ? { ...headers, 'Content-Type': 'application/json' }
        : headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status === 200) {
      const value = decode(await readBoundedJson(response, 64 * 1024));
      return value ? { kind: 'ok', value } : { kind: 'unverified' };
    }
    await response.body?.cancel();
    switch (response.status) {
      case 401:
      case 403:
        return { kind: 'denied' };
      case 404:
        return { kind: 'missing' };
      case 400:
        return { kind: 'invalid' };
      case 409:
        return { kind: 'no-yield' };
      case 413:
      case 415:
      case 422:
        return { kind: 'rejected' };
    }
  } catch {
    // Network failures and unreadable bodies stay unavailable.
  }
  return { kind: 'unavailable' };
}

export function readMeasuredDefinition(
  sku: string,
  revision: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  if (!measuredSku.test(sku) || !measuredRevision.test(revision))
    return Promise.resolve({ kind: 'invalid' } as const);
  return request(definitionPath(sku, revision), headers, signal, (raw) =>
    decodeMeasuredDefinition(raw, sku, revision),
  );
}

export function previewMeasuredRequirement(
  definition: MeasuredDefinition,
  target: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  if (!kgValue.test(target) || target === '0')
    return Promise.resolve({ kind: 'invalid' } as const);
  return request(
    `${definitionPath(definition.sku, definition.revision)}/requirements:preview`,
    headers,
    signal,
    (raw) => decodeMeasuredRequirement(raw, definition, target),
    { target_output: { value: target, unit: 'KG' } },
  );
}

export const measuredReleaseGrant = 'manufacturing.measured-run.release';
export const plannedYield = yieldValue;

export type YieldWrite =
  | { kind: 'ok'; value: string }
  | {
      kind:
        | 'conflict'
        | 'rejected'
        | 'missing'
        | 'denied'
        | 'unverified'
        | 'unavailable';
    };

/** Sets the immutable planning allowance; an identical replay is accepted. */
export async function setPlannedYield(
  definition: MeasuredDefinition,
  value: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<YieldWrite> {
  if (!yieldValue.test(value)) return { kind: 'rejected' };
  try {
    const response = await fetch(
      `${definitionPath(definition.sku, definition.revision)}/planned-yield`,
      {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ planned_yield: value }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
      },
    );
    if (response.status === 200 || response.status === 201) {
      const body = object(await readBoundedJson(response, 4096));
      return body &&
        exact(body, ['planned_yield']) &&
        body['planned_yield'] === value
        ? { kind: 'ok', value }
        : { kind: 'unverified' };
    }
    await response.body?.cancel();
    switch (response.status) {
      case 409:
        return { kind: 'conflict' };
      case 400:
      case 413:
      case 415:
      case 422:
        return { kind: 'rejected' };
      case 404:
        return { kind: 'missing' };
      case 401:
      case 403:
        return { kind: 'denied' };
    }
  } catch {
    // The outcome is unknown; an identical retry is safe.
  }
  return { kind: 'unavailable' };
}

export const measuredCompleteGrant = 'manufacturing.measured-run.complete';

// Exact KG arithmetic in micro-kilograms; the contract allows six decimals.
const scale = 1_000_000n;
export function kgUnits(value: string): bigint | null {
  if (!kgValue.test(value)) return null;
  const [whole = '0', fraction = ''] = value.split('.');
  return BigInt(whole) * scale + BigInt(fraction.padEnd(6, '0'));
}
export function kgText(units: bigint): string {
  const whole = units / scale;
  const fraction = (units % scale)
    .toString()
    .padStart(6, '0')
    .replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}

export interface MaterialActual {
  pin: MaterialPin;
  quantity: string;
}
export interface MeasuredCompletion {
  runId: string;
  warehouseId: string;
  definitionSku: string;
  definitionRevision: string;
  materials: MaterialActual[];
  variance: string;
}

export function decodeMeasuredCompletion(
  raw: unknown,
  runId: string,
  scope: { tenant_id: string; organization_id: string },
): MeasuredCompletion | null {
  const value = object(raw);
  if (
    !value ||
    !exact(value, [
      'run_id',
      'tenant_id',
      'organization_id',
      'warehouse_id',
      'recorded_by',
      'definition_sku',
      'definition_revision',
      'materials',
      'unexplained_variance',
    ]) ||
    value['run_id'] !== runId ||
    value['tenant_id'] !== scope.tenant_id ||
    value['organization_id'] !== scope.organization_id ||
    typeof value['warehouse_id'] !== 'string' ||
    !id.test(value['warehouse_id']) ||
    typeof value['recorded_by'] !== 'string' ||
    !id.test(value['recorded_by']) ||
    typeof value['definition_sku'] !== 'string' ||
    !measuredSku.test(value['definition_sku']) ||
    typeof value['definition_revision'] !== 'string' ||
    !measuredRevision.test(value['definition_revision']) ||
    !Array.isArray(value['materials']) ||
    value['materials'].length < 2 ||
    value['materials'].length > 25
  )
    return null;
  const variance = kg(value['unexplained_variance']);
  const materials: MaterialActual[] = [];
  for (const entry of value['materials']) {
    const actual = object(entry);
    const pin =
      actual && exact(actual, ['pin', 'quantity']) && decodePin(actual['pin']);
    const quantity = actual && kg(actual['quantity']);
    if (
      !pin ||
      !quantity ||
      materials.some((known) => known.pin.sku === pin.sku)
    )
      return null;
    materials.push({ pin, quantity });
  }
  return variance !== null
    ? {
        runId,
        warehouseId: value['warehouse_id'],
        definitionSku: value['definition_sku'],
        definitionRevision: value['definition_revision'],
        materials,
        variance,
      }
    : null;
}

export interface MeasuredActuals {
  warehouseId: string;
  quantities: Map<string, string>;
  variance: string;
}

/** The completion must reproduce the definition pins and the sent values. */
export function matchesActuals(
  completion: MeasuredCompletion,
  definition: MeasuredDefinition,
  actuals: MeasuredActuals,
) {
  return (
    completion.definitionSku === definition.sku &&
    completion.definitionRevision === definition.revision &&
    completion.warehouseId === actuals.warehouseId &&
    completion.variance === actuals.variance &&
    completion.materials.length === definition.materials.length &&
    completion.materials.every(({ pin, quantity }) => {
      const frozen = definition.materials.find(
        (known) => known.sku === pin.sku,
      );
      return (
        frozen !== undefined &&
        frozen.role === pin.role &&
        frozen.revision === pin.revision &&
        frozen.articleId === pin.articleId &&
        frozen.unitRolesRevision === pin.unitRolesRevision &&
        frozen.increment === pin.increment &&
        actuals.quantities.get(pin.sku) === quantity
      );
    })
  );
}

function runPath(runId: string) {
  return `/v2/manufacturing/measured-runs/${runId}/completion`;
}

export function readMeasuredCompletion(
  runId: string,
  scope: { tenant_id: string; organization_id: string },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  if (!id.test(runId)) return Promise.resolve({ kind: 'invalid' } as const);
  return request(runPath(runId), headers, signal, (raw) =>
    decodeMeasuredCompletion(raw, runId, scope),
  );
}

export type CompletionWrite =
  | { kind: 'ok'; value: MeasuredCompletion }
  | {
      kind:
        | 'conflict'
        | 'rejected'
        | 'missing'
        | 'denied'
        | 'unverified'
        | 'unknown';
    };

export async function recordMeasuredCompletion(
  runId: string,
  definition: MeasuredDefinition,
  actuals: MeasuredActuals,
  scope: { tenant_id: string; organization_id: string },
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<CompletionWrite> {
  const measurement = (pin: MaterialPin) => ({
    item: { sku: pin.sku, revision: pin.revision },
    quantity: { value: actuals.quantities.get(pin.sku), unit: 'KG' },
  });
  const good = definition.materials.find((pin) => pin.role === 'good_output');
  if (!good) return { kind: 'rejected' };
  try {
    const response = await fetch(runPath(runId), {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        definition_sku: definition.sku,
        definition_revision: definition.revision,
        warehouse_id: actuals.warehouseId,
        inputs: definition.materials
          .filter((pin) => pin.role === 'input')
          .map(measurement),
        good_output: { value: actuals.quantities.get(good.sku), unit: 'KG' },
        stockable_residues: definition.materials
          .filter((pin) => pin.role === 'stockable_residue')
          .map(measurement),
        unexplained_variance: { value: actuals.variance, unit: 'KG' },
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status === 200 || response.status === 201) {
      const completion = decodeMeasuredCompletion(
        await readBoundedJson(response, 64 * 1024),
        runId,
        scope,
      );
      return completion && matchesActuals(completion, definition, actuals)
        ? { kind: 'ok', value: completion }
        : { kind: 'unverified' };
    }
    await response.body?.cancel();
    switch (response.status) {
      case 409:
        return { kind: 'conflict' };
      case 400:
      case 413:
      case 415:
      case 422:
        return { kind: 'rejected' };
      case 404:
        return { kind: 'missing' };
      case 401:
      case 403:
        return { kind: 'denied' };
    }
  } catch {
    // Outcome unknown: read by run ID or retry exactly.
  }
  return { kind: 'unknown' };
}

export type ReleaseWrite =
  | { kind: 'ok'; value: MeasuredDefinition }
  | {
      kind: 'conflict' | 'rejected' | 'denied' | 'unverified' | 'unknown';
    };

/** Releases an immutable definition; the same contents replay safely. */
export async function releaseMeasuredDefinition(
  sku: string,
  revision: string,
  inputs: { sku: string; revision: string | null }[],
  residues: string[],
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ReleaseWrite> {
  if (
    !measuredSku.test(sku) ||
    !measuredRevision.test(revision) ||
    inputs.length < 1 ||
    inputs.length > 16 ||
    residues.length > 8
  )
    return { kind: 'rejected' };
  try {
    const response = await fetch(definitionPath(sku, revision), {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs, stockable_residues: residues }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (response.status === 200 || response.status === 201) {
      const definition = decodeMeasuredDefinition(
        await readBoundedJson(response, 64 * 1024),
        sku,
        revision,
      );
      // The owner must pin exactly the requested inputs and residues.
      const pinned = (role: MaterialRole) =>
        definition?.materials
          .filter((pin) => pin.role === role)
          .map((pin) => `${pin.sku}|${pin.revision ?? ''}`)
          .sort()
          .join(',');
      return definition &&
        pinned('input') ===
          inputs
            .map((item) => `${item.sku}|${item.revision ?? ''}`)
            .sort()
            .join(',') &&
        pinned('stockable_residue') ===
          residues
            .map((residue) => `${residue}|`)
            .sort()
            .join(',')
        ? { kind: 'ok', value: definition }
        : { kind: 'unverified' };
    }
    await response.body?.cancel();
    switch (response.status) {
      case 409:
        return { kind: 'conflict' };
      case 400:
      case 404:
      case 413:
      case 415:
      case 422:
        return { kind: 'rejected' };
      case 401:
      case 403:
        return { kind: 'denied' };
    }
  } catch {
    // Unknown: retry the same revision and body.
  }
  return { kind: 'unknown' };
}
