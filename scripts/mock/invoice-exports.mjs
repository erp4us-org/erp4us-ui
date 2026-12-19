import { crc32 } from 'node:zlib';

// The export log for the tax advisor (erp4us#805) in the NovaMotion
// simulation, shared by Sales and Procurement: logged runs, the overlap
// check and the generated files (a booking-batch CSV and a ZIP with it and
// the invoice documents). Synthetic only; nothing is booked.
const day = 24 * 60 * 60 * 1000;
export const dateAt = (offset) =>
  new Date(Date.now() + offset * day).toISOString().slice(0, 10);

/** Days past `due` as of today; 0 when not overdue or without a due date. */
export const overdueDays = (due) =>
  due
    ? Math.max(0, Math.round((Date.parse(dateAt(0)) - Date.parse(due)) / day))
    : 0;

/** `{as_of, items, totals, truncated}` over open items sorted by due date. */
export function openItemsAnswer(items, query) {
  const overdue = query.get('overdue') === 'true';
  const until = query.get('due_until');
  const listed = items
    .filter(
      (item) =>
        (!overdue || item.overdue_days > 0) &&
        (!until || (item.due_date && item.due_date <= until)),
    )
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'));
  const totals = new Map();
  const cents = (amount) => BigInt(amount.replace('.', ''));
  const text = (value) => {
    const sign = value < 0n ? '-' : '';
    const size = value < 0n ? -value : value;
    return `${sign}${size / 100n}.${String(size % 100n).padStart(2, '0')}`;
  };
  for (const item of listed) {
    const currency = item.open_amount.currency;
    const total = totals.get(currency) ?? {
      count: 0,
      open: 0n,
      overdue_count: 0,
      overdue: 0n,
    };
    total.count += 1;
    total.open += cents(item.open_amount.amount);
    if (item.overdue_days > 0) {
      total.overdue_count += 1;
      total.overdue += cents(item.open_amount.amount);
    }
    totals.set(currency, total);
  }
  return {
    as_of: dateAt(0),
    items: listed,
    totals: [...totals].map(([currency, total]) => ({
      currency,
      count: total.count,
      open: { amount: text(total.open), currency },
      overdue_count: total.overdue_count,
      overdue: { amount: text(total.overdue), currency },
    })),
    truncated: false,
  };
}

/** A ZIP with stored (uncompressed) entries. */
function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, body } of files) {
    const data = Buffer.from(body);
    const fileName = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, data);
    centrals.push(central, fileName);
    offset += local.length + fileName.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const ddmm = (date) => `${date.slice(8, 10)}${date.slice(5, 7)}`;

/**
 * `label` names the batch (Ausgangsrechnungen or Eingangsrechnungen),
 * `inPeriod(from, to)` lists the exportable invoices as
 * `{invoice_id, document_number, partner_name, date, gross}` and `extra`
 * adds owner-specific fields to a run.
 */
