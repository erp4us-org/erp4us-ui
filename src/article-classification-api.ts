import { isArticleId, type Article } from './article-api';
import {
  decodeArticleSearchPage,
  type ArticlePosition,
  type ArticleSort,
} from './article-catalog-api';
import { readBoundedJson } from './bounded-json';

export const classificationRoute = '/products/classifications';
export const createClassRoute = `${classificationRoute}/new`;
export const classificationAttributesRoute = `${classificationRoute}/attributes`;
export const createAttributeRoute = `${classificationAttributesRoute}/new`;
export const classificationRevisionPath =
  'classifications/:id/revisions/:revision';
export const classificationAttributePath =
  'classifications/attributes/:id/revisions/:revision';

const ownerPath = '/v1/classification';
export const maxClassSlots = 16;
const nil = '00000000-0000-0000-0000-000000000000';
const booleanOptIn = { 'X-Erp4us-Classification-Types': 'boolean' };
const rangeOptIn = { 'X-Erp4us-Classification-Constraints': 'numeric-range' };
const multiSelectOptIn = { 'X-Erp4us-Classification-Multi-Select': 'true' };
const attributeReadOptIns = {
  ...booleanOptIn,
  ...rangeOptIn,
  ...multiSelectOptIn,
};

interface Bounds<T> {
  min: T;
  max: T;
}

export type Constraint =
  | { type: 'text' }
  | { type: 'integer'; range?: Bounds<number> }
  | { type: 'boolean' }
  | { type: 'decimal'; unit: string; range?: Bounds<string> }
  | { type: 'enum'; choices: string[] }
  | { type: 'multi_select'; allowed_ids: string[]; max_selections: number };

export interface AttributeDefinition {
  name: string;
  constraint: Constraint;
}

interface ClassSlot {
  id: string;
  required: boolean;
}

export interface PublishedClass {
  name: string;
  slots: ClassSlot[];
}

type CatalogItem =
  | { kind: 'class'; id: string; revision: number; name: string }
  | { kind: 'attribute'; id: string; definition: AttributeDefinition };

export type ClassificationCatalog = 'classes' | 'attributes';
export type ClassificationLocale = 'de' | 'en';
export const attributeLocales = ['de', 'en'] as const;
export interface ClassificationTranslation {
  label: string;
  synonyms: string[];
}

export interface LocalizedClassification<T> extends ClassificationTranslation {
  resource: T;
}

export interface AttributeProposal {
  id: string;
  body: string;
  definition: AttributeDefinition;
  localizations: Partial<
    Record<ClassificationLocale, ClassificationTranslation>
  >;
}

export interface ClassProposal {
  reference: ClassificationReference;
  body: string;
  published: PublishedClass;
  hasMultiSelectSlot: boolean;
  localizations: AttributeProposal['localizations'];
}

export const maxClassificationWriteBytes = 4096;
export interface ClassificationCandidate extends ClassificationReference {
  label: string;
}
export type ClassificationResolution =
  | { outcome: 'none'; matches: [] }
  | { outcome: 'unique'; matches: [ClassificationCandidate] }
  | {
      outcome: 'ambiguous';
      matches: [ClassificationCandidate, ClassificationCandidate];
    };
interface CursorPage<T> {
  items: T[];
  next: string | null;
}
export type ClassificationPage = CursorPage<CatalogItem>;

export interface ClassifiedArticle extends Article {
  assignmentRevision: number;
}

export type ClassifiedArticlePage = CursorPage<ClassifiedArticle>;
type ClassifiedSearchPage = {
  items: ClassifiedArticle[];
  next: ArticlePosition | null;
  truncated: boolean;
};

export type ExactClassificationFilter = { attributeId: string } & (
  ScalarNominal | { type: 'multi_select'; value: string }
);
export type ClassificationFilter =
  | ExactClassificationFilter
  | { attributeId: string; type: 'integer_interval'; min: number; max: number }
  | {
      attributeId: string;
      type: 'decimal_interval';
      min: string;
      max: string;
      unit: string;
    };

export const maxClassificationFilters = 4;

export interface ClassificationReference {
  id: string;
  revision: number;
}

type ScalarNominal =
  | { type: 'text' | 'enum'; value: string }
  | { type: 'integer'; value: number }
  | { type: 'boolean'; value: boolean }
  | { type: 'decimal'; value: string; unit: string };

export type Nominal =
  ScalarNominal | { type: 'multi_select'; values: string[] };

export interface Assignment {
  class_id: string;
  class_revision: number;
  values: { attribute_id: string; nominal: Nominal }[];
}

export interface SavedAssignment {
  revision: number;
  assignment: Assignment;
}

export const maxAssignmentBytes = maxClassificationWriteBytes;

type ReadFailure = {
  kind:
    | 'denied'
    | 'unavailable'
    | 'route-unavailable'
    | 'unknown'
    | 'incompatible'
    | 'unsupported';
};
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

