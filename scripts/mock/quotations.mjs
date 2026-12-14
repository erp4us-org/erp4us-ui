import { isDeepStrictEqual } from 'node:util';

// Synthetic Sales quotations (sales-v1.yaml, erp4us#541). Sales owns
// numbering, prices, validity and expiry; this scenario mirrors those rules.
const root = '/v1/sales/quotations';
const productsPath = '/v1/manufacturing/products';
const grants = {
  read: 'sales.quotation.read',
  draft: 'sales.quotation.draft.write',
  issue: 'sales.quotation.issue',
  decide: 'sales.quotation.record-decision',
  convert: 'sales.quotation.convert',
};
export const quotationPermissions = Object.values(grants);
export const quotationProducts = [
  {
    sku: 'NM-MOTOR-24',
    revision: 'A',
    name: 'Drive motor 24 V, 250 W',
    price_eur: '149.00',
  },
  {
    sku: 'NM-MOTOR-48',
    revision: 'A',
    name: 'Servo motor 48 V, 750 W',
    price_eur: '289.00',
  },
  {
    sku: 'NM-DRIVE',
    revision: 'B',
    name: 'Drive module',
    price_eur: '1290.00',
  },
];
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const result = (status, json) => ({ status, json });
const ok = (json) => result(200, json);
const fail = (status, error) => result(status, { error });

export function quotationPermission(method, path, body) {
  if (path === productsPath)
    return method === 'GET' ? ['manufacturing.plan.read'] : null;
  if (path !== root && !path.startsWith(`${root}/`)) return null;
  const action = path.slice(root.length + 1).split('/')[1];
  if (method === 'GET' && !action) return [grants.read];
  if (method === 'POST' && path === root)
    return [
      grants.draft,
      'master-data.partner.read',
      'manufacturing.plan.read',
    ];
  if (method === 'PUT' && !action)
    return [
      grants.draft,
      'master-data.partner.read',
      'manufacturing.plan.read',
    ];
  if (method !== 'POST') return null;
  if (action === 'issue') return [grants.issue];
  if (action === 'accept' || action === 'decline') return [grants.decide];
  if (action === 'conversion')
    return [grants.convert, 'sales.order.draft.create'];
  void body;
  return null;
}

