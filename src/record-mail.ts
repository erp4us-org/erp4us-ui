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
  viewChild,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ArticleApi } from './article-api';
import {
  listMail,
  mailAddress,
  mailGrants,
  mailTemplate,
  sendRecordMail,
  type Mail,
  type MailLetter,
  type MailPurpose,
  type MailRecord,
  type MailReference,
} from './mail-api';
import { UploadTask } from './document-upload-task';
import type { DocumentSubject } from './documents-api';
import type { Message } from './messages';
import { openPdfBlob, readOwnerPdf, type OwnerPdf } from './owner-pdf';
import { readPartner } from './partner-api';
import { versionAttachments } from './article-versions-api';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { Values } from './values';

const subjectPattern = /^\S(?:[^\x00-\x1f\x7f]*\S)?$/;

/** A PDF read from its owner and kept in Documents before it is sent. */
export type StoredPdf = {
  /** Stable per PDF, such as the shipment ID. */
  key: string;
  fileName: string;
  title: string;
  subject: DocumentSubject;
  read: (
    headers: Record<string, string>,
    signal: AbortSignal,
  ) => Promise<OwnerPdf>;
};

// Sends an issued quotation, invoice, order confirmation, delivery note or
// purchase order with its PDF to the partner's contact address
// (erp4us#728/#734/#822). The person reviews the prefilled mail in a dialog
// and sends it explicitly; Documents sends from the company mailbox.
@Component({
  selector: 'erp-record-mail',
  imports: [
    ActionIcon,
    HlmButtonImports,
    HlmDialogImports,
    HlmInputImports,
    HlmLabelImports,
    HlmTextarea,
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
      @if (canSend() && showButton()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          aria-haspopup="dialog"
          [disabled]="busy()"
          (click)="prepare()"
        >
          <erp-action-icon action="mail" />
          {{ sendLabel() }}
        </button>
      }
    </div>
    <hlm-dialog #mailDialog (closed)="closed()">
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
        [closeLabel]="t()('shellClose')"
      >
        <hlm-dialog-header>
          <h2 hlmDialogTitle>{{ dialogTitle() }}</h2>
          <p hlmDialogDescription [id]="id('help')">
            {{ t()(stored() ? 'mailSendStoredHelp' : 'mailSendHelp') }}
          </p>
        </hlm-dialog-header>
        @if (draft(); as mail) {
          <form
            class="grid gap-3"
            [id]="id('form')"
            (submit)="$event.preventDefault(); send()"
          >
            <dl
              class="m-0 grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-4 gap-y-1 [&_dt]:text-muted-foreground"
            >
              <dt>{{ t()('mailTo') }}</dt>
              <dd class="m-0">
                <bdi>{{ mail.to }}</bdi>
              </dd>
              <dt>{{ t()('mailAttachment') }}</dt>
              <dd class="m-0 flex flex-wrap items-center gap-2">
                <span>{{ attachmentName() }}</span>
                @if (canPreview()) {
                  <button
                    hlmBtn
                    variant="outline"
                    size="sm"
                    type="button"
                    [disabled]="busy()"
                    (click)="previewPdf()"
                  >
                    <erp-action-icon action="file" />
                    {{ t()('mailPreviewPdf') }}
                  </button>
                }
              </dd>
              @if (mail.files.length) {
                <dt>{{ t()('mailMoreAttachments') }}</dt>
                <dd class="m-0">
                  {{
                    t()('mailDrawingsAttached').replace(
                      '{count}',
                      mail.files.length.toString()
                    )
                  }}
                </dd>
              }
            </dl>
            <div class="grid gap-1.5">
              <label hlmLabel [for]="id('subject')">{{
                t()('mailSubject')
              }}</label>
              <input
                hlmInput
                [id]="id('subject')"
                [formControl]="subject"
                maxlength="200"
              />
            </div>
            <div class="grid gap-1.5">
              <label hlmLabel [for]="id('text')">{{ t()('mailText') }}</label>
              <textarea
                hlmTextarea
                [id]="id('text')"
                class="min-h-48"
                [formControl]="text"
                maxlength="20000"
              ></textarea>
            </div>
            <erp-feedback [tone]="tone()" [message]="dialogMessage()" />
          </form>
        }
        <hlm-dialog-footer>
          <button
            hlmBtn
            variant="outline"
            type="button"
            [disabled]="busy()"
            (click)="ctx.close()"
          >
            <erp-action-icon action="cancel" />
            {{ t()('cancel') }}
          </button>
          <button
            hlmBtn
            type="submit"
            [attr.form]="id('form')"
            [attr.aria-describedby]="id('help')"
            [disabled]="busy()"
          >
            <erp-action-icon action="send" />
            {{ t()('mailSendConfirm') }}
          </button>
        </hlm-dialog-footer>
      </hlm-dialog-content>
    </hlm-dialog>
    @if (!draft()) {
      <erp-feedback [tone]="tone()" [message]="message()" />
    }
    @if (history().length) {
      @if (conversation()) {
        <div class="grid gap-1">
          <h3 class="m-0 text-sm font-semibold">
            {{ t()('mailConversation') }}
          </h3>
          <ul class="m-0 grid list-none gap-1 p-0 text-sm">
            @for (mail of history(); track mail.id) {
              <li class="flex flex-wrap items-baseline gap-x-2">
                <erp-action-icon
                  [action]="mail.direction === 'inbound' ? 'mail' : 'send'"
                />
                <span class="font-medium">{{
                  t()(stateLabel[mail.state])
                }}</span>
                <span class="text-muted-foreground">{{
                  format().instant(mail.sentAt ?? mail.createdAt)
                }}</span>
                <bdi>{{
                  mail.direction === 'inbound' ? mail.from : mail.to.join(', ')
                }}</bdi>
                <span class="text-muted-foreground">· {{ mail.subject }}</span>
              </li>
            }
          </ul>
        </div>
      } @else {
        <p class="m-0 text-sm text-muted-foreground">
          {{ t()('mailHistory') }}:
          @for (mail of history(); track mail.id; let last = $last) {
            {{ t()(stateLabel[mail.state]) }}
            {{ format().instant(mail.sentAt ?? mail.createdAt) }} ·
            <bdi>{{ mail.to.join(', ') }}</bdi>{{ last ? '' : ';' }}
          }
        </p>
      }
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
  /** The PDF the mail carries, for the preview in the dialog. */
  readonly attachmentPath = input<string | null>(null);
  /** false: only the PDF, such as for a cancelled order. */
  readonly sendable = input(true);
  /** false: the page shows its own send button and calls prepare(). */
  readonly showButton = input(true);
  /** The send button's label; "Send to customer/supplier" otherwise. */
  readonly label = input<string | null>(null);
  /** The letter's wording; the record's kind otherwise. */
  readonly letter = input<MailLetter | null>(null);
  /** The mailbox purpose Documents sends from (documents-v1 1.9). */
  readonly purpose = input<MailPurpose | null>(null);
  /** More records the mail belongs to, such as the customer. */
  readonly references = input<MailReference[]>([]);
  /** Show the conversation at the record (both directions) instead of the
   * last sent mail. */
  readonly conversation = input(false);
  /** A PDF that Documents cannot print itself, such as a delivery note.
   * It is stored at the record in Documents and sent as that version. */
  readonly stored = input<StoredPdf | null>(null);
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
  readonly canSend = computed(
    () =>
      this.sendable() &&
      this.permissions().includes(mailGrants.send) &&
      this.api.canReadPartners() &&
      (!this.stored() ||
        (this.permissions().includes('documents.upload') &&
          this.permissions().includes('documents.document.read'))),
  );
  protected readonly sendLabel = computed(
    () =>
      this.label() ??
      this.t()(
        this.audience() === 'customer'
          ? 'mailSendCustomer'
          : 'mailSendSupplier',
      ),
  );
  protected readonly dialogTitle = computed(() => {
    const letter = this.letter() ?? this.record().kind;
    const key = (
      {
        'sales-quotation': 'mailTitleQuotation',
        'sales-invoice': 'mailTitleInvoice',
        'sales-order': 'mailTitleOrder',
        'order-purchase-order': 'mailTitlePurchaseOrder',
        'delivery-note': 'mailTitleDeliveryNote',
      } as const satisfies Record<MailLetter, Message>
    )[letter];
    return this.t()(key).replace('{number}', this.number());
  });
  protected readonly attachmentName = computed(
    () => this.stored()?.fileName ?? `${this.number()}.pdf`,
  );
  protected readonly canPreview = computed(
    () => !!this.stored() || !!(this.attachmentPath() ?? this.pdfPath()),
  );
  private readonly dialog = viewChild<HlmDialog>('mailDialog');
  protected readonly draft = signal<{
    to: string;
    files: { document_id: string; version: number }[];
  } | null>(null);
  protected readonly subject = new FormControl('', { nonNullable: true });
  protected readonly text = new FormControl('', { nonNullable: true });
  readonly busy = signal(false);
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
  protected readonly dialogMessage = computed(() =>
    this.draft() ? this.message() : '',
  );
  protected readonly tone = computed(() => this.notice()?.tone ?? 'neutral');
  protected readonly history = signal<Mail[]>([]);
  private lifetime = new AbortController();
  private retry: { key: string; id: string } | null = null;
  // The stored delivery note, so that a retry does not store it twice.
  private storedVersion: {
    key: string;
    document_id: string;
    version: number;
  } | null = null;

  constructor() {
    effect(() => {
      const record = this.record();
      this.api.scopedContext();
      const canRead = this.permissions().includes(mailGrants.read);
      const conversation = this.conversation();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.dialog()?.close();
        this.draft.set(null);
        this.notice.set(null);
        this.history.set([]);
        this.storedVersion = null;
        if (canRead) void this.loadHistory(record, conversation);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected id(part: string) {
    const stored = this.stored();
    return `record-mail-${this.record().id}${stored ? '-' + stored.key : ''}-${part}`;
  }

  private async loadHistory(record: MailRecord, conversation: boolean) {
    const signal = this.lifetime.signal;
    const result = await listMail(
      conversation ? { reference: record } : { about: record },
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted || result.kind !== 'ok') return;
    const stored = this.stored();
    this.history.set(
      result.value
        .filter(
          (mail) =>
            (conversation || mail.direction === 'outbound') &&
            // A delivery note's mails are the ones that carried it.
            (!stored ||
              mail.attachments.some(
                (file) => file.fileName === stored.fileName,
              )),
        )
        .slice(0, conversation ? 5 : 3),
    );
  }

  protected closed() {
    if (this.busy()) return;
    this.draft.set(null);
    if (this.notice()?.tone === 'error') this.notice.set(null);
  }

  async prepare() {
    if (!this.canSend() || this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await readPartner(
      this.api.requestHeaders(),
      signal,
      this.partnerId(),
    );
    if (signal.aborted) return;
    if (result.kind !== 'ready') {
      this.busy.set(false);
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
    this.busy.set(false);
    const { partner } = result;
    const to = partner.profile ? mailAddress(partner.profile.contact) : null;
    if (!to) {
      this.notice.set({ key: 'mailNoRecipient', tone: 'error' });
      return;
    }
    const template = mailTemplate(
      this.letter() ?? this.record().kind,
      partner.profile?.language ?? 'en',
      this.number(),
      partner.name,
    );
    this.subject.setValue(template.subject);
    this.text.setValue(template.text);
    this.notice.set(null);
    this.draft.set({ to, files });
    this.dialog()?.open();
  }

  // A PDF that Documents cannot print is stored at the record first.
  private async storedAttachment(
    stored: StoredPdf,
    signal: AbortSignal,
  ): Promise<{ document_id: string; version: number } | Message> {
    if (this.storedVersion?.key === stored.key) return this.storedVersion;
    const pdf = await stored.read(this.api.requestHeaders(), signal);
    if (signal.aborted) return 'busy';
    if (pdf.kind !== 'ready') return 'mailPdfUnavailable';
    const file = new File([pdf.pdf], stored.fileName, {
      type: 'application/pdf',
    });
    const task = new UploadTask(
      {
        headers: () => this.api.requestHeaders(),
        current: () => !signal.aborted && this.api.credentialStillCurrent(),
        signal,
      },
      file,
      'application/pdf',
    );
    await task.start({
      document: { title: stored.title, references: [stored.subject] },
    });
    const state = task.state();
    if (state.kind !== 'done')
      return ('message' in state && state.message) || 'mailStoreFailed';
    this.storedVersion = {
      key: stored.key,
      document_id: state.documentId,
      version: state.version,
    };
    return this.storedVersion;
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
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const stored = this.stored();
    let files = draft.files;
    if (stored) {
      const attachment = await this.storedAttachment(stored, signal);
      if (signal.aborted) return;
      if (typeof attachment === 'string') {
        this.busy.set(false);
        this.notice.set({ key: attachment, tone: 'error' });
        return;
      }
      files = [
        { document_id: attachment.document_id, version: attachment.version },
        ...files,
      ];
    }
    const key = JSON.stringify([record, draft, files, subject, text]);
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    const result = await sendRecordMail(
      this.retry.id,
      record,
      { to: draft.to, subject, text },
      this.api.requestHeaders(),
      signal,
      files,
      {
        purpose: this.purpose(),
        references: this.references(),
        printable: !stored,
      },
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
      this.dialog()?.close();
      this.draft.set(null);
      this.notice.set({
        key: 'mailSentTo',
        tone: 'neutral',
        values: { to: mail.to.join(', ') },
      });
    }
    this.history.update((list) =>
      [mail, ...list.filter((entry) => entry.id !== mail.id)].slice(
        0,
        this.conversation() ? 5 : 3,
      ),
    );
  }

  protected async previewPdf() {
    const stored = this.stored();
    if (stored) {
      if (this.busy()) return;
      const signal = this.lifetime.signal;
      this.busy.set(true);
      const result = await stored.read(this.api.requestHeaders(), signal);
      if (signal.aborted) return;
      this.busy.set(false);
      if (result.kind === 'ready') openPdfBlob(result.pdf);
      else this.notice.set({ key: 'mailPdfUnavailable', tone: 'error' });
      return;
    }
    await this.openPdf(this.attachmentPath() ?? this.pdfPath());
  }

  protected async openPdf(path = this.pdfPath()) {
    if (!path || this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    const result = await readOwnerPdf(path, this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ready') {
      if (!this.draft()) this.notice.set(null);
      openPdfBlob(result.pdf);
    } else this.notice.set({ key: 'mailPdfUnavailable', tone: 'error' });
  }
}
