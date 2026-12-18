import { articles, customer } from './novamotion.mjs';

// Delivered units ("as built", erp4us#753, step 2 erp4us#810) in the
// NovaMotion simulation: each serial number shipped from the packaging station
// order becomes an immutable unit with the version that shipped. Both
// stations carry the parts recorded at delivery, among them a numbered drive
// module with its own parts; PS-2026-0011 also has a retrofit, an inspection
// and a replaced motor inside the drive module. Synthetic only.
//
// `GET /v1/inventory/instances?serial_number=` (or `contains_article_id`,
// `contains_version_id`, `current` for where-used) and
// `GET|POST /v1/inventory/instances/{id}/changes` follow inventory-v1 1.20.
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const uuid = '[a-f0-9-]{36}';
const listPath = '/v1/inventory/instances';
const historyPath = new RegExp(`^${listPath}/(${uuid})/changes$`);
export const deliveredUnitRead = 'inventory.instance.read';
export const deliveredUnitChange = 'inventory.instance.change';
const kinds = [
  'maintenance',
  'repair',
  'part_replaced',
  'retrofit',
  'inspection',
];

export const deliveredUnitPermission = (method, path) =>
  method === 'GET' && (path === listPath || historyPath.test(path))
    ? deliveredUnitRead
    : method === 'POST' && historyPath.test(path)
      ? deliveredUnitChange
      : null;

const ea = (value) => ({ value: String(value), unit: 'EA' });
const article = (sku) => articles.find((item) => item.sku === sku);
const same = (a, b) =>
  a.article_id === b.article_id &&
  a.version_id === b.version_id &&
  (a.instance_id ?? null) === (b.instance_id ?? null) &&
  (a.serial_number ?? null) === (b.serial_number ?? null) &&
  a.quantity.unit === b.quantity.unit;
const amount = (value) => Math.round(Number(value) * 1e6);
const text = (value) => String(value / 1e6);

/** The parts after one entry, or a status the owner would answer. */
function apply(parts, command) {
  const next = structuredClone(parts);
  for (const remove of command.removed ?? []) {
    let left = amount(remove.quantity?.value);
    if (!(left > 0)) return 422;
    for (const part of next.filter((item) => same(item, remove))) {
      const take = Math.min(left, amount(part.quantity.value));
      left -= take;
      part.quantity = {
        ...part.quantity,
        value: text(amount(part.quantity.value) - take),
      };
    }
    if (left) return 409;
    for (let at = next.length - 1; at >= 0; at -= 1)
      if (next[at].quantity.value === '0') next.splice(at, 1);
  }
  for (const add of command.installed ?? []) {
    if (!(amount(add.quantity?.value) > 0)) return 422;
    if ((add.components ?? []).some((inner) => inner.components?.length))
      return 422;
    const taken = next
      .flatMap((part) => [part, ...(part.components ?? [])])
      .some(
        (part) =>
          add.serial_number &&
          part.serial_number === add.serial_number &&
          part.article_id === add.article_id,
      );
    if (taken) return 409;
    const found = next.find((part) => same(part, add));
    if (found)
      found.quantity = {
        ...found.quantity,
        value: text(amount(found.quantity.value) + amount(add.quantity.value)),
      };
    else next.push(structuredClone(add));
  }
  return next;
}

/** `shipments()` lists Inventory's shipments of the packaging station order;
 * `release(articleId)` gives an article's first released version reference. */
