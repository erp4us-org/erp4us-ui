// Master Data imports (erp4us#682) in the NovaMotion simulation: a CSV of
// partners or Articles is checked against the scenario's records and applied
// on request. XLSX is not read here. Synthetic only.
import { randomUUID } from 'node:crypto';

export const importCheck = 'master-data.import.check';
export const importApply = 'master-data.import.apply';
const limit = 1024 * 1024;

export function importPermission(method, path) {
  if (path !== '/v1/imports' && !path.startsWith('/v1/imports/')) return null;
  return path.endsWith('/apply') ? [importApply] : [importCheck];
}

export async function readUpload(request) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= limit) chunks.push(chunk);
  }
  return length <= limit ? Buffer.concat(chunks) : null;
}

const problem = (status, detail) => ({
  status,
  problem: { type: 'about:blank', title: 'Import', status, detail },
});

export function table(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const separator = [';', '\t', ','].find((sign) => lines[0]?.includes(sign));
  return lines.map((line) =>
    line.split(separator ?? ',').map((cell) => cell.trim()),
  );
}

const zero = () => ({
  new: 0,
  changed: 0,
  unchanged: 0,
  error: 0,
  created: 0,
  updated: 0,
});
const report = (rows) => ({
  counts: rows.reduce(
    (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
    zero(),
  ),
  rows,
});

export function createImportScenario(actor, records) {
  const imports = new Map();

  function plan(kind, rows) {
    const seen = new Map();
    return rows.map(({ row, cells }) => {
      const key = (
        cells[kind === 'partners' ? 'code' : 'sku'] ?? ''
      ).toUpperCase();
      const errors = [];
      // The owners' own wording (erp4us#682).
      if (!/^[A-Z0-9-]{1,32}$/.test(key))
        errors.push(
          kind === 'partners'
            ? 'code: 1-32 letters, digits or hyphens'
            : 'sku: SKU must have 1–32 uppercase ASCII letters, digits or hyphens',
        );
      if (!cells.name || cells.name.length > 120)
        errors.push(
          kind === 'partners'
            ? 'name: 1-120 characters'
            : 'name: 1-200 characters',
        );
      if (
        kind === 'partners' &&
        !/^(customer|supplier|both)$/.test(cells.roles ?? '')
      )
        errors.push('roles: customer, supplier or both');
      if (key && seen.has(key))
        errors.push(`Repeats ${key} of row ${seen.get(key)}`);
      if (key) seen.set(key, row);
      if (errors.length) return { row, key, status: 'error', errors };
      const stored =
        kind === 'partners'
          ? records.partners().find((partner) => partner.code === key)
          : records.articles().find((article) => article.sku === key);
      if (!stored) return { row, key, status: 'new' };
      return stored.name === cells.name
        ? { row, key, status: 'unchanged' }
        : { row, key, status: 'changed', changes: ['name'] };
    });
  }

  return (method, path, query, body, type) => {
    if (method === 'POST' && path === '/v1/imports') {
      if (body === null) return problem(413, 'The file is larger than 1 MiB');
      if (type !== 'text/csv')
        return type ===
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          ? problem(422, 'The simulation reads CSV files only')
          : problem(415, 'Upload a CSV (text/csv) or XLSX file');
      const [header = [], ...lines] = table(body.toString('utf8'));
      const names = header.map((name) =>
        name.toLowerCase().replace(/[\s-]/g, '_'),
      );
      const kind = names.includes('sku')
        ? 'articles'
        : names.includes('code')
          ? 'partners'
          : null;
      if (!kind)
        return problem(
          422,
          'The header row must name the template columns: code, name, roles, … for partners or sku, name, kind, … for Articles',
        );
      const known =
        kind === 'partners'
          ? [
              'code',
              'name',
              'roles',
              'contact',
              'street',
              'postal_code',
              'city',
              'country',
              'payment_days',
              'currency',
              'language',
            ]
          : [
              'sku',
              'name',
              'kind',
              'unit',
              'currency',
              'sales_price',
              'purchase_price',
              'price_per',
              'supplier_code',
              'lead_time_days',
            ];
      const rows = lines
        .map((cells, index) => ({ row: index + 2, cells }))
        .filter(({ cells }) => cells.some(Boolean))
        .map(({ row, cells }) => ({
          row,
          cells: Object.fromEntries(
            names.map((name, index) => [name, cells[index] ?? '']),
          ),
        }));
      if (!rows.length)
        return problem(422, 'The file has no rows below the header');
      if (rows.length > 2000)
        return problem(413, 'The file has more than 2000 rows');
      const item = {
        id: randomUUID(),
        kind,
        status: 'checked',
        created_at: new Date().toISOString(),
        created_by: actor,
        ignored_columns: header.filter(
          (_, index) => !known.includes(names[index]),
        ),
        check: report(plan(kind, rows)),
        result: null,
        rows,
      };
      imports.set(item.id, item);
      return { status: 201, json: view(item) };
    }
    const match = /^\/v1\/imports\/([0-9a-f-]{36})(\/apply)?$/.exec(path);
    const item = match && imports.get(match[1]);
    if (!item) return problem(404, 'Import not found');
    if (method === 'GET' && !match[2]) {
      const shown = view(item);
      if (query.get('only') === 'errors')
        shown.check.rows = shown.check.rows
          .filter((row) => row.status === 'error')
          .slice(0, 100);
      return { status: 200, json: shown };
    }
    if (method !== 'POST' || !match[2])
      return problem(405, 'Method not allowed');
    if (!item.result) {
      const rows = plan(item.kind, item.rows).map((row) => {
        if (row.status !== 'new' && row.status !== 'changed') return row;
        const cells = item.rows.find((entry) => entry.row === row.row).cells;
        records.write(item.kind, row.key, cells);
        return { ...row, status: row.status === 'new' ? 'created' : 'updated' };
      });
      item.status = 'applied';
      item.result = {
        applied_at: new Date().toISOString(),
        applied_by: actor,
        ...report(rows),
      };
    }
    return { status: 200, json: view(item) };
  };
}

function view({ rows: _rows, ...item }) {
  return structuredClone(item);
}
