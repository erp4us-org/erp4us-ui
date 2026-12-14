import { isDeepStrictEqual } from 'node:util';
import { customer } from './novamotion.mjs';

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const orderId = id(27201);
const salesPath = `/v1/sales/partial-orders/${orderId}`;
const warehouseRoot = '/v1/inventory/warehouses';
export const partialOrder = {
  id: orderId,
  order_number: 'SO-00000272',
  customer,
  currency: 'EUR',
  // Exact values on the wire since erp4us#648.
  total: { amount: '26760.00', currency: 'EUR' },
  status: 'confirmed',
  revision: 2,
  shipment_terms: 'partial-delivery',
  lines: [
    {
      id: id(27202),
      sku: 'NM-1000',
      name: 'Modular handling system',
      product_revision: 'A',
      quantity: { value: '10', unit: 'EA' },
      unit_price: {
        amount: '2490',
        currency: 'EUR',
        per: { value: '1', unit: 'EA' },
      },
      net: { amount: '24900.00', currency: 'EUR' },
    },
    {
      id: id(27203),
      sku: 'NM-2000',
      name: 'Servo drive assembly',
      product_revision: 'A',
      quantity: { value: '3', unit: 'EA' },
      unit_price: {
        amount: '620',
        currency: 'EUR',
        per: { value: '1', unit: 'EA' },
      },
      net: { amount: '1860.00', currency: 'EUR' },
    },
  ],
};

const warehouseSeeds = [
  {
    id: id(27204),
    bin: id(27207),
    code: 'SHIPPING',
    name: 'Shipping warehouse',
    stock: { 'NM-1000': 6, 'NM-2000': 3 },
  },
  {
    id: id(27205),
    bin: id(27208),
    code: 'SOURCE',
    name: 'Replenishment warehouse',
    stock: { 'NM-1000': 4 },
  },
];
const admissionRoot = `/v1/inventory/order-admissions/${orderId}/`;
export function partialPermission(method, path, body) {
  if (path === salesPath) return 'sales.order.read';
  if (
    path === warehouseRoot ||
    /^\/v1\/inventory\/warehouses\/[^/]+(?:\/locations)?$/.test(path)
  )
    return 'inventory.warehouse.read';
  if (path.endsWith('/stock')) return 'inventory.warehouse-stock.read';
  if (path.endsWith('/stock-transfers'))
    return 'inventory.warehouse-stock.transfer';
  if (path.includes('/stock-transfers/'))
    return 'inventory.warehouse-stock.journal.read';
  if (path.startsWith(admissionRoot))
    return method === 'GET'
      ? 'inventory.reservation.read'
      : body?.action === 'dispatch'
        ? 'inventory.warehouse-stock.settle'
        : 'inventory.warehouse-stock.reserve';
  return null;
}

