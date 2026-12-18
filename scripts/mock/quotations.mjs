import { isDeepStrictEqual } from 'node:util';
import { articles } from './novamotion.mjs';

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
  if (method === 'GET' && (!action || action === 'pdf')) return [grants.read];
  // Catalog articles need no planning read (erp4us-ui#515); Sales checks
  // a manufacturing product under the actor's own grants.
  if (method === 'POST' && path === root)
    return [grants.draft, 'master-data.partner.read'];
  if (method === 'PUT' && !action)
    return [grants.draft, 'master-data.partner.read'];
  if (method !== 'POST') return null;
  if (action === 'issue') return [grants.issue];
  if (action === 'accept' || action === 'decline') return [grants.decide];
  if (action === 'conversion')
    return [grants.convert, 'sales.order.draft.create'];
  void body;
  return null;
}

const day = 24 * 60 * 60 * 1000;
const money = (cents) => ({ amount: centsText(cents), currency: 'EUR' });
const centsText = (cents) =>
  `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
// Canonical decimal text (sales-v1.yaml 3.0.0): no insignificant zeros.
const canonical = (text) =>
  text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const scaled = (text, digits) => {
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole + fraction.padEnd(digits, '0'));
};
// Exact division rounded once, half to even, as Sales rounds amounts.
const halfEven = (numerator, denominator) => {
  const quotient = numerator / denominator;
  const twice = 2n * (numerator % denominator);
  if (twice > denominator || (twice === denominator && quotient % 2n === 1n))
    return quotient + 1n;
  return quotient;
};
const pricePattern =
  /^(?:0|[1-9][0-9]{0,17}(?:\.[0-9]{0,5}[1-9])?|0\.[0-9]{0,5}[1-9])$/;
const percentPattern = /^(?:100|[1-9]?[0-9](?:\.[0-9]?[1-9])?)$/;
const piecesPattern = /^(?:[1-9][0-9]{0,2}|1000)$/;

/** A Sales 3.0 offer: each line net and the document discount are rounded
 * once, half-even; subtotal is the sum of the nets. */
export function priceOffer(customer, lines, documentDiscount) {
  const priced = lines.map((line, index) => {
    const price = scaled(line.price, 6);
    const off = scaled(line.discount ?? '0', 2);
    const net = halfEven(
      BigInt(line.pieces) * price * (10000n - off),
      100000000n,
    );
    return {
      id: `51000000-0000-4000-8000-${String(line.key ?? index + 1).padStart(12, '0')}`,
      sku: line.product.sku,
      ...(line.articleVersion
        ? { article_version: line.articleVersion }
        : { product_revision: line.product.revision }),
      name: line.product.name,
      quantity: { value: line.pieces, unit: 'EA' },
      unit_price: {
        amount: canonical(line.price),
        currency: 'EUR',
        per: { value: '1', unit: 'EA' },
      },
      ...(line.discount ? { discount_percent: line.discount } : {}),
      net,
      // A quantity break or a price entered for the line (erp4us#803).
      ...(line.breakFrom
        ? { price_break_from: { value: line.breakFrom, unit: 'EA' } }
        : {}),
      ...(line.manual ? { manual_price: true } : {}),
    };
  });
  const subtotal = priced.reduce((sum, line) => sum + line.net, 0n);
  const off = documentDiscount
    ? halfEven(subtotal * scaled(documentDiscount, 2), 10000n)
    : 0n;
  return {
    customer: { ...customer, revision: 1, profile: { currency: 'EUR' } },
    lines: priced.map((line) => ({ ...line, net: money(line.net) })),
    currency: 'EUR',
    subtotal: money(subtotal),
    ...(documentDiscount
      ? { discount: { percent: documentDiscount, amount: money(off) } }
      : {}),
    total: money(subtotal - off),
  };
}
const product = (sku) => quotationProducts.find((row) => row.sku === sku);
const catalogLine = (sku, pieces, extra = {}) => ({
  product: product(sku),
  pieces,
  price: product(sku).price_eur,
  ...extra,
});
const iso = (time) => new Date(time).toISOString().replace('.000Z', 'Z');

// Sales records the actor's name from the token with each step (erp4us#699);
// the seeded conversion has none, like a step recorded before names.
export function createQuotationScenario(
  actor,
  customer,
  linkedOrderId,
  actorName,
  motorVersion,
) {
  const named = (key) => (actorName ? { [key]: actorName } : {});
  const now = Date.now();
  const other = '6a1c3f2e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';
  // Sales 3.0 reads single-line quotations in the multi-line shape too.
  const snapshot = (sku, pieces) =>
    priceOffer(customer, [catalogLine(sku, pieces)]);
  const issued = (number, revision, validUntil, at = now - 3 * day) => ({
    quotation_number: number,
    issued_at: iso(at),
    issued_by: actor,
    ...named('issued_by_name'),
    issued_revision: revision,
    valid_until: iso(validUntil),
  });
  const decision = (outcome, revision) => ({
    outcome,
    decided_at: iso(now - day),
    recorded_by: other,
    recorded_by_name: 'Jordan Example',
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
        offer: priceOffer(customer, [
          catalogLine('NM-MOTOR-48', '12', { articleVersion: motorVersion }),
        ]),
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
        // Several lines with line and document discounts (erp4us#637).
        id: '50000000-0000-4000-8000-000000000006',
        revision: 2,
        status: 'issued',
        created_at: created,
        updated_at: iso(now - 2 * day),
        offer: priceOffer(
          customer,
          [
            catalogLine('NM-DRIVE', '2', { key: 101 }),
            // 8 EA reach the article's quantity break from 5 EA.
            catalogLine('NM-MOTOR-48', '8', {
              key: 102,
              discount: '5',
              price: '279',
              breakFrom: '5',
            }),
            catalogLine('NM-MOTOR-24', '4', {
              key: 103,
              price: '139',
              manual: true,
            }),
          ],
          '2',
        ),
        ...issued('SQ-00000005', 2, now + 5 * day, now - 2 * day),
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
  // Sales 3.0 write shape: null is malformed (400), undefined is a
  // well-formed offer Sales cannot price (422).
  const keysWithin = (value, required, optional = []) =>
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    required.every((key) => key in value) &&
    Object.keys(value).every(
      (key) => required.includes(key) || optional.includes(key),
    );
  const offerFrom = (input, customers) => {
    if (
      !keysWithin(input, ['customer_id', 'lines'], ['discount_percent']) ||
      !Array.isArray(input.lines) ||
      input.lines.length < 1 ||
      input.lines.length > 50 ||
      (input.discount_percent !== undefined &&
        !percentPattern.test(input.discount_percent))
    )
      return null;
    const lines = [];
    for (const [index, line] of input.lines.entries()) {
      const price = line?.unit_price;
      if (
        !keysWithin(
          line,
          ['sku', 'quantity'],
          ['product_revision', 'unit_price', 'discount_percent'],
        ) ||
        !keysWithin(line.quantity, ['value', 'unit']) ||
        line.quantity.unit !== 'EA' ||
        !/^[1-9][0-9]*$/.test(line.quantity.value) ||
        (price !== undefined &&
          (!keysWithin(price, ['amount', 'currency', 'per']) ||
            price.currency !== 'EUR' ||
            !pricePattern.test(price.amount) ||
            !isDeepStrictEqual(price.per, { value: '1', unit: 'EA' }))) ||
        (line.discount_percent !== undefined &&
          !percentPattern.test(line.discount_percent))
      )
        return null;
      // Without a product revision Sales prices a Master Data article.
      const article =
        line.product_revision === undefined
          ? articles.find(
              (row) =>
                row.sku === line.sku &&
                row.commercial?.sales_price?.per?.value === '1',
            )
          : null;
      const item = article
        ? {
            sku: article.sku,
            revision: null,
            name: article.name,
            price_eur: article.commercial.sales_price.amount,
          }
        : quotationProducts.find(
            (row) =>
              row.sku === line.sku && row.revision === line.product_revision,
          );
      if (!item || !piecesPattern.test(line.quantity.value)) return undefined;
      lines.push({
        ...(article
          ? {
              articleVersion: {
                article_id: article.id,
                version_id: article.id.replace(/^0/, '6'),
                label: `v${article.revision}.0`,
              },
            }
          : {}),
        product: item,
        pieces: line.quantity.value,
        price: price?.amount ?? item.price_eur,
        discount: line.discount_percent,
        key: index + 1,
      });
    }
    if (!customers.includes(input.customer_id)) return undefined;
    return priceOffer(customer, lines, input.discount_percent);
  };
  const convertible = (offer) =>
    offer.lines.length === 1 &&
    !Number(offer.lines[0].discount_percent ?? 0) &&
    !Number(offer.discount?.percent ?? 0);
  // A one-page synthetic A4 document; Sales renders the real one.
  const pdf = (row) => quotationPdf(row);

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
      const exact = query.get('quotation_number');
      const prefix = query.get('number_prefix')?.toUpperCase();
      const numbered = (row) => {
        const number = view(row).quotation_number;
        if (exact !== null) return number === exact;
        return prefix === undefined || !!number?.startsWith(prefix);
      };
      const rows = empty
        ? []
        : [...records.values()]
            .filter((row) => row.id > after && numbered(row))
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
    if (method === 'GET' && action === 'pdf')
      return row.status === 'draft'
        ? fail(409, 'quotation_draft')
        : { status: 200, pdf: pdf(view(row)), name: row.quotation_number };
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
        ...named('issued_by_name'),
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
          ...named('recorded_by_name'),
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
        !uuid.test(body.command_id ?? '')
      )
        return fail(409, 'not_convertible');
      if (!convertible(row.offer))
        return fail(422, 'several_lines_or_discount');
      row.conversion = {
        order_id: body.order_id,
        converted_at: time,
        converted_by: actor,
        ...named('converted_by_name'),
      };
      return result(201, { id: body.order_id, status: 'draft', revision: 1 });
    }
    return fail(501, 'simulation_endpoint_not_implemented');
  };
  // Documents checks the owner record before it links a file.
  handle.ids = () => [...records.keys()];
  return handle;
}

// Minimal PDF 1.4 with one Helvetica page listing the issued offer.
function quotationPdf(row) {
  return syntheticPdf([
    `Quotation ${row.quotation_number} (synthetic)`,
    `${row.offer.customer.code} - ${row.offer.customer.name}`,
    `Valid until ${row.valid_until}`,
    '',
    ...row.offer.lines.map(
      (line) =>
        `${line.sku}${line.article_version ? ` ${line.article_version.label}` : `/${line.product_revision}`}  ${line.quantity.value} EA x EUR ${line.unit_price.amount}` +
        `${line.discount_percent ? ` -${line.discount_percent} %` : ''} = EUR ${line.net.amount}`,
    ),
    '',
    `Subtotal EUR ${row.offer.subtotal.amount}`,
    ...(row.offer.discount
      ? [
          `Document discount ${row.offer.discount.percent} % - EUR ${row.offer.discount.amount.amount}`,
        ]
      : []),
    `Total EUR ${row.offer.total.amount}`,
  ]);
}

/** A one-page synthetic PDF with one text row per line. */
export function syntheticPdf(rows) {
  const escape = (text) => text.replace(/[\\()]/g, (char) => `\\${char}`);
  const content = [
    'BT /F1 11 Tf 56 780 Td 15 TL',
    ...rows.map((text) => `(${escape(text)}) '`),
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(body);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(body);
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}
