import { Component, computed, inject } from '@angular/core';
import {
  formatBytes,
  formatCount,
  observedTime,
  ADMINISTRATION_DETAILS_STYLE,
} from './administration-format';
import {
  ApplicationHealth,
  PIPELINE_CONSUMERS,
  type HeartbeatState,
} from './application-health';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RecordList, RecordCell } from './record-list';
import { Feedback, StatusLabel } from './ui';

const HEARTBEAT: Record<
  HeartbeatState,
  { label: Message; tone: 'neutral' | 'success' | 'warning' | 'error' }
> = {
  waiting: { label: 'relayHeartbeatWaiting', tone: 'neutral' },
  fresh: { label: 'relayHeartbeatFresh', tone: 'success' },
  stale: { label: 'relayHeartbeatStale', tone: 'warning' },
  disabled: { label: 'relayHeartbeatDisabled', tone: 'neutral' },
  unavailable: { label: 'relayHeartbeatUnavailable', tone: 'error' },
};

export function heartbeatStatus(state: HeartbeatState) {
  return HEARTBEAT[state];
}

@Component({
  selector: 'erp-administration-messaging',
  imports: [Feedback, StatusLabel, RecordList, RecordCell],
  template: `
    <section class="card" aria-labelledby="messaging-title">
      <h2 id="messaging-title">{{ t()('jetstreamCounters') }}</h2>
      @if (!health.allowed()) {
        <p>{{ t()('shellHealthRestricted') }}</p>
      } @else {
        <erp-feedback [message]="notice()" />
        @if (observed(); as time) {
          <p>
            {{ t()('healthObservedAt') }}:
            <time [attr.datetime]="time.iso">{{ time.label }}</time>
          </p>
        }
        @if (current(); as latest) {
          <h3 id="stream-title">{{ t()('adminStream') }}</h3>
          <dl class="entity-details">
            <dt>{{ t()('adminStreamName') }}</dt>
            <dd class="technical">ERP4US_BUSINESS_EVENTS_V1</dd>
            @if (latest.jetstream.stream; as stream) {
              <dt>{{ t()('jetstreamMessages') }}</dt>
              <dd>{{ count(stream.messages) }}</dd>
              <dt>{{ t()('jetstreamBytes') }}</dt>
              <dd>{{ bytes(stream.bytes) }}</dd>
            } @else {
              <dt>{{ t()('adminStreamState') }}</dt>
              <dd>{{ t()('jetstreamNotObserved') }}</dd>
            }
          </dl>
          <h3 id="consumers-title">{{ t()('adminConsumers') }}</h3>
          <erp-record-list
            listId="admin.consumers"
            [caption]="t()('adminConsumers')"
            [hideCaption]="true"
            [rows]="consumers()"
            key="durable"
          >
            <ng-template
              [erpCellOf]="consumers()"
              [sortValue]="(row) => t()(row.label)"
              erpCell="adminConsumer"
              [label]="t()('adminConsumer')"
              let-row
              >{{ t()(row.label) }}
              <span class="technical">{{ row.durable }}</span></ng-template
            >
            <ng-template
              [erpCellOf]="consumers()"
              [sortValue]="(row) => row.counters?.pending"
              erpCell="jetstreamPending"
              [label]="t()('jetstreamPending')"
              let-row
              numeric
            >
              @if (row.counters; as counters) {
                {{ count(counters.pending) }}
              } @else {
                {{ t()('jetstreamNotObserved') }}
              }
            </ng-template>
            <ng-template
              [erpCellOf]="consumers()"
              [sortValue]="(row) => row.counters?.ack_pending"
              erpCell="jetstreamAckPending"
              [label]="t()('jetstreamAckPending')"
              let-row
              numeric
            >
              @if (row.counters; as counters) {
                {{ count(counters.ack_pending) }}
              } @else {
                {{ t()('jetstreamNotObserved') }}
              }
            </ng-template>
            <ng-template
              [erpCellOf]="consumers()"
              [sortValue]="(row) => row.counters?.redelivered"
              erpCell="jetstreamRedelivered"
              [label]="t()('jetstreamRedelivered')"
              let-row
              numeric
            >
              @if (row.counters; as counters) {
                {{ count(counters.redelivered) }}
              } @else {
                {{ t()('jetstreamNotObserved') }}
              }
            </ng-template>
          </erp-record-list>
          <h3 id="relay-heartbeat" tabindex="-1">
            {{ t()('relayHeartbeat') }}
          </h3>
          @let heartbeat = latest.article_relay_heartbeat;
          @let status = heartbeatStatus(heartbeat?.state ?? 'unavailable');
          <p>
            <erp-status-label [tone]="status.tone">{{
              t()(status.label)
            }}</erp-status-label>
          </p>
          @if (heartbeat && heartbeat.interval_seconds !== null) {
            <dl class="entity-details">
              <dt>{{ t()('relayHeartbeatInterval') }}</dt>
              <dd>{{ count(heartbeat.interval_seconds) }}</dd>
              @if (heartbeat.instance_id !== null) {
                <dt>{{ t()('relayHeartbeatInstance') }}</dt>
                <dd class="technical">{{ heartbeat.instance_id }}</dd>
              }
              @if (heartbeat.age_seconds !== null) {
                <dt>{{ t()('relayHeartbeatAge') }}</dt>
                <dd>{{ count(heartbeat.age_seconds) }}</dd>
              }
            </dl>
          }
        }
      }
    </section>
  `,
  styles: [
    ADMINISTRATION_DETAILS_STYLE,
    `
      :host {
        display: grid;
        gap: var(--content-gap);
      }
      .number {
        text-align: end;
        font-variant-numeric: tabular-nums;
      }
      .technical {
        display: block;
        color: var(--muted);
        font-weight: 400;
      }
    `,
  ],
})
export class AdministrationMessaging {
  readonly health = inject(ApplicationHealth);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  readonly heartbeatStatus = heartbeatStatus;
  readonly report = computed(() => {
    const state = this.health.state();
    return 'report' in state ? state.report : null;
  });
  // A stale report keeps its observation time but never presents counters as current.
  readonly current = computed(() => {
    const state = this.health.state();
    return state.kind === 'observed' ? state.report : null;
  });
  readonly observed = computed(() => {
    const report = this.report();
    return report
      ? observedTime(this.preferences.locale(), report.observed_at_unix_ms)
      : null;
  });
  readonly notice = computed(() => {
    const kind = this.health.state().kind;
    return kind === 'observed' || kind === 'restricted'
      ? ''
      : this.t()(this.health.label());
  });
  readonly consumers = computed(() => {
    const jetstream = this.current()?.jetstream;
    return [
      {
        label: 'adminArticleReceipts' as Message,
        durable: 'article-receipts',
        counters: jetstream?.consumer ?? null,
      },
      ...PIPELINE_CONSUMERS.map((pipeline) => ({
        label: pipeline.label as Message,
        durable: pipeline.durable,
        counters: jetstream?.pipeline_consumers[pipeline.key] ?? null,
      })),
    ];
  });

  count(value: number) {
    return formatCount(this.preferences.locale(), value);
  }
  bytes(value: number) {
    return formatBytes(this.preferences.locale(), value);
  }
}
