import type { Message } from './messages';
import type { MailRef, WorkMail } from './mail-work-api';
import { partnersRoute } from './partner-api';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { salesOrdersRoute } from './sales-api';
import { salesInvoicesRoute } from './sales-invoice-api';
import { salesQuotationsRoute } from './sales-quotation-api';
import { supplierInvoicesRoute } from './supplier-invoice-api';

/** Where a record a mail belongs to opens; purchase orders open by number. */
export function mailRecordLink(
  ref: Pick<MailRef, 'kind' | 'id' | 'number'>,
  scope: Record<string, string> | null | undefined,
): { route: string[]; queryParams: Record<string, string> } | null {
  if (!scope || !ref.id) return null;
  const route =
    ref.kind === 'sales-quotation'
      ? [salesQuotationsRoute, ref.id]
      : ref.kind === 'sales-order'
        ? [salesOrdersRoute, ref.id]
        : ref.kind === 'sales-invoice'
          ? [salesInvoicesRoute, ref.id]
          : ref.kind === 'supplier-invoice'
            ? [supplierInvoicesRoute, ref.id]
            : ref.kind === 'partner'
              ? [partnersRoute, ref.id]
              : ref.kind === 'order-purchase-order' && ref.number
                ? [purchaseDirectoryRoute, ref.number]
                : null;
  return route ? { route, queryParams: scope } : null;
}

/** "Quotation SQ-00000012", or just the kind when no number is known. */
export function mailRecordLabel(
  t: (key: Message) => string,
  ref: Pick<MailRef, 'kind' | 'number'>,
) {
  const key = `mwKind_${ref.kind}` as Message;
  const kind = t(key) === key ? ref.kind : t(key);
  return ref.number ? `${kind} ${ref.number}` : kind;
}

/** The plain address in "Name <address>" or a bare address. */
export function senderAddress(from: string) {
  const angle = /<([^<>\s]+@[^<>\s]+)>/.exec(from);
  return (angle ? angle[1] : from).trim().toLowerCase();
}

/** "vor 3 Std." from the mail's arrival. */
export function mailAge(
  t: (key: Message) => string,
  at: string,
  now = Date.now(),
) {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60000));
  if (minutes < 60)
    return t('mwAgeMinutes').replace('{count}', String(Math.max(1, minutes)));
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t('mwAgeHours').replace('{count}', String(hours));
  const days = Math.round(hours / 24);
  return days <= 1
    ? t('mwAgeDay')
    : t('mwAgeDays').replace('{count}', String(days));
}

/** Messages of one conversation, oldest first, by In-Reply-To and the
 * answered mail; threads with the latest mail come first. */
export function mailThreads(mails: readonly WorkMail[]) {
  const byMessage = new Map<string, WorkMail>();
  const byId = new Map<string, WorkMail>();
  for (const mail of mails) {
    byId.set(mail.id, mail);
    if (mail.messageId) byMessage.set(mail.messageId, mail);
  }
  const parent = (mail: WorkMail) =>
    (mail.replyToMail ? byId.get(mail.replyToMail) : undefined) ??
    (mail.inReplyTo ? byMessage.get(mail.inReplyTo) : undefined);
  const root = (mail: WorkMail) => {
    const seen = new Set<string>();
    let current = mail;
    for (;;) {
      const up = parent(current);
      if (!up || seen.has(up.id)) return current;
      seen.add(current.id);
      current = up;
    }
  };
  const groups = new Map<string, WorkMail[]>();
  for (const mail of mails) {
    const key = root(mail).id;
    groups.set(key, [...(groups.get(key) ?? []), mail]);
  }
  const at = (mail: WorkMail) => mail.sentAt ?? mail.createdAt;
  return [...groups.entries()]
    .map(([id, list]) => {
      const sorted = [...list].sort((a, b) => at(a).localeCompare(at(b)));
      return {
        id,
        mails: sorted,
        subject: sorted[0].subject,
        last: at(sorted[sorted.length - 1]),
        // What the newest received mail is about, from Documents' analysis.
        summary:
          [...sorted]
            .reverse()
            .find(
              (mail) => mail.direction === 'inbound' && mail.analysis?.summary,
            )?.analysis?.summary ?? null,
        fresh: sorted.filter((mail) => mail.work?.state === 'new').length,
        high: sorted.some(
          (mail) =>
            mail.work?.priority === 'high' &&
            mail.work.state !== 'done' &&
            mail.work.state !== 'deleted',
        ),
      };
    })
    .sort((a, b) => b.last.localeCompare(a.last));
}
export type MailThread = ReturnType<typeof mailThreads>[number];
