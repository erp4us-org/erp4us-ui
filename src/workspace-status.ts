import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideActivity,
  LucideBell,
  LucideInfo,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { version } from '../package.json';
import { ApplicationHealth } from './application-health';
import { Preferences } from './preferences';

@Component({
  selector: 'footer[erpWorkspaceStatus]',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    LucideActivity,
    LucideBell,
    LucideInfo,
    LucideTriangleAlert,
    LucideX,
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
    </div>
    <button
      #detailsToggle
      type="button"
      class="mobile-status"
      aria-controls="workspace-status-details"
      [attr.aria-expanded]="detailsOpen()"
      (click)="detailsOpen.set(!detailsOpen())"
      (keydown.escape)="closeDetails(detailsToggle)"
    >
      <svg lucideInfo aria-hidden="true"></svg>{{ t()('shellStatusDetails') }}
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
      <ng-container *ngTemplateOutlet="notifications" />
    </div>
    <div class="desktop-notifications desktop-status">
      <ng-container *ngTemplateOutlet="notifications" />
    </div>
    <ng-template #notifications>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls="workspace-notifications"
        (click)="drawer.showModal()"
      >
        <svg lucideBell aria-hidden="true"></svg>{{ t()('shellNotifications') }}
      </button>
    </ng-template>
    <dialog
      #drawer
      id="workspace-notifications"
      aria-labelledby="workspace-notifications-title"
    >
      <div class="panel-heading">
        <h2 id="workspace-notifications-title">
          {{ t()('shellNotifications') }}
        </h2>
        <button type="button" autofocus (click)="drawer.close()">
          <svg lucideX aria-hidden="true"></svg>{{ t()('shellClose') }}
        </button>
      </div>
      <p>{{ t()('shellNotificationsUnavailable') }}</p>
    </dialog>
  `,
  styles: `
    .status-metadata,
    .status-observations {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-3);
    }

    .status-observations {
      flex: 1;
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

    .desktop-notifications {
      display: contents;
    }

    @media (max-width: 760px) {
      :host {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
      }

      .desktop-status {
        display: none;
      }

      button.mobile-status {
        display: inline-flex;
      }

      button,
      .health-link {
        min-block-size: max(var(--control), 2.75rem);
      }

      .status-observations {
        align-content: center;
        overflow-wrap: anywhere;
      }

      .status-details {
        display: grid;
        grid-column: 1 / -1;
        justify-items: start;
        gap: var(--space-2);
        max-block-size: 30dvh;
        overflow: auto;
        padding: var(--space-2);
        border-block-start: var(--border-width) solid var(--edge);
      }
    }
  `,
})
export class WorkspaceStatus {
  readonly health = inject(ApplicationHealth);
  readonly t = inject(Preferences).t;
  readonly version = version;
  readonly detailsOpen = signal(false);
  readonly healthLabel = this.health.label;
  readonly relayStale = computed(() => {
    const state = this.health.state();
    return (
      state.kind === 'observed' &&
      state.report.article_relay_heartbeat?.state === 'stale'
    );
  });

  closeDetails(toggle: HTMLButtonElement): void {
    this.detailsOpen.set(false);
    toggle.focus();
  }
}
