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
  line_count: 3,
  valid_from: '2026-01-01',
};
const drive = {
  ...parent,
  line_count: 4,
  sku: 'NM-DRIVE',
  name: 'Drive module',
  identifier: 'NM-DRIVE/A',
  usage: 'subassembly',
};
const gearbox = {
  ...drive,
  sku: 'NM-GEARBOX',
  name: 'Planetary gearbox 1:10',
  identifier: 'NM-GEARBOX/A',
  line_count: 2,
};
const draft = {
  ...parent,
  revision: 'B',
  identifier: 'NM-PACKER/B',
  status: 'draft',
  version: 1,
  line_count: 1,
};
const assemblyLine = (position, record, pieces) => ({
  position,
  sku: record.sku,
  revision: record.revision,
  name: record.name,
  pieces,
  unit,
  kind: 'assembly',
});
const partLine = (position, sku, name, pieces) => ({
  position,
  sku,
  name,
  pieces,
  unit,
  kind: 'component',
});
const driveLine = assemblyLine(1, drive, 2);
const motorLine = partLine(1, 'NM-MOTOR-24', 'Drive motor 24 V, 250 W', 1);
// Three levels: packaging station > drive module > gearbox.
const lines = {
  [parent.identifier]: [
    driveLine,
    partLine(2, 'NM-SENSOR', 'Inductive sensor M12', 4),
    partLine(3, 'NM-FERRULE', 'Cable ferrule', 20),
  ],
  [drive.identifier]: [
    motorLine,
    partLine(2, 'NM-ENDPLATE', 'Motor mounting end plate', 2),
    assemblyLine(3, gearbox, 1),
    partLine(4, 'NM-FERRULE', 'Cable ferrule', 6),
  ],
  [gearbox.identifier]: [
    partLine(1, 'NM-SHAFT', 'Output shaft 20 mm', 1),
    partLine(2, 'NM-BEARING', 'Ball bearing 6204', 2),
  ],
  // Planning recipes for the exact products in the shared Sales catalog.
  'NM-MOTOR-24/A': [
    partLine(1, 'NM-ENDPLATE', 'Motor mounting end plate', 2),
    partLine(2, 'NM-TERMINAL', 'Terminal block', 1),
  ],
  'NM-MOTOR-48/A': [
    partLine(1, 'NM-ENDPLATE', 'Motor mounting end plate', 2),
    partLine(2, 'NM-SENSOR', 'Inductive sensor M12', 1),
    partLine(3, 'NM-WASHER', 'Lock washer M8', 4),
  ],
  'NM-DRIVE/B': [
    motorLine,
    assemblyLine(2, gearbox, 1),
    partLine(3, 'NM-FERRULE', 'Cable ferrule', 6),
  ],
  [draft.identifier]: [driveLine],
};
const released_ = [parent, drive, gearbox];
const reference = ({ sku, revision, name, identifier }) => ({
  sku,
  revision,
  name,
  identifier,
});

function explode(record, quantity, path, level) {
  return lines[record.identifier].map((line) => {
    const total = String(quantity * BigInt(line.pieces));
    if (line.kind === 'component')
      return {
        sku: line.sku,
        name: line.name,
        kind: 'component',
        quantity: total,
        unit,
        path: `${path}>${line.sku}`,
        level,
        pieces_per_parent: line.pieces,
        children: [],
      };
    const child = released_.find(
      (row) => row.sku === line.sku && row.revision === line.revision,
    );
    const childPath = `${path}>${child.identifier}`;
    return {
      sku: child.sku,
      name: child.name,
      revision: child.revision,
      kind: 'assembly',
      quantity: total,
      unit,
      path: childPath,
      level,
      pieces_per_parent: line.pieces,
      children: explode(child, BigInt(total), childPath, level + 1),
    };
  });
}

