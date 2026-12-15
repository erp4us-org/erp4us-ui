import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCheck,
  LucideEye,
  LucideFileSearch,
  LucideRefreshCw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { materialShortagesRoute } from './material-shortages-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback, StatusLabel } from './ui';
import {
  advanceNotificationState,
  readNotificationPage,
  type NotificationPage,
  type NotificationUpdate,
  type WorkspaceNotification,
} from './workspace-notifications-api';
import { WorkspaceNotifications } from './workspace-notifications';

type Action = {
  result: 'pending' | 'confirmed' | 'denied' | 'missing' | 'unconfirmed';
  state: NotificationUpdate;
};

const stateLabels: Record<WorkspaceNotification['state'], Message> = {
  unread: 'notificationsUnread',
  read: 'notificationsRead',
  acknowledged: 'notificationsAcknowledged',
};

@Component({
  selector: 'erp-workspace-notification-inbox',
  imports: [
    RouterLink,
    Feedback,
    StatusLabel,
    LucideArrowLeft,
    LucideArrowRight,
    LucideCheck,
    LucideEye,
    LucideFileSearch,
    LucideRefreshCw,
  ],
  template: `
    @if (access().kind === 'disabled') {
      <p>{{ t()('notificationsDisabled') }}</p>
    } @else if (access().kind === 'unknown') {
      <p>{{ t()('notificationsUnknown') }}</p>
    } @else if (access().kind === 'denied') {
      <p>{{ t()('notificationsDenied') }}</p>
    } @else {
      <p>{{ t()('selectScope') }}: {{ scopeLabel() }}</p>
      <p>{{ t()('notificationsPersonalState') }}</p>
      <button
        #refresh
        type="button"
        [attr.aria-disabled]="busy() || null"
        (click)="reload()"
      >
        <svg lucideRefreshCw aria-hidden="true"></svg
        >{{ t()('notificationsRefresh') }}
      </button>
      <erp-feedback [message]="actionMessage()" />
      <erp-feedback [message]="pageMessage()" />
      @let current = result();
      @if (current?.kind === 'page' && current?.items?.length) {
        <ul class="alerts">
          @for (item of current.items; track item.id) {
            <li class="card">
              <h3 [id]="'notification-' + item.id">
                {{ t()('notificationsShortage') }}
              </h3>
              <p>{{ uncoveredLabel(item.uncoveredMaterials) }}</p>
              <p class="plan-reference">
                {{ t()('shortagesPlanId') }}:
                <code>{{ item.evidence.plan }}</code>
              </p>
              <p class="controls">
                <erp-status-label
                  [tone]="item.state === 'unread' ? 'warning' : 'neutral'"
                >
                  {{ t()(stateLabels[item.state]) }}
                </erp-status-label>
                <time [attr.datetime]="item.occurredAt">{{
                  dateLabel(item.occurredAt)
                }}</time>
              </p>
              <a
                class="button"
                [routerLink]="evidenceLink(item)"
                [queryParams]="scopeQuery()"
                [attr.aria-describedby]="'notification-' + item.id"
                (click)="followEvidence($event)"
              >
                <svg lucideFileSearch aria-hidden="true"></svg
                >{{ t()('notificationsEvidence') }}
              </a>
              @if (item.state !== 'acknowledged') {
                <div class="controls">
                  @if (item.state === 'unread') {
                    <button
                      type="button"
                      [attr.aria-disabled]="busy() || null"
                      [attr.aria-describedby]="'notification-' + item.id"
                      (click)="advance(item, 'read', refresh)"
                    >
                      <svg lucideEye aria-hidden="true"></svg
                      >{{ t()('notificationsMarkRead') }}
                    </button>
                  }
                  <button
                    type="button"
                    [attr.aria-disabled]="busy() || null"
                    [attr.aria-describedby]="'notification-' + item.id"
                    (click)="advance(item, 'acknowledged', refresh)"
                  >
                    <svg lucideCheck aria-hidden="true"></svg
                    >{{ t()('notificationsAcknowledge') }}
                  </button>
                </div>
              }
            </li>
          }
        </ul>
      }
      @if (canGoBack() || (current?.kind === 'page' && current?.nextCursor)) {
        <div class="controls">
          @if (canGoBack()) {
            <button
              type="button"
              [attr.aria-disabled]="busy() || null"
              (click)="previous(refresh)"
            >
              <svg lucideArrowLeft aria-hidden="true"></svg
              >{{ t()('notificationsPrevious') }}
            </button>
          }
          @if (current?.kind === 'page' && current?.nextCursor; as cursor) {
            <button
              type="button"
              [attr.aria-disabled]="busy() || null"
              (click)="next(cursor, refresh)"
            >
              <svg lucideArrowRight aria-hidden="true"></svg
              >{{ t()('notificationsNext') }}
            </button>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .alerts {
      padding: 0;
      list-style: none;
      display: grid;
      gap: var(--space-3);
    }
    .alerts h3 {
      margin-block: 0 var(--space-2);
    }
    .plan-reference {
      overflow-wrap: anywhere;
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .alerts .controls:last-child {
      margin-block-start: var(--space-2);
    }
    button,
    .button {
      white-space: normal;
      text-align: start;
    }
    @media (max-width: 760px) {
      button,
      .button {
        min-block-size: max(var(--control), 44px);
      }
    }
  `,
})
export class WorkspaceNotificationInbox {
  private readonly notifications = inject(WorkspaceNotifications);
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly access = this.notifications.access;
  protected readonly stateLabels = stateLabels;
  readonly evidenceOpened = output<void>();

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
  private readonly cursors = linkedSignal({
    source: this.access,
    computation: (): (string | null)[] => [null],
  });
  protected readonly canGoBack = computed(() => this.cursors().length > 1);
  protected readonly result = linkedSignal({
    source: this.cursors,
    computation: (): NotificationPage | null => null,
  });
  private readonly action = linkedSignal({
    source: this.access,
    computation: (): Action | null => null,
  });
  private pendingUpdate?: AbortController;
  protected readonly busy = computed(
    () => this.result() === null || this.action()?.result === 'pending',
  );
  protected readonly pageMessage = computed(() => {
    const t = this.t();
    const result = this.result();
    switch (result?.kind) {
      case 'denied':
        return t('notificationsDenied');
      case 'unavailable':
        return t('notificationsUnavailable');
      case 'page':
        return result.items.length
          ? ''
          : t(
              this.canGoBack()
                ? 'notificationsEmptyPage'
                : 'notificationsEmpty',
            );
      default:
        return t('notificationsLoadingPage');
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
  private readonly date = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  private readonly number = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.pendingUpdate?.abort());
    effect((onCleanup) => {
      const access = this.access();
      onCleanup(() => this.pendingUpdate?.abort());
      if (access.kind !== 'allowed' || !this.api.credentialStillCurrent())
        return;
      const cursors = this.cursors();
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readNotificationPage(
        this.api.requestHeaders(),
        controller.signal,
        cursors.at(-1) ?? null,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          access === this.access() &&
          cursors === this.cursors() &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  protected dateLabel(value: string) {
    return this.date().format(Date.parse(value));
  }

  protected uncoveredLabel(count: number) {
    return this.t()(
      count === 1 ? 'notificationsOneMaterial' : 'notificationsManyMaterials',
    ).replace('{count}', this.number().format(count));
  }

  protected evidenceLink(item: WorkspaceNotification) {
    const { order, line, plan } = item.evidence;
    return [materialShortagesRoute, order, line, plan];
  }

  protected followEvidence(event: MouseEvent) {
    if (
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    )
      this.evidenceOpened.emit();
  }

  protected reload() {
    if (this.busy()) return;
    this.action.set(null);
    this.cursors.set([null]);
    this.notifications.refreshCount();
  }

  protected previous(focus: HTMLButtonElement) {
    if (this.busy()) return;
    focus.focus();
    this.action.set(null);
    this.cursors.update((cursors) => cursors.slice(0, -1));
  }

  protected next(cursor: string, focus: HTMLButtonElement) {
    if (this.busy()) return;
    focus.focus();
    this.action.set(null);
    this.cursors.update((cursors) => [...cursors, cursor]);
  }

  protected async advance(
    item: WorkspaceNotification,
    state: NotificationUpdate,
    focus: HTMLButtonElement,
  ) {
    const access = this.access();
    if (
      access.kind !== 'allowed' ||
      this.busy() ||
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
    if (focus.ownerDocument.activeElement?.closest('.alerts')) focus.focus();
    this.action.set({ state, result });
    this.cursors.update((cursors) => [...cursors]);
    this.notifications.refreshCount();
  }
}
