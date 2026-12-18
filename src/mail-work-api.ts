import { readBoundedJson } from './bounded-json';
import {
  ownerRead,
  ownerRequest,
  ownerWrite,
  type OwnerWrite,
} from './owner-client';

// Mail as work in the process steps (erp4us#820, documents-v1 1.9):
// the conversation at a record, the "new by mail" lists of a step,
// assign / priority / done / delete, replies in the thread, and the
// company's mailboxes with their purposes. Mail content is the sender's
// data and is only ever shown as plain text.
export const mailWorkGrants = {
  read: 'documents.mail.read',
  process: 'documents.mail.process',
  send: 'documents.mail.send',
  configure: 'documents.mail.configure',
  manage: 'documents.mailbox.manage',
} as const;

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
  value === null || value === undefined || check(value);
const oneOf = <T extends string>(value: unknown, values: readonly T[]) =>
  typeof value === 'string' && (values as readonly string[]).includes(value)
    ? (value as T)
    : null;

export const mailPurposes = [
  'sales',
  'purchasing',
  'invoices_in',
  'invoices_out',
  'service',
  'general',
] as const;
export type MailPurpose = (typeof mailPurposes)[number];
export type MailPriority = 'high' | 'normal' | 'low';
export type MailWorkState = 'new' | 'assigned' | 'done' | 'deleted';
export type MailRole = 'sales' | 'purchasing' | 'administrator';
export type MatchSource =
  'thread' | 'number' | 'sender' | 'person' | 'e_invoice' | 'sent';
const matchSources: readonly MatchSource[] = [
  'thread',
  'number',
  'sender',
  'person',
  'e_invoice',
  'sent',
];

/** A record a mail belongs to; `id` is null for a number not tied yet. */
export type MailRef = {
  kind: string;
  id: string | null;
  number: string | null;
  source: MatchSource;
  confidence: 'high' | 'medium' | 'low';
};
function decodeRef(value: unknown): MailRef | null {
  if (!object(value) || !text(value['kind'], 80)) return null;
  const source = oneOf(value['source'], matchSources);
  const confidence = oneOf(value['confidence'], [
    'high',
    'medium',
    'low',
  ] as const);
  if (
    !source ||
    !confidence ||
    !optional(value['id'], (v): v is string => text(v, 64)) ||
    !optional(value['number'], (v): v is string => text(v, 80))
  )
    return null;
  return {
    kind: value['kind'],
    id: (value['id'] as string | null | undefined) ?? null,
    number: (value['number'] as string | undefined) ?? null,
    source,
    confidence,
  };
}

export type WorkAttachment = {
  fileName: string;
  mediaType: string;
  size: number;
  status: 'accepted' | 'skipped' | null;
  kind: string | null;
  reason: string | null;
  removed: boolean;
};
function decodeAttachment(value: unknown): WorkAttachment | null {
  if (
    !object(value) ||
    !text(value['file_name'], 1000) ||
    !text(value['media_type'], 255) ||
    typeof value['size_bytes'] !== 'number' ||
    !Number.isSafeInteger(value['size_bytes']) ||
    value['size_bytes'] < 0
  )
    return null;
  return {
    fileName: value['file_name'],
    mediaType: value['media_type'],
    size: value['size_bytes'],
    status: oneOf(value['status'], ['accepted', 'skipped'] as const),
    kind: text(value['kind'], 40) ? value['kind'] : null,
    reason: text(value['reason']) ? value['reason'] : null,
    removed: value['removed'] === true,
  };
}

