import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  Injector,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideBell } from '@lucide/angular';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import { materialShortagesRoute } from './material-shortages-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { SeverityIcon, type Severity } from './severity';
import { Feedback } from './ui';
import { taxAdvisorExportRoute } from './open-items-api';
import { recordTitle } from './record-texts';
import { taskLink } from './workspace-tasks-api';
import {
  advanceNotificationState,
  readNotificationPage,
  type NotificationReadError,
  type NotificationUpdate,
  type WorkspaceNotification,
} from './workspace-notifications-api';
import {
  WorkspaceNotifications,
  type SessionNotice,
} from './workspace-notifications';

type Entry = {
  key: string;
  severity: Severity;
  title: string;
  detail: string;
  occurredAt: string;
  unread: boolean;
  done: boolean;
  owner?: WorkspaceNotification;
  link?: Link | null;
  session?: SessionNotice;
};

type Link = {
  route: string[];
  queryParams: Record<string, string> | undefined;
};

type Group = { key: 'todo' | 'info' | 'done'; title: Message; items: Entry[] };

type Loaded =
  | NotificationReadError
  | { kind: 'page'; items: WorkspaceNotification[]; nextCursor: string | null };

type Action = {
  result: 'pending' | 'confirmed' | 'denied' | 'missing' | 'unconfirmed';
  state: NotificationUpdate;
};

/**
 * The notification popup: centred like the search, grouped into to do, info
 * and done. An entry opens its record; read and done are set inline and only
 * for the signed-in actor. Failures of the user's own actions in this tab
 * (from error toasts) are listed too until marked done.
 */
