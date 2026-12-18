// Mail as work (erp4us#820) in the NovaMotion simulation: two mailboxes with
// purposes, conversations in both directions, the work list per purpose and
// role, assign / priority / done / delete, replies in the thread and the
// mailbox administration. Nothing leaves the machine. Synthetic only.
const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const purposes = [
  'sales',
  'purchasing',
  'invoices_in',
  'invoices_out',
  'service',
  'general',
];
const roles = {
  sales: 'sales',
  invoices_out: 'sales',
  purchasing: 'purchasing',
  invoices_in: 'purchasing',
  service: 'administrator',
  general: 'administrator',
};
const processGrant = ['documents.mail.process'];

export function mailWorkPermission(method, path) {
  if (path === '/v1/documents/mail/work') return processGrant;
  if (
    method === 'POST' &&
    /^\/v1\/documents\/mail\/[^/]+\/(assign|priority|done)$/.test(path)
  )
    return processGrant;
  if (method === 'DELETE' && /^\/v1\/documents\/mail\/[^/]+$/.test(path))
    return processGrant;
  if (/^\/v1\/documents\/mailboxes\/[^/]+\/test$/.test(path))
    return ['documents.mailbox.manage'];
  if (path.startsWith('/v1/documents/mailboxes'))
    return ['documents.mail.configure'];
  return null;
}

const po = {
  kind: 'order-purchase-order',
  id: id(40),
  number: 'PO-00000001',
};
const vector = { kind: 'partner', id: id(11), number: 'VECTOR' };
const atlas = { kind: 'partner', id: id(10), number: 'ATLAS' };
const quotation = {
  kind: 'sales-quotation',
  id: '50000000-0000-4000-8000-000000000002',
  number: 'SQ-00000001',
};
const ref = (record, source, confidence = 'high') => ({
  kind: record.kind,
  id: record.id,
  ...(record.number ? { number: record.number } : {}),
  source,
  confidence,
});
const work = (state, priority, purpose) => ({
  state,
  priority,
  purpose,
  role: roles[purpose],
});
const pdf = (file_name, size_bytes = 48211) => ({
  file_name,
  media_type: 'application/pdf',
  size_bytes,
  document_id: null,
  version: null,
  status: 'accepted',
  kind: 'pdf',
  sha256: file_name.length.toString(16).padStart(64, '0'),
});