export function assignmentRevision(text: string | null): number | null {
  const revision = Number(text);
  return isRevision(revision) && String(revision) === text ? revision : null;
}

export function classificationReference(
  id: string | null,
  revisionText: string | null,
): ClassificationReference | null {
  const revision = assignmentRevision(revisionText);
  return isId(id) && revision !== null ? { id, revision } : null;
}

export function classificationSuccessorSource(
  id: string | null,
  revisionText: string | null,
): ClassificationReference | null {
  const source = classificationReference(id, revisionText);
  return source && isRevision(source.revision + 1) ? source : null;
}

export function validClassificationName(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const characters = Array.from(value);
  return (
    characters.length <= 120 &&
    /[^\p{White_Space}]/u.test(value) &&
    !/[\u0000-\u001f\u007f\p{Surrogate}]/u.test(value)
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

const isUnit = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Z][A-Z0-9-]{0,15}(?![\s\S])/.test(value);

function isInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= -2147483648 &&
    value <= 2147483647
  );
}

function isDecimal(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^(0|[1-9][0-9]{0,17})(\.[0-9]{0,5}[1-9])?(?![\s\S])/.test(value)
  );
}

function decimalAtMaxScale(value: string): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(6, '0'));
}

export function nominalFromInput(
  constraint: Exclude<Constraint, { type: 'multi_select' }>,
  input: string,
): ScalarNominal | null {
  switch (constraint.type) {
    case 'text':
      return validClassificationName(input)
        ? { type: 'text', value: input }
        : null;
    case 'enum':
      return constraint.choices.includes(input)
        ? { type: 'enum', value: input }
        : null;
    case 'integer': {
      if (!/^-?\d{1,10}(?![\s\S])/.test(input)) return null;
      const value = Number(input);
      return isInteger(value) ? { type: 'integer', value } : null;
    }
    case 'boolean':
      return input === 'true' || input === 'false'
        ? { type: 'boolean', value: input === 'true' }
        : null;
    case 'decimal': {
      const value = input
        .replace(',', '.')
        .replace(/(\.\d*?)0+(?![\s\S])/u, '$1')
        .replace(/\.$/u, '');
      return /^\d+(?:[.,]\d{1,6})?(?![\s\S])/.test(input) && isDecimal(value)
        ? { type: 'decimal', value, unit: constraint.unit }
        : null;
    }
  }
}

export function classificationInterval(
  attributeId: string,
  constraint: Extract<Constraint, { type: 'integer' | 'decimal' }>,
  minimum: string,
  maximum: string,
): ClassificationFilter | null {
  const min = nominalFromInput(constraint, minimum);
  const max = nominalFromInput(constraint, maximum);
  if (
    min?.type === 'integer' &&
    max?.type === 'integer' &&
    min.value <= max.value
  )
    return {
      attributeId,
      type: 'integer_interval',
      min: min.value,
      max: max.value,
    };
  if (
    min?.type === 'decimal' &&
    max?.type === 'decimal' &&
    decimalAtMaxScale(min.value) <= decimalAtMaxScale(max.value)
  )
    return {
      attributeId,
      type: 'decimal_interval',
      min: min.value,
      max: max.value,
      unit: min.unit,
    };
  return null;
}

function decodeNominal(value: unknown): Nominal | null {
  if (
    hasFields(value, 'type', 'values') &&
    value.type === 'multi_select' &&
    canonicalChoiceIds(value.values, 8)
  )
    return { type: 'multi_select', values: value.values };
  if (hasFields(value, 'type', 'value')) {
    if (
      (value.type === 'text' || value.type === 'enum') &&
      validClassificationName(value.value)
    )
      return { type: value.type, value: value.value };
    if (value.type === 'integer' && isInteger(value.value))
      return { type: 'integer', value: value.value };
    if (value.type === 'boolean' && typeof value.value === 'boolean')
      return { type: 'boolean', value: value.value };
  }
  if (
    hasFields(value, 'type', 'value', 'unit') &&
    value.type === 'decimal' &&
    isDecimal(value.value) &&
    isUnit(value.unit)
  )
    return { type: 'decimal', value: value.value, unit: value.unit };
  return null;
}

function decodeAssignment(value: unknown): Assignment | null {
  if (
    !hasFields(value, 'class_id', 'class_revision', 'values') ||
    !isId(value.class_id) ||
    !isRevision(value.class_revision) ||
    !Array.isArray(value.values) ||
    value.values.length > maxClassSlots
  )
    return null;
  const values: Assignment['values'] = [];
  for (const raw of value.values) {
    if (
      !hasFields(raw, 'attribute_id', 'nominal') ||
      !isId(raw.attribute_id) ||
      values.some(({ attribute_id }) => attribute_id === raw.attribute_id)
    )
      return null;
    const nominal = decodeNominal(raw.nominal);
    if (!nominal) return null;
    values.push({ attribute_id: raw.attribute_id, nominal });
  }
  return {
    class_id: value.class_id,
    class_revision: value.class_revision,
    values,
  };
}

