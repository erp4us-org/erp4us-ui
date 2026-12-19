import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LucideInfo, LucideTriangleAlert } from '@lucide/angular';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import { MailboxDialog } from './mailbox-dialog';
import {
  mailPurposes,
  mailWorkGrants,
  readMailboxes,
  readMailboxStatus,
  removeMailbox,
  saveMailbox,
  switchMailbox,
  testOneMailbox,
  type MailboxEntry,
  type MailboxList,
  type MailboxPoll,
  type MailPurpose,
} from './mail-work-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';
import { Values } from './values';
import { severityAlert } from './severity';
import { Toasts } from './toasts';

type Row = {
  id: string;
  name: string;
  address: string | null;
  purposes: MailPurpose[];
  enabled: boolean;
  lastPoll: string | null;
  lastError: string | null;
  trashFailures: number;
  entry: MailboxEntry | null;
};

// Administration → Mail (erp4us#820): the company's mailboxes with their
// purposes, the last check and its problem, failed trash moves; add, edit,
// test, switch on/off and delete. A single mailbox can take every purpose.
// Mailboxes from the operator's mail file are shown read-only.
@Component({
  imports: [
    ActionIcon,
    Feedback,
    HlmAlertImports,
    HlmBadge,
    HlmButtonImports,
    HlmDialogImports,
    LucideInfo,
    LucideTriangleAlert,
    ListPanel,
    MailboxDialog,
    PageHeading,
    RecordCell,
    RecordList,
    StatusLabel,
  ],
  template: `
    <erp-page-heading [title]="t()('mailSettings')" [subtitle]="t()('mbIntro')">
      @if (editable()) {
        <button
          hlmBtn
          type="button"
          aria-haspopup="dialog"
          (click)="editor.open(null, !rows().length)"
        >
          <erp-action-icon action="create" />
          {{ t()('mbAdd') }}
        </button>
      }
    </erp-page-heading>
    @if (readNotice(); as notice) {
      <erp-feedback
        [tone]="notice === 'busy' ? 'neutral' : 'error'"
        [message]="t()(notice)"
      />
      @if (notice === 'mbUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="load()">
          <erp-action-icon action="retry" />
          {{ t()('mailRetry') }}
        </button>
      }
    }
    @if (loaded()) {
      <div class="grid gap-(--section-gap)">
        @if (failing(); as names) {
          <div hlmAlert [class]="severityAlert.warning">
            <svg lucideTriangleAlert aria-hidden="true"></svg>
            <h2 hlmAlertTitle class="m-0 text-sm">
              {{ t()('mbPollFailingTitle') }}
            </h2>
            <p hlmAlertDescription>
              {{ t()('mbPollFailing').replace('{mailboxes}', names) }}
            </p>
          </div>
        }
        @if (settings()?.source === 'file') {
          <div hlmAlert>
            <svg lucideInfo aria-hidden="true"></svg>
            <p hlmAlertDescription>{{ t()('mbFileNote') }}</p>
          </div>
        } @else if (settings() && !settings()!.editable) {
          <div hlmAlert>
            <svg lucideInfo aria-hidden="true"></svg>
            <p hlmAlertDescription>{{ t()('mbNoKey') }}</p>
          </div>
        }
        <section
          erpListPanel
          headingId="mailboxes-heading"
          [title]="t()('mbTitle')"
        >
          @let list = rows();
          <erp-record-list
            [caption]="t()('mbTitle')"
            [hideCaption]="true"
            [columns]="columns()"
            [rows]="list"
            [phoneSort]="false"
            [emptyText]="t()('mbNone')"
            key="id"
          >
            <ng-template [erpCellOf]="list" erpCell="name" let-row>
              <span class="grid">
                <span class="font-medium"
                  ><bdi>{{ row.name }}</bdi></span
                >
                @if (row.address) {
                  <bdi class="font-mono text-xs text-muted-foreground">{{
                    row.address
                  }}</bdi>
                }
              </span>
            </ng-template>
            <ng-template [erpCellOf]="list" erpCell="purposes" let-row>
              <span class="flex flex-wrap gap-1">
                @for (purpose of row.purposes; track purpose) {
                  <span hlmBadge variant="secondary">{{
                    t()(purposeLabel(purpose))
                  }}</span>
                }
              </span>
            </ng-template>
            <ng-template [erpCellOf]="list" erpCell="enabled" let-row>
              <erp-status-label [tone]="row.enabled ? 'success' : 'neutral'">{{
                t()(row.enabled ? 'mbOn' : 'mbOff')
              }}</erp-status-label>
            </ng-template>
            <ng-template [erpCellOf]="list" erpCell="error" let-row>
              @if (row.lastError) {
                <span class="text-destructive">{{ row.lastError }}</span>
              } @else {
                <span class="text-muted-foreground">–</span>
              }
            </ng-template>
            <ng-template [erpCellOf]="list" erpCell="trash" let-row>
              <span
                [title]="t()('mbTrashFailuresHelp')"
                [class]="
                  row.trashFailures
                    ? 'font-semibold text-destructive'
                    : 'text-muted-foreground'
                "
                >{{ row.trashFailures }}</span
              >
            </ng-template>
            <ng-template
              [erpCellOf]="list"
              erpCell="actions"
              [hiddenLabel]="true"
              let-row
            >
              <span class="flex justify-end gap-1">
                @if (canTest()) {
                  <button
                    hlmBtn
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    [disabled]="busy()"
                    [attr.aria-label]="t()('mbTest') + ': ' + row.name"
                    [title]="t()('mbTest')"
                    (click)="test(row)"
                  >
                    <erp-action-icon action="check" />
                  </button>
                }
                @if (editable() && row.entry) {
                  <button
                    hlmBtn
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    aria-haspopup="dialog"
                    [disabled]="busy()"
                    [attr.aria-label]="t()('mbEdit') + ': ' + row.name"
                    [title]="t()('mbEdit')"
                    (click)="editor.open(row.entry)"
                  >
                    <erp-action-icon action="edit" />
                  </button>
                  <button
                    hlmBtn
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    [disabled]="busy()"
                    [attr.aria-label]="
                      t()(row.enabled ? 'mbDisable' : 'mbEnable') +
                      ': ' +
                      row.name
                    "
                    [title]="t()(row.enabled ? 'mbDisable' : 'mbEnable')"
                    (click)="toggle(row)"
                  >
                    <erp-action-icon action="power" />
                  </button>
                  <button
                    hlmBtn
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    aria-haspopup="dialog"
                    [disabled]="busy()"
                    [attr.aria-label]="t()('mbDelete') + ': ' + row.name"
                    [title]="t()('mbDelete')"
                    (click)="confirmRemove(row)"
                  >
                    <erp-action-icon action="delete" />
                  </button>
                }
              </span>
            </ng-template>
          </erp-record-list>
          <erp-feedback
            [tone]="notice()?.tone === 'error' ? 'error' : 'neutral'"
            [message]="noticeText()"
          />
          @if (fallback().length) {
            <div hlmAlert [class]="severityAlert.warning">
              <svg lucideTriangleAlert aria-hidden="true"></svg>
              <p hlmAlertDescription>
                {{ t()('mbFallback').replace('{purposes}', fallbackText()) }}
              </p>
            </div>
          } @else if (rows().length > 1) {
            <p class="m-0 text-sm text-muted-foreground">
              {{ t()('mbFallbackNone') }}
            </p>
          }
        </section>
        @if (combinable(); as single) {
          <section
            class="grid gap-2 rounded-lg border bg-card px-4 py-(--section-gap) text-card-foreground"
            aria-labelledby="mailbox-combine"
          >
            <h2 id="mailbox-combine" class="m-0 text-base font-semibold">
              {{ t()('mbCombineTitle') }}
            </h2>
            <p class="m-0 max-w-[75ch] text-sm text-muted-foreground">
              {{ t()('mbCombineHelp') }}
            </p>
            <button
              hlmBtn
              variant="outline"
              type="button"
              class="w-fit"
              [disabled]="busy()"
              (click)="combine(single)"
            >
              <erp-action-icon action="link" />
              {{ t()('mbCombine') }}
            </button>
          </section>
        }
      </div>
    }
    <erp-mailbox-dialog #editor (saved)="saved()" />
    <hlm-dialog #removal>
      <hlm-dialog-content
        *hlmDialogPortal="let ctx"
        class="sm:max-w-md"
        [closeLabel]="t()('shellClose')"
      >
        <hlm-dialog-header>
          <h2 hlmDialogTitle>
            {{ t()('mbDeleteTitle').replace('{name}', removing()?.name ?? '') }}
          </h2>
          <p hlmDialogDescription>{{ t()('mbDeleteHelp') }}</p>
        </hlm-dialog-header>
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
            type="button"
            variant="destructive"
            [disabled]="busy()"
            (click)="remove()"
          >
            <erp-action-icon action="delete" />
            {{ t()('mbDelete') }}
          </button>
        </hlm-dialog-footer>
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class MailSettings {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly format = inject(Values).format;
  private readonly removal = viewChild.required<HlmDialog>('removal');
  private readonly has = (name: string) =>
    this.api.grant()?.permissions.includes(name) ?? false;
  private readonly canRead = computed(() => this.has(mailWorkGrants.read));
  private readonly canConfigure = computed(() =>
    this.has(mailWorkGrants.configure),
  );
  protected readonly canTest = computed(() => this.has(mailWorkGrants.manage));
  protected readonly settings = signal<MailboxList | null>(null);
  private readonly status = signal<MailboxPoll[]>([]);
  private readonly statusFallback = signal<MailPurpose[]>([]);
  protected readonly loaded = signal(false);
  protected readonly readNotice = signal<Message | null>('busy');
  protected readonly busy = signal(false);
  protected readonly removing = signal<Row | null>(null);
  protected readonly notice = signal<{
    key: Message;
    tone: 'neutral' | 'error';
    values?: Record<string, string>;
  } | null>(null);
  private readonly toasts = inject(Toasts);
  protected readonly severityAlert = severityAlert;
  /** Enabled mailboxes whose last check failed: a page-level problem. */
  protected readonly failing = computed(() =>
    this.rows()
      .filter((row) => row.enabled && row.lastError)
      .map((row) => row.name)
      .join(', '),
  );
  protected readonly editable = computed(
    () => this.canConfigure() && !!this.settings()?.editable,
  );
  protected readonly rows = computed((): Row[] => {
    const polls = this.status();
    const entries = this.settings()?.items;
    const ids = entries
      ? entries.map((entry) => entry.id)
      : polls.map((poll) => poll.id);
    return ids.map((id) => {
      const entry = entries?.find((item) => item.id === id) ?? null;
      const poll = polls.find((item) => item.id === id);
      return {
        id,
        name: entry?.name ?? poll?.name ?? id,
        address: entry?.smtp.from ?? entry?.imap.user ?? poll?.address ?? null,
        purposes: entry?.purposes ?? poll?.purposes ?? [],
        enabled: entry?.enabled ?? poll?.enabled ?? true,
        lastPoll: poll?.lastPollAt ?? null,
        lastError: poll?.lastError ?? null,
        trashFailures: poll?.trashFailures ?? 0,
        entry,
      };
    });
  });
  /** Purposes no mailbox carries, apart from general itself. */
  protected readonly fallback = computed(() =>
    (this.settings()?.fallback ?? this.statusFallback()).filter(
      (purpose) => purpose !== 'general',
    ),
  );
  protected readonly fallbackText = computed(() =>
    this.fallback()
      .map((purpose) => this.t()(this.purposeLabel(purpose)))
      .join(', '),
  );
  /** One editable mailbox that does not carry every purpose yet. */
  protected readonly combinable = computed(() => {
    const rows = this.rows();
    const entry = rows.length === 1 ? rows[0].entry : null;
    return this.editable() &&
      entry &&
      mailPurposes.some((purpose) => !entry.purposes.includes(purpose))
      ? entry
      : null;
  });
  protected readonly columns = computed((): RecordColumn<Row>[] => {
    const t = this.t();
    return [
      { key: 'name', label: t('mbName'), header: true, summary: 'title' },
      { key: 'purposes', label: t('mbPurposes') },
      { key: 'enabled', label: t('mbEnabled'), summary: 'status' },
      {
        key: 'poll',
        label: t('mbLastPoll'),
        value: (row) =>
          row.lastPoll ? this.format().instant(row.lastPoll) : t('mailNever'),
      },
      { key: 'error', label: t('mbLastError') },
      { key: 'trash', label: t('mbTrashFailures'), numeric: true },
      { key: 'actions', label: t('mbEdit'), hiddenLabel: true },
    ];
  });
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.canRead();
      this.canConfigure();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected purposeLabel(purpose: MailPurpose) {
    return `mwPurpose_${purpose}` as Message;
  }

  protected noticeText() {
    const notice = this.notice();
    if (!notice) return '';
    let text = this.t()(notice.key);
    for (const [key, value] of Object.entries(notice.values ?? {}))
      text = text.replace(`{${key}}`, value);
    return text;
  }

  protected async load() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    if (!this.canRead() && !this.canConfigure()) {
      this.loaded.set(false);
      this.readNotice.set('mailDenied');
      return;
    }
    this.readNotice.set('busy');
    const headers = this.api.requestHeaders();
    const [status, list] = await Promise.all([
      this.canRead() ? readMailboxStatus(headers, signal) : null,
      this.canConfigure() ? readMailboxes(headers, signal) : null,
    ]);
    if (signal.aborted) return;
    if (
      (status && status.kind !== 'ok') ||
      (list && list.kind !== 'ok') ||
      (!status && !list)
    ) {
      this.readNotice.set(
        status?.kind === 'denied' || list?.kind === 'denied'
          ? 'mailDenied'
          : 'mbUnavailable',
      );
      return;
    }
    this.status.set(status?.kind === 'ok' ? status.value.mailboxes : []);
    this.statusFallback.set(status?.kind === 'ok' ? status.value.fallback : []);
    this.settings.set(list?.kind === 'ok' ? list.value : null);
    this.readNotice.set(null);
    this.loaded.set(true);
  }

  protected saved() {
    this.notice.set(null);
    this.toasts.success(this.t()('mbSaved'));
    void this.load();
  }

  private async run(
    call: (
      signal: AbortSignal,
    ) => Promise<{ kind: string; detail?: string | null }>,
    success: Message,
  ) {
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await call(signal);
    if (signal.aborted) return;
    this.busy.set(false);
    this.notice.set(null);
    const t = this.t();
    if (result.kind === 'ok') {
      this.toasts.success(t(success));
      await this.load();
    } else
      this.toasts.error(
        result.kind === 'conflict'
          ? t('mbConflict').replace('{detail}', result.detail ?? '')
          : t(result.kind === 'denied' ? 'mwDenied' : 'mwActionFailed'),
        t('mailSettings'),
      );
  }

  protected toggle(row: Row) {
    void this.run(
      (signal) =>
        switchMailbox(row.id, !row.enabled, this.api.requestHeaders(), signal),
      'mbSwitched',
    );
  }

  protected confirmRemove(row: Row) {
    this.removing.set(row);
    this.removal().open();
  }

  protected async remove() {
    const row = this.removing();
    if (!row) return;
    await this.run(
      (signal) => removeMailbox(row.id, this.api.requestHeaders(), signal),
      'mbDeleted',
    );
    this.removal().close();
  }

  /** The one mailbox takes every purpose; its passwords stay as stored. */
  protected combine(entry: MailboxEntry) {
    void this.run(
      (signal) =>
        saveMailbox(
          entry.id,
          {
            ...(entry.name ? { name: entry.name } : {}),
            purposes: [...mailPurposes],
            enabled: entry.enabled,
            imap: {
              host: entry.imap.host,
              port: entry.imap.port,
              tls: entry.imap.tls,
              user: entry.imap.user,
              folder: entry.imap.folder ?? 'INBOX',
              trash_folder: entry.imap.trashFolder ?? 'Trash',
            },
            smtp: {
              host: entry.smtp.host,
              port: entry.smtp.port,
              tls: entry.smtp.tls,
              user: entry.smtp.user,
              from: entry.smtp.from ?? entry.smtp.user,
            },
          },
          this.api.requestHeaders(),
          signal,
        ),
      'mbCombined',
    );
  }

  protected async test(row: Row) {
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.notice.set({ key: 'busy', tone: 'neutral' });
    const result = await testOneMailbox(
      row.id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind !== 'ok') {
      this.notice.set({ key: 'mailTestUnavailable', tone: 'error' });
      return;
    }
    const t = this.t();
    const side = (check: { ok: boolean; error: string | null }) =>
      check.ok
        ? t('mbTestOk')
        : t('mbTestFailed').replace('{error}', check.error ?? '');
    const failed = !result.value.imap.ok || !result.value.smtp.ok;
    this.notice.set({
      key: 'mbTestResult',
      tone: failed ? 'error' : 'neutral',
      values: {
        name: row.name,
        imap: side(result.value.imap),
        smtp: side(result.value.smtp),
      },
    });
  }
}
