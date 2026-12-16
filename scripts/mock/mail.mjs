// The company mailbox (erp4us#727) in the NovaMotion simulation: status,
// connection test, stored mail and sending a printable record. Nothing
// leaves the machine. Synthetic only.
export const mailPermissions = [
  'documents.mail.read',
  'documents.mail.send',
  'documents.mailbox.manage',
];

export function mailPermission(method, path) {
  if (path === '/v1/documents/mailbox/test')
    return ['documents.mailbox.manage'];
  if (path === '/v1/documents/mail/outbound') return ['documents.mail.send'];
  if (path === '/v1/documents/mailbox' || path.startsWith('/v1/documents/mail'))
    return method === 'GET' ? ['documents.mail.read'] : null;
  return null;
}

export function createMailScenario(today) {
  const mail = [
    {
      id: '00000000-0000-4000-8000-000000007001',
      direction: 'inbound',
      state: 'received',
      message_id: '<offer-77@vectordrive.example>',
      from: 'einkauf@vectordrive.example',
      to: ['purchasing@novamotion.example'],
      subject: 'Order confirmation AB-2291',
      attachments: [],
      about: null,
      command_id: null,
      size_bytes: 4120,
      attempts: 0,
      error: null,
      created_at: `${today}T07:42:00Z`,
      sent_at: null,
    },
  ];
  const mailbox = {
    configured: true,
    imap: {
      host: 'imap.novamotion.example',
      port: 993,
      tls: 'tls',
      user: 'purchasing@novamotion.example',
      folder: 'INBOX',
    },
    smtp: {
      host: 'smtp.novamotion.example',
      port: 587,
      tls: 'starttls',
      user: 'purchasing@novamotion.example',
      from: 'purchasing@novamotion.example',
    },
    last_poll_at: `${today}T08:00:00Z`,
    last_success_at: `${today}T08:00:00Z`,
    last_error: null,
  };
  return (method, path, query, body) => {
    if (path === '/v1/documents/mailbox') return { status: 200, json: mailbox };
    if (path === '/v1/documents/mailbox/test')
      return {
        status: 200,
        json: {
          imap: { ok: true, error: null },
          smtp: {
            ok: false,
            error: 'The SMTP server refused the user name or password.',
          },
        },
      };
    if (method === 'GET' && path === '/v1/documents/mail') {
      const address = query.get('address')?.toLowerCase();
      const about = query.get('about');
      return {
        status: 200,
        json: {
          items: mail.filter(
            (entry) =>
              (!address ||
                entry.from === address ||
                entry.to.includes(address)) &&
              (!about ||
                (entry.about &&
                  `${entry.about.kind}:${entry.about.id}` === about)),
          ),
        },
      };
    }
    if (method === 'POST' && path === '/v1/documents/mail/outbound') {
      const repeated = mail.find(
        (entry) => entry.command_id === body?.command_id,
      );
      if (repeated) return { status: 200, json: repeated };
      if (
        !Array.isArray(body?.to) ||
        !body.to.length ||
        !body.subject ||
        !body.text
      )
        return { status: 422, json: { error: 'invalid_mail' } };
      const sent = {
        id: `00000000-0000-4000-8000-${String(7100 + mail.length).padStart(12, '0')}`,
        direction: 'outbound',
        state: 'sent',
        message_id: `<${body.command_id}@novamotion.example>`,
        from: mailbox.smtp.from,
        to: body.to.map((entry) => entry.toLowerCase()),
        subject: body.subject,
        attachments: [],
        about: body.about ?? null,
        command_id: body.command_id,
        size_bytes: 2048,
        attempts: 1,
        error: null,
        created_at: new Date().toISOString(),
        sent_at: new Date().toISOString(),
      };
      mail.unshift(sent);
      return { status: 201, json: sent };
    }
    return { status: 404, json: { error: 'simulation_record_missing' } };
  };
}
