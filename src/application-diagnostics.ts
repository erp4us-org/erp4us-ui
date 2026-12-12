import { Component, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCpu } from '@lucide/angular';
import {
  ApplicationHealth,
  PIPELINE_CONSUMERS,
  READINESS_LABELS,
  type HeartbeatState,
} from './application-health';
import { ArticleApi } from './article-api';
import { DiagnosticLogs } from './diagnostic-logs';
import type { Message } from './messages';
import { ModelCapabilityStatus } from './model-capability-status';
import { Preferences } from './preferences';
import { RuntimeDiagnostics } from './runtime-diagnostics';
import { Feedback, PageHeading } from './ui';
import {
  workspaceModelsGrant,
  workspaceModelsRoute,
} from './workspace-models-api';

@Component({
  imports: [
    Feedback,
    PageHeading,
    RuntimeDiagnostics,
    DiagnosticLogs,
    ModelCapabilityStatus,
    RouterLink,
    LucideCpu,
  ],
  template: `
    <erp-page-heading
      [title]="t()('administration')"
      [description]="t()('diagnosticsIntro')"
    >
      @if (canManageModels()) {
        <a class="button" [routerLink]="workspaceModelsRoute">
          <svg lucideCpu aria-hidden="true"></svg>{{ t()('aiModels') }}
        </a>
      }
    </erp-page-heading>
    @if (!api.diagnosticsPermissions().length) {
      @if (canManageModels()) {
        <p>{{ t()('aiModelsOperatorEntry') }}</p>
      } @else {
        <p>{{ t()('platformGrantRequired') }}</p>
      }
    }
    @for (context of [api.diagnosticsContext()]; track context) {
      @if (api.diagnosticsPermissions().length) {
        <erp-service-evidence (viewLogs)="logs()?.show($event)" />
      }
      @if (api.canReadLogs()) {
        <erp-diagnostic-logs />
      }
      @if (health.allowed()) {
        <erp-model-capability-status />
      }
    }
    @if (health.allowed()) {
      <section class="card">
        <h2>{{ t()('applicationHealth') }}</h2>
        <p>{{ t()('healthIntro') }}</p>
        <erp-feedback [message]="message()" />
        @if (report(); as latest) {
          <p>
            {{ t()('healthObservedAt') }}:
            {{ observed(latest.observed_at_unix_ms) }}
          </p>
        }
        @if (currentReport(); as latest) {
          <table>
            <thead>
              <tr>
                <th scope="col">{{ t()('healthService') }}</th>
                <th scope="col">{{ t()('healthReadiness') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of latest.application_checks; track row.service) {
                <tr>
                  <th scope="row" [id]="'probe-' + $index" tabindex="-1">
                    {{ row.service }}
                  </th>
                  <td>{{ t()(readinessLabels[row.readiness]) }}</td>
                </tr>
              }
            </tbody>
          </table>
          <h3>{{ t()('jetstreamCounters') }}</h3>
          <h4>ERP4US_BUSINESS_EVENTS_V1</h4>
          @if (latest.jetstream.stream; as stream) {
            <dl>
              <dt>{{ t()('jetstreamMessages') }}</dt>
              <dd>{{ stream.messages }}</dd>
              <dt>{{ t()('jetstreamBytes') }}</dt>
              <dd>{{ stream.bytes }}</dd>
            </dl>
          } @else {
            <p>{{ t()('jetstreamNotObserved') }}</p>
          }
          <h4>article-receipts</h4>
          @if (latest.jetstream.consumer; as consumer) {
            <dl>
              <dt>{{ t()('jetstreamPending') }}</dt>
              <dd>{{ consumer.pending }}</dd>
              <dt>{{ t()('jetstreamAckPending') }}</dt>
              <dd>{{ consumer.ack_pending }}</dd>
              <dt>{{ t()('jetstreamRedelivered') }}</dt>
              <dd>{{ consumer.redelivered }}</dd>
            </dl>
          } @else {
            <p>{{ t()('jetstreamNotObserved') }}</p>
          }
          @for (pipeline of pipelineConsumers; track pipeline.key) {
            <h4>{{ t()(pipeline.label) }}</h4>
            <p>
              <code>{{ pipeline.durable }}</code>
            </p>
            @if (
              latest.jetstream.pipeline_consumers[pipeline.key];
              as consumer
            ) {
              <dl>
                <dt>{{ t()('jetstreamPending') }}</dt>
                <dd>{{ consumer.pending }}</dd>
                <dt>{{ t()('jetstreamAckPending') }}</dt>
                <dd>{{ consumer.ack_pending }}</dd>
                <dt>{{ t()('jetstreamRedelivered') }}</dt>
                <dd>{{ consumer.redelivered }}</dd>
              </dl>
            } @else {
              <p>{{ t()('jetstreamNotObserved') }}</p>
            }
          }
          <h3 id="relay-heartbeat" tabindex="-1">
            {{ t()('relayHeartbeat') }}
          </h3>
          <p>{{ t()('relayHeartbeatIntro') }}</p>
          <p>
            {{
              heartbeatStatus(
                latest.article_relay_heartbeat?.state ?? 'unavailable'
              )
            }}
          </p>
          @if (latest.article_relay_heartbeat; as heartbeat) {
            @if (heartbeat.interval_seconds !== null) {
              <dl>
                <dt>{{ t()('relayHeartbeatInterval') }}</dt>
                <dd>{{ heartbeat.interval_seconds }}</dd>
                @if (heartbeat.instance_id !== null) {
                  <dt>{{ t()('relayHeartbeatInstance') }}</dt>
                  <dd>{{ heartbeat.instance_id }}</dd>
                }
                @if (heartbeat.age_seconds !== null) {
                  <dt>{{ t()('relayHeartbeatAge') }}</dt>
                  <dd>{{ heartbeat.age_seconds }}</dd>
                }
              </dl>
            }
          }
        }
      </section>
    }
  `,
  styles: [
    `
      table {
        width: 100%;
        border-collapse: collapse;
      }
      td,
      th {
        text-align: left;
        padding: 0.5rem;
      }
    `,
  ],
})
export class ApplicationDiagnostics {
  readonly api = inject(ArticleApi);
  readonly workspaceModelsRoute = workspaceModelsRoute;
  readonly canManageModels = computed(
    () =>
      this.api.signedIn() &&
      this.api.grant()?.permissions.includes(workspaceModelsGrant),
  );
  readonly health = inject(ApplicationHealth);
  readonly logs = viewChild(DiagnosticLogs);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly pipelineConsumers = PIPELINE_CONSUMERS;
  readonly readinessLabels = READINESS_LABELS;
  readonly report = computed(() => {
    const state = this.health.state();
    return 'report' in state ? state.report : null;
  });
  readonly currentReport = computed(() => {
    const state = this.health.state();
    return state.kind === 'observed' ? state.report : null;
  });
  readonly message = computed(() => {
    switch (this.health.state().kind) {
      case 'loading':
        return this.t()('busy');
      case 'denied':
        return this.t()('shellHealthDenied');
      case 'unavailable':
        return this.t()('unavailable');
      case 'stale':
        return this.t()('shellHealthStale');
      default:
        return '';
    }
  });

  observed(ms: number) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(ms);
  }

  heartbeatStatus(state: HeartbeatState) {
    const translation: Record<HeartbeatState, Message> = {
      waiting: 'relayHeartbeatWaiting',
      fresh: 'relayHeartbeatFresh',
      stale: 'relayHeartbeatStale',
      disabled: 'relayHeartbeatDisabled',
      unavailable: 'relayHeartbeatUnavailable',
    };
    return this.t()(translation[state]);
  }
}
