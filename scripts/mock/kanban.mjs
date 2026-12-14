import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export const kanbanPoint = '30278000-0000-4000-8000-000000000001';
const inventory = '/v1/inventory';
const root = `${inventory}/kanban`;
const warehouses = [
  {
    id: '10278000-0000-4000-8000-000000000001',
    code: 'CENTRAL',
    name: 'Central stores',
  },
  {
    id: '10278000-0000-4000-8000-000000000002',
    code: 'LINE',
    name: 'Assembly warehouse',
  },
].map((row) => ({ ...row, active: true, revision: 1, linked_existing: false }));
const bins = [
  {
    id: '20278000-0000-4000-8000-000000000001',
    code: 'RACK-01',
    name: 'Ferrule rack',
  },
  {
    id: '20278000-0000-4000-8000-000000000002',
    code: 'LINE-02',
    name: 'Assembly refill bin',
  },
].map((row) => ({ ...row, active: true, parent_id: null }));
const position = (index) => ({
  warehouse_id: warehouses[index].id,
  location_id: bins[index].id,
});
const initialTerms = {
  source: position(0),
  destination: position(1),
  sku: 'NM-FERRULE',
  revision: 'A',
  unit: 'EA',
  container_quantity: '1000',
};
const time = '2026-12-13T10:00:00Z';
const result = (status, json) => ({ status, json });
const ok = (json) => result(200, json);
const missing = () => result(404, { error: 'synthetic_record_missing' });
const conflict = () => result(409, { error: 'synthetic_review_conflict' });

export function kanbanPermission(method, path) {
  if (path.startsWith(`${root}/`)) {
    if (method === 'GET') return 'inventory.kanban.read';
    if (method === 'POST' && path === `${root}/requests`)
      return 'inventory.kanban.signal';
    if (method === 'PUT' && path.endsWith('/fulfillment'))
      return 'inventory.kanban.fulfill';
    if (method === 'PUT' && path.startsWith(`${root}/replenishment-points/`))
      return 'inventory.kanban.setup';
  }
  if (method !== 'GET' || !/^\/v1\/inventory\/warehouses(?:\/|$)/.test(path))
    return null;
  if (path.endsWith('/stock')) return 'inventory.warehouse-stock.read';
  if (path.endsWith('/stock-movements') || path.includes('/stock-transfers/'))
    return 'inventory.warehouse-stock.journal.read';
  return 'inventory.warehouse.read';
}

