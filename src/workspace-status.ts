import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideActivity,
  LucideBell,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { version } from '../package.json';
import { ApplicationHealth } from './application-health';
import type { Message } from './messages';
import { Preferences } from './preferences';

@Component({
  selector: 'footer[erpWorkspaceStatus]',
  imports: [
    RouterLink,
    LucideActivity,
    LucideBell,
    LucideTriangleAlert,
    LucideX,
  ],
  template: `
    <div class="status-metadata">
      <span>{{ t()('shellEnvironmentUnknown') }}</span>
      <span
        >{{ t()('shellUiVersion') }} <b>{{ version }}</b></span
      >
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
      <span>{{ t()('shellActivityUnavailable') }}</span>
    </div>
    <button
      type="button"
      aria-haspopup="dialog"
      aria-controls="workspace-notifications"
      (click)="drawer.showModal()"
    >
      <svg lucideBell aria-hidden="true"></svg>{{ t()('shellNotifications') }}
    </button>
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

    @media (max-width: 760px) {
      .status-metadata {
        flex-basis: 100%;
      }

      .status-observations {
        flex: 1 1 11rem;
      }
    }
  `,
})
export class WorkspaceStatus {
  readonly health = inject(ApplicationHealth);
  readonly t = inject(Preferences).t;
  readonly version = version;
  readonly healthLabel = computed<Message>(() => {
    const state = this.health.state();
    switch (state.kind) {
      case 'restricted':
        return 'shellHealthRestricted';
      case 'loading':
        return 'shellHealthLoading';
      case 'denied':
        return 'shellHealthDenied';
      case 'unavailable':
        return 'shellHealthUnavailable';
      case 'stale':
        return 'shellHealthStale';
      case 'observed': {
        const checks = state.report.application_checks;
        if (!checks.length) return 'shellHealthUnavailable';
        return checks.every((check) => check.readiness === 'ready')
          ? 'shellHealthReady'
          : 'shellHealthWarning';
      }
    }
  });
  readonly relayStale = computed(() => {
    const state = this.health.state();
    return (
      state.kind === 'observed' &&
      state.report.article_relay_heartbeat?.state === 'stale'
    );
  });
}