export function createExportLog({ label, side, actor, inPeriod, extra, seed }) {
  const runs = [...seed];
  const problem = (status, detail) => ({
    status,
    problem: true,
    json: { type: 'about:blank', status, detail },
  });
  const csv = (run) => {
    // A credit note reverses debit and credit; the amount stays positive.
    const flip = { S: 'H', H: 'S' };
    const rows = run.rows.map((row) =>
      [
        row.gross.replace('-', '').replace('.', ','),
        `"${row.gross.startsWith('-') ? flip[side] : side}"`,
        '"EUR"',
        '',
        '',
        '',
        run.settings.partner_account ?? '',
        run.settings.accounts?.['19'] ?? '',
        `"${side === 'S' ? '3' : '9'}"`,
        ddmm(row.date),
        `"${row.document_number}"`,
        '""',
        '',
        `"${row.partner_name}"`,
      ].join(';'),
    );
    return [
      `"EXTF";700;21;"Buchungsstapel";13;;;;;;${run.settings.advisor_number ?? ''};${run.settings.client_number ?? ''};${run.from.slice(0, 4)}0101;4;${run.from.replaceAll('-', '')};${run.to.replaceAll('-', '')};"${label} (synthetic)";;;;0`,
      'Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Kurs;Basis-Umsatz;WKZ Basis-Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);BU-Schlüssel;Belegdatum;Belegfeld 1;Belegfeld 2;Skonto;Buchungstext',
      ...rows,
      '',
    ].join('\r\n');
  };
  const view = ({ rows, ...run }) => run;
  return {
    handle(method, path, query, body) {
      if (method === 'GET' && path === '') {
        const limit = Math.min(100, Number(query.get('limit') ?? 20));
        return { status: 200, json: { items: runs.slice(0, limit).map(view) } };
      }
      if (method === 'POST' && path === '') {
        if (typeof body?.command_id !== 'string')
          return problem(400, 'command_id is required');
        const replay = runs.find((run) => run.id === body.command_id);
        if (replay) return { status: 200, json: view(replay) };
        const { from, to } = body;
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(from ?? '') ||
          !/^\d{4}-\d{2}-\d{2}$/.test(to ?? '') ||
          from > to ||
          to > dateAt(0) ||
          from.slice(0, 4) !== to.slice(0, 4)
        )
          return problem(
            422,
            'The period must be valid dates within one calendar year and must not end in the future',
          );
        const earlier = runs.filter((run) => run.from <= to && from <= run.to);
        if (earlier.length && !body.overlap)
          return problem(
            409,
            `${label} of this period were exported before: ${earlier
              .map(
                (run) =>
                  `${run.from} to ${run.to} on ${run.created_at.slice(0, 10)} by ${run.created_by_name} (export ${run.id})`,
              )
              .join('; ')}`,
          );
        const done = new Set(
          earlier.flatMap((run) => run.documents.map((doc) => doc.invoice_id)),
        );
        const rows = inPeriod(from, to).filter(
          (row) =>
            body.overlap !== 'skip_exported' || !done.has(row.invoice_id),
        );
        if (!rows.length)
          return problem(422, `There are no ${label} to export in this period`);
        const run = {
          id: body.command_id,
          from,
          to,
          created_at: new Date().toISOString(),
          created_by: actor.id,
          created_by_name: actor.name,
          settings: body.settings ?? {},
          ...(body.overlap ? { overlap: body.overlap } : {}),
          earlier_exports: earlier.map((run) => run.id),
          documents: rows.map(
            ({ invoice_id, document_number, partner_name }) =>
              side === 'S'
                ? { invoice_id, document_number }
                : { invoice_id, document_number, partner_name },
          ),
          invoice_count: rows.length,
          ...extra(from, to),
          rows,
        };
        runs.unshift(run);
        return { status: 201, json: view(run) };
      }
      const match = /^\/([^/]+)(?:\/(booking-batch|archive))?$/.exec(path);
      const run = match && runs.find((entry) => entry.id === match[1]);
      if (!run || method !== 'GET') return problem(404, 'No such export');
      if (!match[2]) return { status: 200, json: view(run) };
      const batch = csv(run);
      const name = `EXTF_${label}_${run.from}_${run.to}`;
      if (match[2] === 'booking-batch')
        return {
          file: {
            name: `${name}.csv`,
            type: 'text/csv; charset=windows-1252',
            body: batch,
          },
        };
      return {
        file: {
          name: `${label}_${run.from}_${run.to}.zip`,
          type: 'application/zip',
          body: zip([
            { name: `${name}.csv`, body: batch },
            ...run.rows.map((row) => ({
              name: `documents/${row.document_number}.pdf`,
              body: `%PDF-1.7\n% Synthetic invoice ${row.document_number}\n%%EOF\n`,
            })),
          ]),
        },
      };
    },
  };
}

/** A seeded run: last month, created on the 3rd of this month. */
export function earlierRun({ id, side, rows, actor, settings, extra = {} }) {
  const now = new Date();
  const first = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
  );
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const created = new Date(
    Math.min(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 3, 9, 40),
      now.getTime() - 60 * 60 * 1000,
    ),
  );
  return {
    id,
    from: first.toISOString().slice(0, 10),
    to: last.toISOString().slice(0, 10),
    created_at: created.toISOString(),
    created_by: actor.id,
    created_by_name: actor.name,
    settings,
    earlier_exports: [],
    documents: rows.map(({ invoice_id, document_number, partner_name }) =>
      side === 'S'
        ? { invoice_id, document_number }
        : { invoice_id, document_number, partner_name },
    ),
    invoice_count: rows.length,
    ...extra,
    rows,
  };
}