@Component({
  selector: 'erp-workspace-notification-center',
  imports: [ActionIcon, Feedback, LucideBell, RouterLink, SeverityIcon],
  template: `
    <dialog
      #center
      id="workspace-notifications"
      class="notify-center"
      aria-labelledby="workspace-notifications-title"
      (close)="closed()"
      (click)="closeOnBackdrop($event)"
      (keydown)="navigate($event)"
    >
      <div class="center-head">
        <svg class="lead" lucideBell aria-hidden="true"></svg>
        <h2 id="workspace-notifications-title">
          {{ t()('shellNotifications') }}
        </h2>
        @if (scopeLabel()) {
          <span class="scope-chip" [title]="scopeLabel()">{{
            scopeLabel()
          }}</span>
        }
        @if (access().kind === 'allowed') {
          <button
            type="button"
            class="icon"
            [attr.aria-disabled]="busy() || null"
            [attr.aria-label]="t()('notificationsRefresh')"
            [title]="t()('notificationsRefresh')"
            (click)="reload()"
          >
            <erp-action-icon action="retry" />
          </button>
        }
        <button
          type="button"
          class="icon"
          [title]="t()('shellClose')"
          (click)="close()"
        >
          <span class="sr-only">{{ t()('shellClose') }}</span><kbd
            aria-hidden="true"
            >Esc</kbd
          >
        </button>
      </div>
      <div class="results">
        @if (open()) {
          @if (accessMessage(); as message) {
            <p class="state">{{ message }}</p>
          }
          <erp-feedback [message]="pageMessage()" />
          @for (group of groups(); track group.key) {
            <section
              class="group"
              [attr.aria-labelledby]="'notify-group-' + group.key"
            >
              <h3 [id]="'notify-group-' + group.key">
                {{ t()(group.title) }} · {{ group.items.length }}
              </h3>
              <ul>
                @for (entry of group.items; track entry.key) {
                  <li
                    class="entry"
                    [class.unread]="entry.unread"
                    [attr.data-entry]="entry.key"
                  >
                    <span class="item-icon">
                      <erp-severity-icon [severity]="entry.severity" />
                    </span>
                    @if (entry.link; as link) {
                      <a
                        class="item-text"
                        [id]="'notification-' + entry.key"
                        [routerLink]="link.route"
                        [queryParams]="link.queryParams"
                        (click)="follow($event)"
                      >
                        <bdi>{{ entry.title }}</bdi>
                        <small>{{ entry.detail }}</small>
                        <small
                          ><time [attr.datetime]="entry.occurredAt">{{
                            dateLabel(entry.occurredAt)
                          }}</time>
                          · {{ stateLabel(entry) }}</small
                        >
                      </a>
                    } @else {
                      <span
                        class="item-text"
                        [id]="'notification-' + entry.key"
                      >
                        <bdi>{{ entry.title }}</bdi>
                        @if (entry.detail) {
                          <small>{{ entry.detail }}</small>
                        }
                        <small
                          ><time [attr.datetime]="entry.occurredAt">{{
                            dateLabel(entry.occurredAt)
                          }}</time></small
                        >
                      </span>
                    }
                    <span class="item-actions">
                      @if (entry.owner && entry.unread) {
                        <button
                          type="button"
                          class="icon"
                          [attr.aria-disabled]="busy() || null"
                          [attr.aria-label]="t()('notificationsMarkRead')"
                          [attr.aria-describedby]="'notification-' + entry.key"
                          [title]="t()('notificationsMarkRead')"
                          (click)="advance(entry, 'read')"
                        >
                          <erp-action-icon action="choose" />
                        </button>
                      }
                      @if (!entry.done) {
                        <button
                          type="button"
                          class="icon"
                          [attr.aria-disabled]="(entry.owner && busy()) || null"
                          [attr.aria-label]="t()('notificationsAcknowledge')"
                          [attr.aria-describedby]="'notification-' + entry.key"
                          [title]="t()('notificationsAcknowledge')"
                          (click)="advance(entry, 'acknowledged')"
                        >
                          <erp-action-icon action="check" />
                        </button>
                      }
                    </span>
                  </li>
                }
              </ul>
            </section>
          }
          @if (nextCursor(); as cursor) {
            <button
              type="button"
              class="more"
              [attr.aria-disabled]="busy() || null"
              (click)="more(cursor)"
            >
              <erp-action-icon action="expand" />
              {{ t()('notifyMore') }}
            </button>
          }
        }
      </div>
      <div class="center-foot">
        <span><kbd>↑</kbd> <kbd>↓</kbd> {{ t()('searchKeysSelect') }}</span>
        <span><kbd>↵</kbd> {{ t()('searchKeysOpen') }}</span>
        <span><kbd>Esc</kbd> {{ t()('shellClose') }}</span>
        <erp-feedback class="foot-status" [message]="actionMessage()" />
        <span class="foot-scope">{{ t()('notifyPersonal') }}</span>
      </div>
    </dialog>
  `,
  styles: `
    /* The footer lays out its controls; the popup takes no cell there. */
    :host {
      display: contents;
    }

    /* The same frame as the central search (workspace-goal-input). */
    kbd {
      font: 0.75rem var(--font-mono);
      padding: 0 0.4em;
      border: var(--border-width) solid var(--edge);
      border-block-end-width: 2px;
      border-radius: var(--radius-sm);
      color: var(--muted);
      background: var(--surface);
    }

    .notify-center {
      inline-size: min(44rem, calc(100vw - 2rem));
      max-block-size: calc(100dvh - 8rem);
      margin: 6rem auto auto;
      padding: 0;
      border: 0;
      border-radius: calc(var(--radius-lg) * 1.4);
      color: var(--ink);
      background: var(--surface);
      font-size: 1rem;
      box-shadow:
        0 24px 64px rgb(16 24 40 / 30%),
        0 0 0 1px var(--edge);
      overflow: hidden;
    }

    .notify-center[open] {
      display: flex;
      flex-direction: column;
    }

    .notify-center::backdrop {
      background: rgb(17 21 27 / 40%);
      backdrop-filter: blur(3px);
    }

    .center-head {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-block-end: var(--border-width) solid var(--edge);
    }

    .center-head h2 {
      margin: 0 auto 0 0;
      font-size: 1.1rem;
      font-weight: 600;
    }

    .lead {
      color: var(--muted);
      margin-inline: var(--space-2);
    }

    .scope-chip {
      padding: var(--space-1) var(--space-3);
      border-radius: 999px;
      color: var(--accent);
      background: var(--accent-soft);
      font-size: 0.85rem;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-inline-size: 0;
      max-inline-size: 45%;
    }

    .icon {
      display: inline-grid;
      place-items: center;
      min-inline-size: var(--control);
      padding: 0 var(--space-2);
      border-color: transparent;
      background: transparent;
    }

    .results {
      overflow: auto;
      min-block-size: 8rem;
      padding: var(--space-2) var(--space-3) var(--space-3);
      overflow-wrap: anywhere;
    }

    .state {
      margin: var(--space-3);
      color: var(--muted);
    }

    .group {
      padding-block: var(--space-2) 0;
    }

    .group h3 {
      margin: var(--space-1) var(--space-3);
      color: var(--muted);
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .entry {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius);
    }

    .entry:hover,
    .entry:focus-within {
      background: var(--accent-soft);
      box-shadow: inset 3px 0 0 var(--accent);
    }

    .item-icon {
      display: grid;
      place-items: center;
      inline-size: 2rem;
      block-size: 2rem;
      flex: none;
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
      background: var(--nav);
    }

    .item-icon svg {
      inline-size: 1rem;
      block-size: 1rem;
    }

    .item-text {
      flex: 1;
      min-inline-size: 0;
      color: inherit;
      text-decoration: none;
    }

    .item-text:focus-visible {
      outline: none;
    }

    .unread .item-text bdi {
      font-weight: 600;
    }

    .item-text small {
      display: block;
      color: var(--muted);
      font-size: 0.8rem;
    }

    .item-actions {
      display: flex;
      flex: none;
      gap: var(--space-1);
    }

    .more {
      margin: var(--space-2) var(--space-3);
    }

    .center-foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-4);
      padding: var(--space-2) var(--space-4);
      border-block-start: var(--border-width) solid var(--edge);
      color: var(--muted);
      background: var(--nav);
      font-size: 0.78rem;
    }

    .foot-scope {
      margin-inline-start: auto;
    }

    @media (any-pointer: coarse) {
      .entry,
      .icon {
        min-block-size: 44px;
        min-inline-size: 44px;
      }
    }

    /* Phones: a full-height sheet, as the search. */
    @media (max-width: 760px) {
      .notify-center {
        inline-size: 100vw;
        max-inline-size: 100vw;
        block-size: 100dvh;
        max-block-size: 100dvh;
        margin: 0;
        border-radius: 0;
      }
      .notify-center[open] .results {
        flex: 1;
      }
      .center-head {
        gap: var(--space-1);
        padding-inline: var(--space-2);
      }
      .icon {
        min-block-size: 44px;
        min-inline-size: 44px;
      }
      .center-foot kbd,
      .center-foot > span:not(.foot-scope) {
        display: none;
      }
      .foot-scope {
        margin-inline-start: 0;
      }
    }
  `,
})
export class WorkspaceNotificationCenter {
  private readonly notifications = inject(WorkspaceNotifications);
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly access = this.notifications.access;
  private readonly injector = inject(Injector);
  private readonly center =
    viewChild.required<ElementRef<HTMLDialogElement>>('center');
  protected readonly open = signal(false);