export type WorkMail = NonNullable<ReturnType<typeof decodeWorkMail>>;
export function decodeWorkMail(value: unknown) {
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
    (value['text'] !== undefined && !text(value['text'], 16384))
  )
    return null;
  const list = <T>(raw: unknown, decode: (v: unknown) => T | null) => {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) return null;
    const items = raw.slice(0, 100).map(decode);
    return items.every((item) => item !== null) ? (items as T[]) : null;
  };
  const attachments = list(value['attachments'], decodeAttachment);
  const references = list(value['references'], decodeRef);
  const candidates = list(value['candidates'], decodeRef);
  if (!attachments || !references || !candidates) return null;
  const rawWork = value['work'];
  let work: {
    state: MailWorkState;
    priority: MailPriority;
    purpose: MailPurpose;
    role: string;
  } | null = null;
  if (object(rawWork)) {
    const state = oneOf(rawWork['state'], [
      'new',
      'assigned',
      'done',
      'deleted',
    ] as const);
    const priority = oneOf(rawWork['priority'], [
      'high',
      'normal',
      'low',
    ] as const);
    const purpose = oneOf(rawWork['purpose'], mailPurposes);
    if (!state || !priority || !purpose || !text(rawWork['role'], 80))
      return null;
    work = { state, priority, purpose, role: rawWork['role'] };
  }
  const rawTrash = value['trash'];
  const trash = object(rawTrash)
    ? {
        state:
          oneOf(rawTrash['state'], [
            'pending',
            'moved',
            'not_found',
            'failed',
          ] as const) ?? 'pending',
        error: text(rawTrash['error']) ? rawTrash['error'] : null,
      }
    : null;
  const history = Array.isArray(value['history'])
    ? value['history']
        .slice(0, 100)
        .filter(
          (entry): entry is Record<string, unknown> =>
            object(entry) && instant(entry['at']) && text(entry['action'], 80),
        )
        .map((entry) => ({
          at: entry['at'] as string,
          action: entry['action'] as string,
          actorId: text(entry['actor_id'], 80) ? entry['actor_id'] : null,
          detail: text(entry['detail']) ? entry['detail'] : null,
        }))
    : [];
  const purposes = Array.isArray(value['purposes'])
    ? value['purposes']
        .map((entry) => oneOf(entry, mailPurposes))
        .filter((entry): entry is MailPurpose => !!entry)
    : [];
  const rawAnalysis = value['analysis'];
  const analysis = object(rawAnalysis)
    ? {
        type: text(rawAnalysis['type'], 40) ? rawAnalysis['type'] : 'other',
        step: text(rawAnalysis['step'], 40) ? rawAnalysis['step'] : null,
        summary: text(rawAnalysis['summary'], 240)
          ? rawAnalysis['summary']
          : null,
        source:
          oneOf(rawAnalysis['source'], ['rules', 'model'] as const) ?? 'rules',
      }
    : null;
  const handoffs = Array.isArray(value['handoffs'])
    ? value['handoffs'].filter(object).map((entry) => ({
        state: text(entry['state'], 20) ? entry['state'] : 'pending',
        supplierInvoiceId: text(entry['supplier_invoice_id'], 64)
          ? entry['supplier_invoice_id']
          : null,
      }))
    : [];
  return {
    id: value['id'],
    direction: value['direction'] as 'inbound' | 'outbound',
    state: value['state'] as
      'received' | 'skipped' | 'sending' | 'sent' | 'failed',
    messageId: text(value['message_id'], 1000) ? value['message_id'] : null,
    from: value['from'],
    to: value['to'] as string[],
    subject: value['subject'],
    error: (value['error'] as string | null | undefined) ?? null,
    createdAt: value['created_at'],
    sentAt: (value['sent_at'] as string | null | undefined) ?? null,
    attachments,
    reason: text(value['reason']) ? value['reason'] : null,
    text: (value['text'] as string | undefined) ?? null,
    mailboxId: text(value['mailbox_id'], 80) ? value['mailbox_id'] : null,
    purposes,
    inReplyTo: text(value['in_reply_to'], 1000) ? value['in_reply_to'] : null,
    replyToMail: text(value['reply_to_mail'], 64)
      ? value['reply_to_mail']
      : null,
    references,
    candidates,
    senderKnown:
      typeof value['sender_known'] === 'boolean' ? value['sender_known'] : null,
    work,
    history,
    trash,
    handoffs,
    analysis,
  };
}

