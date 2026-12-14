import { stockRunBoms } from './stock-runs.mjs';

const unit = 'EA';
const released = 'released';
const source = 'authored';
const parent = {
  sku: 'NM-PACKER',
  revision: 'A',
  name: 'Packaging station',
  identifier: 'NM-PACKER/A',
  usage: 'top_level',
  status: released,
  source,
  version: 2,
  line_count: 1,
  valid_from: '2026-01-01',
};
const drive = {
  ...parent,
  sku: 'NM-DRIVE',
  name: 'Drive module',
  identifier: 'NM-DRIVE/A',
  usage: 'subassembly',
};
const draft = {
  ...parent,
  revision: 'B',
  identifier: 'NM-PACKER/B',
  status: 'draft',
  version: 1,
};
const driveLine = {
  position: 1,
  sku: drive.sku,
  revision: drive.revision,
  name: drive.name,
  pieces: 2,
  unit,
  kind: 'assembly',
};
const motorLine = {
  position: 1,
  sku: 'NM-MOTOR-24',
  name: 'Drive motor 24 V, 250 W',
  pieces: 1,
  unit,
  kind: 'component',
};
export function simulateBom(path, query, method, mode) {
  const records = mode === 'stock-runs' ? stockRunBoms : [drive, parent, draft];
  const missing = {
    status: 404,
    code: 'not_found',
    detail: 'No synthetic revision in this scope.',
  };
  if (method !== 'GET')
    return mode === 'conflict'
      ? {
          status: 409,
          code: 'stale_revision',
          detail: 'Synthetic concurrent draft update.',
        }
      : {
          status: 501,
          code: 'unsupported',
          detail: 'Use the live owner rehearsal for BOM writes.',
        };
  const empty = mode === 'empty';
  const asOf = query.get('as_of') || undefined;
  if (path === '/v1/manufacturing/boms') {
    const text = query.get('q')?.toLowerCase();
    const sku = query.get('sku');
    const status = query.get('status') ?? released;
    const items = empty
      ? []
      : records.filter(
          (row) =>
            (!text ||
              `${row.identifier} ${row.name}`.toLowerCase().includes(text)) &&
            (!sku || row.sku === sku) &&
            (status === 'all' || row.status === status),
        );
    if (query.get('sort') === 'name')
      items.sort((a, b) => a.name.localeCompare(b.name));
    return {
      items: items.map((row) => ({
        ...row,
        ...(asOf
          ? { effective: row.status === released && row.valid_from <= asOf }
          : {}),
      })),
      next_after: null,
    };
  }
  if (path === '/v1/manufacturing/explosions') {
    const sku = query.get('sku');
    const revision = query.get('revision');
    const root = records.find(
      (row) =>
        row.sku === sku &&
        row.status === released &&
        (!revision || row.revision === revision),
    );
    if (empty || !root) return missing;
    const quantity = query.get('quantity') ?? '1';
    if (mode === 'stock-runs')
      return {
        status: 501,
        code: 'unsupported',
        detail: 'The stock run rehearsal uses exact released revisions.',
      };
    const fromParent = root === parent;
    const partQuantity = fromParent ? String(BigInt(quantity) * 2n) : quantity;
    const drivePath = fromParent
      ? `${parent.identifier}>${drive.identifier}`
      : drive.identifier;
    const motor = {
      sku: motorLine.sku,
      name: motorLine.name,
      kind: 'component',
      quantity: partQuantity,
      unit,
      path: `${drivePath}>${motorLine.sku}`,
      level: fromParent ? 2 : 1,
      pieces_per_parent: 1,
      children: [],
    };
    const subassembly = {
      sku: drive.sku,
      name: drive.name,
      revision: drive.revision,
      kind: 'assembly',
      quantity: partQuantity,
      unit,
      path: drivePath,
      level: 1,
      pieces_per_parent: 2,
      children: [motor],
    };
    return {
      root,
      basis: 'gross',
      tree: fromParent ? [subassembly] : [motor],
      materials: [motor],
      assemblies: fromParent ? [subassembly] : [],
      unit,
      quantity,
      as_of: asOf,
      depth: fromParent ? 2 : 1,
      edges: fromParent ? 2 : 1,
    };
  }
  if (path.startsWith('/v1/manufacturing/where-used/')) {
    const component = path.split('/').at(-1);
    const view = query.get('mode') ?? 'paths';
    const direct = {
      cursor: drive.identifier,
      relation: 'direct',
      parent: drive,
      pieces: 1,
    };
    const top = {
      cursor: parent.identifier,
      top_level: parent,
      path_count: 1,
      quantity_per_top_level_piece: '2',
    };
    const transitive = {
      ...top,
      relation: 'indirect',
      steps: [
        { ...parent, pieces: 2 },
        { ...drive, pieces: 1 },
      ],
    };
    return {
      component,
      mode: view,
      as_of: asOf,
      complete: true,
      next_after: null,
      items:
        empty || component !== motorLine.sku
          ? []
          : [view === 'direct' ? direct : view === 'paths' ? transitive : top],
    };
  }
  const identifier = path.slice('/v1/manufacturing/boms/'.length);
  const record = records.find((row) => row.identifier === identifier);
  return empty || !record
    ? missing
    : {
        ...record,
        lines: record.lines ?? [record === drive ? motorLine : driveLine],
        revisions: records.filter((row) => row.sku === record.sku),
      };
}