  protected readonly scopeLabel = computed(() => {
    const access = this.access();
    return access.kind === 'allowed' ? this.api.scopeLabel(access.grant) : '';
  });
  protected readonly scopeQuery = computed(() => {
    const access = this.access();
    return recordScopeQuery(
      access.kind === 'allowed' ? access.grant : undefined,
    );
  });
  protected readonly accessMessage = computed(() => {
    const t = this.t();
    switch (this.access().kind) {
      case 'disabled':
        return t('notificationsDisabled');
      case 'unknown':
        return t('notificationsUnknown');
      case 'denied':
        return t('notificationsDenied');
      default:
        return '';
    }
  });

  /** The cursor of the last page asked for; null is the first page. */
  private readonly request = linkedSignal({
    source: () => ({ access: this.access(), open: this.open() }),
    computation: () => ({ cursor: null as string | null, reload: 0 }),
  });
  private readonly loaded = linkedSignal({
    source: this.request,
    computation: (
      request,
      previous,
    ): { pending: boolean; value: Loaded | null } => ({
      pending: true,
      // More keeps what is shown; a reload or a new scope starts over.
      value: request.cursor !== null ? (previous?.value.value ?? null) : null,
    }),
  });
  private readonly action = linkedSignal({
    source: this.access,
    computation: (): Action | null => null,
  });
  private pendingUpdate?: AbortController;
  protected readonly busy = computed(
    () =>
      (this.access().kind === 'allowed' && this.loaded().pending) ||
      this.action()?.result === 'pending',
  );
  protected readonly nextCursor = computed(() => {
    const value = this.loaded().value;
    return value?.kind === 'page' ? value.nextCursor : null;
  });