function conversation(day) {
  const base = (number, extra) => ({
    id: id(number),
    state: 'received',
    message_id: `<m${number}@mail.example>`,
    attachments: [],
    about: null,
    command_id: null,
    size_bytes: 14200,
    attempts: 0,
    error: null,
    sent_at: null,
    references: [],
    candidates: [],
    history: [],
    ...extra,
  });
  const analysis = (type, step, purpose, role, summary, priority, lines) => ({
    type,
    ...(lines ? { lines } : {}),
    step,
    purpose,
    role,
    priority,
    summary,
    customer_order_number: null,
    source: 'model',
    model_state: 'done',
    analysed_at: day(0, '09:50:00'),
  });
  const inbound = (number, mailbox, from, subject, created_at, extra) =>
    base(number, {
      direction: 'inbound',
      from,
      to: [`${mailbox}@novamotion.example`],
      subject,
      created_at,
      mailbox_id: mailbox,
      sender_known: true,
      history: [{ at: created_at, actor_id: null, action: 'received' }],
      ...extra,
    });
  return [
    // We sent PO-00000001; the supplier confirmed in the same thread.
    base(7201, {
      direction: 'outbound',
      state: 'sent',
      message_id: '<po-00000001@novamotion.example>',
      from: 'einkauf@novamotion.example',
      to: ['einkauf@vectordrive.example'],
      subject: 'Bestellung PO-00000001',
      attachments: [pdf('PO-00000001.pdf', 24576)],
      about: { kind: po.kind, id: po.id },
      command_id: 'mock-po-00000001',
      attempts: 1,
      created_at: day(-8, '10:05:00'),
      sent_at: day(-8, '10:05:00'),
      mailbox_id: 'einkauf',
      references: [ref(po, 'sent'), ref(vector, 'sent')],
      text: 'Guten Tag,\n\nanbei erhalten Sie unsere Bestellung PO-00000001 an VectorDrive Components GmbH. Bitte bestätigen Sie die Bestellung mit Ihrem Liefertermin.\n\nMit freundlichen Grüßen\nEinkauf NovaMotion',
    }),
    inbound(
      7202,
      'einkauf',
      'einkauf@vectordrive.example',
      'AW: Bestellung PO-00000001',
      day(-1, '14:12:00'),
      {
        in_reply_to: '<po-00000001@novamotion.example>',
        attachments: [pdf('Auftragsbestaetigung-AB-2291.pdf')],
        references: [ref(po, 'thread'), ref(vector, 'sender', 'medium')],
        work: work('new', 'normal', 'purchasing'),
        analysis: analysis(
          'supplier_confirmation',
          'purchase-orders',
          'purchasing',
          'purchasing',
          'VectorDrive bestätigt PO-00000001 mit Liefertermin 08.01.2027.',
          'normal',
        ),
        purposes: ['purchasing', 'invoices_in'],
        text: 'Guten Tag,\n\nvielen Dank für Ihre Bestellung PO-00000001. Wir bestätigen 12 Stück NM-ENDPLATE zum Preis von 2,00 EUR je Stück.\nLiefertermin: KW 2, Anlieferung am 08.01.2027.\n\nDie Auftragsbestätigung AB-2291 liegt bei.\n\nMit freundlichen Grüßen\nJonas Weber\nVectorDrive Components GmbH',
      },
    ),
    // The delivery note names the purchase order: matched by number.
    inbound(
      7209,
      'einkauf',
      'versand@vectordrive.example',
      'Lieferschein LS-55190 zu PO-00000001',
      day(0, '06:58:00'),
      {
        attachments: [pdf('Lieferschein-LS-55190.pdf', 31877)],
        references: [ref(po, 'number', 'medium')],
        work: work('new', 'normal', 'purchasing'),
        analysis: analysis(
          'delivery_note',
          'goods-receipts',
          'purchasing',
          'purchasing',
          'Ware zu PO-00000001 ist unterwegs, Lieferschein LS-55190 im Anhang.',
          'normal',
        ),
        purposes: ['purchasing', 'invoices_in'],
        text: 'Guten Tag,\n\ndie Ware zu Ihrer Bestellung PO-00000001 ist heute an Sie unterwegs. Den Lieferschein LS-55190 finden Sie im Anhang.\n\nMit freundlichen Grüßen\nVersand VectorDrive',
      },
    ),
    // A customer request, matched to Atlas by the sender's address.
    inbound(
      7203,
      'vertrieb',
      'mara.lind@atlas.example',
      'Anfrage: 20 Antriebsmotoren NM-MOTOR-48',
      day(0, '08:20:00'),
      {
        references: [ref(atlas, 'sender', 'medium')],
        work: work('new', 'normal', 'sales'),
        analysis: analysis(
          'customer_request',
          'quotations',
          'sales',
          'sales',
          'Atlas bittet um ein Angebot über 20 Antriebsmotoren bis Ende Februar.',
          'normal',
          [{ quantity: 20, article: 'NM-MOTOR-48' }],
        ),
        purposes: ['sales', 'invoices_out', 'general'],
        text: 'Guten Tag,\n\nbitte senden Sie uns ein Angebot über 20 Antriebsmotoren NM-MOTOR-48, Lieferung bis Ende Februar.\n\nMit freundlichen Grüßen\nMara Lind\nAtlas Handling Technologies GmbH',
      },
    ),
    // Nobody here knows this sender.
    inbound(
      7204,
      'vertrieb',
      'k.brandt@neukunde-beispiel.example',
      'Preisanfrage Verpackungsmaschine',
      day(0, '09:47:00'),
      {
        sender_known: false,
        work: work('new', 'normal', 'sales'),
        analysis: analysis(
          'customer_request',
          'quotations',
          'sales',
          'sales',
          'Neuer Interessent fragt nach einem Angebot für die NM-PACKER.',
          'normal',
        ),
        purposes: ['sales', 'invoices_out', 'general'],
        text: 'Hallo,\n\nwir suchen eine Verpackungsmaschine für Kleinteile. Können Sie uns ein Angebot für die NM-PACKER machen?\n\nViele Grüße\nKarla Brandt',
      },
    ),
    // A payment reminder: high priority by its words.
    inbound(
      7205,
      'einkauf',
      'buchhaltung@kessler-industrie.example',
      'Zahlungserinnerung Rechnung KI-2026-0417',
      day(-2, '11:30:00'),
      {
        work: work('new', 'high', 'invoices_in'),
        purposes: ['purchasing', 'invoices_in'],
        candidates: [],
        text:
          'Guten Tag,\n\nunsere Rechnung KI-2026-0417 vom ' +
          'Monatsanfang ist seit 8 Tagen fällig. Bitte überweisen Sie den offenen Betrag oder melden Sie sich bei Rückfragen.\n\nMit freundlichen Grüßen\nKessler Industriebedarf GmbH\nBuchhaltung',
      },
    ),
    // Deleted in erp4us and moved to the mailbox trash.
    inbound(
      7206,
      'vertrieb',
      'news@fachmesse-antrieb.example',
      'Newsletter Dezember: Messe-Rabatt',
      day(-3, '05:10:00'),
      {
        work: work('deleted', 'low', 'general'),
        purposes: ['sales', 'invoices_out', 'general'],
        sender_known: false,
        trash: {
          state: 'moved',
          attempts: 1,
          error: null,
          updated_at: day(-3, '09:00:00'),
        },
        text: 'Unser Newsletter für Dezember.',
      },
    ),
    // The quotation went out; the customer asked about the delivery date.
    base(7207, {
      direction: 'outbound',
      state: 'sent',
      message_id: '<sq-00000001@novamotion.example>',
      from: 'vertrieb@novamotion.example',
      to: ['mara.lind@atlas.example'],
      subject: 'Angebot SQ-00000001',
      attachments: [pdf('SQ-00000001.pdf', 26112)],
      about: { kind: quotation.kind, id: quotation.id },
      command_id: 'mock-sq-00000001',
      attempts: 1,
      created_at: day(-6, '15:40:00'),
      sent_at: day(-6, '15:40:00'),
      mailbox_id: 'vertrieb',
      references: [ref(quotation, 'sent'), ref(atlas, 'sent')],
      text: 'Guten Tag,\n\nanbei erhalten Sie unser Angebot SQ-00000001 für Atlas Handling Technologies GmbH.\n\nBei Fragen melden Sie sich gerne.\n\nMit freundlichen Grüßen\nVertrieb NovaMotion',
    }),
    inbound(
      7208,
      'vertrieb',
      'mara.lind@atlas.example',
      'Re: Angebot SQ-00000001',
      day(-5, '09:02:00'),
      {
        in_reply_to: '<sq-00000001@novamotion.example>',
        references: [ref(quotation, 'thread'), ref(atlas, 'sender', 'medium')],
        work: work('assigned', 'normal', 'sales'),
        purposes: ['sales', 'invoices_out', 'general'],
        text: 'Hallo,\n\nkönnen Sie die 12 Motoren auch schon zum 15.01. liefern? Dann geben wir das Angebot frei.\n\nViele Grüße\nMara Lind',
      },
    ),
  ];
}

