import {
  Component,
  computed,
  DestroyRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideTriangleAlert } from '@lucide/angular';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmItemImports } from '@spartan-ng/helm/item';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { ActionIcon } from './action-icon';
import { ArticleApi, salesOrderRead } from './article-api';
import {
  assignMail,
  deleteMail,
  markMailDone,
  replyToMail,
  type WorkMail,
} from './mail-work-api';
import { mailRecordLabel, senderAddress } from './mail-work-links';
import type { Message } from './messages';
import { partnerRead, searchPartners } from './partner-api';
import { Preferences } from './preferences';
import { readPurchaseDirectory } from './purchase-directory-api';
import { readRecordHits, recordNumberQuery } from './record-number-search';
import { quotationGrants } from './sales-quotation-api';
import { Feedback } from './ui';

const subjectPattern = /^\S(?:[^\x00-\x1f\x7f]*\S)?$/;
const addressPattern = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/;

type Notice = {
  key: Message;
  tone: 'neutral' | 'error' | 'success';
  values?: Record<string, string>;
};
function noticeText(t: (key: Message) => string, notice: Notice | null) {
  if (!notice) return '';
  let text = t(notice.key);
  for (const [key, value] of Object.entries(notice.values ?? {}))
    text = text.replace(`{${key}}`, value);
  return text;
}

/** The partner a record belongs to, for the recipient check of a reply. */
export type MailPartner = { name: string; contact: string | null };

