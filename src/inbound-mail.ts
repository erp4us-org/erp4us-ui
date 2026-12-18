import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { formatBytes } from './administration-format';
import { ArticleApi, isArticleId } from './article-api';
import { DocumentTitle } from './document-title';
import {
  inboundMailRoute,
  mailAttachmentPath,
  mailGrants,
  readMail,
  type Mail,
  type MailAttachment,
} from './mail-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { FilterBar, type ActiveFilter } from './filter-bar';
import {
  mailRecords,
  mailWorkGrants,
  readMailWork,
  readReceived,
  type MailWorkState,
  type WorkMail,
} from './mail-work-api';
import { mailRecordLabel } from './mail-work-links';
import { saveBlob } from './sales-invoice-api';
import {
  readFile,
  receiveFromMail,
  supplierInvoiceGrants,
  supplierInvoicesRoute,
} from './supplier-invoice-api';
import {
  receiveNotice,
  ReceiveNoticeView,
  type ReceiveNotice,
} from './supplier-invoice-upload';
import {
  Feedback,
  ListPanel,
  PageHeading,
  parentCrumbs,
  StatusLabel,
} from './ui';
import { Values } from './values';

const kinds: Record<string, Message> = {
  pdf: 'inboxKind_pdf',
  e_invoice: 'inboxKind_e_invoice',
  png: 'inboxKind_png',
  jpeg: 'inboxKind_jpeg',
  text: 'inboxKind_text',
  csv: 'inboxKind_csv',
};

/** The owner's reason as a sentence of its own. */
const sentence = (text: string) =>
  text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** "Attachment X skipped: reason" or "file · kind", in plain words. */
function attachmentText(
  t: (key: Message) => string,
  attachment: MailAttachment,
) {
  if (attachment.status === 'skipped')
    return t('inboxAttachmentSkipped')
      .replace('{name}', attachment.fileName)
      .replace('{reason}', attachment.reason ?? '–');
  return `${attachment.fileName} · ${t(kinds[attachment.kind ?? ''] ?? 'inboxKindOther')}`;
}

