// Supplier invoice verification (erp4us#813) in the NovaMotion simulation:
// received e-invoices with their check against the purchase order and the
// receipts, approve (with accepted deviations), dispute and mark paid.
// No postings. Synthetic only.
import {
  createExportLog,
  earlierRun,
  openItemsAnswer,
  overdueDays,
} from './invoice-exports.mjs';

const root = '/v1/procurement/supplier-invoices';
const exportsRoot = '/v1/procurement/supplier-invoice-exports';
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;

export const supplierInvoicePermissions = [
  'procurement.supplier-invoice.read',
  'procurement.supplier-invoice.receive',
  'procurement.supplier-invoice.approve',
  'procurement.supplier-invoice.export',
];

export function supplierInvoicePermission(method, path) {
  if (path === exportsRoot || path.startsWith(`${exportsRoot}/`))
    return [
      'procurement.supplier-invoice.export',
      'procurement.supplier-invoice.read',
    ];
  if (path !== root && !path.startsWith(`${root}/`)) return null;
  if (method === 'GET') return ['procurement.supplier-invoice.read'];
  if (path === root) return ['procurement.supplier-invoice.receive'];
  if (path === `${root}/from-mail`)
    return ['procurement.supplier-invoice.receive', 'documents.mail.read'];
  return ['procurement.supplier-invoice.approve'];
}

const cents = (amount) => Math.round(Number(amount) * 100);
const money = (value) => (value / 100).toFixed(2);

/** One invoice line and its check line; prices per 1 piece. */
function lines(entries) {
  return entries.map((entry, index) => {
    const line = String(index + 1);
    const net = money(cents(entry.price) * entry.quantity);
    return {
      invoice: {
        id: line,
        name: entry.name,
        ...(entry.supplierNumber
          ? { seller_item_id: entry.supplierNumber }
          : {}),
        ...(entry.sku ? { buyer_item_id: entry.sku } : {}),
        quantity: String(entry.quantity),
        unit: 'H87',
        unit_price: entry.price,
        price_basis: '1',
        net,
        vat_category: 'S',
        vat_percent: '19',
      },
      check: {
        line,
        ...(entry.purchaseLine ? { purchase_line_id: entry.purchaseLine } : {}),
        ...(entry.sku && entry.ordered !== undefined ? { sku: entry.sku } : {}),
        quantity: String(entry.quantity),
        ...(entry.ordered !== undefined
          ? {
              ordered: entry.ordered,
              received: entry.received,
              ...(entry.before ? { invoiced_before: entry.before } : {}),
              ordered_price: entry.orderedPrice,
            }
          : {}),
      },
    };
  });
}

