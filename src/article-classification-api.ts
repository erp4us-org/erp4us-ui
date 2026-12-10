import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

export const classificationRoute = '/products/classifications';
export const classificationAttributesRoute = `${classificationRoute}/attributes`;
export const classificationRevisionPath =
  'classifications/:id/revisions/:revision';

const ownerPath = '/v1/classification';
const pageSize = 25;
const maxSlots = 16;
const nil = '00000000-0000-0000-0000-000000000000';

type Constraint =
  | { type: 'text' | 'integer' }
  | { type: 'decimal'; unit: string }
  | { type: 'enum'; choices: string[] };

export interface AttributeDefinition {
  name: string;
  constraint: Constraint;
}

interface ClassSlot {
  id: string;
  required: boolean;
}

interface PublishedClass {
  name: string;
  slots: ClassSlot[];
}

type CatalogItem =
  | { kind: 'class'; id: string; revision: number; name: string }
  | { kind: 'attribute'; id: string; definition: AttributeDefinition };

export type ClassificationCatalog = 'classes' | 'attributes';
export interface ClassificationPage {
  items: CatalogItem[];
  next: string | null;
}

export interface ClassificationReference {
  id: string;
  revision: number;
}

type ReadFailure = { kind: 'denied' | 'unavailable' | 'unknown' };
export type ClassificationRead<T> = { kind: 'ready'; value: T } | ReadFailure;

export interface ResolvedClass {
  name: string;
  slots: (ClassSlot & {
    definition: ClassificationRead<AttributeDefinition>;
  })[];
}

function isId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length === 36 &&
    value !== nil &&
    value === value.toLowerCase() &&
    isArticleId(value)
  );
}

function isRevision(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2147483647
  );
}

export function classificationReference(
  id: string | null,
  revisionText: string | null,
): ClassificationReference | null {
  const revision = Number(revisionText);
  return isId(id) && isRevision(revision) && String(revision) === revisionText
    ? { id, revision }
    : null;
}

export function validClassificationName(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const characters = Array.from(value);
  return (
    characters.length <= 120 &&
    /[^\p{White_Space}]/u.test(value) &&
    characters.every((char) => char >= ' ' && char !== '\u007f')
  );
}

