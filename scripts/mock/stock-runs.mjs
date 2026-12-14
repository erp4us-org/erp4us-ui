import { randomUUID } from 'node:crypto';
import { organization, tenant } from './novamotion.mjs';

const warehouse = {
  id: '90909090-9090-4090-8090-909090909091',
  code: 'WORKSHOP',
  name: 'Machining warehouse',
  revision: 1,
  active: true,
  linked_existing: false,
};
const bin = {
  id: '90909090-9090-4090-8090-909090909092',
  code: 'CELL-01',
  name: 'Shaft cell',
  parent_id: null,
  active: true,
};
const root = `/v1/inventory/warehouses/${warehouse.id}`;
const stockRuns =
  /^\/v1\/(manufacturing|inventory)\/stock-runs\/([a-f0-9-]{36})\/(completion|posting)$/;
export const stockRunPermissions = [
  'manufacturing.stock-run.read',
  'manufacturing.stock-run.complete',
  'master-data.article-unit-roles.read',
  'inventory.stock-run.read',
  'inventory.stock-run.post',
];

export const stockRunArticles = [
  ['RAW-BAR', 'Steel bar'],
  ['Z-CAP', 'End cap'],
  ['CUT-BLANK', 'Cut blank'],
  ['FINISHED-SHAFT', 'Finished shaft'],
].map(([sku, name], index) => ({
  id: `81000000-0000-4000-8000-00000000000${index}`,
  sku,
  name,
  revision: 1,
}));

const line = (index, position, revision) => ({
  sku: stockRunArticles[index].sku,
  name: stockRunArticles[index].name,
  position,
  pieces: 1,
  unit: 'EA',
  ...(revision ? { revision, kind: 'assembly' } : { kind: 'component' }),
});

export const stockRunBoms = [
  [2, 'A', [line(0, 1), line(1, 2)]],
  [3, 'B', [line(2, 1, 'A')]],
].map(([index, revision, lines]) => {
  const { sku, name } = stockRunArticles[index];
  return {
    sku,
    name,
    revision,
    identifier: `${sku}/${revision}`,
    usage: index === 2 ? 'subassembly' : 'top_level',
    status: 'released',
    source: 'authored',
    version: 2,
    line_count: lines.length,
    lines,
  };
});

export function stockRunPermission(method, path) {
  const route = stockRuns.exec(path);
  if (route?.[1] === 'manufacturing' && route[3] === 'completion')
    return method === 'POST'
      ? stockRunPermissions.slice(0, 3)
      : [stockRunPermissions[0]];
  if (route?.[1] === 'inventory' && route[3] === 'posting')
    return method === 'POST'
      ? [stockRunPermissions[3], stockRunPermissions[4], stockRunPermissions[0]]
      : [stockRunPermissions[3]];
  if (method !== 'GET') return null;
  if (['/v1/inventory/warehouses', root, `${root}/locations`].includes(path))
    return ['inventory.warehouse.read'];
  if (path === `${root}/stock`) return ['inventory.warehouse-stock.read'];
  if (path === `${root}/stock-movements`)
    return ['inventory.warehouse-stock.journal.read'];
  return null;
}

const reply = (json, status = 200) => ({ status, json });
const missing = () => reply({ code: 'not_found' }, 404);
const rejected = (status) =>
  reply({ code: 'synthetic_command_rejected' }, status);
const itemKey = ({ sku, revision }) => `${sku}/${revision ?? ''}`;
const pieces = (value) => /^(?:[1-9]\d{0,5}|1000000)$/.test(value);