export function sameAssignment(left: Assignment, right: Assignment): boolean {
  return (
    left.class_id === right.class_id &&
    left.class_revision === right.class_revision &&
    left.values.length === right.values.length &&
    left.values.every(({ attribute_id, nominal }) =>
      right.values.some(
        ({ attribute_id: id, nominal: other }) =>
          id === attribute_id &&
          JSON.stringify(nominal) === JSON.stringify(other),
      ),
    )
  );
}

function canonicalChoiceIds(value: unknown, limit: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every(
      (id: unknown, index) =>
        typeof id === 'string' &&
        /^[a-z][a-z0-9_-]{0,31}(?![\s\S])/u.test(id) &&
        (index === 0 || value[index - 1] < id),
    )
  );
}

export function decodeAttributeConstraint(value: unknown): Constraint | null {
  if (
    hasFields(value, 'type', 'allowed_ids', 'max_selections') &&
    value.type === 'multi_select' &&
    canonicalChoiceIds(value.allowed_ids, 16) &&
    typeof value.max_selections === 'number' &&
    Number.isInteger(value.max_selections) &&
    value.max_selections >= 1 &&
    value.max_selections <= Math.min(8, value.allowed_ids.length)
  )
    return {
      type: 'multi_select',
      allowed_ids: value.allowed_ids,
      max_selections: value.max_selections,
    };
  if (hasFields(value, 'type') && value.type === 'boolean')
    return { type: 'boolean' };
  if (
    hasFields(value, 'type') &&
    (value.type === 'text' || value.type === 'integer')
  )
    return { type: value.type };
  if (
    hasFields(value, 'type', 'unit') &&
    value.type === 'decimal' &&
    isUnit(value.unit)
  )
    return { type: 'decimal', unit: value.unit };
  if (
    hasFields(value, 'type', 'range') &&
    value.type === 'integer' &&
    hasFields(value.range, 'min', 'max')
  ) {
    const { min, max } = value.range;
    if (isInteger(min) && isInteger(max) && min <= max)
      return { type: 'integer', range: { min, max } };
  }
  if (
    hasFields(value, 'type', 'unit', 'range') &&
    value.type === 'decimal' &&
    isUnit(value.unit) &&
    hasFields(value.range, 'min', 'max')
  ) {
    const { min, max } = value.range;
    if (
      isDecimal(min) &&
      isDecimal(max) &&
      decimalAtMaxScale(min) <= decimalAtMaxScale(max)
    )
      return { type: 'decimal', unit: value.unit, range: { min, max } };
  }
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
  const constraint = decodeAttributeConstraint(value.constraint);
  return constraint ? { name: value.name, constraint } : null;
}

export function validClassificationTranslation(
  label: unknown,
  synonyms: unknown,
): ClassificationTranslation | null {
  return validClassificationName(label) &&
    Array.isArray(synonyms) &&
    synonyms.length <= 4 &&
    synonyms.every(validClassificationName) &&
    !synonyms.includes(label) &&
    new Set(synonyms).size === synonyms.length
    ? { label, synonyms }
    : null;
}