function hasFields<Key extends string>(
  value: unknown,
  ...keys: Key[]
): value is Record<Key, unknown> {
  // The classification wire bodies omit scope; unexpected fields (including
  // scope or identity fields) must not be interpreted as owner evidence.
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function decodeConstraint(value: unknown): Constraint | null {
  if (
    hasFields(value, 'type') &&
    (value.type === 'text' || value.type === 'integer')
  )
    return { type: value.type };
  if (
    hasFields(value, 'type', 'unit') &&
    value.type === 'decimal' &&
    typeof value.unit === 'string' &&
    /^[A-Z][A-Z0-9-]{0,15}(?![\s\S])/.test(value.unit)
  )
    return { type: 'decimal', unit: value.unit };
  if (
    hasFields(value, 'type', 'allowed_values') &&
    value.type === 'enum' &&
    Array.isArray(value.allowed_values) &&
    value.allowed_values.length >= 1 &&
    value.allowed_values.length <= 16 &&
    value.allowed_values.every(validClassificationName) &&
    new Set(value.allowed_values).size === value.allowed_values.length
  )
    return { type: 'enum', choices: value.allowed_values };
  return null;
}

function decodeDefinition(value: unknown): AttributeDefinition | null {
  if (
    !hasFields(value, 'name', 'constraint') ||
    !validClassificationName(value.name)
  )
    return null;
  const constraint = decodeConstraint(value.constraint);
  return constraint ? { name: value.name, constraint } : null;
}

function decodeClass(value: unknown): PublishedClass | null {
  if (
    !hasFields(value, 'name', 'attributes') ||
    !validClassificationName(value.name) ||
    !Array.isArray(value.attributes) ||
    value.attributes.length < 1 ||
    value.attributes.length > maxSlots
  )
    return null;
  const slots: ClassSlot[] = [];
  for (const raw of value.attributes) {
    if (
      !hasFields(raw, 'attribute_id', 'required') ||
      !isId(raw.attribute_id) ||
      typeof raw.required !== 'boolean' ||
      slots.some(({ id }) => id === raw.attribute_id)
    )
      return null;
    slots.push({ id: raw.attribute_id, required: raw.required });
  }
  return { name: value.name, slots };
}

function decodeItem(
  catalog: ClassificationCatalog,
  value: unknown,
): CatalogItem | null {
  if (catalog === 'attributes') {
    if (!hasFields(value, 'id', 'definition') || !isId(value.id)) return null;
    const definition = decodeDefinition(value.definition);
    return definition ? { kind: 'attribute', id: value.id, definition } : null;
  }
  if (
    !hasFields(value, 'id', 'revision', 'class') ||
    !isId(value.id) ||
    !isRevision(value.revision)
  )
    return null;
  const published = decodeClass(value.class);
  return published
    ? {
        kind: 'class',
        id: value.id,
        revision: value.revision,
        name: published.name,
      }
    : null;
}

function decodePage(
  value: unknown,
  catalog: ClassificationCatalog,
  name: string,
  after: string | null,
): ClassificationPage | null {
  const next = hasFields(value, 'items', 'next_after')
    ? value.next_after
    : undefined;
  if (
    (!hasFields(value, 'items') && !hasFields(value, 'items', 'next_after')) ||
    !Array.isArray(value.items) ||
    value.items.length > pageSize
  )
    return null;
  const items: CatalogItem[] = [];
  for (const raw of value.items) {
    const item = decodeItem(catalog, raw);
    if (
      !item ||
      item.id <= (items.at(-1)?.id ?? after ?? '') ||
      (name &&
        (item.kind === 'class' ? item.name : item.definition.name) !== name)
    )
      return null;
    items.push(item);
  }
  if (
    next !== undefined &&
    (!isId(next) || items.length !== pageSize || next !== items.at(-1)?.id)
  )
    return null;
  return { items, next: next ?? null };
}

async function read<T>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (value: unknown) => T | null,
  page = false,
): Promise<ClassificationRead<T>> {
  try {
    const response = await fetch(`${ownerPath}/${path}`, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (
      !page &&
      response.status === 404 &&
      response.headers.get('Content-Type')?.split(';')[0] ===
        'application/problem+json'
    ) {
      const problem = await readBoundedJson(response, 1024);
      if (
        hasFields(problem, 'status', 'detail') &&
        problem.status === 404 &&
        problem.detail === 'Classification resource not found'
      )
        return { kind: 'unknown' };
    }
    if (response.status !== 200) return { kind: 'unavailable' };
    const value = decode(
      await readBoundedJson(response, (page ? 256 : 16) * 1024),
    );
    return value ? { kind: 'ready', value } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

export function listClassification(
  headers: Record<string, string>,
  signal: AbortSignal,
  catalog: ClassificationCatalog,
  name: string,
  after: string | null,
): Promise<ClassificationRead<ClassificationPage>> {
  const query = new URLSearchParams({ limit: String(pageSize) });
  if (name) query.set('name', name);
  if (after) query.set('after', after);
  return read(
    `${catalog}?${query}`,
    headers,
    signal,
    (value) => decodePage(value, catalog, name, after),
    true,
  );
}

export async function readClassificationRevision(
  headers: Record<string, string>,
  signal: AbortSignal,
  { id, revision }: ClassificationReference,
): Promise<ClassificationRead<ResolvedClass>> {
  const result = await read(
    `classes/${id}/revisions/${revision}`,
    headers,
    signal,
    decodeClass,
  );
  if (result.kind !== 'ready') return result;
  if (signal.aborted) return { kind: 'unavailable' };

  const slots = await Promise.all(
    result.value.slots.map(async (slot) => ({
      ...slot,
      definition: await read(
        `attributes/${slot.id}`,
        headers,
        signal,
        decodeDefinition,
      ),
    })),
  );
  if (slots.some(({ definition }) => definition.kind === 'denied'))
    return { kind: 'denied' };
  return { kind: 'ready', value: { name: result.value.name, slots } };
}
