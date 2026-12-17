// Registry's synthetic personal list layouts, reset with the active scenario.
const article = 'master-data.article.read';
const classification = 'master-data.classification.read';
const partner = 'master-data.partner.read';
const purchase = 'procurement.purchase-order.read';
const reservation = 'inventory.reservation.read';
const stock = 'inventory.warehouse-stock.read';
const permissions = new Map([
  ['articles', [article]],
  ['article-history', [article]],
  ['article-versions', [article]],
  ['classification.attributes', [classification]],
  ['classification.candidates', [classification]],
  ['partners', [partner]],
  ['supplier-prices', ['master-data.supplier-catalog.read', partner]],
  ['sales-orders', ['sales.order.read']],
  ['sales-orders.lines', ['sales.order.read']],
  ['sales-orders.fulfillment', ['sales.order.read', reservation]],
  ['sales-quotations', ['sales.quotation.read']],
  ['sales-quotations.lines', ['sales.quotation.read']],
  ['purchase-orders.sales-stock', [purchase]],
  ['purchase-orders.issued', [purchase]],
  ['purchase-orders.lines', [purchase]],
  ['goods-receipt', [purchase, reservation]],
  ['goods-receipt.lines', [purchase, reservation]],
  [
    'planned-quotes',
    ['procurement.supplier-quote-draft.read', 'procurement.proposal.read'],
  ],
  ['reorder', [purchase, reservation, article, partner]],
  ['warehouses', ['inventory.warehouse.read']],
  ['warehouse-stock', [stock, 'inventory.warehouse-stock.directory.read']],
  ['warehouse-balances', [stock]],
  ['stock-run.balances', [stock]],
  ['stock-run.journal', ['inventory.warehouse-stock.journal.read']],
  ['stock-counts', ['inventory.warehouse-stock.count.read']],
  ['stock-threshold', ['inventory.stock-threshold.read']],
  ['kanban.requests', ['inventory.kanban.read']],
  ['bom-revisions', ['manufacturing.plan.read']],
  ['documents', ['documents.document.read', 'documents.directory.read']],
  ['documents.files', ['documents.document.read']],
  ['admin.users', ['registry.users.manage']],
  ['admin.roles', ['registry.users.manage']],
  ['admin.directory-users', ['master-data.identity-directory.read']],
  ['admin.directory-organizations', ['master-data.identity-directory.read']],
  ['admin.scopes', []],
  ['admin.services', ['platform.services.read']],
  ['admin.history', ['platform.services.read']],
  ['admin.runtime', ['platform.services.read', 'platform.runtime.read']],
  ['admin.logs', ['platform.logs.read']],
  ['admin.log-window', ['platform.logs.read']],
  ['admin.databases', ['platform.database.read']],
  ['admin.messaging', ['platform.nats.read']],
  ['admin.consumers', ['platform.health.read']],
  ['admin.health', ['platform.health.read']],
]);

const uuid = (id) =>
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) &&
  id !== '00000000-0000-0000-0000-000000000000';

export function listPermissions(key) {
  const category = /^articles\.([a-f0-9-]{36})\.([1-9]\d{0,9})$/.exec(key);
  if (category && uuid(category[1]) && Number(category[2]) <= 2147483647)
    return [article, classification];
  return permissions.get(key);
}

export function listPreference({
  store,
  actor,
  grant,
  key,
  method,
  conflict,
  contentType,
  body,
}) {
  const id = `${grant.tenant_id}/${grant.organization_id}/${actor}/${key}`;
  const saved = store.get(id);
  const error = (status) => ({ status, json: { status } });
  if (method === 'GET')
    return saved ? { status: 200, json: saved } : error(404);
  if (method !== 'PUT') return error(405);
  if (!/^application\/json(?:\s*;|$)/i.test(contentType ?? ''))
    return error(415);
  if (body === null) return error(413);
  let change;
  try {
    change = JSON.parse(body);
  } catch {
    return error(400);
  }
  const { columns, expected_revision: expected } = change ?? {};
  const valid = key.startsWith('articles.')
    ? uuid
    : (column) => /^[A-Za-z][A-Za-z0-9._-]{0,63}$/.test(column);
  if (
    !Number.isInteger(expected) ||
    expected < 0 ||
    expected >= 2147483647 ||
    !Array.isArray(columns) ||
    columns.length > 64 ||
    columns.some((c) => typeof c !== 'string' || !valid(c)) ||
    new Set(columns).size !== columns.length ||
    Object.keys(change).length !== 2
  )
    return error(422);
  if (conflict || (saved?.revision ?? 0) !== expected) return error(409);
  const layout = { revision: expected + 1, columns };
  store.set(id, layout);
  return { status: 200, json: layout };
}
