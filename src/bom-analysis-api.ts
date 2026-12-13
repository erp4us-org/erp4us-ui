import { validRevision, validSku } from './bom-revision-api';
import {
  bomItems,
  bomReference,
  bomRequest,
  integer,
  object,
  type BomOwner,
  type BomReference,
} from './bom-explorer-api';

export interface BomSubject {
  sku: string;
  revision?: string;
}

interface GrossQuantity {
  sku: string;
  name: string;
  revision?: string;
  quantity: string;
  unit: 'EA';
}

export interface GrossNode extends GrossQuantity {
  kind: 'assembly' | 'component';
  path: string;
  pieces_per_parent: number;
  effective?: boolean;
  children: GrossNode[];
}

interface GrossStructure {
  root: BomReference;
  quantity: string;
  tree: GrossNode[];
  materials: GrossQuantity[];
  assemblies: GrossQuantity[];
}

function exactQuantity(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,39}$/.test(value);
}

export function validBomPieces(value: string) {
  return /^(?:[1-9]\d{0,5}|1000000)$/.test(value);
}

function grossQuantity(value: unknown): GrossQuantity | null {
  const row = object(value);
  if (!row) return null;
  const { sku, name, revision, quantity, unit } = row;
  return validSku(sku) &&
    typeof name === 'string' &&
    (revision === undefined || validRevision(revision)) &&
    exactQuantity(quantity) &&
    unit === 'EA'
    ? { sku, name, revision, quantity, unit }
    : null;
}

function grossNode(
  value: unknown,
  level: number,
  rootPath: string,
): GrossNode | null {
  const row = object(value);
  const gross = grossQuantity(value);
  if (!row || !gross || level > 16 || row['level'] !== level) return null;
  const { kind, path, pieces_per_parent, effective } = row;
  const identifier = gross.revision
    ? `${gross.sku}/${gross.revision}`
    : gross.sku;
  if (
    (kind !== 'assembly' && kind !== 'component') ||
    (kind === 'assembly') !== Boolean(gross.revision) ||
    path !== `${rootPath}>${identifier}` ||
    !integer(pieces_per_parent, 1, 1_000_000) ||
    (effective !== undefined && typeof effective !== 'boolean')
  )
    return null;
  const children = bomItems(row['children'], 1024, (child) =>
    grossNode(child, level + 1, path),
  );
  if (!children || (kind === 'component' && children.length)) return null;
  return { ...gross, kind, path, pieces_per_parent, effective, children };
}

export function readExplosion(
  owner: BomOwner,
  subject: BomSubject,
  quantity: string,
  asOf: string,
) {
  const query = new URLSearchParams({
    sku: subject.sku,
    quantity,
    view: 'full',
  });
  if (subject.revision) query.set('revision', subject.revision);
  if (asOf) query.set('as_of', asOf);
  return bomRequest<GrossStructure>(
    owner,
    `/v1/manufacturing/explosions?${query}`,
    (value) => {
      const row = object(value);
      const root = bomReference(row?.['root']);
      if (
        !row ||
        !root ||
        root.sku !== subject.sku ||
        (subject.revision && root.revision !== subject.revision) ||
        row['basis'] !== 'gross' ||
        row['unit'] !== 'EA' ||
        row['quantity'] !== quantity ||
        row['as_of'] !== (asOf || undefined) ||
        !integer(row['edges'], 0, 1024) ||
        !integer(row['depth'], 0, 16)
      )
        return null;
      const tree = bomItems(row['tree'], 1024, (node) =>
        grossNode(node, 1, root.identifier),
      );
      const materials = bomItems(row['materials'], 1024, grossQuantity);
      const assemblies = bomItems(row['assemblies'], 1024, grossQuantity);
      return tree && materials && assemblies
        ? { root, quantity, tree, materials, assemblies }
        : null;
    },
    undefined,
    'bomMissingRevision',
  );
}

export type UsageMode = 'paths' | 'direct' | 'top-level';
interface UsageStep extends BomReference {
  pieces: number;
}

type UsageRow = { cursor: string } & (
  | { kind: 'direct'; parent: BomReference; pieces: number }
  | {
      kind: 'paths';
      top: BomReference;
      steps: UsageStep[];
      relation: 'direct' | 'indirect';
      quantity: string;
    }
  | { kind: 'top-level'; top: BomReference; count: number; quantity: string }
);

function usageStep(value: unknown): UsageStep | null {
  const ref = bomReference(value);
  const pieces = object(value)?.['pieces'];
  return ref && integer(pieces, 1, 1_000_000) ? { ...ref, pieces } : null;
}

function usageRow(value: unknown, mode: UsageMode): UsageRow | null {
  const row = object(value);
  if (!row || typeof row['cursor'] !== 'string' || !row['cursor']) return null;
  const {
    cursor,
    relation,
    pieces,
    quantity_per_top_level_piece: quantity,
    path_count: count,
  } = row;
  if (mode === 'direct') {
    const parent = bomReference(row['parent']);
    return parent && relation === 'direct' && integer(pieces, 1, 1_000_000)
      ? { kind: mode, cursor, parent, pieces }
      : null;
  }
  const top = bomReference(row['top_level']);
  if (!top || !exactQuantity(quantity)) return null;
  if (mode === 'top-level')
    return integer(count, 1)
      ? { kind: mode, cursor, top, count, quantity }
      : null;
  const steps = bomItems(row['steps'], 16, usageStep);
  return steps?.[0]?.identifier === top.identifier &&
    (relation === 'direct' || relation === 'indirect')
    ? { kind: mode, cursor, top, steps, relation, quantity }
    : null;
}

export interface UsagePage {
  items: UsageRow[];
  next: string | null;
  complete: boolean;
  reason?: string;
}

export function readWhereUsed(
  owner: BomOwner,
  subject: BomSubject,
  mode: UsageMode,
  asOf: string,
  after: string | null,
) {
  const query = new URLSearchParams({ mode, limit: '4' });
  if (subject.revision) query.set('revision', subject.revision);
  if (asOf) query.set('as_of', asOf);
  if (after) query.set('after', after);
  return bomRequest<UsagePage>(
    owner,
    `/v1/manufacturing/where-used/${encodeURIComponent(subject.sku)}?${query}`,
    (value) => {
      const row = object(value);
      if (
        !row ||
        row['component'] !== subject.sku ||
        row['mode'] !== mode ||
        row['as_of'] !== (asOf || undefined)
      )
        return null;
      const { next_after: next, complete, incomplete_reason: reason } = row;
      const items = bomItems(row['items'], 4, (item) => usageRow(item, mode));
      return items &&
        (next === null || (typeof next === 'string' && next !== after)) &&
        typeof complete === 'boolean' &&
        (reason === undefined || typeof reason === 'string')
        ? { items, next, complete, reason }
        : null;
    },
  );
}
