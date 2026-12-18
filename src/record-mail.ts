import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArticleApi } from './article-api';
import {
  listMail,
  mailAddress,
  mailGrants,
  mailTemplate,
  sendRecordMail,
  type Mail,
  type MailRecord,
} from './mail-api';
import type { Message } from './messages';
import { openPdfBlob, readOwnerPdf } from './owner-pdf';
import { readPartner } from './partner-api';
import { versionAttachments } from './article-versions-api';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { Values } from './values';

const subjectPattern = /^\S(?:[^\x00-\x1f\x7f]*\S)?$/;

// Sends an issued quotation or purchase order with its PDF to the partner's
// contact address (erp4us#728/#734). The person reviews the prefilled mail
// and sends it explicitly; Documents sends from the company mailbox.
@Component({
  selector: 'erp-record-mail',
  imports: [
    ActionIcon,
    HlmButtonImports,
    HlmInputImports,
    Feedback,
    ReactiveFormsModule,
  ],
  template: `
    <!-- The record's other actions join this row (one row, not a stack). -->
    <div class="flex flex-wrap items-center gap-2 empty:hidden">
      <ng-content />
      @if (pdfPath()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          [disabled]="busy()"
          (click)="openPdf()"
        >
          <erp-action-icon action="file" />
          {{ t()('mailOpenPdf') }}
        </button>
      }
      @if (canSend()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-expanded]="!!draft()"
          [disabled]="busy()"
          (click)="prepare()"
        >
          <erp-action-icon action="mail" />
          {{
            t()(
              audience() === 'customer'
                ? 'mailSendCustomer'
                : 'mailSendSupplier'
            )
          }}
        </button>
      }
    </div>
    @if (draft(); as mail) {
      <div class="mt-2 grid max-w-2xl gap-2">
        <p class="m-0" [id]="id('help')">{{ t()('mailSendHelp') }}</p>
        <p class="m-0">
          {{ t()('mailTo') }}: <bdi>{{ mail.to }}</bdi>
        </p>
        @if (mail.files.length) {
          <p class="m-0">
            {{
              t()('mailDrawingsAttached').replace(
                '{count}',
                mail.files.length.toString()
              )
            }}
          </p>
        }
        <label class="grid gap-1">
          {{ t()('mailSubject') }}
          <input
            hlmInput
            class="font-normal"
            [formControl]="subject"
            maxlength="200"
          />
        </label>
        <label class="grid gap-1">
          {{ t()('mailText') }}
          <textarea
            hlmInput
            class="min-h-40 font-normal"
            [formControl]="text"
            maxlength="20000"
          ></textarea>
        </label>
        <div class="flex flex-wrap gap-2">
          <button
            hlmBtn
            type="button"
            [attr.aria-describedby]="id('help')"
            [disabled]="busy()"
            (click)="send()"
          >
            <erp-action-icon action="send" />
            {{ t()('mailSendConfirm') }}
          </button>
          <button
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="busy()"
            (click)="draft.set(null)"
          >
            <erp-action-icon action="cancel" />
            {{ t()('cancel') }}
          </button>
        </div>
      </div>
    }
    <erp-feedback [tone]="tone()" [message]="message()" />
    @if (history().length) {
      <p class="m-0 text-sm text-muted-foreground">
        {{ t()('mailHistory') }}:
        @for (mail of history(); track mail.id; let last = $last) {
          {{ t()(stateLabel[mail.state]) }}
          {{ format().instant(mail.sentAt ?? mail.createdAt) }} ·
          <bdi>{{ mail.to.join(', ') }}</bdi>{{ last ? '' : ';' }}
        }
      </p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-2);
      margin-block: var(--space-2);
      overflow-wrap: anywhere;
    }
  `,
})
export class RecordMail {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  readonly record = input.required<MailRecord>();
  /** The issued number, such as SQ-… or PO-…. */
  readonly number = input.required<string>();
  readonly partnerId = input.required<string>();
  readonly audience = input.required<'customer' | 'supplier'>();
  /** The owner's PDF, opened in a new tab; omitted where the page has one. */
  readonly pdfPath = input<string | null>(null);
  /** false: only the PDF, such as for a cancelled order. */
  readonly sendable = input(true);
  /** Article versions the record orders; their drawings go with the PDF. */
  readonly articleVersions = input<{ articleId: string; versionId: string }[]>(
    [],
  );
  protected readonly stateLabel = {
    received: 'mailReceived',
    skipped: 'mailSkipped',
    sending: 'mailSending',
    sent: 'mailSent',
    failed: 'mailFailed',
  } as const satisfies Record<Mail['state'], Message>;
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  protected readonly canSend = computed(
    () =>
      this.sendable() &&
      this.permissions().includes(mailGrants.send) &&
      this.api.canReadPartners(),
  );
  protected readonly draft = signal<{
    to: string;
    files: { document_id: string; version: number }[];
  } | null>(null);
  protected readonly subject = new FormControl('', { nonNullable: true });
  protected readonly text = new FormControl('', { nonNullable: true });
  protected readonly busy = signal(false);
  private readonly notice = signal<{
    key: Message;
    tone: 'neutral' | 'error';
    values?: Record<string, string>;
  } | null>(null);
  protected readonly message = computed(() => {
    const notice = this.notice();
    if (!notice) return '';
    let text = this.t()(notice.key);
    for (const [key, value] of Object.entries(notice.values ?? {}))
      text = text.replace(`{${key}}`, value);
    return text;
  });
  protected readonly tone = computed(() => this.notice()?.tone ?? 'neutral');
  protected readonly history = signal<Mail[]>([]);
  private lifetime = new AbortController();
  private retry: { key: string; id: string } | null = null;

