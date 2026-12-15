// Stock corrections and stock spreadsheets (erp4us#683) in the NovaMotion
// simulation: counts are checked against the scenario's stock, name the
// Sales order whose reserved pieces they touch, and book on request. CSV
// only. Synthetic data only.
import { randomUUID } from 'node:crypto';
import { table } from './imports.mjs';

const read = 'inventory.reservation.read';
const write = 'inventory.stock-correction.write';
const corrections = '/v1/inventory/stock-corrections';
const imports = '/v1/inventory/stock-imports';
const sku = /^[A-Z0-9-]{1,32}$/;
const revision = /^[A-Za-z0-9._-]{1,32}$/;
const pieces = /^(?:0|[1-9]\d{0,5}|1000000)$/;
const each = (value) => ({ value: String(value), unit: 'EA' });

export function stockCorrectionPermission(method, path) {
  if (path === `${corrections}/preview`) return [read];
  if (path === corrections) return method === 'POST' ? [write] : [read];
  if (path === imports || path.startsWith(`${imports}/`)) return [write];
  return null;
}

const problem = (status, detail) => ({
  status,
  problem: { type: 'about:blank', title: 'Inventory', status, detail },
});

/** `stock` rows {sku, revision, physical}; `order` is the Sales order whose
 * line keeps `reserved` pieces and waits for `outstanding` more. */