export function createStockRunScenario(actor) {
  const completions = new Map();
  const postings = new Map();
  const stock = new Map([
    ['RAW-BAR/', 10],
    ['Z-CAP/', 10],
  ]);
  const journal = [];

  return (method, path, query, body) => {
    if (path === '/v1/inventory/warehouses')
      return reply({ rows: [warehouse], next_after: null });
    if (path === root) return reply(warehouse);
    if (path === `${root}/locations`)
      return reply({
        rows: [bin],
        next_after: null,
        warehouse_revision: warehouse.revision,
      });
    if (path === `${root}/stock`) {
      const item = { sku: query.get('sku'), revision: query.get('revision') };
      if (query.get('location_id') !== bin.id) return missing();
      const value = stock.get(itemKey(item));
      const total =
        value === undefined
          ? null
          : {
              physical: String(value),
              available: String(value),
              reserved: '0',
            };
      return reply({
        ...item,
        unit: 'EA',
        warehouse_id: warehouse.id,
        location_id: bin.id,
        total,
        buckets: total ? [{ ...total, location_id: bin.id }] : [],
      });
    }
    if (path === `${root}/stock-movements`)
      return reply({ rows: journal, next_after: null });

    const [, , id, operation] = stockRuns.exec(path) ?? [];
    const saved = completions.get(id);
    const posted = postings.get(id);
    if (operation === 'completion') {
      if (method === 'GET') return saved ? reply(saved.record) : missing();
      if (saved)
        return JSON.stringify(body) === saved.intent
          ? reply(saved.record)
          : rejected(409);
      const bom = stockRunBoms.find(
        ({ sku, revision }) => sku === body?.sku && revision === body.revision,
      );
      if (!bom) return missing();
      if (bom.version !== body.bom_version) return rejected(409);
      const planned = Number(body.planned_output);
      if (
        body.unit !== 'EA' ||
        body.warehouse_id !== warehouse.id ||
        body.location_id !== bin.id ||
        !pieces(body.planned_output) ||
        !pieces(body.good_output) ||
        !/^(?:0|[1-9]\d{0,5})$/.test(body.unexplained_shortfall) ||
        String(planned - Number(body.good_output)) !==
          body.unexplained_shortfall ||
        body.inputs?.length !== bom.lines.length ||
        !bom.lines.every((item) =>
          body.inputs.some(
            (input) =>
              itemKey(input) === itemKey(item) &&
              pieces(input.quantity) &&
              Number(input.quantity) === planned * item.pieces,
          ),
        )
      )
        return rejected(422);
      const record = {
        ...body,
        run_id: id,
        tenant_id: tenant,
        organization_id: organization,
        recorded_by: actor,
        unit_role_pins: [body, ...body.inputs].map(({ sku }) => ({
          sku,
          article_id: stockRunArticles.find((item) => item.sku === sku).id,
          unit_roles_revision: 1,
        })),
      };
      completions.set(id, { intent: JSON.stringify(body), record });
      return reply(record, 201);
    }

    if (posted) return reply(posted);
    if (method === 'GET' || !saved) return missing();
    const { sku, revision, inputs, good_output } = saved.record;
    if (
      inputs.some(
        (item) => (stock.get(itemKey(item)) ?? 0) < Number(item.quantity),
      )
    )
      return rejected(409);
    const posting_id = randomUUID();
    const posted_at = new Date().toISOString();
    const movements = [
      ...inputs.map((item) => ({ ...item, quantity: `-${item.quantity}` })),
      { sku, revision, quantity: good_output },
    ].map((item) => {
      const movement_id = randomUUID();
      const key = itemKey(item);
      const delta = Number(item.quantity);
      stock.set(key, (stock.get(key) ?? 0) + delta);
      const endpoint = { location_id: bin.id };
      journal.unshift({
        kind: 'production-posting',
        recorded_at: posted_at,
        actor,
        item: { sku: item.sku, revision: item.revision },
        unit: 'EA',
        quantity: item.quantity,
        warehouse_delta: item.quantity,
        source: delta < 0 ? endpoint : null,
        destination: delta > 0 ? endpoint : null,
        references: { posting_id, movement_id },
      });
      return { ...item, movement_id };
    });
    const posting = {
      run_id: id,
      posting_id,
      warehouse_id: warehouse.id,
      location_id: bin.id,
      posted_at,
      posted_by: actor,
      unit: 'EA',
      movements,
    };
    postings.set(id, posting);
    return reply(posting, 201);
  };
}