const day = 24 * 60 * 60 * 1000;
const money = (amount) => ({ amount, currency: 'EUR' });
const multiLineOffer = (customer) => {
  const line = (n, sku, pieces, price, net, discount) => {
    const product = quotationProducts.find((row) => row.sku === sku);
    return {
      id: `51000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
      sku,
      product_revision: product.revision,
      name: product.name,
      quantity: { value: pieces, unit: 'EA' },
      unit_price: { ...money(price), per: { value: '1', unit: 'EA' } },
      ...(discount ? { discount_percent: discount } : {}),
      net: money(net),
    };
  };
  // Sales computes every amount; the figures below follow its rounding.
  return {
    customer: { ...customer, revision: 1, profile: { currency: 'EUR' } },
    lines: [
      line(1, 'NM-DRIVE', '2', '1290.00', '2580.00'),
      line(2, 'NM-MOTOR-48', '8', '289.00', '2196.40', '5'),
      line(3, 'NM-MOTOR-24', '4', '149.00', '596.00'),
    ],
    currency: 'EUR',
    subtotal: money('5372.40'),
    discount: { percent: '2', amount: money('107.45') },
    total: money('5264.95'),
  };
};
const iso = (time) => new Date(time).toISOString().replace('.000Z', 'Z');

export function createQuotationScenario(actor, customer, linkedOrderId) {
  const now = Date.now();
  const other = '6a1c3f2e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';
  const snapshot = (sku, pieces) => {
    const product = quotationProducts.find((row) => row.sku === sku);
    const unit = Math.round(Number(product.price_eur) * 100);
    return {
      customer: { ...customer, revision: 1, profile: { currency: 'EUR' } },
      line: {
        id: `51000000-0000-4000-8000-${sku.length.toString().padStart(12, '0')}`,
        sku,
        product_revision: product.revision,
        name: product.name,
        unit: 'EA',
        pieces,
        unit_price: product.price_eur,
      },
      currency: 'EUR',
      total: ((unit * Number(pieces)) / 100).toFixed(2),
    };
  };
  const issued = (number, revision, validUntil, at = now - 3 * day) => ({
    quotation_number: number,
    issued_at: iso(at),
    issued_by: actor,
    issued_revision: revision,
    valid_until: iso(validUntil),
  });
  const decision = (outcome, revision) => ({
    outcome,
    decided_at: iso(now - day),
    recorded_by: other,
    revision,
  });
  const created = iso(now - 5 * day);
  const records = new Map(
    [
      {
        id: '50000000-0000-4000-8000-000000000001',
        revision: 1,
        status: 'draft',
        created_at: created,
        updated_at: created,
        offer: snapshot('NM-MOTOR-24', '5'),
      },
      {
        id: '50000000-0000-4000-8000-000000000002',
        revision: 2,
        status: 'issued',
        created_at: created,
        updated_at: iso(now - 3 * day),
        offer: snapshot('NM-MOTOR-48', '12'),
        ...issued('SQ-00000001', 2, now + 14 * day),
      },
      {
        id: '50000000-0000-4000-8000-000000000003',
        revision: 3,
        status: 'accepted',
        created_at: created,
        updated_at: iso(now - day),
        offer: snapshot('NM-MOTOR-24', '10'),
        ...issued('SQ-00000002', 2, now + 10 * day),
        decision: decision('accepted', 3),
        ...(linkedOrderId
          ? {
              conversion: {
                order_id: linkedOrderId,
                converted_at: iso(now - day + 3600000),
                converted_by: other,
              },
            }
          : {}),
      },
      {
        id: '50000000-0000-4000-8000-000000000004',
        revision: 2,
        status: 'issued',
        created_at: created,
        updated_at: iso(now - 20 * day),
        offer: snapshot('NM-DRIVE', '2'),
        ...issued('SQ-00000003', 2, now - 2 * day, now - 20 * day),
      },
      {
        // Proposed Sales 3.0 multi-line offer (erp4us#653), for layout review
        // only: the pinned contract still writes one line per quotation.
        id: '50000000-0000-4000-8000-000000000006',
        revision: 2,
        status: 'issued',
        created_at: created,
        updated_at: iso(now - 2 * day),
        offer: multiLineOffer(customer),
        ...issued('SQ-00000005', 2, now + 21 * day, now - 2 * day),
      },
      {
        id: '50000000-0000-4000-8000-000000000005',
        revision: 3,
        status: 'declined',
        created_at: created,
        updated_at: iso(now - day),
        offer: snapshot('NM-DRIVE', '4'),
        ...issued('SQ-00000004', 2, now + 7 * day),
        decision: decision('declined', 3),
      },
    ].map((row) => [row.id, row]),
  );
  const commands = new Map();
  let numbers = 5;
  // Sales derives expiry when it reads: an undecided offer past its cutoff.
  const view = (row) =>
    row.status === 'issued' && Date.parse(row.valid_until) <= Date.now()
      ? { ...row, status: 'expired' }
      : row;
  const offerFrom = (input, customers) => {
    if (
      !input ||
      typeof input !== 'object' ||
      !isDeepStrictEqual(Object.keys(input).sort(), [
        'customer_id',
        'pieces',
        'product_revision',
        'sku',
      ])
    )
      return null;
    const product = quotationProducts.find(
      (row) => row.sku === input.sku && row.revision === input.product_revision,
    );
    if (
      !customers.includes(input.customer_id) ||
      !product ||
      !/^(?:[1-9][0-9]{0,2}|1000)$/.test(input.pieces)
    )
      return undefined;
    return snapshot(product.sku, input.pieces);
  };

  const handle = (
    method,
    path,
    query,
    body,
    { empty = false, customers = [] } = {},
  ) => {
    if (path === productsPath) return ok(empty ? [] : quotationProducts);
    const [id, action] = path.slice(root.length + 1).split('/');
    if (method === 'GET' && path === root) {
      const after = query.get('after') ?? '';
      const limit = Math.min(Number(query.get('limit') ?? 25), 50);
      const rows = empty
        ? []
        : [...records.values()]
            .filter((row) => row.id > after)
            .sort((a, b) => a.id.localeCompare(b.id));
      const page = rows.slice(0, limit);
      return ok({
        items: page.map(view),
        next_after: rows.length > page.length ? page.at(-1).id : null,
      });
    }
    if (method === 'POST' && path === root) {
      if (!body || !uuid.test(body.id ?? '')) return fail(400, 'invalid_id');
      const offer = offerFrom(body.offer, customers);
      if (offer === null) return fail(400, 'invalid_offer');
      if (!offer) return fail(422, 'invalid_offer');
      const previous = commands.get(body.id);
      if (previous)
        return previous.actor === actor &&
          isDeepStrictEqual(previous.offer, body.offer)
          ? ok(view(records.get(body.id)))
          : fail(409, 'quotation_id_in_use');
      const time = iso(Date.now());
      const row = {
        id: body.id,
        revision: 1,
        status: 'draft',
        created_at: time,
        updated_at: time,
        offer,
      };
      records.set(row.id, row);
      commands.set(row.id, { actor, offer: body.offer });
      return result(201, row);
    }
    const row = empty ? undefined : records.get(id?.toLowerCase());
    if (!row) return fail(404, 'quotation_missing');
    if (method === 'GET' && !action) return ok(view(row));
    if (body?.expected_revision !== row.revision)
      return fail(409, 'stale_revision');
    const current = view(row);
    const time = iso(Date.now());
    if (method === 'PUT' && !action) {
      if (row.status !== 'draft') return fail(409, 'not_draft');
      const offer = offerFrom(body.offer, customers);
      if (offer === null) return fail(400, 'invalid_offer');
      if (!offer) return fail(422, 'invalid_offer');
      Object.assign(row, {
        offer,
        revision: row.revision + 1,
        updated_at: time,
      });
      return ok(view(row));
    }
    if (action === 'issue') {
      if (row.status !== 'draft') return fail(409, 'not_draft');
      const cutoff = Date.parse(body.valid_until ?? '');
      if (Number.isNaN(cutoff) || cutoff <= Date.now())
        return fail(422, 'invalid_validity');
      numbers += 1;
      Object.assign(row, {
        status: 'issued',
        revision: row.revision + 1,
        updated_at: time,
        quotation_number: `SQ-${String(numbers).padStart(8, '0')}`,
        issued_at: time,
        issued_by: actor,
        issued_revision: row.revision + 1,
        valid_until: iso(cutoff),
      });
      return ok(view(row));
    }
    if (action === 'accept' || action === 'decline') {
      if (current.status !== 'issued') return fail(409, 'not_open');
      const outcome = action === 'accept' ? 'accepted' : 'declined';
      Object.assign(row, {
        status: outcome,
        revision: row.revision + 1,
        updated_at: time,
        decision: {
          outcome,
          decided_at: time,
          recorded_by: actor,
          revision: row.revision + 1,
        },
      });
      return ok(view(row));
    }
    if (action === 'conversion') {
      if (
        row.status !== 'accepted' ||
        row.conversion ||
        !uuid.test(body.order_id ?? '') ||
        !uuid.test(body.command_id ?? '') ||
        row.offer.lines
      )
        return fail(409, 'not_convertible');
      row.conversion = {
        order_id: body.order_id,
        converted_at: time,
        converted_by: actor,
      };
      return result(201, {
        id: body.order_id,
        status: 'draft',
        revision: 1,
        ...row.offer,
      });
    }
    return fail(501, 'simulation_endpoint_not_implemented');
  };
  // Documents checks the owner record before it links a file.
  handle.ids = () => [...records.keys()];
  return handle;
}