const decodePage = (body: unknown) => {
  if (!object(body) || !Array.isArray(body['items'])) return null;
  const items = body['items'].slice(0, 200).map(decodeWorkMail);
  return items.every(Boolean) ? (items as WorkMail[]) : null;
};

/** The conversation at one record, both directions, newest first. */
export function readConversation(
  at: { reference: { kind: string; id: string } } | { number: string },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ limit: '50' });
  if ('reference' in at)
    query.set('reference', `${at.reference.kind}:${at.reference.id}`);
  else query.set('number', at.number);
  return ownerRead(
    `${root}/mail?${query}`,
    { headers, signal, limit: 2 * 1024 * 1024 },
    decodePage,
  );
}

/** Received mail of the company, deleted mail included, newest first. */
export function readReceived(
  headers: Record<string, string>,
  signal: AbortSignal,
  before?: string,
) {
  const query = new URLSearchParams({
    direction: 'inbound',
    include_deleted: 'true',
    limit: '50',
  });
  if (before) query.set('before', before);
  return ownerRead(
    `${root}/mail?${query}`,
    { headers, signal, limit: 2 * 1024 * 1024 },
    decodePage,
  );
}

/** One message with its plain text. */
export function readWorkMail(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${root}/mail/${encodeURIComponent(id)}`,
    { headers, signal, limit: 256 * 1024 },
    decodeWorkMail,
  );
}

export type MailCount = {
  purpose: MailPurpose;
  role: string;
  fresh: number;
  high: number;
};
export type MailWorkPage = { items: WorkMail[]; counts: MailCount[] };

/** Received mail to work on, highest priority first, then oldest. */
export function readMailWork(
  filter: {
    state?: 'new' | 'assigned' | 'done';
    purpose?: MailPurpose;
    role?: MailRole;
    limit?: number;
  },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const query = new URLSearchParams();
  if (filter.state) query.set('state', filter.state);
  if (filter.purpose) query.set('purpose', filter.purpose);
  if (filter.role) query.set('role', filter.role);
  query.set('limit', String(filter.limit ?? 50));
  return ownerRead(
    `${root}/mail/work?${query}`,
    { headers, signal, limit: 2 * 1024 * 1024 },
    (body): MailWorkPage | null => {
      const items = decodePage(body);
      if (!items || !object(body) || !Array.isArray(body['counts']))
        return null;
      const counts: MailCount[] = [];
      for (const raw of body['counts'].slice(0, 20)) {
        const purpose = object(raw)
          ? oneOf(raw['purpose'], mailPurposes)
          : null;
        if (
          !object(raw) ||
          !purpose ||
          !text(raw['role'], 80) ||
          !Number.isSafeInteger(raw['new']) ||
          !Number.isSafeInteger(raw['high'])
        )
          return null;
        counts.push({
          purpose,
          role: raw['role'],
          fresh: raw['new'] as number,
          high: raw['high'] as number,
        });
      }
      return { items, counts };
    },
  );
}

const act = (
  id: string,
  action: 'assign' | 'priority' | 'done',
  body: unknown,
  headers: Record<string, string>,
  signal: AbortSignal,
) =>
  ownerWrite(
    `${root}/mail/${encodeURIComponent(id)}/${action}`,
    body,
    { headers, signal },
    decodeWorkMail,
  );

/** Ties the mail to records and/or the sender to a partner. */
export function assignMail(
  id: string,
  assignment: {
    references?: { kind: string; id: string; number?: string }[];
    purpose?: MailPurpose;
    partner?: string;
  },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return act(id, 'assign', assignment, headers, signal);
}

export function setMailPriority(
  id: string,
  priority: MailPriority,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return act(id, 'priority', { priority }, headers, signal);
}

export function markMailDone(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return act(id, 'done', {}, headers, signal);
}

/** Hides the mail and moves it to the mailbox's trash folder. A mail that
 * created a record answers `conflict`: it can only be marked done. */
export function deleteMail(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<OwnerWrite<WorkMail>> {
  return ownerWrite(
    `${root}/mail/${encodeURIComponent(id)}`,
    undefined,
    { headers, signal, method: 'DELETE' },
    decodeWorkMail,
  );
}

/** Answers a received mail in its thread, from the mailbox it came in on. */
export function replyToMail(
  commandId: string,
  mail: { replyTo: string; to: string; subject: string; text: string },
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerWrite(
    `${root}/mail/outbound`,
    {
      command_id: commandId,
      reply_to: mail.replyTo,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
    },
    { headers, signal, timeout: 45000 },
    decodeWorkMail,
  );
}

export const mailAttachmentUrl = (id: string, index: number) =>
  `${root}/mail/${encodeURIComponent(id)}/attachments/${index}`;

// ----- Mailboxes --------------------------------------------------------

export type MailSecurity = 'tls' | 'starttls' | 'none';
const securities: readonly MailSecurity[] = ['tls', 'starttls', 'none'];

function decodeEndpoint(value: unknown) {
  if (
    !object(value) ||
    !text(value['host'], 255) ||
    !Number.isInteger(value['port']) ||
    !oneOf(value['tls'], securities) ||
    !text(value['user'], 320)
  )
    return null;
  return {
    host: value['host'],
    port: value['port'] as number,
    tls: value['tls'] as MailSecurity,
    user: value['user'],
    folder: text(value['folder'], 255) ? value['folder'] : null,
    trashFolder: text(value['trash_folder'], 255)
      ? value['trash_folder']
      : null,
    from: text(value['from'], 320) ? value['from'] : null,
    passwordSet: value['password_set'] === true,
  };
}
export type MailboxEndpoint = NonNullable<ReturnType<typeof decodeEndpoint>>;

const purposeList = (value: unknown) =>
  Array.isArray(value)
    ? value
        .map((entry) => oneOf(entry, mailPurposes))
        .filter((entry): entry is MailPurpose => !!entry)
    : null;

export type MailboxEntry = NonNullable<ReturnType<typeof decodeEntry>>;
function decodeEntry(value: unknown) {
  if (!object(value) || !text(value['id'], 80)) return null;
  const purposes = purposeList(value['purposes']);
  const imap = decodeEndpoint(value['imap']);
  const smtp = decodeEndpoint(value['smtp']);
  if (
    !purposes ||
    !imap ||
    !smtp ||
    typeof value['enabled'] !== 'boolean' ||
    !optional(value['name'], (v): v is string => text(v, 200))
  )
    return null;
  return {
    id: value['id'],
    name: (value['name'] as string | null | undefined) ?? null,
    purposes,
    enabled: value['enabled'],
    imap,
    smtp,
  };
}

export type MailboxList = {
  source: 'file' | 'panel' | 'none';
  editable: boolean;
  items: MailboxEntry[];
  fallback: MailPurpose[];
};
export function readMailboxes(
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${root}/mailboxes`,
    { headers, signal },
    (body): MailboxList | null => {
      if (!object(body) || !Array.isArray(body['items'])) return null;
      const source = oneOf(body['source'], ['file', 'panel', 'none'] as const);
      const items = body['items'].slice(0, 20).map(decodeEntry);
      const fallback = purposeList(body['fallback_purposes']);
      if (
        !source ||
        typeof body['editable'] !== 'boolean' ||
        !items.every(Boolean) ||
        !fallback
      )
        return null;
      return {
        source,
        editable: body['editable'],
        items: items as MailboxEntry[],
        fallback,
      };
    },
  );
}