// Mail received in the company mailbox (erp4us#812): sender, subject, date
// and what happened to each attachment. Skipped mail and attachments show
// the intake filter's reason; nothing skipped was stored or opened.
@Component({
  imports: [
    ActionIcon,
    Feedback,
    FilterBar,
    HlmButton,
    ListPanel,
    PageHeading,
    RecordCell,
    RecordList,
    StatusLabel,
  ],
  template: `
    <erp-page-heading [title]="t()('inboundMail')" />
    @if (!canRead()) {
      <erp-feedback
        [message]="t()(api.freshCredential() ? 'inboxDenied' : 'siSignIn')"
      />
    } @else {
      <section
        erpListPanel
        headingId="inbound-mail-results"
        [showTitle]="false"
        [title]="t()('inboundMail')"
      >
        <erp-filter-bar
          [chipsOnly]="true"
          [facets]="facets()"
          [active]="activeFilters()"
          (chosen)="show($event.value)"
          (cleared)="show('all')"
          (removed)="show('all')"
        />
        @let state = loaded();
        @if (state.kind === 'loading') {
          <erp-feedback [message]="t()('busy')" />
        } @else if (state.kind === 'denied') {
          <erp-feedback tone="error" [message]="t()('inboxDenied')" />
        } @else if (state.kind === 'failed') {
          <erp-feedback tone="error" [message]="t()('inboxUnavailable')" />
          <button hlmBtn variant="outline" type="button" (click)="reload()">
            <erp-action-icon action="retry" />
            {{ t()('inboxRetry') }}
          </button>
        } @else if (state.kind === 'ok') {
          @let items = state.items;
          @if (items.length) {
            <erp-record-list
              [caption]="t()('inboundMail')"
              [hideCaption]="true"
              [columns]="columns()"
              [rows]="items"
              key="id"
            >
              <ng-template [erpCellOf]="items" erpCell="attachments" let-mail>
                @if (mail.attachments.length) {
                  <ul class="m-0 grid list-none gap-0.5 p-0">
                    @for (file of mail.attachments; track $index) {
                      <li
                        class="inline-flex items-start gap-1"
                        [class.text-muted-foreground]="
                          file.status === 'skipped'
                        "
                      >
                        <erp-action-icon
                          class="mt-0.5"
                          [action]="
                            file.status === 'skipped'
                              ? 'stop'
                              : file.kind === 'e_invoice'
                                ? 'eInvoice'
                                : 'file'
                          "
                        />
                        {{ attachmentText(t(), file) }}
                      </li>
                    }
                  </ul>
                } @else {
                  <span class="text-muted-foreground">{{
                    t()('inboxNoAttachments')
                  }}</span>
                }
              </ng-template>
              <ng-template [erpCellOf]="items" erpCell="work" let-mail>
                @if (mail.work; as work) {
                  <span class="grid justify-items-start gap-0.5">
                    <erp-status-label [tone]="workTone[work.state]">{{
                      t()(workLabel[work.state])
                    }}</erp-status-label>
                    @if (work.state === 'deleted' && mail.trash; as trash) {
                      <span class="text-xs text-muted-foreground">{{
                        t()(trashLabel[trash.state])
                      }}</span>
                    } @else if (recordsOf(mail).length) {
                      <span class="text-xs text-muted-foreground">{{
                        recordText(mail)
                      }}</span>
                    } @else if (work.state !== 'done') {
                      <span class="text-xs text-muted-foreground">{{
                        t()('inboxUnassigned')
                      }}</span>
                    }
                  </span>
                }
              </ng-template>
              <ng-template [erpCellOf]="items" erpCell="status" let-mail>
                @if (mail.state === 'skipped') {
                  <span class="grid justify-items-start gap-0.5">
                    <erp-status-label tone="warning">{{
                      t()('mailSkipped')
                    }}</erp-status-label>
                    @if (mail.reason) {
                      <span class="text-sm text-muted-foreground">{{
                        sentence(mail.reason)
                      }}</span>
                    }
                  </span>
                } @else {
                  <erp-status-label>{{ t()('mailReceived') }}</erp-status-label>
                }
              </ng-template>
            </erp-record-list>
          } @else {
            <erp-feedback [message]="t()('inboxEmpty')" />
          }
          @if (state.more && view() === 'all') {
            <button
              hlmBtn
              variant="outline"
              size="sm"
              type="button"
              [disabled]="moreBusy()"
              (click)="more(items)"
            >
              <erp-action-icon action="history" />
              {{ t()('inboxMore') }}
            </button>
          }
        }
      </section>
    }
  `,
})
export class InboundMail {
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly format = inject(Values).format;
  protected readonly attachmentText = attachmentText;
  protected readonly sentence = sentence;
  private readonly router = inject(Router);
  private readonly link = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  /** `unassigned`: new received mail that no record holds yet. */
  protected readonly view = computed(() =>
    this.link().get('view') === 'unassigned' &&
    (this.api.grant()?.permissions.includes(mailWorkGrants.process) ?? false)
      ? 'unassigned'
      : 'all',
  );
  protected readonly workLabel = {
    new: 'mwState_new',
    assigned: 'mwState_assigned',
    done: 'mwState_done',
    deleted: 'mwState_deleted',
  } as const satisfies Record<MailWorkState, Message>;
  protected readonly workTone = {
    new: 'warning',
    assigned: 'neutral',
    done: 'success',
    deleted: 'neutral',
  } as const;
  protected readonly trashLabel = {
    pending: 'inboxTrashPending',
    moved: 'inboxTrashMoved',
    not_found: 'inboxTrashNotFound',
    failed: 'inboxTrashFailed',
  } as const satisfies Record<string, Message>;
  protected readonly facets = computed(() =>
    this.api.grant()?.permissions.includes(mailWorkGrants.process)
      ? [
          {
            key: 'view',
            label: this.t()('inboxShow'),
            options: [
              { value: 'all', label: this.t()('inboxAll') },
              {
                value: 'unassigned',
                label: this.t()('inboxFilterUnassigned'),
              },
            ],
          },
        ]
      : [],
  );
  protected readonly activeFilters = computed((): ActiveFilter[] =>
    this.view() === 'unassigned'
      ? [
          {
            key: 'view',
            label: `${this.t()('inboxShow')}: ${this.t()('inboxFilterUnassigned')}`,
          },
        ]
      : [],
  );
  protected show(value: string) {
    const view = value === 'unassigned' ? 'unassigned' : null;
    void this.router.navigate([], {
      queryParams: { view },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  protected recordsOf(mail: WorkMail) {
    return mailRecords(mail);
  }
  protected recordText(mail: WorkMail) {
    return mailRecords(mail)
      .map((ref) => mailRecordLabel(this.t(), ref))
      .join(', ');
  }
  protected readonly canRead = computed(
    () =>
      this.api.freshCredential() &&
      (this.api.grant()?.permissions.includes(mailGrants.read) ?? false),
  );
  private readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly reloads = signal(0);
  protected readonly loaded = signal<
    | { kind: 'loading' | 'denied' | 'failed' }
    | { kind: 'ok'; items: WorkMail[]; more: boolean }
  >({ kind: 'loading' });
  protected readonly moreBusy = signal(false);
  private controller = new AbortController();
  protected readonly columns = computed((): RecordColumn<WorkMail>[] => {
    const t = this.t();
    const format = this.format();
    const scope = this.scopeQuery();
    return [
      {
        key: 'received',
        label: t('inboxReceived'),
        value: (mail) => format.instant(mail.createdAt),
        sort: (mail) => mail.createdAt,
      },
      {
        key: 'from',
        summary: 'reference',
        label: t('inboxFrom'),
        value: (mail) => mail.from,
        sort: (mail) => mail.from,
      },
      {
        key: 'subject',
        summary: 'title',
        label: t('mailSubject'),
        header: true,
        value: (mail) => mail.subject,
        sort: (mail) => mail.subject,
        link: (mail) =>
          scope
            ? { route: [inboundMailRoute, mail.id], queryParams: scope }
            : null,
      },
      { key: 'attachments', label: t('inboxAttachments') },
      { key: 'work', label: t('inboxWork') },
      { key: 'status', summary: 'status', label: t('inboxStatus') },
    ];
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller.abort());
    effect((onCleanup) => {
      this.api.scopedContext();
      this.reloads();
      const view = this.view();
      if (!this.canRead() || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      this.controller = controller;
      onCleanup(() => controller.abort());
      this.loaded.set({ kind: 'loading' });
      this.moreBusy.set(false);
      const headers = this.api.requestHeaders();
      if (view === 'unassigned') {
        // New mail of every purpose; those without a record are unassigned.
        void readMailWork(
          { state: 'new', limit: 200 },
          headers,
          controller.signal,
        ).then((read) => {
          if (controller.signal.aborted) return;
          this.loaded.set(
            read.kind === 'ok'
              ? {
                  kind: 'ok',
                  items: read.value.items
                    .filter((mail) => !mailRecords(mail).length)
                    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
                  more: false,
                }
              : { kind: read.kind === 'denied' ? 'denied' : 'failed' },
          );
        });
        return;
      }
      void readReceived(headers, controller.signal).then((read) => {
        if (controller.signal.aborted) return;
        this.loaded.set(
          read.kind === 'ok'
            ? { kind: 'ok', items: read.value, more: read.value.length >= 50 }
            : { kind: read.kind === 'denied' ? 'denied' : 'failed' },
        );
      });
    });
  }

  protected reload() {
    this.reloads.update((value) => value + 1);
  }

  protected async more(items: WorkMail[]) {
    const last = items.at(-1);
    if (!last || this.moreBusy()) return;
    const controller = this.controller;
    this.moreBusy.set(true);
    const read = await readReceived(
      this.api.requestHeaders(),
      controller.signal,
      last.createdAt,
    );
    if (controller.signal.aborted) return;
    this.moreBusy.set(false);
    if (read.kind !== 'ok') {
      this.loaded.set({ kind: read.kind === 'denied' ? 'denied' : 'failed' });
      return;
    }
    const known = new Set(items.map(({ id }) => id));
    this.loaded.set({
      kind: 'ok',
      items: [...items, ...read.value.filter(({ id }) => !known.has(id))],
      more: read.value.length >= 50,
    });
  }
}

type Row = MailAttachment & { index: number };

// One received mail: its plain text (never rendered as markup) and the
// attachments; kept ones download with the bearer token, an e-invoice can
// be checked as a supplier invoice.
@Component({
  imports: [
    ActionIcon,
    Feedback,
    HlmButton,
    PageHeading,
    ReceiveNoticeView,
    RecordCell,
    RecordList,
    StatusLabel,
  ],
  template: `
    <erp-page-heading
      [title]="mail()?.subject ?? t()('inboundMail')"
      [subtitle]="mail()?.from"
      [crumbs]="crumbs()"
    />
    @if (message(); as notice) {
      <erp-feedback
        [tone]="notice === 'busy' ? 'neutral' : 'error'"
        [message]="t()(notice)"
      />
    }
    @if (mail(); as current) {
      <div class="grid gap-4">
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="inbound-mail-facts"
        >
          <h2 id="inbound-mail-facts" class="mt-0 mb-3 text-base font-semibold">
            {{ t()('inboxMessage') }}
          </h2>
          @if (current.state === 'skipped') {
            <erp-feedback
              tone="error"
              [message]="
                t()('inboxMailSkipped').replace(
                  '{reason}',
                  current.reason ?? '–'
                )
              "
            />
          }
          <dl
            class="m-0 mb-3 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('inboxFrom') }}</dt>
            <dd>{{ current.from }}</dd>
            <dt>{{ t()('mailTo') }}</dt>
            <dd>{{ current.to.join(', ') }}</dd>
            <dt>{{ t()('inboxReceived') }}</dt>
            <dd>{{ format().instant(current.createdAt) }}</dd>
            @if (current.size !== null) {
              <dt>{{ t()('inboxSize') }}</dt>
              <dd>{{ size(current.size) }}</dd>
            }
          </dl>
          @if (current.text) {
            <pre
              class="m-0 max-h-[32rem] overflow-auto rounded-md border bg-muted/40 p-3 font-sans text-sm whitespace-pre-wrap"
              >{{ current.text }}</pre>
          } @else {
            <p class="m-0 text-muted-foreground">{{ t()('inboxTextNone') }}</p>
          }
        </section>
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="inbound-mail-attachments"
        >
          <h2
            id="inbound-mail-attachments"
            class="mt-0 mb-3 text-base font-semibold"
          >
            {{ t()('inboxAttachments') }}
          </h2>
          @let rows = attachmentRows();
          <erp-record-list
            [caption]="t()('inboxAttachments')"
            [hideCaption]="true"
            [columns]="columns()"
            [rows]="rows"
            [phoneSort]="false"
            [emptyText]="t()('inboxNoAttachments')"
            key="index"
          >
            <ng-template [erpCellOf]="rows" erpCell="status" let-row>
              @if (row.status === 'skipped') {
                <span class="grid justify-items-start gap-0.5">
                  <erp-status-label tone="warning">{{
                    t()('mailSkipped')
                  }}</erp-status-label>
                  <span class="text-sm text-muted-foreground">{{
                    sentence(row.reason ?? '')
                  }}</span>
                </span>
              } @else {
                <erp-status-label tone="success">{{
                  t()('inboxAttachmentKept')
                }}</erp-status-label>
              }
            </ng-template>
            <ng-template
              [erpCellOf]="rows"
              erpCell="actions"
              [hiddenLabel]="true"
              let-row
            >
              @if (
                row.status !== 'skipped' && current.direction === 'inbound'
              ) {
                <span class="flex flex-wrap gap-2">
                  @if (row.kind === 'e_invoice' && canReceive()) {
                    <button
                      hlmBtn
                      size="sm"
                      type="button"
                      [disabled]="busy()"
                      (click)="check(current, row)"
                    >
                      <erp-action-icon action="invoice" />
                      {{ t()('inboxCheckInvoice') }}
                    </button>
                  }
                  <button
                    hlmBtn
                    size="sm"
                    variant="outline"
                    type="button"
                    [disabled]="busy()"
                    (click)="download(current, row)"
                  >
                    <erp-action-icon action="download" />
                    {{ t()('inboxDownload') }}
                  </button>
                </span>
              }
            </ng-template>
          </erp-record-list>
          <erp-receive-notice [notice]="notice()" />
        </section>
      </div>
    }
  `,
})
export class InboundMailDetail {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly access = computed(() => {
    const id = this.path()[2]?.path;
    const scope =
      this.query().keys.length === 2
        ? recordLinkScope(this.query())
        : 'invalid';
    if (!id || !isArticleId(id) || !scope || scope === 'invalid')
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential()) return { error: 'siSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      mailGrants.read,
    );
    if (error) return { error };
    return { id: id.toLowerCase(), context: this.api.scopedContext() };
  });
  private readonly result = linkedSignal<
    unknown,
    { kind: 'ok'; value: Mail } | { kind: 'failed'; message: Message } | null
  >({ source: this.access, computation: () => null });
  protected readonly mail = computed(() => {
    const result = this.result();
    return result?.kind === 'ok' ? result.value : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    const result = this.result();
    if (!result) return 'busy';
    return result.kind === 'ok' ? null : result.message;
  });
  protected readonly crumbs = computed(() =>
    parentCrumbs({ label: this.t()('inboundMail'), route: [inboundMailRoute] }),
  );
  protected readonly canReceive = computed(
    () =>
      this.api.grant()?.permissions.includes(supplierInvoiceGrants.receive) ??
      false,
  );
  protected readonly attachmentRows = computed((): Row[] =>
    (this.mail()?.attachments ?? []).map((attachment, index) => ({
      ...attachment,
      index,
    })),
  );
  protected readonly columns = computed((): RecordColumn<Row>[] => {
    const t = this.t();
    return [
      {
        key: 'file',
        summary: 'title',
        label: t('inboxFile'),
        header: true,
        value: (row) => row.fileName,
      },
      {
        key: 'type',
        label: t('inboxType'),
        value: (row) =>
          row.status === 'skipped'
            ? row.mediaType
            : t(kinds[row.kind ?? ''] ?? 'inboxKindOther'),
      },
      {
        key: 'size',
        label: t('inboxSize'),
        numeric: true,
        value: (row) => this.size(row.size),
      },
      { key: 'status', summary: 'status', label: t('inboxStatus') },
      { key: 'actions', label: t('inboxDownload'), hiddenLabel: true },
    ];
  });
  protected readonly size = (bytes: number) =>
    formatBytes(this.preferences.locale(), bytes).split(' (')[0];
  protected readonly sentence = sentence;
  protected readonly busy = signal(false);
  protected readonly notice = signal<ReceiveNotice | null>(null);
  private lifetime = new AbortController();

  constructor() {
    inject(DocumentTitle).record(() => this.mail()?.subject);
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const access = this.access();
      if (!access.id || !this.api.credentialStillCurrent()) return;
      this.lifetime.abort();
      this.lifetime = new AbortController();
      this.notice.set(null);
      this.busy.set(false);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readMail(
        access.id,
        this.api.requestHeaders(),
        controller.signal,
      ).then((read) => {
        if (controller.signal.aborted) return;
        this.result.set(
          read.kind === 'ok'
            ? read
            : {
                kind: 'failed',
                message:
                  read.kind === 'denied'
                    ? 'inboxDenied'
                    : read.kind === 'missing'
                      ? 'inboxMissing'
                      : 'inboxReadFailed',
              },
        );
      });
    });
  }

  protected async download(mail: Mail, row: Row) {
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ message: 'busy', tone: 'neutral' });
    const read = await readFile(
      mailAttachmentPath(mail.id, row.index),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (read.kind !== 'ready') {
      this.notice.set({ message: 'inboxDownloadFailed', tone: 'error' });
      return;
    }
    this.notice.set(null);
    saveBlob(read.file, row.fileName);
  }

  protected async check(mail: Mail, row: Row) {
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ message: 'busy', tone: 'neutral' });
    const result = await receiveFromMail(
      mail.id,
      row.index,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.notice.set(null);
      void this.router.navigate([supplierInvoicesRoute, result.value.id], {
        queryParams: recordScopeQuery(this.api.grant()),
      });
      return;
    }
    this.notice.set(receiveNotice(result));
  }
}

@Component({
  selector: 'erp-inbound-mail-guide',
  template: `
    <p>{{ t()('inboxGuideIntro') }}</p>
    <p>{{ t()('inboxGuideSkipped') }}</p>
    <p>{{ t()('inboxGuideInvoices') }}</p>
  `,
})
export class InboundMailGuide {
  protected readonly t = inject(Preferences).t;
}