function decodeClass(value: unknown): PublishedClass | null {
  if (
    !hasFields(value, 'name', 'attributes') ||
    !validClassificationName(value.name) ||
    !Array.isArray(value.attributes) ||
    value.attributes.length < 1 ||
    value.attributes.length > maxClassSlots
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

function decodeCandidate(
  value: unknown,
  catalog: ClassificationCatalog,
): ClassificationCandidate | null {
  if (
    !hasFields(value, 'id', 'revision', 'label') ||
    !isId(value.id) ||
    !isRevision(value.revision) ||
    (catalog === 'attributes' && value.revision !== 1) ||
    !validClassificationName(value.label)
  )
    return null;
  return { id: value.id, revision: value.revision, label: value.label };
}

function decodeResolution(
  value: unknown,
  catalog: ClassificationCatalog,
): ClassificationResolution | null {
  if (
    !hasFields(value, 'outcome', 'matches') ||
    !Array.isArray(value.matches) ||
    value.matches.length > 2
  )
    return null;
  const { outcome, matches } = value;
  if (outcome === 'none' && matches.length === 0)
    return { outcome, matches: [] };
  const first = decodeCandidate(matches[0], catalog);
  if (!first) return null;
  if (outcome === 'unique' && matches.length === 1)
    return { outcome, matches: [first] };
  const second = decodeCandidate(matches[1], catalog);
  return outcome === 'ambiguous' && second && first.id < second.id
    ? { outcome, matches: [first, second] }
    : null;
}

function decodeLocalized<T extends { name: string }>(
  value: unknown,
  locale: ClassificationLocale,
  decode: (resource: unknown) => T | null,
): LocalizedClassification<T> | null {
  if (
    !hasFields(value, 'locale', 'label', 'synonyms', 'resource') ||
    value.locale !== locale
  )
    return null;
  const translation = validClassificationTranslation(
    value.label,
    value.synonyms,
  );
  const resource = decode(value.resource);
  return resource && translation ? { resource, ...translation } : null;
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

function decodePage<T extends { id: string }>(
  value: unknown,
  after: string | null,
  pageSize: number,
  decode: (raw: unknown) => T | null,
): CursorPage<T> | null {
  const next = hasFields(value, 'items', 'next_after')
    ? value.next_after
    : undefined;
  if (
    (!hasFields(value, 'items') && !hasFields(value, 'items', 'next_after')) ||
    !Array.isArray(value.items) ||
    value.items.length > pageSize
  )
    return null;
  const items: T[] = [];
  for (const raw of value.items) {
    const item = decode(raw);
    if (!item || item.id <= (items.at(-1)?.id ?? after ?? '')) return null;
    items.push(item);
  }
  if (
    next !== undefined &&
    (!isId(next) || items.length !== pageSize || next !== items.at(-1)?.id)
  )
    return null;
  return { items, next: next ?? null };
}

function decodeClassifiedArticle(value: unknown): ClassifiedArticle | null {
  if (
    !hasFields(value, 'id', 'sku', 'name', 'revision', 'assignment_revision') ||
    !isId(value.id) ||
    typeof value.sku !== 'string' ||
    !/^[A-Z0-9-]{1,32}(?![\s\S])/u.test(value.sku) ||
    !validClassificationName(value.name) ||
    typeof value.revision !== 'number' ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    !isRevision(value.assignment_revision)
  )
    return null;
  return {
    id: value.id,
    sku: value.sku,
    name: value.name,
    revision: value.revision,
    assignmentRevision: value.assignment_revision,
  };
}

async function read<T>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (value: unknown, response: Response) => T | null,
  kind:
    | 'record'
    | 'localized'
    | 'discovery'
    | 'article-page'
    | 'criteria-page'
    | 'search-page'
    | 'facets' = 'record',
  body?: object,
): Promise<ClassificationRead<T>> {
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body
        ? { ...headers, 'Content-Type': 'application/json' }
        : headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (
      response.status === 406 ||
      (kind === 'criteria-page' && response.status === 400) ||
      (kind === 'search-page' && response.status === 405)
    )
      return { kind: 'unsupported' };
    if (
      (kind === 'article-page' ||
        kind === 'criteria-page' ||
        kind === 'search-page' ||
        kind === 'facets') &&
      response.status === 422
    )
      return { kind: 'incompatible' };
    if (
      kind !== 'discovery' &&
      response.status === 404 &&
      response.headers.get('Content-Type')?.split(';')[0] ===
        'application/problem+json'
    ) {
      const problem = await readBoundedJson(response, 1024);
      if (problemDetail(problem, 404) === 'Classification resource not found')
        return { kind: 'unknown' };
    }
    if (kind === 'localized' && response.status === 404)
      return { kind: 'route-unavailable' };
    if (kind === 'search-page' && response.status === 404)
      return { kind: 'unsupported' };
    if (kind === 'search-page' && response.status === 400)
      return { kind: 'incompatible' };
    // Owners before erp4us#550 have no facet route.
    if (
      kind === 'facets' &&
      (response.status === 404 || response.status === 405)
    )
      return { kind: 'unsupported' };
    if (kind === 'facets' && response.status === 400)
      return { kind: 'incompatible' };
    if (response.status !== 200) return { kind: 'unavailable' };
    const value = decode(
      await readBoundedJson(
        response,
        (kind === 'record' || kind === 'localized' ? 16 : 256) * 1024,
      ),
      response,
    );
    return value ? { kind: 'ready', value } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

export function resolveClassification(
  headers: Record<string, string>,
  signal: AbortSignal,
  catalog: ClassificationCatalog,
  locale: ClassificationLocale,
  term: string,
): Promise<ClassificationRead<ClassificationResolution>> {
  const query = new URLSearchParams({ locale, term });
  return read(
    `${ownerPath}/${catalog}/resolve?${query}`,
    catalog === 'attributes' ? { ...headers, ...attributeReadOptIns } : headers,
    signal,
    (value) => decodeResolution(value, catalog),
    'discovery',
  );
}

export function listClassification(
  headers: Record<string, string>,
  signal: AbortSignal,
  catalog: ClassificationCatalog,
  name: string,
  after: string | null,
  pageSize = 25,
): Promise<ClassificationRead<ClassificationPage>> {
  const query = new URLSearchParams({ limit: String(pageSize) });
  if (name) query.set('name', name);
  if (after) query.set('after', after);
  return read(
    `${ownerPath}/${catalog}?${query}`,
    catalog === 'attributes' ? { ...headers, ...attributeReadOptIns } : headers,
    signal,
    (value) =>
      decodePage(value, after, pageSize, (raw) => {
        const item = decodeItem(catalog, raw);
        if (
          item &&
          (!name ||
            (item.kind === 'class' ? item.name : item.definition.name) === name)
        )
          return item;
        return null;
      }),
    'discovery',
  );
}

export function listClassifiedArticles(
  headers: Record<string, string>,
  signal: AbortSignal,
  { id, revision }: ClassificationReference,
  filters: readonly ClassificationFilter[],
  after: string | null,
  pageSize = 25,
): Promise<ClassificationRead<ClassifiedArticlePage>> {
  const query = new URLSearchParams({ limit: String(pageSize) });
  const [filter] = filters;
  const membership = filters.some(({ type }) => type === 'multi_select');
  if (membership && filters.length !== 1)
    return Promise.resolve({ kind: 'incompatible' });
  if (
    filter &&
    (filters.length > 1 ||
      (filter.type !== 'text' &&
        filter.type !== 'enum' &&
        filter.type !== 'multi_select'))
  ) {
    query.set(
      'criteria',
      JSON.stringify(
        filters.map(({ attributeId, ...nominal }) => ({
          attribute_id: attributeId,
          ...nominal,
        })),
      ),
    );
  } else if (filter) {
    query.set('attribute_id', filter.attributeId);
    query.set('type', filter.type);
    query.set('value', filter.value);
  }
  if (after) query.set('after', after);
  return read(
    `${ownerPath}/classes/${id}/revisions/${revision}/articles?${query}`,
    {
      ...headers,
      ...(filters.some(({ type }) => type === 'boolean') ? booleanOptIn : {}),
      ...(membership ? multiSelectOptIn : {}),
    },
    signal,
    (value) => decodePage(value, after, pageSize, decodeClassifiedArticle),
    query.has('criteria') ? 'criteria-page' : 'article-page',
  );
}

export function searchClassifiedArticles(
  headers: Record<string, string>,
  signal: AbortSignal,
  { id, revision }: ClassificationReference,
  filters: readonly ClassificationFilter[],
  query: string,
  sort: ArticleSort,
  after: ArticlePosition | null,
  pageSize = 25,
): Promise<ClassificationRead<ClassifiedSearchPage>> {
  if (filters.some(({ type }) => type === 'multi_select'))
    return Promise.resolve({ kind: 'incompatible' });
  return read(
    `${ownerPath}/classes/${id}/revisions/${revision}/articles:search`,
    {
      ...headers,
      ...(filters.some(({ type }) => type === 'boolean') ? booleanOptIn : {}),
    },
    signal,
    (value) =>
      decodeArticleSearchPage(
        value,
        pageSize,
        after,
        decodeClassifiedArticle,
        true,
      ),
    'search-page',
    {
      query,
      sort,
      after,
      limit: pageSize,
      criteria: filters.map(({ attributeId, ...criterion }) => ({
        attribute_id: attributeId,
        ...criterion,
      })),
    },
  );
}

function readClassificationRecord<T extends { name: string }>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (value: unknown) => T | null,
  locale: ClassificationLocale | null,
): Promise<ClassificationRead<T>> {
  return locale
    ? readLocalizedRecord(path, headers, signal, locale, decode).then(
        (result) =>
          result.kind === 'ready'
            ? {
                kind: 'ready',
                value: { ...result.value.resource, name: result.value.label },
              }
            : result,
      )
    : read(path, headers, signal, decode);
}

function readLocalizedRecord<T extends { name: string }>(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  locale: ClassificationLocale,
  decode: (value: unknown) => T | null,
): Promise<ClassificationRead<LocalizedClassification<T>>> {
  const query = new URLSearchParams({ locale });
  return read(
    `${path}/localized?${query}`,
    headers,
    signal,
    (value) => decodeLocalized(value, locale, decode),
    'localized',
  );
}

export function readClassificationAttribute(
  headers: Record<string, string>,
  signal: AbortSignal,
  id: string,
  locale: ClassificationLocale | null,
): Promise<ClassificationRead<AttributeDefinition>> {
  return readClassificationRecord(
    `${ownerPath}/attributes/${id}`,
    { ...headers, ...attributeReadOptIns },
    signal,
    decodeDefinition,
    locale,
  );
}

export function readLocalizedAttribute(
  headers: Record<string, string>,
  signal: AbortSignal,
  id: string,
  locale: ClassificationLocale,
): Promise<ClassificationRead<LocalizedClassification<AttributeDefinition>>> {
  return readLocalizedRecord(
    `${ownerPath}/attributes/${id}`,
    { ...headers, ...attributeReadOptIns },
    signal,
    locale,
    decodeDefinition,
  );
}

async function validationDetail(response: Response): Promise<string | null> {
  if (
    response.status !== 422 ||
    response.headers.get('Content-Type')?.split(';')[0] !==
      'application/problem+json'
  )
    return null;
  const problem = await readBoundedJson(response, 1024).catch(() => null);
  return problemDetail(problem, 422);
}

// RFC 9457 problems (erp4us#632) also carry type and title; only status and
// detail decide here.
function problemDetail(value: unknown, status: number): string | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return null;
  const problem = value as Record<string, unknown>;
  return problem['status'] === status && typeof problem['detail'] === 'string'
    ? problem['detail']
    : null;
}

export async function createClassificationAttribute(
  headers: Record<string, string>,
  signal: AbortSignal,
  proposal: AttributeProposal,
): Promise<
  | 'accepted'
  | 'denied'
  | 'invalid'
  | 'invertedRange'
  | 'unregisteredUnit'
  | 'conflict'
  | 'uncertain'
> {
  const constraint = proposal.definition.constraint;
  try {
    const response = await fetch(`${ownerPath}/attributes/${proposal.id}`, {
      method: 'PUT',
      headers: {
        ...headers,
        ...(constraint.type === 'boolean' ? booleanOptIn : {}),
        ...(constraint.type === 'multi_select' ? multiSelectOptIn : {}),
        ...('range' in constraint ? rangeOptIn : {}),
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      redirect: 'error',
      body: proposal.body,
    });
    if (response.status === 401 || response.status === 403) return 'denied';
    if (response.status === 409) return 'conflict';
    if ([400, 413, 415, 422].includes(response.status)) {
      switch (await validationDetail(response)) {
        case 'Range minimum must not exceed maximum':
          return 'invertedRange';
        case 'Unit not registered in scope':
          return 'unregisteredUnit';
        default:
          return 'invalid';
      }
    }
    if (response.status !== 201) return 'uncertain';
    const definition = decodeDefinition(
      await readBoundedJson(response, 16 * 1024),
    );
    return definition && sameDefinition(definition, proposal.definition)
      ? 'accepted'
      : 'uncertain';
  } catch {
    return 'uncertain';
  }
}

function sameDefinition(left: AttributeDefinition, right: AttributeDefinition) {
  return (
    left.name === right.name &&
    JSON.stringify(left.constraint) === JSON.stringify(right.constraint)
  );
}

export async function verifyAttributeProposal(
  headers: Record<string, string>,
  signal: AbortSignal,
  proposal: AttributeProposal,
  acknowledged: boolean,
): Promise<'matching' | 'different' | 'denied' | 'unknown'> {
  const reads = await Promise.all(
    attributeLocales.map(async (locale) => ({
      locale,
      result: await readLocalizedAttribute(
        headers,
        signal,
        proposal.id,
        locale,
      ),
    })),
  );
  if (reads.some(({ result }) => result.kind === 'denied')) return 'denied';
  const [de, en] = reads.map(({ result }) => result);
  if (
    de.kind !== 'ready' ||
    en.kind !== 'ready' ||
    !sameDefinition(de.value.resource, en.value.resource)
  )
    return 'unknown';
  const matches = reads.every(({ locale, result }) => {
    if (result.kind !== 'ready') return false;
    const { resource, label, synonyms } = result.value;
    const expected = proposal.localizations[locale];
    return (
      sameDefinition(resource, proposal.definition) &&
      label === (expected?.label ?? proposal.definition.name) &&
      JSON.stringify(synonyms) === JSON.stringify(expected?.synonyms ?? [])
    );
  });
  if (!matches) return 'different';
  // The localized GET cannot distinguish an explicitly stored translation
  // from canonical fallback when their label and synonyms are identical.
  if (
    !acknowledged &&
    Object.values(proposal.localizations).some(
      ({ label, synonyms }) =>
        label === proposal.definition.name && synonyms.length === 0,
    )
  )
    return 'unknown';
  return 'matching';
}

function classRevisionPath({ id, revision }: ClassificationReference) {
  return `${ownerPath}/classes/${id}/revisions/${revision}`;
}

function samePublishedClass(left: PublishedClass, right: PublishedClass) {
  return (
    left.name === right.name &&
    left.slots.length === right.slots.length &&
    left.slots.every(
      (slot, index) =>
        slot.id === right.slots[index].id &&
        slot.required === right.slots[index].required,
    )
  );
}

export async function publishClassRevision(
  headers: Record<string, string>,
  signal: AbortSignal,
  proposal: ClassProposal,
): Promise<'accepted' | 'denied' | 'invalid' | 'conflict' | 'uncertain'> {
  try {
    const response = await fetch(classRevisionPath(proposal.reference), {
      method: 'PUT',
      headers: {
        ...headers,
        ...booleanOptIn,
        ...(proposal.hasMultiSelectSlot ? multiSelectOptIn : {}),
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      redirect: 'error',
      body: proposal.body,
    });
    if (response.status === 401 || response.status === 403) return 'denied';
    if (response.status === 409) return 'conflict';
    if ([400, 413, 415, 422].includes(response.status)) return 'invalid';
    if (response.status !== 201) return 'uncertain';
    const published = decodeClass(await readBoundedJson(response, 16 * 1024));
    return published && samePublishedClass(published, proposal.published)
      ? 'accepted'
      : 'uncertain';
  } catch {
    return 'uncertain';
  }
}

export async function verifyClassProposal(
  headers: Record<string, string>,
  signal: AbortSignal,
  proposal: ClassProposal,
  acknowledged: boolean,
): Promise<'matching' | 'different' | 'denied' | 'unknown'> {
  const reads = await Promise.all(
    attributeLocales.map(async (locale) => ({
      locale,
      result: await readLocalizedRecord(
        classRevisionPath(proposal.reference),
        headers,
        signal,
        locale,
        decodeClass,
      ),
    })),
  );
  if (reads.some(({ result }) => result.kind === 'denied')) return 'denied';
  for (const { locale, result } of reads) {
    if (result.kind !== 'ready') continue;
    const { resource, label, synonyms } = result.value;
    const expected = proposal.localizations[locale];
    if (
      !samePublishedClass(resource, proposal.published) ||
      label !== (expected?.label ?? proposal.published.name) ||
      JSON.stringify(synonyms) !== JSON.stringify(expected?.synonyms ?? [])
    )
      return 'different';
  }
  if (reads.some(({ result }) => result.kind !== 'ready')) return 'unknown';
  // An explicit canonical label with no synonyms reads like locale fallback.
  if (
    !acknowledged &&
    Object.values(proposal.localizations).some(
      ({ label, synonyms }) =>
        label === proposal.published.name && synonyms.length === 0,
    )
  )
    return 'unknown';
  return 'matching';
}

export async function readClassificationRevision(
  headers: Record<string, string>,
  signal: AbortSignal,
  reference: ClassificationReference,
  locale: ClassificationLocale | null = null,
): Promise<ClassificationRead<ResolvedClass>> {
  const result = await readClassificationRecord(
    classRevisionPath(reference),
    headers,
    signal,
    decodeClass,
    locale,
  );
  if (result.kind !== 'ready') return result;
  if (signal.aborted) return { kind: 'unavailable' };

  const slots = await Promise.all(
    result.value.slots.map(async (slot) => ({
      ...slot,
      definition: await readClassificationAttribute(
        headers,
        signal,
        slot.id,
        locale,
      ),
    })),
  );
  if (slots.some(({ definition }) => definition.kind === 'denied'))
    return { kind: 'denied' };
  if (slots.some(({ definition }) => definition.kind === 'unsupported'))
    return { kind: 'unsupported' };
  return { kind: 'ready', value: { name: result.value.name, slots } };
}

function assignmentPath(articleId: string, revision: number | null): string {
  const current = `/v1/articles/${articleId}/classification`;
  return revision === null ? current : `${current}/revisions/${revision}`;
}

function decodeSavedAssignment(
  value: unknown,
  response: Response,
  articleId: string,
  expectedRevision: number | null,
): SavedAssignment | null {
  const location = response.headers.get('Content-Location');
  const revision = assignmentRevision(location?.split('/').at(-1) ?? null);
  if (
    revision === null ||
    (expectedRevision !== null && expectedRevision !== revision) ||
    location !== assignmentPath(articleId, revision)
  )
    return null;
  const assignment = decodeAssignment(value);
  return assignment ? { revision, assignment } : null;
}

export function readAssignment(
  headers: Record<string, string>,
  signal: AbortSignal,
  articleId: string,
  revision: number | null,
): Promise<ClassificationRead<SavedAssignment>> {
  const id = articleId.toLowerCase();
  return read(
    assignmentPath(id, revision),
    { ...headers, ...booleanOptIn, ...multiSelectOptIn },
    signal,
    (value, response) => decodeSavedAssignment(value, response, id, revision),
  );
}

export async function saveAssignment(
  headers: Record<string, string>,
  signal: AbortSignal,
  articleId: string,
  { revision, assignment }: SavedAssignment,
  slotTypes: ReadonlySet<Constraint['type']>,
): Promise<
  | 'saved'
  | 'denied'
  | 'invalid'
  | 'outsideBounds'
  | 'conflict'
  | 'uncertain'
  | 'unsupported'
> {
  const id = articleId.toLowerCase();
  try {
    const response = await fetch(assignmentPath(id, revision), {
      method: 'PUT',
      headers: {
        ...headers,
        ...(slotTypes.has('boolean') ? booleanOptIn : {}),
        ...(slotTypes.has('multi_select') ? multiSelectOptIn : {}),
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      redirect: 'error',
      body: JSON.stringify(assignment),
    });
    if (response.status === 401 || response.status === 403) return 'denied';
    if (response.status === 406) return 'unsupported';
    if (response.status === 409) return 'conflict';
    if ([400, 404, 413, 415, 422].includes(response.status))
      return (await validationDetail(response)) ===
        'Nominal value is outside the definition bounds'
        ? 'outsideBounds'
        : 'invalid';
    if (response.status !== 201) return 'uncertain';
    const saved = decodeSavedAssignment(
      await readBoundedJson(response, 16 * 1024),
      response,
      id,
      revision,
    );
    return saved && sameAssignment(saved.assignment, assignment)
      ? 'saved'
      : 'uncertain';
  } catch {
    return 'uncertain';
  }
}

// Facet summaries of one class revision (erp4us#550, #551).
export type FacetValue = { value: string | boolean; count: number };

export interface ClassificationFacet {
  attributeId: string;
  name: string;
  type: Constraint['type'];
  required: boolean;
  recorded: number;
  unknown: number;
  unit: string | null;
  range: { min: number | string; max: number | string } | null;
  values: FacetValue[];
}

export interface ClassificationFacets {
  articles: number;
  attributes: ClassificationFacet[];
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const facetTypes = [
  'text',
  'integer',
  'decimal',
  'boolean',
  'enum',
  'multi_select',
] as const;

function decodeFacet(raw: unknown): ClassificationFacet | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
    return null;
  const value = raw as Record<string, unknown>;
  const known = [
    'attribute_id',
    'name',
    'type',
    'required',
    'recorded',
    'unknown',
    'unit',
    'min',
    'max',
    'values',
  ];
  if (Object.keys(value).some((key) => !known.includes(key))) return null;
  const { attribute_id, name, required, recorded, unknown, unit, min, max } =
    value;
  const type = facetTypes.find((candidate) => candidate === value['type']);
  if (
    !type ||
    !isId(attribute_id) ||
    !validClassificationName(name) ||
    typeof required !== 'boolean' ||
    !isCount(recorded) ||
    !isCount(unknown) ||
    'min' in value !== 'max' in value ||
    'unit' in value !== (type === 'decimal') ||
    (type === 'decimal' && !isUnit(unit))
  )
    return null;
  let range: ClassificationFacet['range'] = null;
  if ('min' in value) {
    if (type === 'integer') {
      if (!isInteger(min) || !isInteger(max) || min > max) return null;
    } else if (type === 'decimal') {
      if (
        !isDecimal(min) ||
        !isDecimal(max) ||
        decimalAtMaxScale(min) > decimalAtMaxScale(max)
      )
        return null;
    } else return null;
    range = { min: min as number | string, max: max as number | string };
  }
  const listed =
    type === 'enum' || type === 'boolean' || type === 'multi_select';
  if ('values' in value !== listed) return null;
  const values: FacetValue[] = [];
  if (listed) {
    const rows = value['values'];
    if (!Array.isArray(rows) || rows.length > 16) return null;
    for (const row of rows) {
      if (!hasFields(row, 'value', 'count') || !isCount(row.count)) return null;
      const choice = row.value;
      if (
        type === 'boolean'
          ? typeof choice !== 'boolean'
          : type === 'enum'
            ? !validClassificationName(choice)
            : typeof choice !== 'string' ||
              !/^[a-z][a-z0-9_-]{0,31}(?![\s\S])/.test(choice)
      )
        return null;
      if (values.some((seen) => seen.value === choice)) return null;
      values.push({ value: choice as string | boolean, count: row.count });
    }
  }
  return {
    attributeId: attribute_id,
    name,
    type,
    required,
    recorded,
    unknown,
    unit: type === 'decimal' ? (unit as string) : null,
    range,
    values,
  };
}

function decodeFacets(
  raw: unknown,
  { id, revision }: ClassificationReference,
): ClassificationFacets | null {
  if (!hasFields(raw, 'class_id', 'class_revision', 'articles', 'attributes'))
    return null;
  const { class_id, class_revision, articles, attributes } = raw;
  if (
    class_id !== id ||
    class_revision !== revision ||
    !isCount(articles) ||
    !Array.isArray(attributes) ||
    attributes.length > maxClassSlots
  )
    return null;
  const decoded: ClassificationFacet[] = [];
  for (const attribute of attributes) {
    const facet = decodeFacet(attribute);
    if (
      !facet ||
      decoded.some(({ attributeId }) => attributeId === facet.attributeId) ||
      facet.recorded > articles ||
      facet.recorded + facet.unknown !== articles
    )
      return null;
    decoded.push(facet);
  }
  return { articles, attributes: decoded };
}

/**
 * Reads exact counts and bounds for the attribute filters of one class
 * revision. Text search and catalog filters are not part of the summary.
 */
export function readClassificationFacets(
  headers: Record<string, string>,
  signal: AbortSignal,
  reference: ClassificationReference,
  filters: readonly ClassificationFilter[],
): Promise<ClassificationRead<ClassificationFacets>> {
  if (filters.some(({ type }) => type === 'multi_select'))
    return Promise.resolve({ kind: 'incompatible' });
  const query = new URLSearchParams();
  if (filters.length)
    query.set(
      'criteria',
      JSON.stringify(
        filters.map(({ attributeId, ...criterion }) => ({
          attribute_id: attributeId,
          ...criterion,
        })),
      ),
    );
  const search = query.size ? `?${query}` : '';
  return read(
    `${ownerPath}/classes/${reference.id}/revisions/${reference.revision}/facets${search}`,
    { ...headers, ...attributeReadOptIns },
    signal,
    (value) => decodeFacets(value, reference),
    'facets',
  );
}