export function createMailWork(mail, today) {
  const day = (days, time) =>
    `${new Date(Date.parse(`${today}T00:00:00Z`) + days * 864e5)
      .toISOString()
      .slice(0, 10)}T${time}Z`;
  mail.push(...conversation(day));
  // The earlier received mail (erp4us#812) as work.
  const earlier = {
    [id(7001)]: {
      work: work('new', 'normal', 'purchasing'),
      references: [ref(vector, 'sender', 'medium')],
    },
    [id(7002)]: {
      work: work('assigned', 'normal', 'invoices_in'),
      references: [
        {
          kind: 'supplier-invoice',
          id: id(9102),
          number: 'VD-RE-24877',
          source: 'e_invoice',
          confidence: 'high',
        },
        ref(vector, 'sender', 'medium'),
      ],
      handoffs: [
        {
          attachment_index: 0,
          state: 'done',
          supplier_invoice_id: id(9102),
          detail: null,
          attempts: 1,
        },
      ],
    },
    [id(7003)]: { work: work('new', 'normal', 'invoices_in') },
    [id(7004)]: { work: work('done', 'normal', 'purchasing') },
    [id(7006)]: { work: work('new', 'normal', 'invoices_in') },
    [id(7007)]: { work: work('done', 'low', 'invoices_in') },
  };
  for (const entry of mail) {
    if (entry.direction !== 'inbound') continue;
    const extra = earlier[entry.id];
    if (extra) Object.assign(entry, extra);
    entry.references ??= [];
    entry.candidates ??= [];
    entry.history ??= [
      { at: entry.created_at, actor_id: null, action: 'received' },
    ];
    if (!entry.mailbox_id)
      entry.mailbox_id = entry.to.some((to) => to.startsWith('sales@'))
        ? 'vertrieb'
        : 'einkauf';
    entry.sender_known ??= true;
    if (!entry.work && entry.state === 'received')
      entry.work = work(
        entry.references.some((r) => r.kind !== 'partner') ? 'assigned' : 'new',
        'normal',
        entry.mailbox_id === 'vertrieb' ? 'sales' : 'purchasing',
      );
  }

  const mailboxes = [
    {
      id: 'vertrieb',
      name: 'Vertrieb',
      purposes: ['sales', 'invoices_out', 'general'],
      enabled: true,
      imap: {
        host: 'imap.novamotion.example',
        port: 993,
        tls: 'tls',
        user: 'vertrieb@novamotion.example',
        folder: 'INBOX',
        trash_folder: 'Trash',
        password_set: true,
      },
      smtp: {
        host: 'smtp.novamotion.example',
        port: 587,
        tls: 'starttls',
        user: 'vertrieb@novamotion.example',
        from: 'vertrieb@novamotion.example',
        password_set: true,
      },
      updated_at: day(-20, '09:00:00'),
      poll: {
        last_poll_at: day(0, '10:00:00'),
        last_success_at: day(0, '10:00:00'),
        last_error: null,
      },
    },
    {
      id: 'einkauf',
      name: 'Einkauf',
      purposes: ['purchasing', 'invoices_in'],
      enabled: true,
      imap: {
        host: 'imap.novamotion.example',
        port: 993,
        tls: 'tls',
        user: 'einkauf@novamotion.example',
        folder: 'INBOX',
        trash_folder: 'Papierkorb',
        password_set: true,
      },
      smtp: {
        host: 'smtp.novamotion.example',
        port: 587,
        tls: 'starttls',
        user: 'einkauf@novamotion.example',
        from: 'einkauf@novamotion.example',
        password_set: true,
      },
      updated_at: day(-20, '09:05:00'),
      poll: {
        last_poll_at: day(0, '10:00:00'),
        last_success_at: day(0, '09:45:00'),
        last_error: 'The inbox did not answer in time.',
      },
    },
  ];
  const entryView = ({ poll: _poll, ...box }) => box;
  const fallback = () =>
    purposes.filter(
      (purpose) =>
        !mailboxes.some((box) => box.enabled && box.purposes.includes(purpose)),
    );
  const list = () => ({
    source: 'panel',
    editable: true,
    items: mailboxes.map(entryView),
    fallback_purposes: fallback(),
  });
  const trashFailures = (box) =>
    mail.filter(
      (entry) => entry.mailbox_id === box.id && entry.trash?.state === 'failed',
    ).length;
  const status = () => {
    const first = mailboxes[0];
    const strip = ({ password_set: _p, trash_folder: _t, ...rest }) => rest;
    return {
      configured: mailboxes.length > 0,
      imap: first ? strip(first.imap) : null,
      smtp: first ? strip(first.smtp) : null,
      last_poll_at: first?.poll.last_poll_at ?? null,
      last_success_at: first?.poll.last_success_at ?? null,
      last_error: first?.poll.last_error ?? null,
      mailboxes: mailboxes.map((box) => ({
        id: box.id,
        name: box.name,
        purposes: box.purposes,
        enabled: box.enabled,
        imap: strip(box.imap),
        smtp: strip(box.smtp),
        ...box.poll,
        trash_failures: trashFailures(box),
      })),
      fallback_purposes: fallback(),
    };
  };
  const problem = (status, detail, extra = {}) => ({
    status,
    json: {
      type: 'about:blank',
      title: status === 409 ? 'Conflict' : 'Unprocessable Entity',
      status,
      detail,
      ...extra,
    },
  });
  const login = (side) =>
    side.password === 'wrong'
      ? { ok: false, error: 'The server rejected the user name or password.' }
      : { ok: true, error: null };
  const saveBox = (existing, body) => {
    const imap = body?.imap;
    const smtp = body?.smtp;
    if (
      !imap?.host ||
      !smtp?.host ||
      !imap.user ||
      !smtp.user ||
      !Array.isArray(body.purposes) ||
      !body.purposes.length ||
      !body.purposes.every((p) => purposes.includes(p)) ||
      !/^[^@\s]+@[^@\s]+$/.test(smtp.from ?? '')
    )
      return problem(422, 'The sender address is not a mail address.');
    if (
      (!imap.password && !existing?.imap.password_set) ||
      (!smtp.password && !existing?.smtp.password_set)
    )
      return problem(422, 'Both passwords are required.');
    const checks = { imap: login(imap), smtp: login(smtp) };
    if (!checks.imap.ok || !checks.smtp.ok)
      return problem(422, 'The login failed.', checks);
    const { password: _i, ...imapView } = imap;
    const { password: _s, ...smtpView } = smtp;
    const box = {
      id:
        existing?.id ??
        (body.name || smtp.from.split('@')[0])
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 40),
      name: body.name || null,
      purposes: body.purposes,
      enabled: body.enabled ?? existing?.enabled ?? true,
      imap: {
        ...imapView,
        folder: imap.folder || 'INBOX',
        trash_folder: imap.trash_folder || 'Trash',
        password_set: true,
      },
      smtp: { ...smtpView, password_set: true },
      updated_at: new Date().toISOString(),
      poll: existing?.poll ?? {
        last_poll_at: null,
        last_success_at: null,
        last_error: null,
      },
    };
    if (existing) mailboxes[mailboxes.indexOf(existing)] = box;
    else {
      if (mailboxes.some((other) => other.id === box.id)) box.id += '-2';
      mailboxes.push(box);
    }
    return { status: existing ? 200 : 201, json: entryView(box) };
  };

  const view = ({ text: _text, ...entry }) => entry;
  const touch = (entry, action, detail) => {
    entry.history = [
      ...(entry.history ?? []),
      {
        at: new Date().toISOString(),
        actor_id: '77ced91e-b988-4121-a4ed-f77055df87f5',
        action,
        ...(detail ? { detail } : {}),
      },
    ];
  };
  const byPath = (path, suffix = '') =>
    new RegExp(`^/v1/documents/mail/([^/]+)${suffix}$`).exec(path);

  return (method, path, query, body) => {
    if (path === '/v1/documents/mailbox' && method === 'GET')
      return { status: 200, json: status() };
    if (path === '/v1/documents/mailboxes') {
      if (method === 'GET') return { status: 200, json: list() };
      if (method === 'POST') {
        if (mailboxes.length >= 20)
          return problem(409, 'A company has at most 20 mailboxes.');
        return saveBox(null, body);
      }
    }
    const box =
      /^\/v1\/documents\/mailboxes\/([^/]+)(?:\/(enable|disable|test))?$/.exec(
        path,
      );
    if (box) {
      const found = mailboxes.find((entry) => entry.id === box[1]);
      if (!found) return { status: 404, json: { error: 'not_found' } };
      if (box[2] === 'test')
        return {
          status: 200,
          json: {
            imap: found.poll.last_error
              ? { ok: false, error: found.poll.last_error }
              : { ok: true, error: null },
            smtp: { ok: true, error: null },
          },
        };
      if (box[2]) {
        found.enabled = box[2] === 'enable';
        return { status: 200, json: entryView(found) };
      }
      if (method === 'PUT') return saveBox(found, body);
      if (method === 'DELETE') {
        mailboxes.splice(mailboxes.indexOf(found), 1);
        return { status: 204 };
      }
    }
    if (method === 'GET' && path === '/v1/documents/mail/work') {
      const state = query.get('state') ?? 'new';
      const purpose = query.get('purpose');
      const role = query.get('role');
      const rank = { high: 0, normal: 1, low: 2 };
      const items = mail
        .filter(
          (entry) =>
            entry.direction === 'inbound' &&
            entry.work?.state === state &&
            (!purpose || entry.work.purpose === purpose) &&
            (!role || entry.work.role === role),
        )
        .sort(
          (a, b) =>
            rank[a.work.priority] - rank[b.work.priority] ||
            a.created_at.localeCompare(b.created_at),
        )
        .slice(0, Number(query.get('limit') ?? 50))
        .map(view);
      const counts = purposes
        .map((entry) => {
          const fresh = mail.filter(
            (item) =>
              item.direction === 'inbound' &&
              item.work?.state === 'new' &&
              item.work.purpose === entry,
          );
          return {
            purpose: entry,
            role: roles[entry],
            new: fresh.length,
            high: fresh.filter((item) => item.work.priority === 'high').length,
          };
        })
        .filter((entry) => entry.new);
      return { status: 200, json: { items, counts } };
    }
    if (
      method === 'GET' &&
      path === '/v1/documents/mail' &&
      (query.has('reference') ||
        query.has('number') ||
        query.has('include_deleted') ||
        query.get('direction') === 'inbound')
    ) {
      const reference = query.get('reference');
      const number = query.get('number');
      const direction = query.get('direction');
      const before = query.get('before');
      const deleted = query.get('include_deleted') === 'true';
      const belongs = (entry) =>
        (!reference && !number) ||
        (reference &&
          ((entry.about &&
            `${entry.about.kind}:${entry.about.id}` === reference) ||
            (entry.references ?? []).some(
              (item) => `${item.kind}:${item.id}` === reference,
            ))) ||
        (number &&
          [...(entry.references ?? []), ...(entry.candidates ?? [])].some(
            (item) => item.number === number,
          ));
      return {
        status: 200,
        json: {
          items: mail
            .filter(
              (entry) =>
                belongs(entry) &&
                (!direction || entry.direction === direction) &&
                (!before || entry.created_at < before) &&
                (deleted || entry.work?.state !== 'deleted'),
            )
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, Number(query.get('limit') ?? 50))
            .map(view),
        },
      };
    }
    const action = byPath(path, '/(assign|priority|done)');
    if (method === 'POST' && action) {
      const entry = mail.find((item) => item.id === action[1]);
      if (!entry) return { status: 404, json: { error: 'not_found' } };
      if (entry.direction !== 'inbound')
        return problem(422, 'Not a received mail');
      if (entry.work?.state === 'deleted')
        return problem(409, 'The mail was deleted');
      if (action[2] === 'priority') {
        if (!['high', 'normal', 'low'].includes(body?.priority))
          return problem(422, 'Invalid priority');
        entry.work.priority = body.priority;
        touch(entry, 'priority', body.priority);
      } else if (action[2] === 'done') {
        if (entry.work.state !== 'done') {
          entry.work.state = 'done';
          touch(entry, 'done');
        }
      } else {
        const added = (body?.references ?? []).map((item) => ({
          kind: item.kind,
          id: item.id,
          ...(item.number ? { number: item.number } : {}),
          source: 'person',
          confidence: 'high',
        }));
        if (body?.partner)
          added.push({
            kind: 'partner',
            id: body.partner,
            source: 'person',
            confidence: 'high',
          });
        if (!added.length && !body?.purpose)
          return problem(422, 'Nothing to assign');
        entry.references = [
          ...added,
          ...entry.references.filter(
            (item) =>
              !added.some(
                (next) => next.kind === item.kind && next.id === item.id,
              ),
          ),
        ];
        entry.candidates = (entry.candidates ?? []).filter(
          (item) =>
            !added.some((next) => next.number && next.number === item.number),
        );
        const first = added.find((item) => item.kind !== 'partner');
        const purpose =
          body?.purpose ??
          (first?.kind === 'order-purchase-order'
            ? 'purchasing'
            : first?.kind?.startsWith('sales-')
              ? 'sales'
              : entry.work.purpose);
        entry.work.purpose = purpose;
        entry.work.role = roles[purpose];
        if (entry.work.state === 'new') entry.work.state = 'assigned';
        if (body?.partner) entry.sender_known = true;
        touch(
          entry,
          'assigned',
          added.map((item) => item.number ?? item.kind).join(', '),
        );
      }
      return { status: 200, json: entry };
    }
    const one = byPath(path);
    if (method === 'DELETE' && one) {
      const entry = mail.find((item) => item.id === one[1]);
      if (!entry) return { status: 404, json: { error: 'not_found' } };
      if (entry.direction !== 'inbound')
        return problem(422, 'Not a received mail');
      if ((entry.handoffs ?? []).some((item) => item.supplier_invoice_id))
        return problem(
          409,
          'A supplier invoice was created from this mail; mark it done.',
        );
      if (entry.work?.state !== 'deleted') {
        entry.work.state = 'deleted';
        entry.attachments = entry.attachments.map((item) =>
          item.status === 'accepted' ? { ...item, removed: true } : item,
        );
        entry.trash = {
          state: 'pending',
          attempts: 0,
          error: null,
          updated_at: new Date().toISOString(),
        };
        touch(entry, 'deleted');
      }
      return { status: 200, json: entry };
    }
    if (
      method === 'POST' &&
      path === '/v1/documents/mail/outbound' &&
      body?.reply_to
    ) {
      const repeated = mail.find(
        (entry) => entry.command_id === body.command_id,
      );
      if (repeated) return { status: 200, json: view(repeated) };
      const original = mail.find((entry) => entry.id === body.reply_to);
      if (!original || original.direction !== 'inbound')
        return problem(422, 'reply_to is not a received mail');
      if (
        !Array.isArray(body.to) ||
        !body.to.length ||
        !body.subject ||
        !body.text
      )
        return problem(422, 'Invalid recipients, subject or text');
      const from =
        mailboxes.find((entry) => entry.id === original.mailbox_id)?.smtp
          .from ?? mailboxes[0]?.smtp.from;
      if (!from) return problem(409, 'No mailbox is configured');
      const subject = /^(re|aw):/i.test(body.subject.trim())
        ? body.subject.trim()
        : `Re: ${body.subject.trim()}`;
      const now = new Date().toISOString();
      const sent = {
        id: id(7300 + mail.length),
        direction: 'outbound',
        state: 'sent',
        message_id: `<${body.command_id}@novamotion.example>`,
        from,
        to: body.to.map((entry) => entry.toLowerCase()),
        subject,
        attachments: [],
        about: null,
        command_id: body.command_id,
        size_bytes: 2048,
        attempts: 1,
        error: null,
        created_at: now,
        sent_at: now,
        mailbox_id: original.mailbox_id,
        in_reply_to: original.message_id,
        reply_to_mail: original.id,
        references: (original.references ?? []).map((item) => ({
          ...item,
          source: 'sent',
          confidence: 'high',
        })),
        text: body.text,
      };
      mail.unshift(sent);
      touch(original, 'replied');
      return { status: 201, json: view(sent) };
    }
    return null;
  };
}