export function createStockCorrectionScenario({
  actor,
  warehouse,
  stock,
  order,
  reserved = 6,
  outstanding = 4,
}) {
  const key = (item, rev) => `${item}|${rev ?? ''}`;
  const pool = new Map(
    stock.map((row) => [key(row.sku, row.revision), +row.physical]),
  );
  const booked = [];
  const stored = new Map();
  const commands = new Map();
  const line = key(order.line.sku, order.line.product_revision);
  const held = { reserved, outstanding };

  function outcome(item, rev, counted) {
    const expected = pool.get(key(item, rev)) ?? 0;
    const difference = counted - expected;
    const allocations = [];
    const withdrawals = [];
    const change = (quantity) => ({
      sales_order_id: order.id,
      line_id: order.line.id,
      delivery_date: null,
      quantity: each(quantity),
    });
    if (key(item, rev) === line) {
      if (difference > 0 && held.outstanding)
        allocations.push(change(Math.min(difference, held.outstanding)));
      if (counted < held.reserved)
        withdrawals.push(change(held.reserved - counted));
    }
    const reservedAfter =
      key(item, rev) === line
        ? Math.min(
            held.reserved +
              (allocations[0] ? +allocations[0].quantity.value : 0),
            counted,
          )
        : 0;
    return {
      sku: item,
      product_revision: rev ?? null,
      warehouse_id: warehouse,
      expected: each(expected),
      counted: each(counted),
      difference: each(difference),
      available: each(Math.max(counted - reservedAfter, 0)),
      allocations,
      withdrawals,
    };
  }

  function book(view, reason) {
    pool.set(key(view.sku, view.product_revision), +view.counted.value);
    if (key(view.sku, view.product_revision) === line) {
      const given = view.allocations[0]
        ? +view.allocations[0].quantity.value
        : 0;
      const taken = view.withdrawals[0]
        ? +view.withdrawals[0].quantity.value
        : 0;
      held.reserved += given - taken;
      held.outstanding += taken - given;
    }
    const correction = {
      correction_id: randomUUID(),
      ...view,
      reason,
      recorded_at: new Date(Math.floor(Date.now() / 1000) * 1000)
        .toISOString()
        .replace('.000Z', 'Z'),
      recorded_by: actor,
    };
    booked.unshift(correction);
    return correction;
  }

  function check(text) {
    const [header = [], ...lines] = table(text).filter((cells) =>
      cells.some(Boolean),
    );
    const names = header.map(
      (name) =>
        ({ counted: 'quantity', revision: 'product_revision' })[
          name.toLowerCase()
        ] ?? name.toLowerCase(),
    );
    if (!names.includes('sku') || !names.includes('quantity'))
      return { error: 'The header needs the columns sku and quantity' };
    if (!lines.length)
      return { error: 'The file has no rows below the header' };
    const known = ['sku', 'quantity', 'product_revision', 'reason'];
    const seen = new Map();
    const rows = lines.map((cells, index) => {
      const row = index + 2;
      const cell = (name) => cells[names.indexOf(name)] || undefined;
      const item = (cell('sku') ?? '').toUpperCase();
      const rev = cell('product_revision');
      const errors = [];
      if (!item) errors.push('The SKU is missing');
      else if (!sku.test(item)) errors.push(`${item} is not a valid SKU`);
      if (rev && !revision.test(rev))
        errors.push('The product revision is not valid');
      const quantity = cell('quantity');
      if (quantity === undefined) errors.push('The quantity is missing');
      else if (!pieces.test(quantity))
        errors.push(
          `The quantity ${quantity} is not a whole number of pieces from 0 to 1000000`,
        );
      if ((cell('reason') ?? '').length > 200)
        errors.push('The reason is longer than 200 characters');
      if (seen.has(key(item, rev)))
        errors.push(`Repeats ${item} of row ${seen.get(key(item, rev))}`);
      if (item) seen.set(key(item, rev), row);
      if (errors.length) return { row, key: item, status: 'error', errors };
      const view = outcome(item, rev, +quantity);
      const fresh = !pool.has(key(item, rev));
      return {
        row,
        key: item,
        ...(rev ? { product_revision: rev } : {}),
        status: fresh
          ? 'new'
          : view.difference.value === '0'
            ? 'unchanged'
            : 'changed',
        expected: +view.expected.value,
        counted: +view.counted.value,
        ...(view.withdrawals.length
          ? {
              withdrawals: view.withdrawals.map((entry) => ({
                sales_order_id: entry.sales_order_id,
                quantity: +entry.quantity.value,
              })),
            }
          : {}),
        reason: cell('reason') ?? (fresh ? 'Opening stock' : 'Stock count'),
      };
    });
    return {
      rows,
      ignored: header.filter((_, index) => !known.includes(names[index])),
    };
  }

  const counts = (rows, statuses) =>
    Object.fromEntries(
      statuses.map((status) => [
        status,
        rows.filter((row) => row.status === status).length,
      ]),
    );
  const withdrawn = (rows) => {
    const total = new Map();
    for (const row of rows)
      for (const entry of row.withdrawals ?? [])
        total.set(
          entry.sales_order_id,
          (total.get(entry.sales_order_id) ?? 0) + entry.quantity,
        );
    return [...total].map(([id, quantity]) => ({
      sales_order_id: id,
      quantity,
    }));
  };
  const view = (item) => ({
    id: item.id,
    kind: 'stock',
    status: item.result ? 'applied' : 'checked',
    created_at: item.created_at,
    created_by: actor,
    ignored_columns: item.ignored,
    check: {
      counts: counts(item.rows, ['new', 'changed', 'unchanged', 'error']),
      withdrawals: withdrawn(item.rows),
      rows: item.rows,
    },
    result: item.result
      ? {
          applied_at: item.result.at,
          applied_by: actor,
          counts: counts(item.result.rows, ['booked', 'unchanged', 'error']),
          rows: item.result.rows,
        }
      : null,
  });

  return function handle(method, path, query, body, type) {
    if (path === `${corrections}/preview`) {
      const item = query.get('sku') ?? '';
      const rev = query.get('product_revision') ?? undefined;
      const counted = query.get('counted') ?? '';
      if (
        !sku.test(item) ||
        (rev && !revision.test(rev)) ||
        !pieces.test(counted)
      )
        return problem(400, 'Invalid stock correction query');
      return { status: 200, json: outcome(item, rev, +counted) };
    }
    if (path === corrections && method === 'GET') {
      const item = query.get('sku') ?? '';
      if (!sku.test(item)) return problem(400, 'Invalid SKU');
      return {
        status: 200,
        json: { items: booked.filter((entry) => entry.sku === item) },
      };
    }
    if (path === corrections && method === 'POST') {
      const replay = commands.get(body?.command_id);
      if (replay) return { status: 200, json: replay };
      const counted = body?.counted?.value;
      const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
      if (
        !sku.test(body?.sku ?? '') ||
        !pieces.test(counted ?? '') ||
        !reason ||
        reason.length > 200
      )
        return problem(400, 'Invalid stock correction');
      const rev = body.product_revision ?? undefined;
      const view = outcome(body.sku, rev, +counted);
      if (body.expected && body.expected.value !== view.expected.value)
        return problem(409, 'The stock changed');
      if (view.difference.value === '0') return problem(422, 'Nothing changes');
      const correction = book(view, reason);
      commands.set(body.command_id, correction);
      return { status: 201, json: correction };
    }
    if (path === imports && method === 'POST') {
      if (body === null) return problem(413, 'The file is larger than 1 MB');
      if (type !== 'text/csv')
        return problem(415, 'Upload a CSV (text/csv) or XLSX file');
      const checked = check(body.toString('utf8'));
      if (checked.error) return problem(422, checked.error);
      if (checked.rows.length > 1000)
        return problem(413, 'The file has more than 1000 rows');
      const item = {
        id: randomUUID(),
        created_at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
        rows: checked.rows,
        ignored: checked.ignored,
        result: null,
      };
      stored.set(item.id, item);
      return { status: 201, json: view(item) };
    }
    const match = path
      .slice(imports.length + 1)
      .match(/^([0-9a-f-]{36})(\/apply)?$/);
    const item = match ? stored.get(match[1]) : undefined;
    if (!item) return problem(404, 'Import not found');
    if (match?.[2] && method === 'POST' && !item.result) {
      item.result = {
        at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
        rows: item.rows.map((row) => {
          if (row.status !== 'new' && row.status !== 'changed') return row;
          const current = outcome(row.key, row.product_revision, row.counted);
          if (+current.expected.value !== row.expected)
            return {
              row: row.row,
              key: row.key,
              status: 'error',
              errors: [
                'The stock changed since the check; check the file again',
              ],
            };
          const correction = book(current, row.reason);
          return {
            ...row,
            status: 'booked',
            correction_id: correction.correction_id,
          };
        }),
      };
    }
    return { status: 200, json: view(item) };
  };
}
