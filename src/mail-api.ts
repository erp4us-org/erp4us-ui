import { ownerRead, ownerRequest, ownerWrite } from './owner-client';
import { readBoundedJson } from './bounded-json';

// The company mailbox in Documents (erp4us#727): IMAP inbox and SMTP account
// as the operator configured them, the connection test, the stored mail and
// sending a printable record (erp4us#728 quotation, erp4us#734 purchase
// order). Passwords never reach the browser.
export const mailGrants = {
  read: 'documents.mail.read',
  send: 'documents.mail.send',
  manage: 'documents.mailbox.manage',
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
export type MailCheck = { ok: boolean; error: string | null };

export type Mail = NonNullable<ReturnType<typeof decodeMail>>;
function decodeMail(value: unknown) {
  if (
    !object(value) ||
    !text(value['id'], 64) ||
    !['inbound', 'outbound'].includes(value['direction'] as string) ||
    !['received', 'sending', 'sent', 'failed'].includes(
      value['state'] as string,
    ) ||
    !text(value['from'], 320) ||
    !Array.isArray(value['to']) ||
    !value['to'].every((entry) => text(entry, 320)) ||
    !text(value['subject'], 1000) ||
    !optional(value['error'], text) ||
    !instant(value['created_at']) ||
    !optional(value['sent_at'], instant)
  )
    return null;
  return {
    id: value['id'],
    direction: value['direction'] as 'inbound' | 'outbound',
    state: value['state'] as 'received' | 'sending' | 'sent' | 'failed',
    from: value['from'],
    to: value['to'] as string[],
    subject: value['subject'],
    error: value['error'] as string | null,
    createdAt: value['created_at'],
    sentAt: value['sent_at'] as string | null,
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
  filter: { address?: string; about?: { kind: string; id: string } },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ limit: '10' });
  if (filter.address) query.set('address', filter.address);
  if (filter.about)
    query.set('about', `${filter.about.kind}:${filter.about.id}`);
  return ownerRead(`${root}/mail?${query}`, { headers, signal }, (body) => {
    if (!object(body) || !Array.isArray(body['items'])) return null;
    const items = body['items'].slice(0, 100).map(decodeMail);
    return items.every(Boolean) ? (items as Mail[]) : null;
  });
}

/** A printable record that can be mailed with its owner's PDF. */
export type MailRecord = {
  kind: 'sales-quotation' | 'order-purchase-order';
  id: string;
};

/** Sends a plain-text mail with the record's PDF from the company account. */
export function sendRecordMail(
  commandId: string,
  record: MailRecord,
  mail: { to: string; subject: string; text: string },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerWrite(
    `${root}/mail/outbound`,
    {
      command_id: commandId,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      attachments: [record],
      about: record,
    },
    { headers, signal, timeout: 45000 },
    decodeMail,
  );
}

/** The short fixed text Registry also proposes, in the partner's language. */
export function mailTemplate(
  kind: MailRecord['kind'],
  language: string,
  number: string,
  name: string,
) {
  const de = language === 'de';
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