/** Each mailbox's last poll as Documents reports it to every reader. */
export type MailboxPoll = {
  id: string;
  name: string | null;
  purposes: MailPurpose[];
  enabled: boolean;
  address: string | null;
  lastPollAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  trashFailures: number;
};
export function readMailboxStatus(
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return ownerRead(
    `${root}/mailbox`,
    { headers, signal },
    (
      body,
    ): {
      configured: boolean;
      mailboxes: MailboxPoll[];
      fallback: MailPurpose[];
    } | null => {
      if (!object(body) || typeof body['configured'] !== 'boolean') return null;
      const mailboxes: MailboxPoll[] = [];
      for (const raw of Array.isArray(body['mailboxes'])
        ? body['mailboxes'].slice(0, 20)
        : []) {
        const purposes = object(raw) ? purposeList(raw['purposes']) : null;
        if (!object(raw) || !text(raw['id'], 80) || !purposes) return null;
        const smtp = object(raw['smtp']) ? raw['smtp'] : {};
        const imap = object(raw['imap']) ? raw['imap'] : {};
        mailboxes.push({
          id: raw['id'],
          name: text(raw['name'], 200) ? raw['name'] : null,
          purposes,
          enabled: raw['enabled'] !== false,
          address: text(smtp['from'], 320)
            ? smtp['from']
            : text(imap['user'], 320)
              ? imap['user']
              : null,
          lastPollAt: instant(raw['last_poll_at']) ? raw['last_poll_at'] : null,
          lastSuccessAt: instant(raw['last_success_at'])
            ? raw['last_success_at']
            : null,
          lastError: text(raw['last_error']) ? raw['last_error'] : null,
          trashFailures: Number.isSafeInteger(raw['trash_failures'])
            ? (raw['trash_failures'] as number)
            : 0,
        });
      }
      return {
        configured: body['configured'],
        mailboxes,
        fallback: purposeList(body['fallback_purposes']) ?? [],
      };
    },
  );
}