/** `bought` is the article VectorDrive delivers on PO-00000801 (erp4us#660). */
export function createSupplierInvoiceScenario(
  today,
  supplier,
  bought,
  session,
) {
  const day = (days) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + days * 864e5)
      .toISOString()
      .slice(0, 10);
  const at = (days, time = '09:12:00') => `${day(days)}T${time}Z`;
  const actor = {
    actor_id: session.actor_id,
    actor_name: session.display_name,
  };
  const colleague = {
    actor_id: id(9901),
    actor_name: 'Jonas Weber',
  };
  const vectorDrive = { name: supplier.name, vat_id: 'DE298765432' };
  const kessler = {
    name: 'Kessler Industriebedarf GmbH',
    vat_id: 'DE311223344',
  };
  const order801 = {
    purchase_order_id: id(801),
    purchase_order_number: 'PO-00000801',
    supplier,
  };
  const build = ({
    number,
    seq,
    status,
    issued,
    due,
    seller = vectorDrive,
    order,
    reference = order?.purchase_order_number,
    entries,
    deviations = [],
    source = { kind: 'upload' },
    file,
    received,
    decision = null,
    payment = null,
    credit = false,
  }) => {
    const rows = lines(entries);
    const net = rows.reduce((sum, row) => sum + cents(row.invoice.net), 0);
    const vat = Math.round(net * 0.19);
    return {
      id: id(seq),
      revision: 1 + (decision ? 1 : 0) + (payment ? 1 : 0),
      status,
      overdue: status === 'approved' && !!due && day(due) < today,
      source,
      file: {
        file_name: file,
        media_type: file.endsWith('.pdf')
          ? 'application/pdf'
          : 'application/xml',
        size_bytes: file.endsWith('.pdf') ? 48213 : 9184,
        sha256: String(seq).padStart(64, 'a'),
      },
      invoice: {
        syntax: 'cii',
        kind: credit ? 'credit_note' : 'invoice',
        number,
        type_code: credit ? '381' : '380',
        issue_date: day(issued),
        ...(due !== undefined ? { due_date: day(due) } : {}),
        currency: 'EUR',
        ...(reference ? { order_reference: reference } : {}),
        seller,
        buyer_name:
          'NovaMotion International Drive Systems & Industrial Automation GmbH',
        payment_terms: 'Payable within 30 days without deduction',
        lines: rows.map((row) => row.invoice),
        vat: [
          {
            category: 'S',
            percent: '19',
            basis: money(net),
            amount: money(vat),
          },
        ],
        totals: {
          lines: money(net),
          net: money(net),
          vat: money(vat),
          gross: money(net + vat),
          due: money(net + vat),
        },
      },
      check: {
        state: deviations.length ? 'exception' : 'matched',
        ...(order ? { purchase_order: order } : {}),
        lines: rows.map((row) => row.check),
        ...(order ? { expected_net: money(net) } : {}),
        deviations,
      },
      received: { at: received, ...actor },
      decision,
      payment,
    };
  };
  const drive = {
    name: bought.name,
    sku: bought.sku,
    supplierNumber: 'VD-DM24-250',
    purchaseLine: id(8011),
    ordered: 10,
    received: 10,
    orderedPrice: '92.00',
  };
  const endplate = {
    name: 'Motor mounting end plate',
    sku: 'NM-ENDPLATE',
    supplierNumber: 'VD-EP-020',
    purchaseLine: id(8012),
    ordered: 20,
    received: 12,
    orderedPrice: '18.50',
  };
  const invoices = [
    // Waiting: the end plates at a higher price, and two more drives
    // than ordered after the first invoice.
    build({
      number: 'VD-RE-24877',
      seq: 9102,
      status: 'exception',
      issued: -1,
      due: 29,
      order: order801,
      entries: [
        { ...endplate, quantity: 12, price: '19.40' },
        { ...drive, quantity: 2, price: '92.00', before: '10' },
      ],
      deviations: [
        {
          code: 'price',
          message: 'Price for NM-ENDPLATE 19.40 instead of 18.50 as ordered',
          line: '1',
        },
        {
          code: 'quantity_over_order',
          message: `${bought.sku}: 2 invoiced here and 10 on earlier invoices, but 10 ordered`,
          line: '2',
        },
      ],
      source: { kind: 'mail', mail_id: id(7002), attachment_index: 0 },
      file: 'VD-RE-24877.xml',
      received: at(0, '07:55:00'),
    }),
    build({
      number: 'VD-RE-24811',
      seq: 9101,
      status: 'matched',
      issued: -3,
      due: 27,
      order: order801,
      entries: [{ ...drive, quantity: 10, price: '92.00' }],
      file: 'VD-RE-24811.pdf',
      received: at(-2),
    }),
    // Approved ahead of the delivery, now past its due date.
    build({
      number: 'VD-RE-24555',
      seq: 9104,
      status: 'approved',
      issued: -35,
      due: -5,
      order: {
        purchase_order_id: id(803),
        purchase_order_number: 'PO-00000803',
        supplier,
      },
      entries: [
        {
          ...drive,
          purchaseLine: id(8031),
          ordered: 5,
          received: 0,
          quantity: 5,
          price: '92.00',
        },
      ],
      deviations: [
        {
          code: 'quantity_not_received',
          message: `${bought.sku}: 5 invoiced here, but only 0 received`,
          line: '1',
        },
      ],
      file: 'VD-RE-24555.xml',
      received: at(-34),
      decision: {
        at: at(-33, '14:02:00'),
        ...colleague,
        status: 'approved',
        reason: 'Prepayment agreed with the supplier for this order.',
        accepted_deviations: [
          `${bought.sku}: 5 invoiced here, but only 0 received`,
        ],
      },
    }),
    // No purchase order named: disputed.
    build({
      number: 'KI-2026-0417',
      seq: 9105,
      status: 'disputed',
      issued: -9,
      due: 5,
      seller: { name: 'Kessler Industriebedarf GmbH', vat_id: 'DE311223344' },
      entries: [
        {
          name: 'Cable ties, black, 200 mm',
          supplierNumber: 'KI-CT-200',
          quantity: 40,
          price: '0.85',
        },
      ],
      deviations: [
        {
          code: 'no_order_reference',
          message: 'The invoice names no purchase order',
        },
      ],
      source: { kind: 'mail', mail_id: id(7006), attachment_index: 0 },
      file: 'KI-2026-0417.xml',
      received: at(-8),
      decision: {
        at: at(-8, '11:40:00'),
        ...actor,
        status: 'disputed',
        reason: 'Nothing ordered from this supplier; asked for a credit note.',
        accepted_deviations: [],
      },
    }),
    // Approved and open for payment: not due yet, 31–60 and over 60 days
    // late, and a credit note that lowers the payables.
    build({
      number: 'VD-RE-24640',
      seq: 9106,
      status: 'approved',
      issued: -12,
      due: 18,
      order: order801,
      entries: [{ ...drive, quantity: 4, price: '92.00' }],
      file: 'VD-RE-24640.xml',
      received: at(-11),
      decision: {
        at: at(-10, '09:30:00'),
        ...actor,
        status: 'approved',
        accepted_deviations: [],
      },
    }),
    build({
      number: 'KI-2026-0388',
      seq: 9107,
      status: 'approved',
      issued: -52,
      due: -38,
      seller: kessler,
      entries: [
        {
          name: 'Shrink sleeves, assorted',
          supplierNumber: 'KI-SS-100',
          quantity: 25,
          price: '4.20',
        },
      ],
      file: 'KI-2026-0388.pdf',
      received: at(-51),
      decision: {
        at: at(-50, '15:20:00'),
        ...colleague,
        status: 'approved',
        reason: 'Small order without purchase order, agreed by phone.',
        accepted_deviations: [],
      },
    }),
    build({
      number: 'VD-RE-24190',
      seq: 9108,
      status: 'approved',
      issued: -100,
      due: -70,
      order: order801,
      entries: [{ ...endplate, quantity: 8, price: '18.50' }],
      file: 'VD-RE-24190.xml',
      received: at(-99),
      decision: {
        at: at(-98, '10:45:00'),
        ...actor,
        status: 'approved',
        accepted_deviations: [],
      },
    }),
    build({
      number: 'VD-GS-0091',
      seq: 9109,
      status: 'approved',
      issued: -6,
      due: 24,
      order: order801,
      entries: [{ ...drive, quantity: 1, price: '92.00' }],
      file: 'VD-GS-0091.xml',
      received: at(-5),
      decision: {
        at: at(-5, '11:05:00'),
        ...actor,
        status: 'approved',
        reason: 'Credit for one damaged drive.',
        accepted_deviations: [],
      },
      credit: true,
    }),
    build({
      number: 'VD-RE-24302',
      seq: 9103,
      status: 'paid',
      issued: -40,
      due: -10,
      order: {
        purchase_order_id: id(40),
        purchase_order_number: 'PO-00000001',
        supplier,
      },
      entries: [
        {
          name: 'Precision ball bearing 6204',
          sku: 'NM-BRG-6204',
          supplierNumber: 'VD-BB-6204',
          purchaseLine: id(41),
          ordered: 12,
          received: 12,
          orderedPrice: '2.00',
          quantity: 12,
          price: '2.00',
        },
      ],
      file: 'VD-RE-24302.pdf',
      received: at(-39),
      decision: {
        at: at(-38, '10:05:00'),
        ...actor,
        status: 'approved',
        accepted_deviations: [],
      },
      payment: { at: at(-12, '16:30:00'), ...colleague, paid_on: day(-12) },
    }),
  ];
  // Payables and the export log (procurement-v1 1.23.0, erp4us#805).
  const signed = (entry) =>
    entry.invoice.kind === 'credit_note'
      ? `-${entry.invoice.totals.due}`
      : entry.invoice.totals.due;
  const openItem = (entry) => {
    const due = entry.invoice.due_date ?? null;
    const late = overdueDays(due);
    const amount = { amount: signed(entry), currency: entry.invoice.currency };
    return {
      invoice_id: entry.id,
      direction: 'payable',
      document_number: entry.invoice.number,
      partner_name: entry.invoice.seller.name,
      invoice_date: entry.invoice.issue_date,
      due_date: due,
      overdue_days: late,
      total: amount,
      open_amount: amount,
      status: late > 0 ? 'overdue' : 'open',
      credit_note: entry.invoice.kind === 'credit_note',
      ...(entry.check.purchase_order
        ? {
            purchase_order_number:
              entry.check.purchase_order.purchase_order_number,
          }
        : {}),
    };
  };
  const exportRow = (entry) => ({
    invoice_id: entry.id,
    document_number: entry.invoice.number,
    partner_name: entry.invoice.seller.name,
    date: entry.invoice.issue_date,
    gross: signed(entry),
  });
  const dated = (from, to, statuses) =>
    invoices.filter(
      (entry) =>
        statuses.includes(entry.status) &&
        from <= entry.invoice.issue_date &&
        entry.invoice.issue_date <= to,
    );
  const exportable = (from, to) =>
    dated(from, to, ['approved', 'paid']).filter(
      (entry) => entry.invoice.currency === 'EUR',
    );
  const lastMonth = earlierRun({ rows: [], actor: {} });
  const seeded = exportable(lastMonth.from, lastMonth.to).map(exportRow);
  const exports = createExportLog({
    label: 'Eingangsrechnungen',
    side: 'H',
    actor: { id: session.actor_id, name: session.display_name },
    inPeriod: (from, to) => exportable(from, to).map(exportRow),
    extra: (from, to) => ({
      undecided: dated(from, to, ['matched', 'exception']).length,
      not_in_eur: [],
    }),
    seed: seeded.length
      ? [
          earlierRun({
            id: id(9950),
            side: 'H',
            rows: seeded,
            actor: { id: colleague.actor_id, name: colleague.actor_name },
            settings: {
              advisor_number: '1234567',
              client_number: '10001',
              partner_account: '70000',
              accounts: { 19: '3400', 7: '3300' },
            },
            extra: { undecided: 0, not_in_eur: [] },
          }),
        ]
      : [],
  });
  let sequence = 9200;
  const problem = (status, detail) => ({
    status,
    problem: true,
    json: {
      type: 'about:blank',
      title: status === 409 ? 'Conflict' : 'Unprocessable Entity',
      status,
      detail,
    },
  });
  const duplicate = (earlier) =>
    problem(
      409,
      `Invoice ${earlier.invoice.number} from ${earlier.invoice.seller.name} was already received as supplier invoice ${earlier.id}`,
    );
  // A new invoice from an accepted e-invoice: checked and matching.
  const receive = (number, file, source) => {
    const created = build({
      number,
      seq: sequence++,
      status: 'matched',
      issued: 0,
      due: 30,
      order: order801,
      entries: [{ ...endplate, quantity: 8, price: '18.50', before: '12' }],
      source,
      file,
      received: new Date().toISOString(),
    });
    invoices.unshift(created);
    return { status: 201, json: created };
  };
  const found = (path) => {
    const match = new RegExp(
      `^${root}/([^/]+)(?:/(approval|dispute|payment|original))?$`,
    ).exec(path);
    return match
      ? {
          invoice: invoices.find((entry) => entry.id === match[1]),
          action: match[2],
        }
      : null;
  };
  return {
    original(path) {
      const target = found(path);
      if (!target?.invoice || target.action !== 'original') return null;
      const pdf = target.invoice.file.media_type === 'application/pdf';
      return {
        name: target.invoice.file.file_name,
        type: target.invoice.file.media_type,
        body: pdf
          ? `%PDF-1.7\n% Synthetic invoice ${target.invoice.invoice.number}\n%%EOF\n`
          : `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Synthetic e-invoice ${target.invoice.invoice.number} -->\n<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"/>\n`,
      };
    },
    handle(method, path, query, body) {
      if (path === exportsRoot || path.startsWith(`${exportsRoot}/`))
        return exports.handle(
          method,
          path.slice(exportsRoot.length),
          query,
          body,
        );
      if (method === 'GET' && path === `${root}/open-items`)
        return {
          status: 200,
          json: openItemsAnswer(
            invoices
              .filter((entry) => entry.status === 'approved')
              .map(openItem),
            query,
          ),
        };
      if (method === 'GET' && path === root) {
        const status = query.get('status');
        const items = invoices.filter(
          (entry) => !status || entry.status === status,
        );
        return { status: 200, json: { items, next_cursor: null } };
      }
      if (method === 'GET' && path === `${root}/attention-today`)
        return {
          status: 200,
          json: {
            to_check: invoices.filter((entry) =>
              ['matched', 'exception'].includes(entry.status),
            ).length,
            exceptions: invoices.filter((entry) => entry.status === 'exception')
              .length,
            overdue: invoices.filter((entry) => entry.overdue).length,
          },
        };
      if (method === 'POST' && path === root) {
        const text = String(body ?? '');
        if (!text.startsWith('%PDF') && !text.trimStart().startsWith('<'))
          return problem(
            422,
            'The file is neither an XML e-invoice nor a PDF with one',
          );
        const earlier = invoices.find((entry) =>
          text.includes(entry.invoice.number),
        );
        if (earlier) return duplicate(earlier);
        const number = /<ram:ID>([^<]{1,40})<\/ram:ID>/.exec(text)?.[1];
        if (!number) return problem(422, 'The invoice lacks: invoice number');
        return receive(number, query.get('file_name') || 'invoice.xml', {
          kind: 'upload',
        });
      }
      if (method === 'POST' && path === `${root}/from-mail`) {
        const mail = body?.mail_id;
        const index = body?.attachment_index;
        const earlier = invoices.find(
          (entry) =>
            entry.source.mail_id === mail &&
            entry.source.attachment_index === index,
        );
        if (earlier) return { status: 200, json: earlier };
        if (mail === id(7003) && index === 0)
          return receive('VD-RE-24903', 'VD-RE-24903.xml', {
            kind: 'mail',
            mail_id: mail,
            attachment_index: index,
          });
        if (mail === id(7007) && index === 0)
          return duplicate(invoices.find((entry) => entry.id === id(9101)));
        return problem(404, 'No accepted e-invoice attachment');
      }
      const target = found(path);
      if (!target?.invoice) return problem(404, 'No such supplier invoice');
      const invoice = target.invoice;
      if (method === 'GET' && !target.action)
        return { status: 200, json: invoice };
      if (method !== 'POST') return problem(404, 'No such supplier invoice');
      if (body?.expected_revision !== invoice.revision) return { status: 409 };
      const step = { at: new Date().toISOString(), ...actor };
      if (target.action === 'approval') {
        if (!['matched', 'exception', 'disputed'].includes(invoice.status))
          return problem(
            409,
            'Only a checked or disputed invoice can be approved',
          );
        const deviations = invoice.check.deviations.map(
          (entry) => entry.message,
        );
        if (deviations.length && body.accept_deviations !== true)
          return problem(
            409,
            `The invoice has deviations; approve with accept_deviations to accept them: ${deviations.join('; ')}`,
          );
        Object.assign(invoice, {
          revision: invoice.revision + 1,
          status: 'approved',
          decision: {
            ...step,
            status: 'approved',
            ...(body.reason ? { reason: body.reason } : {}),
            accepted_deviations: deviations,
          },
        });
        invoice.overdue =
          !!invoice.invoice.due_date && invoice.invoice.due_date < today;
        return { status: 200, json: invoice };
      }
      if (target.action === 'dispute') {
        if (!['matched', 'exception', 'approved'].includes(invoice.status))
          return problem(
            409,
            'Only a checked or an approved, unpaid invoice can be disputed',
          );
        if (!body?.reason?.trim()) return problem(400, 'Enter a reason');
        Object.assign(invoice, {
          revision: invoice.revision + 1,
          status: 'disputed',
          overdue: false,
          decision: {
            ...step,
            status: 'disputed',
            reason: body.reason,
            accepted_deviations: [],
          },
        });
        return { status: 200, json: invoice };
      }
      if (target.action === 'payment') {
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(body?.paid_on ?? '') ||
          body.paid_on > today
        )
          return problem(400, 'The payment date is in the future');
        if (invoice.status !== 'approved')
          return problem(409, 'Only an approved invoice can be marked paid');
        Object.assign(invoice, {
          revision: invoice.revision + 1,
          status: 'paid',
          overdue: false,
          payment: { ...step, paid_on: body.paid_on },
        });
        return { status: 200, json: invoice };
      }
      return problem(404, 'No such supplier invoice');
    },
  };
}