  private readonly number = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  private readonly date = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
  );

  protected readonly groups = computed((): Group[] => {
    const t = this.t();
    const value = this.loaded().value;
    const locale = this.preferences.locale();
    const owner: Entry[] =
      value?.kind === 'page'
        ? value.items.map((item) => ({
            key: item.id,
            severity: item.severity,
            ...(item.kind === 'shortage'
              ? {
                  title: t('notificationsShortage'),
                  detail: t(
                    item.uncoveredMaterials === 1
                      ? 'notificationsOneMaterial'
                      : 'notificationsManyMaterials',
                  ).replace(
                    '{count}',
                    this.number().format(item.uncoveredMaterials),
                  ),
                }
              : {
                  title: recordTitle(locale, item.title),
                  detail: item.detail ? recordTitle(locale, item.detail) : '',
                }),
            occurredAt: item.occurredAt,
            unread: item.state === 'unread',
            done: item.state === 'acknowledged',
            owner: item,
            link: this.link(item),
          }))
        : [];
    const session: Entry[] = this.notifications.session().map((item) => ({
      key: item.id,
      severity: 'error',
      title: item.message,
      detail: item.detail,
      occurredAt: item.occurredAt,
      unread: false,
      done: item.done,
      session: item,
    }));
    const all = [...session, ...owner];
    const urgent = (entry: Entry) =>
      entry.severity === 'warning' || entry.severity === 'error';
    const groups: Group[] = [
      {
        key: 'todo',
        title: 'notifyTodo',
        items: all.filter((entry) => !entry.done && urgent(entry)),
      },
      {
        key: 'info',
        title: 'notifyInfo',
        items: all.filter((entry) => !entry.done && !urgent(entry)),
      },
      {
        key: 'done',
        title: 'notifyDone',
        items: all.filter((entry) => entry.done),
      },
    ];
    return groups.filter((group) => group.items.length);
  });

  protected readonly pageMessage = computed(() => {
    const t = this.t();
    if (this.access().kind !== 'allowed') return '';
    const { pending, value } = this.loaded();
    if (pending && !value) return t('notificationsLoadingPage');
    switch (value?.kind) {
      case 'denied':
        return t('notificationsDenied');
      case 'unavailable':
        return t('notificationsUnavailable');
      case 'page':
        return this.groups().length ? '' : t('notificationsEmpty');
      default:
        return '';
    }
  });

  protected readonly actionMessage = computed(() => {
    const t = this.t();
    const action = this.action();
    switch (action?.result) {
      case 'pending':
        return t('notificationsSaving');
      case 'confirmed':
        return t(
          action.state === 'read'
            ? 'notificationsReadSaved'
            : 'notificationsAckSaved',
        );
      case 'denied':
        return t('notificationsActionDenied');
      case 'missing':
        return t('notificationsActionMissing');
      case 'unconfirmed':
        return t('notificationsActionUnconfirmed');
      default:
        return '';
    }
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pendingUpdate?.abort());
    effect(() => {
      const request = this.notifications.openRequest();
      if (!request) return;
      untracked(() => {
        this.notifications.openRequest.set(null);
        this.show(request.focus);
      });
    });
    effect((onCleanup) => {
      const access = this.access();
      const request = this.request();
      onCleanup(() => this.pendingUpdate?.abort());
      if (
        !this.open() ||
        access.kind !== 'allowed' ||
        !this.api.credentialStillCurrent()
      )
        return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readNotificationPage(
        this.api.requestHeaders(),
        controller.signal,
        request.cursor,
      ).then((result) => {
        if (
          controller.signal.aborted ||
          access !== this.access() ||
          request !== this.request() ||
          !this.api.credentialStillCurrent()
        )
          return;
        const before = this.loaded().value;
        this.loaded.set({
          pending: false,
          value:
            result.kind === 'page' &&
            request.cursor !== null &&
            before?.kind === 'page'
              ? {
                  ...result,
                  items: [
                    ...before.items,
                    ...result.items.filter(
                      (item) => !before.items.some(({ id }) => id === item.id),
                    ),
                  ],
                }
              : result,
        });
        if (!request.cursor)
          this.afterRender(() => this.focusEntry(this.focusAfterLoad));
      });
    });
  }

  private focusAfterLoad: string | null = null;

  @HostListener('document:keydown', ['$event'])
  protected shortcut(event: KeyboardEvent) {
    if (
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.code === 'KeyN'
    ) {
      event.preventDefault();
      this.notifications.open();
    }
  }

  show(focus: string | null = null) {
    const dialog = this.center().nativeElement;
    this.focusAfterLoad = focus;
    this.notifications.refreshCount();
    if (!dialog.open) {
      this.open.set(true);
      dialog.showModal();
    }
    // Session entries are there at once; owner entries after their read.
    this.afterRender(() => this.focusEntry(focus));
  }

  private afterRender(run: () => void) {
    afterNextRender(run, { injector: this.injector });
  }

  close() {
    const dialog = this.center().nativeElement;
    if (dialog.open) dialog.close();
  }

  protected closed() {
    this.pendingUpdate?.abort();
    this.open.set(false);
    this.focusAfterLoad = null;
  }

  // Returns nothing: a false handler result would cancel every click inside.
  protected closeOnBackdrop(event: MouseEvent) {
    if (event.target === this.center().nativeElement) this.close();
  }

  private entries() {
    return [
      ...this.center().nativeElement.querySelectorAll<HTMLElement>('li.entry'),
    ];
  }

  private focusTarget(entry: HTMLElement | undefined) {
    return entry?.querySelector<HTMLElement>('a, button') ?? undefined;
  }

  private focusEntry(key: string | null) {
    const dialog = this.center().nativeElement;
    if (!dialog.open) return;
    const entries = this.entries();
    const active = dialog.ownerDocument.activeElement;
    // Keep focus the user already moved into the list.
    if (key === null && active?.closest('li.entry')) return;
    const wanted = key
      ? entries.find((entry) => entry.dataset['entry'] === key)
      : entries[0];
    (
      this.focusTarget(wanted) ??
      dialog.querySelector<HTMLElement>('.center-head button:last-of-type')
    )?.focus();
  }

  /** Arrow keys move between entries, as the search moves between results. */
  protected navigate(event: KeyboardEvent) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const entries = this.entries();
    if (!entries.length) return;
    event.preventDefault();
    const current = entries.findIndex((entry) =>
      entry.contains(this.center().nativeElement.ownerDocument.activeElement),
    );
    const last = entries.length - 1;
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : current < 0
            ? event.key === 'ArrowDown'
              ? 0
              : last
            : Math.min(
                last,
                Math.max(0, current + (event.key === 'ArrowDown' ? 1 : -1)),
              );
    const target = this.focusTarget(entries[next]);
    target?.focus();
    target?.scrollIntoView({ block: 'nearest' });
  }

  protected dateLabel(value: string) {
    return this.date().format(Date.parse(value));
  }

  protected stateLabel(entry: Entry) {
    return this.t()(
      entry.done
        ? 'notificationsAcknowledged'
        : entry.unread
          ? 'notificationsUnread'
          : 'notificationsRead',
    );
  }

  /** Shortages open their frozen evidence, orders their file, mail its
   * conversation, exports the export page. */
  private link(item: WorkspaceNotification): Link | null {
    const queryParams = this.scopeQuery();
    if (item.kind === 'shortage') {
      const { order, line, plan } = item.evidence;
      return {
        route: [materialShortagesRoute, order, line, plan],
        queryParams,
      };
    }
    if (item.record.kind.endsWith('invoice-export'))
      return { route: [taxAdvisorExportRoute], queryParams };
    return taskLink(item.record, queryParams);
  }

  protected follow(event: MouseEvent) {
    if (
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    )
      this.close();
  }

  protected reload() {
    if (this.busy()) return;
    this.action.set(null);
    this.request.update(({ reload }) => ({ cursor: null, reload: reload + 1 }));
    this.notifications.refreshCount();
  }

  protected more(cursor: string) {
    if (this.busy()) return;
    this.action.set(null);
    this.request.update(({ reload }) => ({ cursor, reload }));
  }

  protected async advance(entry: Entry, state: NotificationUpdate) {
    const session = entry.session;
    if (session) {
      this.notifications.markSessionDone(session.id);
      this.afterRender(() => this.focusEntry(null));
      return;
    }
    if (this.busy()) return;
    const access = this.access();
    const item = entry.owner;
    if (
      !item ||
      access.kind !== 'allowed' ||
      !this.api.credentialStillCurrent()
    )
      return;
    const controller = new AbortController();
    this.pendingUpdate = controller;
    this.action.set({ state, result: 'pending' });
    const result = await advanceNotificationState(
      this.api.requestHeaders(),
      controller.signal,
      item.id,
      state,
    );
    if (
      controller.signal.aborted ||
      access !== this.access() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.pendingUpdate = undefined;
    this.action.set({ state, result });
    if (result === 'confirmed') {
      const value = this.loaded().value;
      if (value?.kind === 'page')
        this.loaded.set({
          pending: false,
          value: {
            ...value,
            items: value.items.map((current) =>
              current.id === item.id ? { ...current, state } : current,
            ),
          },
        });
      // Focus stays on the entry, now perhaps in another group.
      this.afterRender(() => this.focusEntry(item.id));
    } else if (result !== 'unconfirmed')
      this.request.update(({ reload }) => ({
        cursor: null,
        reload: reload + 1,
      }));
    this.notifications.refreshCount();
  }
}