/** What a person enters; a password left out keeps the stored one. */
export type MailboxInput = {
  name?: string;
  purposes: MailPurpose[];
  enabled?: boolean;
  imap: {
    host: string;
    port: number;
    tls: MailSecurity;
    user: string;
    password?: string;
    folder: string;
    trash_folder: string;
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

export type MailCheck = { ok: boolean; error: string | null };
const check = (value: unknown): MailCheck | null =>
  object(value) &&
  typeof value['ok'] === 'boolean' &&
  optional(value['error'], text)
    ? { ok: value['ok'], error: (value['error'] as string | null) ?? null }
    : null;

export type MailboxWrite<T> =
  | { kind: 'ok'; value: T }
  | {
      kind: 'refused';
      detail: string | null;
      imap: MailCheck | null;
      smtp: MailCheck | null;
    }
  | { kind: 'denied' | 'conflict' | 'unavailable'; detail: string | null };

async function mailboxWrite<T>(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body: unknown,
  decode: (body: unknown) => T | null,
  headers: Record<string, string>,
  signal: AbortSignal,
  timeout = 10000,
): Promise<MailboxWrite<T>> {
  try {
    const response = await ownerRequest(
      path,
      { headers, signal, method, timeout },
      body,
    );
    if (!response.ok) {
      const problem = await readBoundedJson(response, 16384).catch(() => null);
      const detail =
        object(problem) && text(problem['detail']) ? problem['detail'] : null;
      if (response.status === 401 || response.status === 403)
        return { kind: 'denied', detail: null };
      if (response.status === 409) return { kind: 'conflict', detail };
      if (response.status === 422)
        return {
          kind: 'refused',
          detail,
          imap: object(problem) ? check(problem['imap']) : null,
          smtp: object(problem) ? check(problem['smtp']) : null,
        };
      return { kind: 'unavailable', detail: null };
    }
    if (response.status === 204) return { kind: 'ok', value: null as T };
    const value = decode(await readBoundedJson(response, 65536));
    return value === null
      ? { kind: 'unavailable', detail: null }
      : { kind: 'ok', value };
  } catch {
    return { kind: 'unavailable', detail: null };
  }
}

const boxPath = (id?: string, action?: string) =>
  `${root}/mailboxes${id ? `/${encodeURIComponent(id)}` : ''}${action ? `/${action}` : ''}`;

/** Logs in to both servers first; added or saved only if both work. */
export function saveMailbox(
  id: string | null,
  input: MailboxInput,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return mailboxWrite(
    boxPath(id ?? undefined),
    id ? 'PUT' : 'POST',
    input,
    decodeEntry,
    headers,
    signal,
    150000,
  );
}

export function removeMailbox(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return mailboxWrite(
    boxPath(id),
    'DELETE',
    undefined,
    () => null,
    headers,
    signal,
  );
}

export function switchMailbox(
  id: string,
  enabled: boolean,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return mailboxWrite(
    boxPath(id, enabled ? 'enable' : 'disable'),
    'POST',
    {},
    decodeEntry,
    headers,
    signal,
  );
}

export function testOneMailbox(
  id: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return mailboxWrite(
    boxPath(id, 'test'),
    'POST',
    {},
    (body) => {
      const imap = object(body) ? check(body['imap']) : null;
      const smtp = object(body) ? check(body['smtp']) : null;
      return imap && smtp ? { imap, smtp } : null;
    },
    headers,
    signal,
    30000,
  );
}

// ----- Where a mail belongs in the process ------------------------------

/** The process steps that show "new by mail". */
export type MailStep =
  | 'quotations'
  | 'sales-orders'
  | 'purchase-orders'
  | 'supplier-invoices'
  | 'goods-receipts';

/** Record kinds the UI can open from a mail. */
export const recordKinds = [
  'sales-quotation',
  'sales-order',
  'sales-invoice',
  'order-purchase-order',
  'supplier-invoice',
] as const;

/** The records a mail is tied to (not the partner, not a bare number). */
export const mailRecords = (mail: WorkMail) =>
  mail.references.filter(
    (ref): ref is MailRef & { id: string } =>
      !!ref.id && (recordKinds as readonly string[]).includes(ref.kind),
  );

// Documents' analysis names the step (documents-v1 1.10). It is used when
// that step's list reads the mail's purpose; otherwise, and for mail
// without an analysis, the step follows the purpose, the record and the
// words of the subject or attachment names.
const mailSteps: readonly MailStep[] = [
  'quotations',
  'sales-orders',
  'purchase-orders',
  'supplier-invoices',
  'goods-receipts',
];
const deliveryWords =
  /lieferschein|delivery note|versandavis|versandanzeige|shipping notice|despatch|dispatch advice/i;

/** The one step whose "new by mail" list shows this mail, if any. */
export function mailStep(mail: WorkMail): MailStep | null {
  const purpose = mail.work?.purpose;
  const analysed = oneOf(mail.analysis?.step, mailSteps);
  if (analysed && stepPurpose[analysed] === purpose) return analysed;
  const kinds = new Set(mailRecords(mail).map((ref) => ref.kind));
  if (purpose === 'invoices_in' || kinds.has('supplier-invoice'))
    return 'supplier-invoices';
  if (purpose === 'purchasing' || kinds.has('order-purchase-order')) {
    const words = [mail.subject, ...mail.attachments.map((a) => a.fileName)];
    return words.some((word) => deliveryWords.test(word))
      ? 'goods-receipts'
      : 'purchase-orders';
  }
  if (purpose === 'sales')
    return kinds.has('sales-order') ? 'sales-orders' : 'quotations';
  return null;
}

/** The purpose a step's list reads. */
export const stepPurpose: Record<MailStep, MailPurpose> = {
  quotations: 'sales',
  'sales-orders': 'sales',
  'purchase-orders': 'purchasing',
  'goods-receipts': 'purchasing',
  'supplier-invoices': 'invoices_in',
};
