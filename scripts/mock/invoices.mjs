import { articles } from './novamotion.mjs';
import { syntheticPdf } from './quotations.mjs';
import {
  createExportLog,
  earlierRun,
  openItemsAnswer,
  overdueDays,
} from './invoice-exports.mjs';

// Synthetic customer invoices and incoming payments (sales-v1.yaml,
// erp4us#768): one open, one partly paid, one overdue and one paid invoice,
// and SO-00000007, shipped in two deliveries, of which DN-00000021 is billed
// and DN-00000022 is ready for its final invoice. Sales owns the figures;
// this scenario mirrors its rules (whole delivery notes, VAT per rate,
// half-up, no payment above the balance).
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const eur = (amount) => ({ amount, currency: 'EUR' });
const ea = (value) => ({ value, unit: 'EA' });
const text = (cents) =>
  `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
const cents = (amount) => BigInt(amount.replace('.', ''));
const day = 24 * 60 * 60 * 1000;
const dateAt = (offset) =>
  new Date(Date.now() + offset * day).toISOString().slice(0, 10);
const instantAt = (offset, time = '09:00:00') => `${dateAt(offset)}T${time}Z`;

export const invoiceGrants = {
  read: 'sales.invoice.read',
  issue: 'sales.invoice.issue',
  payment: 'sales.payment.record',
  export: 'sales.invoice.export',
};
const exportsRoot = '/v1/sales/invoice-exports';
export const invoicePermissions = Object.values(invoiceGrants);

export function invoicePermission(method, path) {
  if (/^\/v1\/sales\/orders\/[^/]+\/invoices$/.test(path))
    return method === 'POST'
      ? [
          invoiceGrants.issue,
          'sales.order.read',
          'master-data.company-profile.read',
        ]
      : null;
  if (path === exportsRoot || path.startsWith(`${exportsRoot}/`))
    return [invoiceGrants.export, invoiceGrants.read];
  if (path !== '/v1/sales/invoices' && !path.startsWith('/v1/sales/invoices/'))
    return null;
  if (method === 'GET') return [invoiceGrants.read];
  if (method === 'POST' && path.endsWith('/payments'))
    return [invoiceGrants.payment, invoiceGrants.read];
  return null;
}

const line = (lineId, article, quantity, price) => ({
  id: lineId,
  name: article.name,
  sku: article.sku,
  product_revision: 'A',
  quantity: ea(quantity),
  unit_price: { ...eur(price), per: ea('1') },
  net: eur(text(BigInt(quantity) * cents(price))),
});

/** Half-up percent of an amount in cents. */
const percentOf = (amount, percent) => {
  const [whole, fraction = ''] = percent.split('.');
  const scale = 10n ** BigInt(fraction.length);
  const numerator = amount * BigInt(whole + fraction);
  const denominator = 100n * scale;
  return (numerator * 2n + denominator) / (denominator * 2n);
};

export function createInvoiceScenario(customer, actor, actorName) {
  const motor = articles.find((item) => item.sku === 'NM-MOTOR-24');
  const sensor = articles.find((item) => item.sku === 'NM-SENSOR');
  const orderId = id(27801);
  const motorLine = id(27802);
  const sensorLine = id(27803);
  const first = id(27804);
  const second = id(27805);
  const shipment = (shipmentId, note, offset, lineId, article, quantity) => ({
    shipment_id: shipmentId,
    delivery_note_number: note,
    shipped_at: instantAt(offset, '10:30:00'),
    lines: [
      {
        line_id: lineId,
        sku: article.sku,
        product_revision: 'A',
        quantity: ea(quantity),
        shipped_total: ea(quantity),
      },
    ],
  });
  const order = {
    id: orderId,
    customer,
    status: 'confirmed',
    revision: 2,
    currency: 'EUR',
    lines: [
      line(motorLine, motor, '4', '149.00'),
      line(sensorLine, sensor, '10', '18.50'),
    ],
    subtotal: eur('781.00'),
    total: eur('781.00'),
    delivery_date: dateAt(-6),
    fulfillment: {
      status: 'shipped',
      lines: [
        {
          line_id: motorLine,
          ordered: ea('4'),
          shipped: ea('4'),
          open: ea('0'),
        },
        {
          line_id: sensorLine,
          ordered: ea('10'),
          shipped: ea('10'),
          open: ea('0'),
        },
      ],
      shipments: [
        shipment(first, 'DN-00000021', -9, motorLine, motor, '4'),
        shipment(second, 'DN-00000022', -2, sensorLine, sensor, '10'),
      ],
    },
  };
  const entry = { order_number: 'SO-00000007', order };
  const snapshot = {
    ...customer,
    revision: 1,
    profile: {
      contact: 'Mara Lind <mara.lind@atlas.example>',
      address: {
        street: 'Werkstraße 12',
        postal_code: '70173',
        city: 'Stuttgart',
        country: 'DE',
      },
      payment_days: 30,
      currency: 'EUR',
      language: 'de',
    },
  };

  const secondCustomer = {
    ...snapshot,
    id: id(27890),
    code: 'CUS-MUSTER',
    name: 'Muster Anlagenbau GmbH',
    profile: {
      ...snapshot.profile,
      contact: 'Kai Berger <kai.berger@muster.example>',
      address: {
        street: 'Am Hafen 3',
        postal_code: '28195',
        city: 'Bremen',
        country: 'DE',
      },
      payment_days: 14,
    },
  };
  // An issued invoice as Sales saves it: lines, one tax per rate, totals.
  const issue = (number, source, notes, lines, issuedOffset, days, final) => {
    const net = lines.reduce((sum, item) => sum + cents(item.net.amount), 0n);
    const rates = new Map();
    for (const item of lines)
      rates.set(
        item.vat_percent,
        (rates.get(item.vat_percent) ?? 0n) + cents(item.net.amount),
      );
    const taxes = [...rates].map(([percent, taxable]) => ({
      percent,
      taxable: eur(text(taxable)),
      amount: eur(text(percentOf(taxable, percent))),
    }));
    const vat = taxes.reduce((sum, tax) => sum + cents(tax.amount.amount), 0n);
    return {
      id: id(27600 + Number(number.slice(-2))),
      invoice_number: number,
      order_id: source.id,
      order_number: source.number,
      issued_at: instantAt(issuedOffset),
      issued_by: actor,
      letterhead_revision: 1,
      customer: snapshot,
      payment_days: days,
      due_date: dateAt(issuedOffset + days),
      final_invoice: final,
      delivery_notes: notes,
      lines,
      taxes,
      net: eur(text(net)),
      vat: eur(text(vat)),
      total: eur(text(net + vat)),
    };
  };
  const billed = (lineId, article, quantity, price, vat = '19', discount) => {
    const gross = BigInt(quantity) * cents(price);
    return {
      line_id: lineId,
      sku: article.sku,
      name: article.name,
      quantity: ea(quantity),
      unit_price: { ...eur(price), per: ea('1') },
      discount_percent: discount ?? null,
      order_discount: eur('0.00'),
      net: eur(text(discount ? gross - percentOf(gross, discount) : gross)),
      vat_percent: vat,
    };
  };
  const note = (shipmentId, number, offset) => ({
    shipment_id: shipmentId,
    delivery_note_number: number,
    shipped_at: instantAt(offset, '10:30:00'),
  });
  const invoices = [
    // Open: the first delivery of SO-00000007, due in three weeks.
    issue(
      'INV-00000004',
      { id: orderId, number: 'SO-00000007' },
      [note(first, 'DN-00000021', -9)],
      [billed(motorLine, motor, '4', '149.00')],
      -9,
      30,
      false,
    ),
    // Partly paid: the frame kit and sensors of a finished order.
    issue(
      'INV-00000003',
      { id: id(22), number: 'SO-00000002' },
      [note(id(27811), 'DN-00000013', -14)],
      [
        billed(id(23), articles[1], '6', '149.00', '19', '10'),
        billed(id(24), articles[3], '20', '18.50'),
      ],
      -14,
      30,
      true,
    ),
    // Overdue: the two motors already shipped from SO-00000005.
    issue(
      'INV-00000002',
      { id: id(27401), number: 'SO-00000005' },
      [note(id(27405), 'DN-00000011', -40)],
      [billed(id(27402), articles[0], '2', '420.00')],
      -40,
      14,
      false,
    ),
    // A second customer: one invoice over 30 and one over 60 days late.
    {
      ...issue(
        'INV-00000005',
        { id: id(27821), number: 'SO-00000011' },
        [note(id(27822), 'DN-00000015', -60)],
        [billed(id(27823), articles[0], '3', '420.00')],
        -59,
        14,
        true,
      ),
      customer: secondCustomer,
    },
    {
      ...issue(
        'INV-00000006',
        { id: id(27831), number: 'SO-00000012' },
        [note(id(27832), 'DN-00000016', -96)],
        [billed(id(27833), articles[3], '40', '18.50')],
        -95,
        30,
        true,
      ),
      customer: secondCustomer,
    },
    // Paid in two transfers.
    issue(
      'INV-00000001',
      { id: id(20), number: 'SO-00000001' },
      [note(id(27812), 'DN-00000010', -60)],
      [billed(id(21), articles[1], '10', '149.00')],
      -60,
      30,
      true,
    ),
  ].sort((a, b) => a.id.localeCompare(b.id));
  const payments = new Map(invoices.map((invoice) => [invoice.id, []]));
  const pay = (invoice, amount, offset, reference) => {
    const list = payments.get(invoice.id);
    const before = list.at(-1)?.remaining ?? invoice.total;
    list.push({
      payment: {
        command_id: id(
          27700 + Number(invoice.invoice_number.slice(-2)) * 10 + list.length,
        ),
        amount: eur(amount),
        payment_date: dateAt(offset),
        reference,
      },
      recorded_by: actor,
      recorded_at: instantAt(offset, '15:10:00'),
      remaining: eur(text(cents(before.amount) - cents(amount))),
    });
  };
  const byNumber = (number) =>
    invoices.find((invoice) => invoice.invoice_number === number);
  pay(
    byNumber('INV-00000003'),
    '500.00',
    -3,
    'Atlas Handling INV-00000003 Teil 1',
  );
  const paid = byNumber('INV-00000001');
  pay(paid, '1000.00', -35, 'Atlas Handling INV-00000001');
  pay(
    paid,
    text(cents(paid.total.amount) - 100000n),
    -31,
    'Atlas Handling INV-00000001 Rest',
  );

  const remaining = (invoice) =>
    payments.get(invoice.id).at(-1)?.remaining ?? invoice.total;
  const item = (invoice) => {
    const left = remaining(invoice);
    const status =
      left.amount === '0.00'
        ? 'paid'
        : invoice.due_date < dateAt(0)
          ? 'overdue'
          : left.amount === invoice.total.amount
            ? 'open'
            : 'partly_paid';
    return {
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      customer: invoice.customer.name,
      due_date: invoice.due_date,
      total: invoice.total,
      remaining: left,
      status,
    };
  };
  const ok = (json) => ({ status: 200, json });
  const fail = (status, code) => ({ status, json: { code } });
  // Receivables as Sales answers them (sales-v1 4.15.0, erp4us#805).
  const openItem = (invoice) => {
    const row = item(invoice);
    return {
      invoice_id: invoice.id,
      direction: 'receivable',
      document_number: invoice.invoice_number,
      partner_name: invoice.customer.name,
      invoice_date: invoice.issued_at.slice(0, 10),
      due_date: invoice.due_date,
      overdue_days: overdueDays(invoice.due_date),
      total: invoice.total,
      open_amount: row.remaining,
      status: row.status,
      order_id: invoice.order_id,
      order_number: invoice.order_number,
    };
  };
  const exportRow = (invoice) => ({
    invoice_id: invoice.id,
    document_number: invoice.invoice_number,
    partner_name: invoice.customer.name,
    date: invoice.issued_at.slice(0, 10),
    gross: invoice.total.amount,
  });
  const lastMonth = invoices.filter(
    (invoice) =>
      invoice.issued_at.slice(0, 7) ===
      earlierRun({ rows: [], actor: {} }).from.slice(0, 7),
  );
  const exports = createExportLog({
    label: 'Ausgangsrechnungen',
    side: 'S',
    actor: { id: actor, name: actorName },
    inPeriod: (from, to) =>
      invoices
        .filter((invoice) => {
          const issued = invoice.issued_at.slice(0, 10);
          return from <= issued && issued <= to;
        })
        .map(exportRow),
    extra: () => ({}),
    seed: lastMonth.length
      ? [
          earlierRun({
            id: id(27950),
            side: 'S',
            rows: lastMonth.map(exportRow),
            actor: { id: id(9901), name: 'Jonas Weber' },
            settings: {
              advisor_number: '1234567',
              client_number: '10001',
              partner_account: '10000',
              accounts: { 19: '8400', 7: '8300' },
            },
          }),
        ]
      : [],
  });
  const commands = new Map();

  const issueFor = (path, body) => {
    const orderPath = /^\/v1\/sales\/orders\/([^/]+)\/invoices$/.exec(path);
    if (orderPath[1] !== orderId) return fail(404, 'not_found');
    if (
      typeof body?.command_id !== 'string' ||
      !Array.isArray(body.shipment_ids) ||
      !body.shipment_ids.length ||
      !Array.isArray(body.vat_rates)
    )
      return fail(400, 'invalid_command');
    const replay = commands.get(body.command_id);
    if (replay)
      return JSON.stringify(replay.body) === JSON.stringify(body)
        ? ok(replay.invoice)
        : fail(409, 'command_reused');
    if (body.expected_revision !== order.revision)
      return fail(409, 'stale_revision');
    const chosen = order.fulfillment.shipments.filter((item) =>
      body.shipment_ids.includes(item.shipment_id),
    );
    if (chosen.length !== body.shipment_ids.length)
      return fail(422, 'unknown_delivery');
    const taken = new Set(
      invoices.flatMap((invoice) =>
        invoice.delivery_notes.map((item) => item.shipment_id),
      ),
    );
    if (chosen.some((item) => taken.has(item.shipment_id)))
      return fail(409, 'already_billed');
    const lineIds = [
      ...new Set(chosen.flatMap((item) => item.lines.map((l) => l.line_id))),
    ];
    const rate = (lineId) =>
      body.vat_rates.find((item) => item.line_id === lineId)?.percent;
    if (
      body.vat_rates.length !== lineIds.length ||
      lineIds.some(
        (lineId) => !/^(?:100|[1-9]?[0-9])$/.test(rate(lineId) ?? ''),
      )
    )
      return fail(422, 'invalid_vat');
    if (
      body.payment_days !== undefined &&
      (!Number.isInteger(body.payment_days) ||
        body.payment_days < 0 ||
        body.payment_days > 365)
    )
      return fail(422, 'invalid_terms');
    const lines = lineIds.map((lineId) => {
      const ordered = order.lines.find((item) => item.id === lineId);
      const quantity = chosen
        .flatMap((item) => item.lines)
        .filter((item) => item.line_id === lineId)
        .reduce((sum, item) => sum + BigInt(item.quantity.value), 0n);
      return billed(
        lineId,
        ordered,
        String(quantity),
        ordered.unit_price.amount,
        rate(lineId),
      );
    });
    const final = order.fulfillment.shipments.every(
      (item) => taken.has(item.shipment_id) || chosen.includes(item),
    );
    const number = `INV-${String(invoices.length + 1).padStart(8, '0')}`;
    const invoice = {
      ...issue(
        number,
        { id: orderId, number: entry.order_number },
        chosen.map((item) => ({
          shipment_id: item.shipment_id,
          delivery_note_number: item.delivery_note_number,
          shipped_at: item.shipped_at,
        })),
        lines,
        0,
        body.payment_days ?? 30,
        final,
      ),
      id: body.command_id,
      issued_at: new Date().toISOString(),
    };
    invoices.push(invoice);
    invoices.sort((a, b) => a.id.localeCompare(b.id));
    payments.set(invoice.id, []);
    commands.set(body.command_id, { body, invoice });
    return { status: 201, json: invoice };
  };

  const record = (invoice, body) => {
    const list = payments.get(invoice.id);
    const replay = list.find(
      (entry) => entry.payment.command_id === body?.command_id,
    );
    if (replay)
      return JSON.stringify(replay.payment) === JSON.stringify(body)
        ? ok(replay)
        : { status: 409, json: { code: 'command_reused' } };
    const amount = body?.amount?.amount;
    const reference = typeof body?.reference === 'string' ? body.reference : '';
    if (
      typeof body?.command_id !== 'string' ||
      body?.amount?.currency !== 'EUR' ||
      !/^(?:0|[1-9]\d{0,17})\.\d{2}$/.test(amount ?? '') ||
      amount === '0.00' ||
      typeof body.payment_date !== 'string' ||
      body.payment_date > dateAt(0) ||
      !reference ||
      reference.length > 140 ||
      reference.trim() !== reference
    )
      return { status: 422, json: { code: 'invalid_payment' } };
    const before = remaining(invoice);
    if (cents(amount) > cents(before.amount))
      return { status: 409, json: { code: 'exceeds_balance' } };
    const saved = {
      payment: body,
      recorded_by: actor,
      recorded_at: new Date().toISOString(),
      remaining: eur(text(cents(before.amount) - cents(amount))),
    };
    list.push(saved);
    return ok(saved);
  };

  const handle = (method, path, query, body, { empty }) => {
    if (method === 'POST' && path.endsWith('/invoices'))
      return empty ? fail(404, 'not_found') : issueFor(path, body);
    const visible = empty ? [] : invoices;
    if (path === exportsRoot || path.startsWith(`${exportsRoot}/`))
      return empty && method === 'GET' && path === exportsRoot
        ? ok({ items: [] })
        : exports.handle(method, path.slice(exportsRoot.length), query, body);
    if (method === 'GET' && path === '/v1/sales/invoices/open-items')
      return ok(
        openItemsAnswer(
          visible
            .filter((invoice) => item(invoice).status !== 'paid')
            .map(openItem),
          query,
        ),
      );
    if (method === 'GET' && path === '/v1/sales/invoices') {
      const after = query.get('after') ?? '';
      const limit = Number(query.get('limit') ?? 25);
      const unpaid = query.get('unpaid') === 'true';
      const overdue = query.get('overdue') === 'true';
      const matches = visible
        .map(item)
        .filter(
          (row) =>
            row.invoice_id > after &&
            (!unpaid || row.status !== 'paid') &&
            (!overdue || row.status === 'overdue'),
        );
      const page = matches.slice(0, limit);
      return ok({
        items: page,
        next_after:
          matches.length > page.length ? page.at(-1).invoice_id : null,
      });
    }
    const byNumberPath = /^\/v1\/sales\/invoices\/by-number\/([^/]+)$/.exec(
      path,
    );
    if (byNumberPath) {
      const found = visible.find(
        (invoice) => invoice.invoice_number === byNumberPath[1],
      );
      return found ? ok(found) : fail(404, 'not_found');
    }
    const match =
      /^\/v1\/sales\/invoices\/([^/]+)(?:\/(payments|pdf|xml))?$/.exec(path);
    const invoice = match && visible.find((entry) => entry.id === match[1]);
    if (!invoice) return fail(404, 'not_found');
    const [, , action] = match;
    if (action === 'payments')
      return method === 'POST'
        ? record(invoice, body)
        : ok({ item: item(invoice), payments: payments.get(invoice.id) });
    if (action === 'pdf')
      return {
        pdf: syntheticPdf([
          `${invoice.final_invoice ? 'Final invoice' : 'Partial invoice'} ${invoice.invoice_number} (synthetic)`,
          `${invoice.customer.code} - ${invoice.customer.name}`,
          `Order ${invoice.order_number}, due ${invoice.due_date}`,
          '',
          ...invoice.lines.map(
            (row) =>
              `${row.sku}  ${row.quantity.value} EA x EUR ${row.unit_price.amount} = EUR ${row.net.amount}  VAT ${row.vat_percent} %`,
          ),
          '',
          `Net EUR ${invoice.net.amount}`,
          `VAT EUR ${invoice.vat.amount}`,
          `Total EUR ${invoice.total.amount}`,
        ]),
        name: invoice.invoice_number,
      };
    if (action === 'xml')
      return {
        xml: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100">',
          '  <!-- Synthetic sandbox file, not a valid e-invoice. -->',
          `  <rsm:ExchangedDocument><ram:ID>${invoice.invoice_number}</ram:ID></rsm:ExchangedDocument>`,
          `  <ram:GrandTotalAmount>${invoice.total.amount}</ram:GrandTotalAmount>`,
          '</rsm:CrossIndustryInvoice>',
          '',
        ].join('\n'),
        name: invoice.invoice_number,
      };
    return ok(invoice);
  };
  // Inventory's view of the two deliveries, read by the shipping section.
  const shipments = () => ({
    sales_order_id: orderId,
    lines: order.fulfillment.lines.map(
      ({ line_id, ordered, shipped, open }) => ({
        line_id,
        sku: order.lines.find((item) => item.id === line_id).sku,
        product_revision: 'A',
        ordered,
        shipped,
        ready: ea('0'),
        outstanding: open,
      }),
    ),
    shipments: order.fulfillment.shipments.map((delivery) => ({
      ...delivery,
      sales_order_id: orderId,
      lines: delivery.lines.map((item) => ({
        ...item,
        ordered: order.fulfillment.lines.find(
          (row) => row.line_id === item.line_id,
        ).ordered,
      })),
    })),
  });
  return {
    entry,
    handle,
    shipments,
    shipmentsPath: `/v1/inventory/sales-orders/${orderId}/shipments`,
  };
}
