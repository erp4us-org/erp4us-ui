import { ownerRead, ownerRequest, ownerWrite } from './owner-client';
import { readBoundedJson } from './bounded-json';

// The company mailbox in Documents (erp4us#727): IMAP inbox and SMTP account
// as the operator configured them, the connection test, the stored mail and
// sending a printable record (erp4us#728 quotation, erp4us#734 purchase
// order). Administrators can set the mailbox here; passwords are write-only
// and never reach the browser.
export const mailGrants = {
  read: 'documents.mail.read',
  send: 'documents.mail.send',
  manage: 'documents.mailbox.manage',
  configure: 'documents.mail.configure',
} as const;
export const mailRoute = '/administration/mail';

const root = '/v1/documents';
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max = 1000): value is string =>
  typeof value === 'string' && value.length <= max;
const instant = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 40 &&
  !Number.isNaN(Date.parse(value));
const optional = <T>(value: unknown, check: (v: unknown) => v is T) =>
  value === null || check(value);

/** The first plain mail address in a free-text contact such as
 * "Erika Muster, einkauf@kunde.example", as Registry finds it. */
export function mailAddress(contact: string): string | null {
  for (const raw of contact.split(/[\s,;<>()]+/)) {
    const word = raw.replace(/^[.:"']+|[.:"']+$/g, '');
    const at = word.indexOf('@');
    if (at < 1) continue;
    const domain = word.slice(at + 1);
    if (
      domain.includes('.') &&
      !domain.includes('@') &&
      !domain.startsWith('.') &&
      !domain.endsWith('.') &&
      word.length <= 254 &&
      /^[A-Za-z0-9@._+-]+$/.test(word)
    )
      return word;
  }
  return null;
}

function decodeEndpoint(value: unknown) {
  if (value === null) return null;
  if (
    !object(value) ||
    !text(value['host'], 255) ||
    !Number.isInteger(value['port']) ||
    !['tls', 'starttls', 'none'].includes(value['tls'] as string) ||
    !text(value['user'], 320) ||
    (value['folder'] !== undefined && !text(value['folder'], 255)) ||
    (value['from'] !== undefined && !text(value['from'], 320))
  )
    return undefined;
  return {
    host: value['host'],
    port: value['port'] as number,
    tls: value['tls'] as 'tls' | 'starttls' | 'none',
    user: value['user'],
    folder: (value['folder'] as string | undefined) ?? null,
    from: (value['from'] as string | undefined) ?? null,
  };
}
export type MailEndpoint = NonNullable<ReturnType<typeof decodeEndpoint>>;

export type Mailbox = NonNullable<ReturnType<typeof decodeMailbox>>;
function decodeMailbox(value: unknown) {
  if (!object(value) || typeof value['configured'] !== 'boolean') return null;
  const imap = decodeEndpoint(value['imap']);
  const smtp = decodeEndpoint(value['smtp']);
  if (
    imap === undefined ||
    smtp === undefined ||
    !optional(value['last_poll_at'], instant) ||
    !optional(value['last_success_at'], instant) ||
    !optional(value['last_error'], text)
  )
    return null;
  return {
    configured: value['configured'],
    imap,
    smtp,
    lastPollAt: value['last_poll_at'] as string | null,
    lastSuccessAt: value['last_success_at'] as string | null,
    lastError: value['last_error'] as string | null,
  };
}

const check = (value: unknown) =>
  object(value) &&
  typeof value['ok'] === 'boolean' &&
  optional(value['error'], text)
    ? { ok: value['ok'], error: value['error'] as string | null }
    : null;

export type MailboxTest = { imap: MailCheck; smtp: MailCheck };
export type MailSecurity = 'tls' | 'starttls' | 'none';

function decodeSettingsEndpoint(value: unknown) {
  const endpoint = decodeEndpoint(value);
  if (endpoint === null) return null;
  if (
    endpoint === undefined ||
    !object(value) ||
    typeof value['password_set'] !== 'boolean'
  )
    return undefined;
  return { ...endpoint, passwordSet: value['password_set'] };
}
export type MailSettingsEndpoint = NonNullable<
  ReturnType<typeof decodeSettingsEndpoint>
>;

export type MailSettings = NonNullable<ReturnType<typeof decodeSettings>>;
function decodeSettings(value: unknown) {
  if (
    !object(value) ||
    !['file', 'panel', 'none'].includes(value['source'] as string) ||
    typeof value['editable'] !== 'boolean' ||
    !optional(value['updated_at'], instant)
  )
    return null;
  const imap = decodeSettingsEndpoint(value['imap']);
  const smtp = decodeSettingsEndpoint(value['smtp']);
  if (imap === undefined || smtp === undefined) return null;
  return {
    source: value['source'] as 'file' | 'panel' | 'none',
    editable: value['editable'],
    imap,
    smtp,
    updatedAt: value['updated_at'] as string | null,
  };
}

/** What a person enters; a password left out keeps the stored one. */
export type MailSettingsInput = {
  imap: {
    host: string;
    port: number;
    tls: MailSecurity;
    user: string;
    password?: string;
    folder: string;
  };
  smtp: {
    host: string;
    port: number;
    tls: MailSecurity;
    user: string;
    password?: string;
    from: string;
  };
};

export type MailSettingsWrite<T> =
  | { kind: 'ok'; value: T }
  | {
      kind: 'refused';
      detail: string | null;
      imap: MailCheck | null;
      smtp: MailCheck | null;
    }
  | { kind: 'denied' | 'conflict' | 'unavailable'; detail: string | null };

/** The owner's plain-words problem, with the per-side checks of a refused save. */
async function settingsFailure(
  response: Response,
): Promise<MailSettingsWrite<never>> {
  const body = await readBoundedJson(response, 16384).catch(() => null);
  const detail =
    object(body) && text(body['detail'], 1000) ? body['detail'] : null;
  if (response.status === 401 || response.status === 403)
    return { kind: 'denied', detail: null };
  if (response.status === 409) return { kind: 'conflict', detail };
  if (response.status === 422)
    return {
      kind: 'refused',
      detail,
      imap: object(body) ? check(body['imap']) : null,
      smtp: object(body) ? check(body['smtp']) : null,
    };
  return { kind: 'unavailable', detail: null };
}

export function readMailSettings(
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${root}/mailbox/settings`,
    { headers, signal },
    decodeSettings,
  );
}

/** Logs in to both servers with the new settings; saved only if both work. */
export async function saveMailSettings(
  input: MailSettingsInput,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<MailSettingsWrite<MailSettings>> {
  try {
    const response = await ownerRequest(
      `${root}/mailbox/settings`,
      { headers, signal, timeout: 150000, method: 'PUT' },
      input,
    );
    if (!response.ok) return await settingsFailure(response);
    const value = decodeSettings(await readBoundedJson(response, 16384));
    return value
      ? { kind: 'ok', value }
      : { kind: 'unavailable', detail: null };
  } catch {
    return { kind: 'unavailable', detail: null };
  }
}

/** Switches the mailbox set here off; stored mail stays. */
export async function removeMailSettings(
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<MailSettingsWrite<null>> {
  try {
    const response = await ownerRequest(`${root}/mailbox/settings`, {
      headers,
      signal,
      method: 'DELETE',
    });
    if (!response.ok) return await settingsFailure(response);
    return { kind: 'ok', value: null };
  } catch {
    return { kind: 'unavailable', detail: null };
  }
}
export type MailCheck = { ok: boolean; error: string | null };

export type MailAttachment = NonNullable<ReturnType<typeof decodeAttachment>>;
function decodeAttachment(value: unknown) {
  if (
    !object(value) ||
    !text(value['file_name'], 1000) ||
    !text(value['media_type'], 255) ||
    typeof value['size_bytes'] !== 'number' ||
    !Number.isSafeInteger(value['size_bytes']) ||
    value['size_bytes'] < 0 ||
    (value['status'] !== undefined &&
      !['accepted', 'skipped'].includes(value['status'] as string)) ||
    (value['kind'] !== undefined && !text(value['kind'], 40)) ||
    (value['reason'] !== undefined && !text(value['reason']))
  )
    return null;
  return {
    fileName: value['file_name'],
    mediaType: value['media_type'],
    size: value['size_bytes'] as number,
    status: (value['status'] as 'accepted' | 'skipped' | undefined) ?? null,
    kind: (value['kind'] as string | undefined) ?? null,
    reason: (value['reason'] as string | undefined) ?? null,
  };
}

export type MailState = 'received' | 'skipped' | 'sending' | 'sent' | 'failed';
export type Mail = NonNullable<ReturnType<typeof decodeMail>>;
function decodeMail(value: unknown) {
  if (
    !object(value) ||
    !text(value['id'], 64) ||
    !['inbound', 'outbound'].includes(value['direction'] as string) ||
    !['received', 'skipped', 'sending', 'sent', 'failed'].includes(
      value['state'] as string,
    ) ||
    !text(value['from'], 320) ||
    !Array.isArray(value['to']) ||
    !value['to'].every((entry) => text(entry, 320)) ||
    !text(value['subject'], 1000) ||
    !optional(value['error'], text) ||
    !instant(value['created_at']) ||
    !optional(value['sent_at'], instant) ||
    (value['reason'] !== undefined && !text(value['reason'])) ||
    // At most 16 KiB of text; characters may take several bytes.
    (value['text'] !== undefined && !text(value['text'], 16384))
  )
    return null;
  const attachments = Array.isArray(value['attachments'])
    ? value['attachments'].slice(0, 100).map(decodeAttachment)
    : [];
  if (!attachments.every(Boolean)) return null;
  return {
    id: value['id'],
    direction: value['direction'] as 'inbound' | 'outbound',
    state: value['state'] as MailState,
    from: value['from'],
    to: value['to'] as string[],
    subject: value['subject'],
    error: value['error'] as string | null,
    createdAt: value['created_at'],
    sentAt: value['sent_at'] as string | null,
    size: typeof value['size_bytes'] === 'number' ? value['size_bytes'] : null,
    attachments: attachments as MailAttachment[],
    reason: (value['reason'] as string | undefined) ?? null,
    text: (value['text'] as string | undefined) ?? null,
  };
}

export function readMailbox(
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(`${root}/mailbox`, { headers, signal }, decodeMailbox);
}

/** Logs in to IMAP and authenticates at SMTP without sending. */
export async function testMailbox(
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<
  | { kind: 'ok'; value: MailboxTest }
  | { kind: 'denied' | 'unconfigured' | 'unavailable' }
> {
  try {
    const response = await ownerRequest(
      `${root}/mailbox/test`,
      { headers, signal, timeout: 30000, method: 'POST' },
      {},
    );
    if (response.status === 401 || response.status === 403)
      return { kind: 'denied' };
    if (response.status === 409) return { kind: 'unconfigured' };
    if (!response.ok) return { kind: 'unavailable' };
    const body = await readBoundedJson(response, 16384);
    const imap = object(body) ? check(body['imap']) : null;
    const smtp = object(body) ? check(body['smtp']) : null;
    return imap && smtp
      ? { kind: 'ok', value: { imap, smtp } }
      : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

export function listMail(
  filter: {
    address?: string;
    about?: { kind: string; id: string };
    // Both directions: the conversation at one record (documents-v1 1.9).
    reference?: { kind: string; id: string };
  },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ limit: '10' });
  if (filter.address) query.set('address', filter.address);
  if (filter.about)
    query.set('about', `${filter.about.kind}:${filter.about.id}`);
  if (filter.reference)
    query.set('reference', `${filter.reference.kind}:${filter.reference.id}`);
  return ownerRead(`${root}/mail?${query}`, { headers, signal }, (body) => {
    if (!object(body) || !Array.isArray(body['items'])) return null;
    const items = body['items'].slice(0, 100).map(decodeMail);
    return items.every(Boolean) ? (items as Mail[]) : null;
  });
}

export const inboundMailRoute = '/documents/mail';
export const inboundMailPageSize = 50;

/** Received mail, newest first; `before` is the last item's created_at. */
export function listInboundMail(
  headers: Record<string, string>,
  signal: AbortSignal,
  before?: string,
) {
  const query = new URLSearchParams({
    direction: 'inbound',
    limit: String(inboundMailPageSize),
  });
  if (before) query.set('before', before);
  return ownerRead(
    `${root}/mail?${query}`,
    { headers, signal, limit: 2 * 1024 * 1024 },
    (body) => {
      if (!object(body) || !Array.isArray(body['items'])) return null;
      const items = body['items'].slice(0, 100).map(decodeMail);
      return items.every(Boolean) ? (items as Mail[]) : null;
    },
  );
}

/** One stored message with its plain text. */
export function readMail(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${root}/mail/${encodeURIComponent(id)}`,
    { headers, signal, limit: 256 * 1024 },
    decodeMail,
  );
}

export const mailAttachmentPath = (id: string, index: number) =>
  `${root}/mail/${encodeURIComponent(id)}/attachments/${index}`;

/** A printable record that can be mailed with its owner's PDF. */
export type MailRecord = {
  kind:
    | 'sales-quotation'
    | 'sales-invoice'
    | 'sales-order'
    | 'order-purchase-order';
  id: string;
};
/** The letter a mail carries: a record's own PDF, or a delivery note. */
export type MailLetter = MailRecord['kind'] | 'delivery-note';
/** What a mailbox is for; Documents picks the sending mailbox by it. */
export type MailPurpose =
  | 'sales'
  | 'purchasing'
  | 'invoices_in'
  | 'invoices_out'
  | 'service'
  | 'general';
/** Another record the mail is about, such as the customer. */
export type MailReference = { kind: string; id: string; number?: string };
/** A file the record's owner prints for the mail (documents-v1 1.10):
 * the PDF, a sales invoice's EN 16931 XML, or the delivery note of an
 * order's shipment. */
export type MailPrint =
  | (MailRecord & { print?: 'pdf' })
  | { kind: 'sales-invoice'; id: string; print: 'xml' }
  | {
      kind: 'sales-order';
      id: string;
      print: 'delivery-note';
      shipment_id: string;
    };

/** Sends a plain-text mail with the record's PDF from the company account. */
export function sendRecordMail(
  commandId: string,
  record: MailRecord,
  mail: { to: string; subject: string; text: string },
  headers: Record<string, string>,
  signal: AbortSignal,
  // Stored Documents versions sent along, such as the drawings of the
  // ordered article versions (erp4us#753).
  files: { document_id: string; version: number }[] = [],
  // Since documents-v1 1.9 (erp4us#822): the mailbox purpose and the
  // records the mail belongs to. The printed files, the record's PDF by
  // default.
  thread: {
    purpose?: MailPurpose | null;
    references?: MailReference[];
    prints?: MailPrint[];
  } = {},
) {
  return ownerWrite(
    `${root}/mail/outbound`,
    {
      command_id: commandId,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      attachments: [...(thread.prints ?? [record]), ...files],
      about: record,
      ...(thread.purpose ? { purpose: thread.purpose } : {}),
      ...(thread.references?.length
        ? { references: thread.references.slice(0, 10) }
        : {}),
    },
    { headers, signal, timeout: 45000 },
    decodeMail,
  );
}

/** The short fixed text Registry also proposes, in the partner's language. */
export function mailTemplate(
  kind: MailLetter,
  language: string,
  number: string,
  name: string,
) {
  const de = language === 'de';
  if (kind === 'sales-order')
    return de
      ? {
          subject: `Auftragsbestätigung ${number}`,
          text: `Guten Tag,\n\nvielen Dank für Ihren Auftrag. Anbei erhalten Sie unsere Auftragsbestätigung ${number} für ${name}.\n\nBei Fragen melden Sie sich gerne.\n\nMit freundlichen Grüßen\n`,
        }
      : {
          subject: `Order confirmation ${number}`,
          text: `Hello,\n\nthank you for your order. Please find attached our order confirmation ${number} for ${name}.\n\nDo not hesitate to contact us with any questions.\n\nKind regards\n`,
        };
  if (kind === 'delivery-note')
    return de
      ? {
          subject: `Lieferschein ${number}`,
          text: `Guten Tag,\n\nanbei erhalten Sie den Lieferschein ${number} für ${name}.\n\nBei Fragen melden Sie sich gerne.\n\nMit freundlichen Grüßen\n`,
        }
      : {
          subject: `Delivery note ${number}`,
          text: `Hello,\n\nplease find attached delivery note ${number} for ${name}.\n\nDo not hesitate to contact us with any questions.\n\nKind regards\n`,
        };
  if (kind === 'sales-invoice')
    return de
      ? {
          subject: `Rechnung ${number}`,
          text: `Guten Tag,\n\nanbei erhalten Sie unsere Rechnung ${number} für ${name}.\n\nBei Fragen melden Sie sich gerne.\n\nMit freundlichen Grüßen\n`,
        }
      : {
          subject: `Invoice ${number}`,
          text: `Hello,\n\nplease find attached our invoice ${number} for ${name}.\n\nDo not hesitate to contact us with any questions.\n\nKind regards\n`,
        };
  if (kind === 'sales-quotation')
    return de
      ? {
          subject: `Angebot ${number}`,
          text: `Guten Tag,\n\nanbei erhalten Sie unser Angebot ${number} für ${name}.\n\nBei Fragen melden Sie sich gerne.\n\nMit freundlichen Grüßen\n`,
        }
      : {
          subject: `Quotation ${number}`,
          text: `Hello,\n\nplease find attached our quotation ${number} for ${name}.\n\nDo not hesitate to contact us with any questions.\n\nKind regards\n`,
        };
  return de
    ? {
        subject: `Bestellung ${number}`,
        text: `Guten Tag,\n\nanbei erhalten Sie unsere Bestellung ${number} an ${name}. Bitte bestätigen Sie die Bestellung mit Ihrem Liefertermin.\n\nMit freundlichen Grüßen\n`,
      }
    : {
        subject: `Purchase order ${number}`,
        text: `Hello,\n\nplease find attached our purchase order ${number} to ${name}. Please confirm it with your delivery date.\n\nKind regards\n`,
      };
}
