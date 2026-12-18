import { articles, customer } from './novamotion.mjs';

// Delivered units ("as built", erp4us#753) in the NovaMotion simulation: each
// serial number shipped from the packaging station order becomes an immutable
// unit with the version that shipped. PS-2026-0011 also carries the parts
// recorded at delivery and one later retrofit. Synthetic only.
//
// The serial lookup `GET /v1/inventory/instances?serial_number=` follows the
// read requested for Inventory; the history read follows inventory-v1 1.18
// (`GET /v1/inventory/instances/{id}/changes`).
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const uuid = '[a-f0-9-]{36}';
const listPath = '/v1/inventory/instances';
const historyPath = new RegExp(`^${listPath}/(${uuid})/changes$`);
export const deliveredUnitRead = 'inventory.instance.read';

export const deliveredUnitPermission = (method, path) =>
  method === 'GET' && (path === listPath || historyPath.test(path))
    ? deliveredUnitRead
    : null;

const ea = (value) => ({ value: String(value), unit: 'EA' });
const article = (sku) => articles.find((item) => item.sku === sku);

/** `shipments()` lists Inventory's shipments of the packaging station order;
 * `release(articleId)` gives an article's first released version reference. */
export function createDeliveredUnitScenario(shipments, release, actor) {
  const ids = new Map();
  const part = (sku, quantity) => {
    const { article_id, version_id } = release(article(sku).id);
    return { article_id, version_id, quantity: ea(quantity) };
  };
  // Recorded with the shipment of PS-2026-0011.
  const delivered = new Map([
    [
      'PS-2026-0011',
      [
        part('NM-DRIVE', 1),
        part('NM-MOTOR-48', 1),
        part('NM-SENSOR', 4),
        part('NM-VALVE', 2),
        part('NM-TERMINAL', 12),
      ],
    ],
  ]);
  const changes = new Map([
    [
      'PS-2026-0011',
      [
        {
          revision: 1,
          changed_by: actor.actor_id,
          changed_at: '2026-12-16T09:40:00Z',
          command: {
            command_id: id(75391),
            expected_revision: 0,
            reason:
              'Retrofit at the customer: the two end-position sensors were replaced with limit switches.',
            removed: [part('NM-SENSOR', 2)],
            installed: [part('NM-SWITCH', 2)],
          },
        },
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
    const parts = structuredClone(delivered.get(serial) ?? []);
    for (const { command } of changes.get(serial) ?? []) {
      for (const removed of command.removed ?? []) {
        const found = parts.find(
          (item) =>
            item.article_id === removed.article_id &&
            item.version_id === removed.version_id,
        );
        found.quantity = ea(
          Number(found.quantity.value) - Number(removed.quantity.value),
        );
      }
      parts.push(...structuredClone(command.installed ?? []));
    }
    return parts.filter((item) => item.quantity.value !== '0');
  };
  return (path, query) => {
    if (path === listPath) {
      const serial = query.get('serial_number');
      if (!serial) return { status: 400, json: { code: 'invalid_query' } };
      return {
        status: 200,
        json: {
          items: units().filter((unit) => unit.serial_number === serial),
        },
      };
    }
    const match = historyPath.exec(path);
    const unit = units().find((item) => item.instance_id === match?.[1]);
    if (!unit) return { status: 404, json: { code: 'not_found' } };
    const serial = unit.serial_number;
    const after = Number(query.get('after_revision') ?? 0);
    const entries = changes.get(serial) ?? [];
    return {
      status: 200,
      json: {
        revision: entries.length,
        delivered_components: delivered.get(serial) ?? [],
        current_components: current(serial),
        items: entries.filter((entry) => entry.revision > after).slice(0, 25),
        next_after_revision: null,
      },
    };
  };
}
