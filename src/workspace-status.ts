import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideActivity,
  LucideBell,
  LucideInfo,
  LucideLogIn,
  LucideRotateCw,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { version } from '../package.json';
import { ApplicationHealth } from './application-health';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { recordReturnTarget } from './record-links';
import { WorkspaceNotificationInbox } from './workspace-notification-inbox';
import { WorkspaceNotifications } from './workspace-notifications';

@Component({
  selector: 'footer[erpWorkspaceStatus]',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    LucideActivity,
    LucideBell,
    LucideInfo,
    LucideLogIn,
    LucideRotateCw,
    LucideTriangleAlert,
    LucideX,
    WorkspaceNotificationInbox,
  ],
  template: `
    <ng-template #metadata>
      <span>{{ t()('shellEnvironmentUnknown') }}</span>
      <span
        >{{ t()('shellUiVersion') }} <b>{{ version }}</b></span
      >
    </ng-template>
    <div class="status-metadata desktop-status">
      <ng-container *ngTemplateOutlet="metadata" />
    </div>
    <div class="status-observations">
      @if (health.allowed()) {
        <a routerLink="/administration" class="health-link">
          @if (healthLabel() === 'shellHealthWarning') {
            <svg lucideTriangleAlert aria-hidden="true"></svg>
          } @else {
            <svg lucideActivity aria-hidden="true"></svg>
          }
          {{ t()(healthLabel()) }}
        </a>
        @if (relayStale()) {
          <span class="relay-warning">
            <svg lucideTriangleAlert aria-hidden="true"></svg>
            {{ t()('shellRelayWarning') }}
          </span>
        }
      } @else {
        <span>{{ t()('shellHealthRestricted') }}</span>
      }
      <span class="desktop-status">{{ t()('shellActivityUnavailable') }}</span>
      <div class="session-status">
        <span aria-live="polite" aria-atomic="true">
          @if (api.accessExpired()) {
            {{
              t()(
                identity.canRenew()
                  ? 'shellAccessRenewalRequired'
                  : 'shellAccessExpired'
              )
            }}
          } @else if (api.accessExpiring()) {
            {{ t()('shellAccessExpiring') }}
          }
        </span>
        @if (api.accessExpired() || api.accessExpiring()) {
          @if (identity.canRenew()) {
            <button
              type="button"
              class="tertiary icon-button"
              [title]="t()('shellRenewAccess')"
              [attr.aria-label]="t()('shellRenewAccess')"
              (click)="identity.renew()"
            >
              <svg lucideRotateCw aria-hidden="true"></svg>
            </button>
          } @else {
            <a
              class="button tertiary icon-button"
              routerLink="/local-access"
              [queryParams]="accessQuery()"
              [title]="t()('workspaceAccess')"
              [attr.aria-label]="t()('workspaceAccess')"
            >
              <svg lucideLogIn aria-hidden="true"></svg>
            </a>
          }
        }
      </div>
    </div>
    <button
      #detailsToggle
      type="button"
      class="mobile-status"
      aria-controls="workspace-status-details"
      [attr.aria-expanded]="detailsOpen()"
      [attr.aria-label]="t()('shellStatusDetails')"
      [title]="t()('shellStatusDetails')"
      (click)="detailsOpen.set(!detailsOpen())"
      (keydown.escape)="closeDetails(detailsToggle)"
    >
      <svg lucideInfo aria-hidden="true"></svg>
    </button>
    <div
      class="mobile-status status-details"
      id="workspace-status-details"
      [hidden]="!detailsOpen()"
      (keydown.escape)="closeDetails(detailsToggle)"
    >
      <div class="status-metadata">
        <ng-container *ngTemplateOutlet="metadata" />
      </div>
      <span>{{ t()('shellActivityUnavailable') }}</span>
      <span>{{ t()('shellNotifications') }}: {{ countLabel() }}</span>
    </div>
    <div class="notifications-control">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls="workspace-notifications"
        aria-describedby="workspace-notification-count"
        [attr.aria-label]="t()('shellNotifications')"
        [title]="countLabel()"
        (click)="openNotifications(drawer)"
        (keydown.escape)="closeDetails(detailsToggle)"
      >
        <svg lucideBell aria-hidden="true"></svg>
        <span class="desktop-status">{{ t()('shellNotifications') }}</span>
        @if (compactCount(); as count) {
          <span class="mobile-status" aria-hidden="true">{{ count }}</span>
        }
      </button>
      <span id="workspace-notification-count">{{ countLabel() }}</span>
    </div>
    <dialog
      #drawer
      id="workspace-notifications"
      aria-labelledby="workspace-notifications-title"
      (cancel)="inboxOpen.set(false)"
    >
      <div class="panel-heading">
        <h2 id="workspace-notifications-title">
          {{ t()('shellNotifications') }}
        </h2>
        <button type="button" autofocus (click)="closeNotifications(drawer)">
          <svg lucideX aria-hidden="true"></svg>{{ t()('shellClose') }}
        </button>
      </div>
      @if (inboxOpen()) {
        <erp-workspace-notification-inbox
          (evidenceOpened)="closeNotifications(drawer)"
        />
      }
    </dialog>
  `,
  styles: `
    .status-metadata,
    .status-observations,
    .session-status {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }

    .status-observations {
      flex: 1;
    }

    .session-status:not(:has(a, button)) {
      display: contents;
    }

    .session-status > span:empty {
      position: absolute;
    }

    .health-link,
    .relay-warning {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }

    .health-link {
      min-block-size: 24px;
    }

    .relay-warning {
      color: var(--warning);
    }

    dialog {
      inset: 0 0 0 auto;
      margin: 0;
      inline-size: min(100%, 28rem);
      max-inline-size: 100%;
      block-size: 100%;
      max-block-size: 100%;
      background: var(--surface);
      color: var(--ink);
      border: 0;
      border-inline-start: var(--border-width) solid var(--edge-strong);
      padding: var(--space-4);
      font-size: 1rem;
    }

    dialog::backdrop {
      background: color-mix(in srgb, var(--bg) 75%, transparent);
    }

    .mobile-status {
      display: none;
    }

    .notifications-control {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-2);
    }

    @media (max-width: 760px) {
      :host {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
      }

      .desktop-status {
        display: none;
      }

      button.mobile-status {
        display: inline-flex;
      }

      button,
      .health-link {
        min-block-size: max(var(--control), 3rem);
      }

      button {
        min-inline-size: 3rem;
        justify-content: center;
      }

      .status-observations {
        align-content: center;
        overflow-wrap: anywhere;
      }

      .status-details {
        display: grid;
        grid-column: 1 / -1;
        grid-row: 2;
        justify-items: start;
        gap: var(--space-2);
        max-block-size: 30dvh;
        overflow: auto;
        padding: var(--space-2);
        border-block-start: var(--border-width) solid var(--edge);
      }

      .notifications-control .mobile-status {
        display: inline;
      }

      #workspace-notification-count {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
    }
  `,
})
export class WorkspaceStatus {
  protected readonly api = inject(ArticleApi);
  protected readonly identity = inject(BrowserIdentity);
  private readonly router = inject(Router);
  protected accessQuery() {
    return { returnTo: recordReturnTarget(this.router.url) ?? undefined };
  }
  readonly health = inject(ApplicationHealth);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  private readonly notifications = inject(WorkspaceNotifications);
  protected readonly compactCount = computed(() => {
    const count = this.notifications.count();
    return count.kind === 'count'
      ? `${new Intl.NumberFormat(this.preferences.locale()).format(count.unread)}${count.truncated ? '+' : ''}`
      : null;
  });
  protected readonly countLabel = computed(() => {
    const count = this.notifications.count();
    const t = this.t();
    switch (count.kind) {
      case 'count':
        return t(
          count.truncated
            ? 'notificationsLimitedCount'
            : 'notificationsUnreadCount',
        ).replace(
          '{count}',
          new Intl.NumberFormat(this.preferences.locale()).format(count.unread),
        );
      case 'disabled':
        return t('notificationsDisabled');
      case 'denied':
        return t('notificationsDenied');
      case 'loading':
        return t('notificationsLoading');
      case 'unknown':
        return t('notificationsUnknown');
      case 'unavailable':
        return t('notificationsUnavailable');
    }
  });
  readonly version = version;
  readonly detailsOpen = signal(false);
  protected readonly inboxOpen = signal(false);
  readonly healthLabel = this.health.label;
  readonly relayStale = computed(() => {
    const state = this.health.state();
    return (
      state.kind === 'observed' &&
      state.report.article_relay_heartbeat?.state === 'stale'
    );
  });

  closeDetails(toggle: HTMLButtonElement): void {
    if (!this.detailsOpen()) return;
    this.detailsOpen.set(false);
    toggle.focus();
  }

  protected openNotifications(drawer: HTMLDialogElement): void {
    this.notifications.refreshCount();
    this.inboxOpen.set(true);
    drawer.showModal();
  }

  protected closeNotifications(drawer: HTMLDialogElement): void {
    this.inboxOpen.set(false);
    drawer.close();
  }
}