// Reply to a received mail in its thread (documents-v1 1.9 `reply_to`):
// to the sender by default, with a warning when that is not the partner's
// stored contact. Nothing leaves before the person selects Send reply.
@Component({
  selector: 'erp-mail-reply-dialog',
  imports: [
    ActionIcon,
    Feedback,
    HlmAlertImports,
    HlmButtonImports,
    HlmDialogImports,
    HlmInputImports,
    HlmLabelImports,
    HlmTextarea,
    LucideTriangleAlert,
    ReactiveFormsModule,
  ],
  template: `
    <hlm-dialog #dialog (closed)="notice.set(null)">
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
        [closeLabel]="t()('shellClose')"
      >
        <hlm-dialog-header>
          <h2 hlmDialogTitle>
            {{ t()('mwReplyTitle').replace('{from}', original()?.from ?? '') }}
          </h2>
          <p hlmDialogDescription>{{ t()('mwReplyHelp') }}</p>
        </hlm-dialog-header>
        <form
          id="mail-reply-form"
          class="grid gap-3"
          (submit)="$event.preventDefault(); send()"
        >
          <div class="grid gap-1.5">
            <label hlmLabel for="mail-reply-to">{{ t()('mwReplyTo') }}</label>
            <input
              hlmInput
              id="mail-reply-to"
              type="email"
              autocomplete="off"
              maxlength="320"
              [formControl]="to"
            />
          </div>
          @if (foreign(); as warning) {
            <div hlmAlert variant="destructive" role="note">
              <svg lucideTriangleAlert aria-hidden="true"></svg>
              <p hlmAlertDescription>
                {{
                  t()('mwReplyNotContact')
                    .replace('{partner}', warning.name)
                    .replace('{contact}', warning.contact)
                }}
              </p>
            </div>
          }
          <div class="grid gap-1.5">
            <label hlmLabel for="mail-reply-subject">{{
              t()('mwReplySubject')
            }}</label>
            <input
              hlmInput
              id="mail-reply-subject"
              maxlength="200"
              [formControl]="subject"
            />
          </div>
          <div class="grid gap-1.5">
            <label hlmLabel for="mail-reply-text">{{
              t()('mwReplyText')
            }}</label>
            <textarea
              hlmTextarea
              id="mail-reply-text"
              class="min-h-40"
              maxlength="20000"
              [formControl]="text"
            ></textarea>
          </div>
          <erp-feedback
            [tone]="notice()?.tone === 'error' ? 'error' : 'neutral'"
            [message]="noticeText(t(), notice())"
          />
        </form>
        <hlm-dialog-footer>
          <button
            hlmBtn
            type="button"
            variant="outline"
            [disabled]="busy()"
            (click)="ctx.close()"
          >
            <erp-action-icon action="cancel" />
            {{ t()('cancel') }}
          </button>
          <button
            hlmBtn
            type="submit"
            form="mail-reply-form"
            [disabled]="busy()"
          >
            <erp-action-icon action="send" />
            {{ t()('mwReplySend') }}
          </button>
        </hlm-dialog-footer>
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class MailReplyDialog {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly noticeText = noticeText;
  private readonly dialog = viewChild<HlmDialog>('dialog');
  readonly sent = output<WorkMail>();
  protected readonly original = signal<WorkMail | null>(null);
  private readonly partner = signal<MailPartner | null>(null);
  protected readonly to = new FormControl('', { nonNullable: true });
  protected readonly subject = new FormControl('', { nonNullable: true });
  protected readonly text = new FormControl('', { nonNullable: true });
  private readonly recipient = signal('');
  protected readonly busy = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  private retry: { key: string; id: string } | null = null;
  private lifetime = new AbortController();
  protected readonly foreign = computed(() => {
    const partner = this.partner();
    const to = this.recipient().trim().toLowerCase();
    return partner?.contact && to && to !== partner.contact.toLowerCase()
      ? { name: partner.name, contact: partner.contact }
      : null;
  });

  constructor() {
    this.to.valueChanges.subscribe((value) => this.recipient.set(value));
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  open(mail: WorkMail, partner: MailPartner | null) {
    this.original.set(mail);
    this.partner.set(partner);
    this.to.setValue(senderAddress(mail.from));
    const subject = mail.subject.trim();
    this.subject.setValue(
      /^(re|aw):/i.test(subject) ? subject : `Re: ${subject}`,
    );
    this.text.setValue('');
    this.notice.set(null);
    this.retry = null;
    this.dialog()?.open();
  }

  protected async send() {
    const original = this.original();
    const to = this.to.value.trim();
    const subject = this.subject.value.trim();
    const text = this.text.value;
    if (!original || this.busy()) return;
    if (
      !addressPattern.test(to) ||
      !subjectPattern.test(subject) ||
      !text.trim()
    ) {
      this.notice.set({ key: 'mwReplyInvalid', tone: 'error' });
      return;
    }
    const key = JSON.stringify([original.id, to, subject, text]);
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await replyToMail(
      this.retry.id,
      { replyTo: original.id, to, subject, text },
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.notice.set({ key: 'mwReplyUnknown', tone: 'error' });
      return;
    }
    if (result.kind !== 'ok') {
      this.retry = null;
      this.notice.set({
        key:
          result.kind === 'denied'
            ? 'mwDenied'
            : result.kind === 'conflict'
              ? 'mwReplyNoMailbox'
              : 'mwReplyRefused',
        tone: 'error',
      });
      return;
    }
    if (result.value.state === 'failed') {
      this.notice.set({
        key: 'mwReplyFailed',
        tone: 'error',
        values: { error: result.value.error ?? '' },
      });
      this.sent.emit(result.value);
      return;
    }
    this.retry = null;
    this.sent.emit(result.value);
    this.dialog()?.close();
  }
}

// Delete moves the mail to the mailbox's trash folder; a mail a record was
// created from can only be marked done, which the dialog then offers.
@Component({
  selector: 'erp-mail-delete-dialog',
  imports: [
    ActionIcon,
    Feedback,
    HlmAlertImports,
    HlmButtonImports,
    HlmDialogImports,
    LucideTriangleAlert,
  ],
  template: `
    <hlm-dialog #dialog (closed)="notice.set(null)">
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        class="sm:max-w-md"
        [closeLabel]="t()('shellClose')"
      >
        <hlm-dialog-header>
          <h2 hlmDialogTitle>{{ t()('mwDeleteTitle') }}</h2>
          <p hlmDialogDescription>{{ t()('mwDeleteHelp') }}</p>
        </hlm-dialog-header>
        @if (mail(); as current) {
          <p class="m-0 text-sm">
            <bdi class="font-medium">{{ current.subject }}</bdi>
            <span class="block text-muted-foreground"
              ><bdi>{{ current.from }}</bdi></span
            >
          </p>
        }
        @if (blocked()) {
          <div hlmAlert role="note">
            <svg lucideTriangleAlert aria-hidden="true"></svg>
            <p hlmAlertDescription>{{ t()('mwDeleteBlocked') }}</p>
          </div>
        }
        <erp-feedback
          [tone]="notice()?.tone === 'error' ? 'error' : 'neutral'"
          [message]="noticeText(t(), notice())"
        />
        <hlm-dialog-footer>
          <button
            hlmBtn
            type="button"
            variant="outline"
            [disabled]="busy()"
            (click)="ctx.close()"
          >
            <erp-action-icon action="cancel" />
            {{ t()('cancel') }}
          </button>
          @if (blocked()) {
            <button hlmBtn type="button" [disabled]="busy()" (click)="done()">
              <erp-action-icon action="check" />
              {{ t()('mwDone') }}
            </button>
          } @else {
            <button
              hlmBtn
              type="button"
              variant="destructive"
              [disabled]="busy()"
              (click)="remove()"
            >
              <erp-action-icon action="delete" />
              {{ t()('mwDeleteConfirm') }}
            </button>
          }
        </hlm-dialog-footer>
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class MailDeleteDialog {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly noticeText = noticeText;
  private readonly dialog = viewChild<HlmDialog>('dialog');
  /** The mail left the work list: deleted, or marked done instead. */
  readonly changed = output<{ mail: WorkMail; deleted: boolean }>();
  protected readonly mail = signal<WorkMail | null>(null);
  protected readonly blocked = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  private lifetime = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  open(mail: WorkMail) {
    this.mail.set(mail);
    this.blocked.set(mail.handoffs.some((entry) => entry.supplierInvoiceId));
    this.notice.set(null);
    this.dialog()?.open();
  }

  private begin() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    return this.lifetime.signal;
  }

  protected async remove() {
    const mail = this.mail();
    if (!mail || this.busy()) return;
    const signal = this.begin();
    const result = await deleteMail(mail.id, this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.changed.emit({ mail: result.value, deleted: true });
      this.dialog()?.close();
    } else if (result.kind === 'conflict') {
      this.blocked.set(true);
      this.notice.set(null);
    } else
      this.notice.set({
        key: result.kind === 'denied' ? 'mwDenied' : 'mwActionFailed',
        tone: 'error',
      });
  }

  protected async done() {
    const mail = this.mail();
    if (!mail || this.busy()) return;
    const signal = this.begin();
    const result = await markMailDone(
      mail.id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.changed.emit({ mail: result.value, deleted: false });
      this.dialog()?.close();
    } else
      this.notice.set({
        key: result.kind === 'denied' ? 'mwDenied' : 'mwActionFailed',
        tone: 'error',
      });
  }
}

type Choice = {
  key: string;
  label: string;
  detail: string;
  assignment: {
    references?: { kind: string; id: string; number?: string }[];
    partner?: string;
  };
};

// Assign a mail by hand: a record by its number (SQ-, SO-, PO-) or the
// partner who sent it. Documents records the person as the source.
@Component({
  selector: 'erp-mail-assign-dialog',
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmDialogImports,
    HlmInputImports,
    HlmItemImports,
    HlmLabelImports,
    HlmSpinner,
    ReactiveFormsModule,
  ],
  template: `
    <hlm-dialog #dialog (closed)="reset()">
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
        [closeLabel]="t()('shellClose')"
      >
        <hlm-dialog-header>
          <h2 hlmDialogTitle>{{ t()('mwAssignTitle') }}</h2>
          <p hlmDialogDescription>{{ t()('mwAssignHelp') }}</p>
        </hlm-dialog-header>
        @if (mail(); as current) {
          <p class="m-0 text-sm">
            <bdi class="font-medium">{{ current.subject }}</bdi>
            <span class="block text-muted-foreground"
              ><bdi>{{ current.from }}</bdi></span
            >
          </p>
        }
        <form
          class="grid gap-1.5"
          (submit)="$event.preventDefault(); findNumber()"
        >
          <label hlmLabel for="mail-assign-number">{{
            t()('mwAssignNumber')
          }}</label>
          <div class="flex gap-2">
            <input
              hlmInput
              id="mail-assign-number"
              class="font-mono"
              autocomplete="off"
              maxlength="40"
              [placeholder]="t()('mwAssignNumberHint')"
              [formControl]="number"
            />
            <button hlmBtn variant="outline" type="submit" [disabled]="busy()">
              <erp-action-icon action="search" />
              {{ t()('mwAssignFind') }}
            </button>
          </div>
        </form>
        <form
          class="grid gap-1.5"
          (submit)="$event.preventDefault(); findPartner()"
        >
          <label hlmLabel for="mail-assign-partner">{{
            t()('mwAssignPartner')
          }}</label>
          <div class="flex gap-2">
            <input
              hlmInput
              id="mail-assign-partner"
              autocomplete="off"
              maxlength="80"
              [placeholder]="t()('mwAssignPartnerHint')"
              [formControl]="partner"
            />
            <button hlmBtn variant="outline" type="submit" [disabled]="busy()">
              <erp-action-icon action="search" />
              {{ t()('mwAssignFind') }}
            </button>
          </div>
        </form>
        @if (searching()) {
          <hlm-spinner class="size-4" />
        }
        @if (choices().length) {
          <ul
            hlmItemGroup
            class="m-0 gap-1 p-0"
            [attr.aria-label]="t()('mwAssignTitle')"
          >
            @for (choice of choices(); track choice.key) {
              <li class="list-none">
                <div hlmItem variant="outline" size="sm">
                  <div hlmItemContent>
                    <span hlmItemTitle
                      ><bdi>{{ choice.label }}</bdi></span
                    >
                    <span class="text-sm text-muted-foreground"
                      ><bdi>{{ choice.detail }}</bdi></span
                    >
                  </div>
                  <div hlmItemActions>
                    <button
                      hlmBtn
                      size="sm"
                      type="button"
                      [disabled]="busy()"
                      [attr.aria-label]="
                        t()('mwAssignChoose').replace('{record}', choice.label)
                      "
                      (click)="choose(choice)"
                    >
                      <erp-action-icon action="link" />
                      {{ t()('mwAssign') }}
                    </button>
                  </div>
                </div>
              </li>
            }
          </ul>
        }
        <erp-feedback
          [tone]="notice()?.tone === 'error' ? 'error' : 'neutral'"
          [message]="noticeText(t(), notice())"
        />
        <hlm-dialog-footer>
          <button
            hlmBtn
            type="button"
            variant="outline"
            [disabled]="busy()"
            (click)="ctx.close()"
          >
            <erp-action-icon action="cancel" />
            {{ t()('cancel') }}
          </button>
        </hlm-dialog-footer>
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class MailAssignDialog {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly noticeText = noticeText;
  private readonly dialog = viewChild<HlmDialog>('dialog');
  readonly assigned = output<{ mail: WorkMail; label: string }>();
  protected readonly mail = signal<WorkMail | null>(null);
  protected readonly number = new FormControl('', { nonNullable: true });
  protected readonly partner = new FormControl('', { nonNullable: true });
  protected readonly choices = signal<Choice[]>([]);
  protected readonly busy = signal(false);
  protected readonly searching = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  private lifetime = new AbortController();
  private readonly has = (name: string) =>
    this.api.grant()?.permissions.includes(name) ?? false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  open(mail: WorkMail) {
    this.reset();
    this.mail.set(mail);
    // A number the mail mentions is the likeliest record.
    const mentioned = mail.candidates.find((ref) => ref.number)?.number;
    if (mentioned) this.number.setValue(mentioned);
    this.dialog()?.open();
    if (mentioned) void this.findNumber();
  }

  protected reset() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.number.setValue('');
    this.partner.setValue('');
    this.choices.set([]);
    this.notice.set(null);
    this.busy.set(false);
    this.searching.set(false);
  }

  private begin() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.choices.set([]);
    this.notice.set(null);
    this.searching.set(true);
    return this.lifetime.signal;
  }

  protected async findNumber() {
    const query = recordNumberQuery(this.number.value);
    if (!query) {
      this.choices.set([]);
      this.notice.set({ key: 'mwAssignNone', tone: 'error' });
      return;
    }
    const signal = this.begin();
    const headers = this.api.requestHeaders();
    const choices: Choice[] = [];
    if (query.kind === 'purchase-order') {
      if (this.api.canReadPurchaseOrders()) {
        const read = await readPurchaseDirectory(
          headers,
          signal,
          query.exact ? { purchase_order_number: query.exact } : {},
          null,
          25,
        );
        if (read.kind === 'ready')
          for (const item of read.items)
            if (item.number?.startsWith(query.prefix))
              choices.push({
                key: item.order.purchase_order_id,
                label: mailRecordLabel(this.t(), {
                  kind: 'order-purchase-order',
                  number: item.number,
                }),
                detail: item.order.supplier.name,
                assignment: {
                  references: [
                    {
                      kind: 'order-purchase-order',
                      id: item.order.purchase_order_id,
                      number: item.number,
                    },
                  ],
                  partner: item.order.supplier.id,
                },
              });
      }
    } else {
      const hits = await readRecordHits(
        query,
        {
          quotation: this.has(quotationGrants.read),
          'sales-order': this.has(salesOrderRead),
          'purchase-order': false,
        },
        {},
        headers,
        signal,
      );
      for (const hit of hits.items) {
        const id = String(hit.route[1] ?? '');
        if (!id) continue;
        const kind =
          hit.kind === 'quotation' ? 'sales-quotation' : 'sales-order';
        choices.push({
          key: id,
          label: mailRecordLabel(this.t(), { kind, number: hit.number }),
          detail: hit.detail,
          assignment: { references: [{ kind, id, number: hit.number }] },
        });
      }
    }
    if (signal.aborted) return;
    this.searching.set(false);
    this.choices.set(choices.slice(0, 6));
    if (!choices.length)
      this.notice.set({ key: 'mwAssignNone', tone: 'error' });
  }

  protected async findPartner() {
    const text = this.partner.value.trim();
    if (!text || !this.has(partnerRead)) return;
    const signal = this.begin();
    const headers = this.api.requestHeaders();
    const reads = await Promise.all(
      (['customer', 'supplier'] as const).map((role) =>
        searchPartners(headers, signal, role, text),
      ),
    );
    if (signal.aborted) return;
    this.searching.set(false);
    const choices: Choice[] = [];
    for (const read of reads)
      if (read.kind === 'ready')
        for (const partner of read.items)
          if (!choices.some((known) => known.key === partner.id))
            choices.push({
              key: partner.id,
              label: partner.name,
              detail: `${this.t()('mwKind_partner')} · ${partner.code}`,
              assignment: { partner: partner.id },
            });
    this.choices.set(choices.slice(0, 6));
    if (!choices.length)
      this.notice.set({ key: 'mwAssignPartnerNone', tone: 'error' });
  }

  protected async choose(choice: Choice) {
    const mail = this.mail();
    if (!mail || this.busy()) return;
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await assignMail(
      mail.id,
      choice.assignment,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.assigned.emit({ mail: result.value, label: choice.label });
      this.dialog()?.close();
    } else
      this.notice.set({
        key:
          result.kind === 'conflict'
            ? 'mwConflict'
            : result.kind === 'denied'
              ? 'mwDenied'
              : 'mwActionFailed',
        tone: 'error',
      });
  }
}