export function createDeliveredUnitScenario(shipments, release, actor) {
  const ids = new Map();
  const part = (sku, quantity, extra = {}) => {
    const { article_id, version_id } = release(article(sku).id);
    return { article_id, version_id, quantity: ea(quantity), ...extra };
  };
  const driveModule = (serial, motor) =>
    part('NM-DRIVE', 1, {
      serial_number: serial,
      components: [
        part('NM-MOTOR-48', 1, { serial_number: motor }),
        part('NM-GEARBOX', 1),
      ],
    });
  // Recorded with the shipment of the two packaging stations.
  const delivered = new Map([
    [
      'PS-2026-0011',
      [
        driveModule('DM-4471', 'SM48-20931'),
        part('NM-SENSOR', 4),
        part('NM-VALVE', 2),
        part('NM-TERMINAL', 12),
      ],
    ],
    [
      'PS-2026-0012',
      [
        driveModule('DM-4472', 'SM48-20944'),
        part('NM-SENSOR', 4),
        part('NM-VALVE', 2),
        part('NM-TERMINAL', 12),
      ],
    ],
  ]);
  const entry = (revision, at, command) => ({
    revision,
    changed_by: actor.actor_id,
    changed_at: at,
    command: {
      command_id: id(75390 + revision),
      expected_revision: revision - 1,
      ...command,
    },
  });
  const changes = new Map([
    [
      'PS-2026-0011',
      [
        entry(1, '2026-12-08T09:40:00Z', {
          kind: 'retrofit',
          performed_on: '2026-12-08',
          reason:
            'Retrofit at the customer: the two end-position sensors were replaced with limit switches.',
          removed: [part('NM-SENSOR', 2)],
          installed: [part('NM-SWITCH', 2)],
        }),
        entry(2, '2026-12-12T15:05:00Z', {
          kind: 'inspection',
          performed_on: '2026-12-12',
          reason:
            'Annual safety inspection; guards and emergency stop checked.',
        }),
        entry(3, '2026-12-16T11:20:00Z', {
          kind: 'part_replaced',
          performed_on: '2026-12-15',
          reason:
            'Servo motor bearing noisy; motor in the drive module replaced.',
          removed: [{ ...part('NM-DRIVE', 1), serial_number: 'DM-4471' }],
          installed: [driveModule('DM-4471', 'SM48-21307')],
        }),
      ],
    ],
  ]);
  const units = () =>
    shipments().flatMap((shipment) =>
      shipment.lines.flatMap((line) => {
        const picks = (line.versions ?? []).flatMap(
          ({ article_version, quantity }) =>
            Array(Number(quantity.value)).fill(article_version),
        );
        return (line.serials ?? []).map(({ serial_number }, index) => {
          if (!ids.has(serial_number))
            ids.set(serial_number, id(75300 + ids.size + 1));
          const version = picks[index];
          return {
            instance_id: ids.get(serial_number),
            serial_number,
            sku: line.sku,
            ...(version
              ? {
                  article_id: version.article_id,
                  version_id: version.version_id,
                  version: version.label,
                }
              : {}),
            customer_id: customer.id,
            sales_order_id: shipment.sales_order_id,
            shipment_id: shipment.shipment_id,
            shipped_at: shipment.shipped_at,
          };
        });
      }),
    );
  const current = (serial) => {
    let parts = delivered.get(serial) ?? [];
    for (const { command } of changes.get(serial) ?? []) {
      const next = apply(parts, command);
      if (Array.isArray(next)) parts = next;
    }
    return parts;
  };
  const contains = (parts, articleId, versionId) =>
    parts
      .flatMap((item) => [item, ...(item.components ?? [])])
      .some(
        (item) =>
          (!articleId || item.article_id === articleId) &&
          (!versionId || item.version_id === versionId),
      );
  const find = (query) => {
    const serial = query.get('serial_number');
    const articleId = query.get('contains_article_id');
    const versionId = query.get('contains_version_id');
    const now = query.get('current');
    if (serial && !articleId && !versionId && now === null)
      return {
        status: 200,
        json: {
          items: units().filter((unit) => unit.serial_number === serial),
        },
      };
    if (serial || (!articleId && !versionId))
      return { status: 400, json: { code: 'invalid_query' } };
    const sku = query.get('sku');
    const items = units()
      .filter((unit) => !sku || unit.sku === sku)
      .filter((unit) =>
        contains(
          now === 'true'
            ? current(unit.serial_number)
            : (delivered.get(unit.serial_number) ?? []),
          articleId,
          versionId,
        ),
      )
      .sort((a, b) => b.shipped_at.localeCompare(a.shipped_at));
    return {
      status: 200,
      json: { items: items.slice(0, 50), total: items.length },
    };
  };
  const record = (serial, command) => {
    const entries = changes.get(serial) ?? [];
    const repeated = entries.find(
      (item) => item.command.command_id === command?.command_id,
    );
    if (repeated) return { status: 200, json: repeated };
    const removed = command?.removed ?? [];
    const installed = command?.installed ?? [];
    const tomorrow = new Date(Date.now() + 86_400_000)
      .toISOString()
      .slice(0, 10);
    if (
      typeof command?.reason !== 'string' ||
      !command.reason.trim() ||
      command.reason.length > 500 ||
      (command.kind !== undefined && !kinds.includes(command.kind)) ||
      (command.kind === 'part_replaced' &&
        (!removed.length || !installed.length)) ||
      (command.performed_on !== undefined &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(command.performed_on) ||
          command.performed_on > tomorrow))
    )
      return { status: 422, json: { code: 'invalid_change' } };
    if (command.expected_revision !== entries.length)
      return { status: 409, json: { code: 'stale_revision' } };
    const next = apply(current(serial), command);
    if (!Array.isArray(next))
      return { status: next, json: { code: 'component_mismatch' } };
    const created = {
      revision: entries.length + 1,
      changed_by: actor.actor_id,
      changed_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      command,
    };
    changes.set(serial, [...entries, created]);
    return { status: 201, json: created };
  };
  return (path, query, method = 'GET', body) => {
    if (path === listPath) return find(query);
    const match = historyPath.exec(path);
    const unit = units().find((item) => item.instance_id === match?.[1]);
    if (!unit) return { status: 404, json: { code: 'not_found' } };
    const serial = unit.serial_number;
    if (method === 'POST') return record(serial, body);
    const after = Number(query.get('after_revision') ?? 0);
    const entries = changes.get(serial) ?? [];
    return {
      status: 200,
      json: {
        revision: entries.length,
        delivered_components: delivered.get(serial) ?? [],
        current_components: current(serial),
        items: entries.filter((item) => item.revision > after).slice(0, 25),
        next_after_revision: null,
      },
    };
  };
}