  constructor() {
    effect(() => {
      const record = this.record();
      this.api.scopedContext();
      const canRead = this.permissions().includes(mailGrants.read);
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.draft.set(null);
        this.notice.set(null);
        this.history.set([]);
        if (canRead) void this.loadHistory(record);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected id(part: string) {
    return `record-mail-${this.record().id}-${part}`;
  }

  private async loadHistory(record: MailRecord) {
    const signal = this.lifetime.signal;
    const result = await listMail(
      { about: record },
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted || result.kind !== 'ok') return;
    this.history.set(
      result.value.filter((mail) => mail.direction === 'outbound').slice(0, 3),
    );
  }

  protected async prepare() {
    if (this.draft()) {
      this.draft.set(null);
      return;
    }
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await readPartner(
      this.api.requestHeaders(),
      signal,
      this.partnerId(),
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind !== 'ready') {
      this.notice.set({ key: 'mailPartnerUnavailable', tone: 'error' });
      return;
    }
    // Documents mails at most five attachments: the PDF and four drawings.
    const files = await versionAttachments(
      this.articleVersions(),
      this.api.requestHeaders(),
      signal,
      4,
    );
    if (signal.aborted) return;
    const { partner } = result;
    const to = partner.profile ? mailAddress(partner.profile.contact) : null;
    if (!to) {
      this.notice.set({ key: 'mailNoRecipient', tone: 'error' });
      return;
    }
    const template = mailTemplate(
      this.record().kind,
      partner.profile?.language ?? 'en',
      this.number(),
      partner.name,
    );
    this.subject.setValue(template.subject);
    this.text.setValue(template.text);
    this.notice.set(null);
    this.draft.set({ to, files });
  }

  protected async send() {
    const draft = this.draft();
    const subject = this.subject.value.trim();
    const text = this.text.value;
    if (!draft || this.busy()) return;
    if (!subjectPattern.test(subject) || !text.trim()) {
      this.notice.set({ key: 'mailSendInvalid', tone: 'error' });
      return;
    }
    const record = this.record();
    const key = JSON.stringify([record, draft, subject, text]);
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await sendRecordMail(
      this.retry.id,
      record,
      { to: draft.to, subject, text },
      this.api.requestHeaders(),
      signal,
      draft.files,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.notice.set({ key: 'mailSendUnknown', tone: 'error' });
      return;
    }
    if (result.kind !== 'ok') {
      this.retry = null;
      this.notice.set({
        key:
          result.kind === 'denied'
            ? 'mailSendDenied'
            : result.kind === 'conflict'
              ? 'mailSendConflict'
              : 'mailSendRefused',
        tone: 'error',
      });
      return;
    }
    const mail = result.value;
    // A failed attempt may be sent again with the same command.
    if (mail.state === 'failed') {
      this.notice.set({
        key: 'mailSendFailed',
        tone: 'error',
        values: { error: mail.error ?? '' },
      });
    } else {
      this.retry = null;
      this.draft.set(null);
      this.notice.set({
        key: 'mailSentTo',
        tone: 'neutral',
        values: { to: mail.to.join(', ') },
      });
    }
    this.history.update((list) =>
      [mail, ...list.filter((entry) => entry.id !== mail.id)].slice(0, 3),
    );
  }

  protected async openPdf() {
    const path = this.pdfPath();
    if (!path || this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    const result = await readOwnerPdf(path, this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ready') {
      this.notice.set(null);
      openPdfBlob(result.pdf);
    } else this.notice.set({ key: 'mailPdfUnavailable', tone: 'error' });
  }
}