export function createKanbanScenario(actor) {
  const points = new Map([
    [
      kanbanPoint,
      {
        point_id: kanbanPoint,
        revision: 1,
        active: true,
        terms: initialTerms,
        configured_by: actor,
        configured_at: time,
      },
    ],
  ]);
  const requests = new Map();
  const transfers = new Map();
  const balances = new Map([
    [bins[0].id, { physical: 1800, reserved: 200, revision: 3 }],
  ]);
  const snapshot = (bin) => ({
    warehouse_revision: 1,
    stock_revision: balances.get(bin.location_id)?.revision ?? 0,
  });
  const quantities = ({ physical, reserved }) => ({
    physical: String(physical),
    reserved: String(reserved),
    available: String(physical - reserved),
  });
  const validBin = (bin) =>
    warehouses.some(
      (row, index) =>
        row.id === bin?.warehouse_id && bins[index].id === bin.location_id,
    );

  function fulfill(request, body) {
    if (!request) return missing();
    const { terms } = request;
    if (request.completion) {
      const { source_snapshot, destination_snapshot } = request.completion;
      return isDeepStrictEqual(body, { source_snapshot, destination_snapshot })
        ? ok(request)
        : conflict();
    }
    const source_snapshot = snapshot(terms.source);
    const destination_snapshot = snapshot(terms.destination);
    if (
      !points.get(request.point_id)?.active ||
      !isDeepStrictEqual(body, { source_snapshot, destination_snapshot })
    )
      return conflict();
    const source = balances.get(terms.source.location_id);
    const destination = balances.get(terms.destination.location_id) ?? {
      physical: 0,
      reserved: 0,
      revision: 0,
    };
    const quantity = Number(terms.container_quantity);
    if (!source || source.physical - source.reserved < quantity)
      return conflict();
    const movement_id = randomUUID();
    const completed = {
      ...request,
      status: 'completed',
      completion: {
        movement_id,
        fulfilled_by: actor,
        fulfilled_at: time,
        ...body,
      },
    };
    transfers.set(movement_id, {
      movement_id,
      source: { ...terms.source, warehouse_revision: 1 },
      destination: { ...terms.destination, warehouse_revision: 1 },
      actor,
      recorded_at: time,
      sku: terms.sku,
      revision: terms.revision,
      unit: 'EA',
      quantity: terms.container_quantity,
      business_reference: `kanban:${request.request_id}`,
    });
    balances.set(terms.source.location_id, {
      ...source,
      physical: source.physical - quantity,
      revision: source.revision + 1,
    });
    balances.set(terms.destination.location_id, {
      ...destination,
      physical: destination.physical + quantity,
      revision: destination.revision + 1,
    });
    requests.set(request.request_id, completed);
    return result(201, completed);
  }

  return (method, path, query, body) => {
    const [branch, id, action] = path
      .slice(inventory.length + 1)
      .split('/')
      .slice(1);
    if (path.startsWith(`${root}/`)) {
      if (branch === 'replenishment-points') {
        const point = points.get(id);
        if (method === 'GET') return point ? ok(point) : missing();
        if (method === 'PUT') {
          if (body?.expected_revision !== (point?.revision ?? 0))
            return conflict();
          if (
            !validBin(body.terms?.source) ||
            !validBin(body.terms?.destination) ||
            isDeepStrictEqual(body.terms.source, body.terms.destination)
          )
            return result(400);
          const saved = {
            point_id: id,
            revision: body.expected_revision + 1,
            active: body.active,
            terms: body.terms,
            configured_by: actor,
            configured_at: time,
          };
          points.set(id, saved);
          return result(point ? 200 : 201, saved);
        }
      }
      if (branch === 'requests' && method === 'POST' && !id) {
        const point = points.get(body?.point_id);
        const saved = requests.get(body?.request_id);
        if (saved)
          return saved.point_id === body.point_id &&
            saved.point_revision === body.expected_point_revision
            ? ok(saved)
            : conflict();
        if (!point) return missing();
        if (!point.active || point.revision !== body.expected_point_revision)
          return conflict();
        const request = {
          request_id: body.request_id,
          point_id: point.point_id,
          point_revision: point.revision,
          terms: point.terms,
          signaled_by: actor,
          signaled_at: new Date(
            Date.parse(time) + requests.size * 60_000,
          ).toISOString(),
          status: 'outstanding',
          completion: null,
        };
        requests.set(request.request_id, request);
        return result(201, request);
      }
      if (branch === 'requests' && method === 'PUT' && action === 'fulfillment')
        return fulfill(requests.get(id), body);
      if (branch === 'requests' && method === 'GET') {
        if (id) return requests.has(id) ? ok(requests.get(id)) : missing();
        const after = query.get('after') ?? '';
        const point = query.get('point_id');
        const status = query.get('status');
        const limit = Number(query.get('limit') ?? 50);
        const matching = [...requests.keys()]
          .sort()
          .filter((key) => key > after)
          .map((key) => requests.get(key))
          .filter(
            (row) =>
              (!point || row.point_id === point) &&
              (!status || row.status === status),
          );
        const rows = matching.slice(0, limit);
        return ok({
          rows,
          next_after: matching.length > limit ? rows.at(-1).request_id : null,
        });
      }
      return missing();
    }
    const [, warehouseId, segment, ref] = path
      .slice(inventory.length + 1)
      .split('/');
    if (!warehouseId)
      return ok({ rows: warehouses.slice().reverse(), next_after: null });
    const index = warehouses.findIndex(({ id }) => id === warehouseId);
    if (index === -1) return missing();
    const warehouse = warehouses[index];
    const bin = bins[index];
    if (!segment) return ok(warehouse);
    if (segment === 'locations') {
      if (!ref)
        return ok({ rows: [bin], next_after: null, warehouse_revision: 1 });
      return ref === bin.id ? ok({ ...bin, warehouse_revision: 1 }) : missing();
    }
    if (segment === 'stock') {
      const sku = query.get('sku');
      const revision = query.get('revision');
      const location_id = query.get('location_id');
      const row =
        sku === initialTerms.sku &&
        revision === initialTerms.revision &&
        (!location_id || location_id === bin.id)
          ? balances.get(bin.id)
          : null;
      const total = row ? quantities(row) : null;
      return ok({
        warehouse_id: warehouse.id,
        sku,
        revision,
        location_id,
        unit: 'EA',
        total,
        buckets: total ? [{ ...total, location_id: bin.id }] : [],
        ...(row && location_id
          ? { count_snapshot: snapshot(position(index)) }
          : {}),
      });
    }
    const touches = (entry) =>
      [entry.source.warehouse_id, entry.destination.warehouse_id].includes(
        warehouseId,
      );
    if (segment === 'stock-transfers' && ref) {
      const entry = transfers.get(ref);
      return entry && touches(entry) ? ok(entry) : missing();
    }
    if (segment === 'stock-movements') {
      const rows = [...transfers.values()]
        .filter(touches)
        .reverse()
        .map((entry) => {
          const issue = entry.source.warehouse_id === warehouseId;
          return {
            kind: issue ? 'location-transfer' : 'location-transfer-receipt',
            recorded_at: entry.recorded_at,
            actor,
            item: { sku: entry.sku, revision: entry.revision },
            quantity: entry.quantity,
            unit: 'EA',
            warehouse_delta: issue ? `-${entry.quantity}` : entry.quantity,
            source: {
              warehouse_id: entry.source.warehouse_id,
              location_id: entry.source.location_id,
            },
            destination: {
              warehouse_id: entry.destination.warehouse_id,
              location_id: entry.destination.location_id,
            },
            references: {
              movement_id: entry.movement_id,
              business_reference: entry.business_reference,
            },
          };
        });
      return ok({ rows, next_after: null });
    }
    return missing();
  };
}