export function createPartialScenario(actor) {
  const warehouses = structuredClone(warehouseSeeds);
  const admissions = new Map();
  const journal = new Map();
  const receipts = new Map();
  const date = '2026-12-13T10:00:00Z';
  const status = (status, json) => ({ status, json });
  const missing = () => status(404);
  const conflict = () => status(409);
  const layout = ({ id, code, name }) => ({
    id,
    code,
    name,
    revision: 1,
    active: true,
    linked_existing: false,
  });
  const commitments = (warehouse, amount) =>
    amount ? [{ location_id: warehouse.bin, quantity: String(amount) }] : [];
  const heldAt = (warehouse, sku) =>
    [...admissions.values()]
      .filter(
        ({ admission }) =>
          admission.warehouse_id === warehouse.id && admission.sku === sku,
      )
      .reduce((sum, { position }) => sum + Number(position.held), 0);

  function admit(line, body) {
    const before = admissions.get(line.id);
    if (before)
      return isDeepStrictEqual(before.intent, body)
        ? status(200, before.admission)
        : conflict();
    const warehouse = warehouses.find(({ id }) => id === body?.warehouse_id);
    if (
      !warehouse ||
      body.expected_order_revision !== 2 ||
      body.expected_warehouse_revision !== 1
    )
      return conflict();
    const free = (warehouse.stock[line.sku] ?? 0) - heldAt(warehouse, line.sku);
    const held = Math.min(Number(line.quantity.value), free);
    const backordered = String(Number(line.quantity.value) - held);
    const bins = commitments(warehouse, held);
    const admission = {
      order_id: orderId,
      line_id: line.id,
      order_revision: 2,
      confirmation_event_id: id(27210 + partialOrder.lines.indexOf(line)),
      warehouse_id: warehouse.id,
      warehouse_revision: 1,
      sku: line.sku,
      product_revision: line.product_revision,
      unit: 'EA',
      requested: line.quantity.value,
      allocated: String(held),
      shortage: backordered,
      commitments: bins,
    };
    admissions.set(line.id, {
      intent: body,
      admission,
      position: {
        revision: 1,
        shipped: '0',
        held: String(held),
        backordered,
        commitments: bins,
      },
    });
    return status(201, admission);
  }

  function post(line, command, body) {
    const key = `${line.id}/${command}`;
    const existing = journal.get(key);
    if (existing)
      return isDeepStrictEqual(existing.intent, body)
        ? status(200, existing)
        : conflict();
    const saved = admissions.get(line.id);
    if (!saved) return missing();
    const { position } = saved;
    if (
      body?.expected_revision !== position.revision ||
      body.expected_warehouse_revision !== 1
    )
      return conflict();
    const warehouse = warehouses.find(
      ({ id }) => id === saved.admission.warehouse_id,
    );
    const dispatch = body.action === 'dispatch';
    const quantity = dispatch
      ? Number(body.pieces)
      : Math.min(
          Number(position.backordered),
          (warehouse.stock[line.sku] ?? 0) - heldAt(warehouse, line.sku),
        );
    if (
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      (dispatch
        ? quantity > Number(position.held)
        : body.action !== 'allocate' || 'pieces' in body)
    )
      return conflict();
    if (dispatch) warehouse.stock[line.sku] -= quantity;
    const held = Number(position.held) + (dispatch ? -quantity : quantity);
    saved.position = {
      revision: position.revision + 1,
      shipped: String(Number(position.shipped) + (dispatch ? quantity : 0)),
      held: String(held),
      backordered: String(
        Number(position.backordered) - (dispatch ? 0 : quantity),
      ),
      commitments: commitments(warehouse, held),
    };
    const entry = {
      command_id: command,
      actor,
      recorded_at: date,
      intent: body,
      position: saved.position,
      effects: [
        {
          location_id: warehouse.bin,
          physical_delta: dispatch ? `-${quantity}` : '0',
          held_delta: dispatch ? `-${quantity}` : String(quantity),
          free_delta: dispatch ? '0' : `-${quantity}`,
        },
      ],
    };
    journal.set(key, entry);
    return status(201, entry);
  }

  function transfer(source, body) {
    const previous = receipts.get(body?.movement_id);
    if (previous)
      return isDeepStrictEqual(previous.intent, body)
        ? status(200, { movement_id: body.movement_id })
        : conflict();
    const target = warehouses.find(
      ({ id }) => id === body?.destination_warehouse_id,
    );
    if (
      !target ||
      target === source ||
      source.bin !== body.source_location_id ||
      target.bin !== body.destination_location_id ||
      body.expected_revision !== 1 ||
      body.destination_expected_revision !== 1 ||
      body.unit !== 'EA' ||
      body.revision !== 'A' ||
      body.business_reference !== partialOrder.order_number
    )
      return conflict();
    const amount = Number(body.quantity);
    const { sku } = body;
    if (
      !Number.isInteger(amount) ||
      amount <= 0 ||
      amount > (source.stock[sku] ?? 0) - heldAt(source, sku)
    )
      return conflict();
    source.stock[sku] -= amount;
    target.stock[sku] = (target.stock[sku] ?? 0) + amount;
    const endpoint = (warehouse) => ({
      warehouse_id: warehouse.id,
      location_id: warehouse.bin,
      warehouse_revision: 1,
    });
    receipts.set(body.movement_id, {
      intent: body,
      receipt: {
        movement_id: body.movement_id,
        actor,
        recorded_at: date,
        source: endpoint(source),
        destination: endpoint(target),
        sku,
        revision: body.revision,
        unit: body.unit,
        quantity: body.quantity,
        business_reference: body.business_reference,
        reason: null,
        reconciliation: null,
      },
    });
    return status(201, { movement_id: body.movement_id });
  }

  return (method, path, query, body) => {
    if (method === 'GET' && path === salesPath)
      return status(200, partialOrder);
    if (path.startsWith(admissionRoot)) {
      const [lineId, segment, command] = path
        .slice(admissionRoot.length)
        .split('/');
      const line = partialOrder.lines.find(({ id }) => id === lineId);
      if (!line || segment !== 'fulfillment') return missing();
      if (method === 'PUT')
        return command ? post(line, command, body) : admit(line, body);
      if (command) {
        const entry = journal.get(`${lineId}/${command}`);
        return entry ? status(200, entry) : missing();
      }
      const saved = admissions.get(lineId);
      return saved
        ? status(200, { ...saved, current_warehouse_revision: 1 })
        : missing();
    }
    if (path === warehouseRoot)
      return status(200, { rows: warehouses.map(layout), next_after: null });
    if (!path.startsWith(`${warehouseRoot}/`)) return missing();
    const [warehouseId, segment, movement] = path
      .slice(warehouseRoot.length + 1)
      .split('/');
    const warehouse = warehouses.find(({ id }) => id === warehouseId);
    if (!warehouse) return missing();
    if (!segment) return status(200, layout(warehouse));
    if (segment === 'locations')
      return status(200, {
        warehouse_revision: 1,
        next_after: null,
        rows: [
          {
            id: warehouse.bin,
            code: 'A',
            name: 'Bin A',
            active: true,
            parent_id: null,
          },
        ],
      });
    if (segment === 'stock') {
      const sku = query.get('sku');
      const physical = warehouse.stock[sku] ?? 0;
      const reserved = heldAt(warehouse, sku);
      const lot = {
        physical: String(physical),
        reserved: String(reserved),
        available: String(physical - reserved),
      };
      return status(200, {
        warehouse_id: warehouse.id,
        sku,
        revision: query.get('revision'),
        location_id: query.get('location_id'),
        unit: 'EA',
        total: lot,
        buckets: [{ ...lot, location_id: warehouse.bin }],
      });
    }
    if (segment === 'stock-transfers') {
      if (method === 'POST' && !movement) return transfer(warehouse, body);
      const receipt = receipts.get(movement)?.receipt;
      if (
        receipt &&
        [
          receipt.source.warehouse_id,
          receipt.destination.warehouse_id,
        ].includes(warehouseId)
      )
        return status(200, receipt);
    }
    return missing();
  };
}