function totals(tree, kind) {
  const sums = new Map();
  const walk = (nodes) => {
    for (const node of nodes) {
      if (node.kind === kind) {
        const key = `${node.sku}/${node.revision ?? ''}`;
        const entry = sums.get(key) ?? {
          sku: node.sku,
          name: node.name,
          ...(node.revision ? { revision: node.revision } : {}),
          quantity: 0n,
          unit,
        };
        entry.quantity += BigInt(node.quantity);
        sums.set(key, entry);
      }
      walk(node.children);
    }
  };
  walk(tree);
  return [...sums.values()].map((entry) => ({
    ...entry,
    quantity: String(entry.quantity),
  }));
}

export function simulateMaterialPlan({ sku, revision, pieces }) {
  const identifier = `${sku}/${revision}`;
  if (!Object.hasOwn(lines, identifier)) return null;
  const tree = explode({ identifier }, BigInt(pieces), identifier, 1);
  const node = ({ sku, name, revision, quantity, children }) => ({
    sku,
    name,
    revision: revision ?? null,
    pieces: quantity,
    children: children.map(node),
  });
  return {
    sku,
    revision,
    pieces,
    tree: tree.map(node),
    materials: totals(tree, 'component').map(
      ({ sku, name, quantity, unit }) => ({
        sku,
        name,
        pieces: quantity,
        unit,
      }),
    ),
  };
}

// Every path from a top-level revision down to a direct use of `sku`.
function usagePaths(sku) {
  const found = [];
  const walk = (record, steps) => {
    for (const line of lines[record.identifier]) {
      const next = [...steps, { ...reference(record), pieces: line.pieces }];
      if (line.sku === sku) found.push(next);
      else if (line.kind === 'assembly')
        walk(
          released_.find((row) => row.sku === line.sku),
          next,
        );
    }
  };
  walk(parent, []);
  return found;
}

export function simulateBom(path, query, method, mode) {
  const records =
    mode === 'stock-runs' ? stockRunBoms : [drive, gearbox, parent, draft];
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
    const tree = explode(root, BigInt(quantity), root.identifier, 1);
    let depth = 0;
    let edges = 0;
    const measure = (nodes) => {
      for (const node of nodes) {
        edges += 1;
        depth = Math.max(depth, node.level);
        measure(node.children);
      }
    };
    measure(tree);
    return {
      root,
      basis: 'gross',
      tree,
      materials: totals(tree, 'component'),
      assemblies: totals(tree, 'assembly'),
      unit,
      quantity,
      as_of: asOf,
      depth,
      edges,
    };
  }
  if (path.startsWith('/v1/manufacturing/where-used/')) {
    const component = path.split('/').at(-1);
    const view = query.get('mode') ?? 'paths';
    const paths = empty ? [] : usagePaths(component);
    const product = (steps) =>
      String(steps.reduce((total, step) => total * BigInt(step.pieces), 1n));
    const direct = new Map();
    for (const steps of paths) {
      const last = steps.at(-1);
      direct.set(last.identifier, {
        cursor: last.identifier,
        relation: 'direct',
        parent: reference(last),
        pieces: last.pieces,
      });
    }
    const items =
      view === 'direct'
        ? [...direct.values()]
        : view === 'paths'
          ? paths.map((steps) => ({
              cursor: steps.map((step) => step.identifier).join('>'),
              relation: steps.length === 1 ? 'direct' : 'indirect',
              top_level: reference(steps[0]),
              steps,
              quantity_per_top_level_piece: product(steps),
            }))
          : paths.length
            ? [
                {
                  cursor: parent.identifier,
                  top_level: reference(parent),
                  path_count: paths.length,
                  quantity_per_top_level_piece: String(
                    paths.reduce(
                      (sum, steps) => sum + BigInt(product(steps)),
                      0n,
                    ),
                  ),
                },
              ]
            : [];
    return {
      component,
      mode: view,
      as_of: asOf,
      complete: true,
      next_after: null,
      items,
    };
  }
  const identifier = path.slice('/v1/manufacturing/boms/'.length);
  const record = records.find((row) => row.identifier === identifier);
  return empty || !record
    ? missing
    : {
        ...record,
        lines: record.lines ?? lines[record.identifier],
        revisions: records.filter((row) => row.sku === record.sku),
      };
}
