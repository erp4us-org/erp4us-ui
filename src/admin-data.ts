import { Component, computed, inject, input } from '@angular/core';
import {
  decodeDatabases,
  decodeNats,
  type Observation,
  platformObservation,
  type Readiness,
} from './admin-platform-api';
import {
  ADMINISTRATION_DETAILS_STYLE,
  formatBytes,
  formatCount,
  observedTime,
} from './administration-format';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, StatusLabel } from './ui';

type Tone = 'neutral' | 'success' | 'warning' | 'error';
const READINESS: Record<Readiness, { label: Message; tone: Tone }> = {
  ready: { label: 'svcReady', tone: 'success' },
  unready: { label: 'svcUnready', tone: 'warning' },
  unavailable: { label: 'svcUnavailable', tone: 'error' },
  unknown: { label: 'svcUnknown', tone: 'neutral' },
};

function observationNotice<T>(state: Observation<T>): Message | null {
  switch (state.kind) {
    case 'restricted':
    case 'denied':
      return 'svcNotPermittedRead';
    case 'unavailable':
      return 'svcReadUnavailable';
    case 'loading':
      return 'busy';
    case 'stale':
      return 'svcStaleNotice';
    default:
      return null;
  }
}

const SHARED_STYLE = `
  .observed {
    color: var(--muted);
    font-size: 0.85rem;
  }
  td.numeric,
  th.numeric {
    text-align: end;
  }
  .workspace-table td {
    white-space: nowrap;
  }
  .unknown {
    color: var(--muted);
  }
`;

// Readable names for stored data; the technical name stays in the tooltip.
const COLLECTIONS: Partial<Record<string, Message>> = {
  articles: 'dbArticles',
  partners: 'dbPartners',
  outbox: 'dbOutbox',
};

function collectionLabel(t: (key: Message) => string, name: string) {
  const known = COLLECTIONS[name];
  return known ? t(known) : readable(name);
}

function readable(name: string) {
  const words = name
    .replace(/^erp4us_/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

@Component({
  selector: 'erp-admin-databases',
  imports: [Feedback, ListPanel, StatusLabel, TableScroll],
  styles: [ADMINISTRATION_DETAILS_STYLE, SHARED_STYLE],
  template: `
    <section
      erpListPanel
      headingId="admin-databases-title"
      [title]="t()('dbTitle')"
    >
      <p class="observed" role="status">{{ observed() }}</p>
      @if (notice(); as message) {
        <erp-feedback [message]="t()(message)" />
      }
      @if (report(); as value) {
        <dl class="entity-details">
          <dt>{{ t()('dbServer') }}</dt>
          <dd>
            <erp-status-label [tone]="readiness(value.server.readiness).tone">{{
              t()(readiness(value.server.readiness).label)
            }}</erp-status-label>
          </dd>
          <dt>{{ t()('svcVersion') }}</dt>
          <dd [class.unknown]="!value.server.version">
            {{ value.server.version ?? t()('svcUnknown') }}
          </dd>
        </dl>
        @if (rows().length) {
          <erp-table-scroll labelledBy="admin-databases-title">
            <table class="workspace-table">
              <thead>
                <tr>
                  <th scope="col">{{ t()('dbCollection') }}</th>
                  <th scope="col">{{ t()('dbOwner') }}</th>
                  <th scope="col">{{ t()('dbState') }}</th>
                  <th scope="col" class="numeric">{{ t()('dbDocuments') }}</th>
                  <th scope="col" class="numeric">{{ t()('dbData') }}</th>
                  <th scope="col" class="numeric">{{ t()('dbStorage') }}</th>
                  <th scope="col" class="numeric">{{ t()('dbIndexes') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.key) {
                  <tr>
                    <th scope="row" [title]="row.key">{{ row.label }}</th>
                    <td [class.unknown]="!row.owner">
                      {{ row.owner ?? t()('svcUnknown') }}
                    </td>
                    <td>
                      <erp-status-label [tone]="row.tone">{{
                        t()(row.state)
                      }}</erp-status-label>
                    </td>
                    <td
                      class="numeric"
                      [class.unknown]="row.documents === null"
                    >
                      {{ row.documents ?? t()('svcUnknown') }}
                    </td>
                    <td class="numeric" [class.unknown]="row.data === null">
                      {{ row.data ?? t()('svcUnknown') }}
                    </td>
                    <td class="numeric" [class.unknown]="row.storage === null">
                      {{ row.storage ?? t()('svcUnknown') }}
                    </td>
                    <td class="numeric" [class.unknown]="row.indexes === null">
                      {{ row.indexes ?? t()('svcUnknown') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
          <p class="observed">{{ t()('dbEstimate') }}</p>
        }
      }
    </section>
  `,
})
export class AdminDatabases {
  readonly active = input(true);
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  private readonly read = platformObservation(
    '/v1/admin/databases',
    'platform.database.read',
    decodeDatabases,
    this.active,
  );
  protected readonly readiness = (value: Readiness) => READINESS[value];
  protected readonly notice = computed(() =>
    observationNotice(this.read.state()),
  );
  protected readonly report = computed(() => {
    const state = this.read.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? state.value
      : null;
  });
  protected readonly observed = computed(() => {
    const state = this.read.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? `${this.t()(state.kind === 'stale' ? 'svcStaleSince' : 'svcObservedAt')} ${observedTime(this.locale(), state.observedAt).label}`
      : this.t()('svcAutoRefresh');
  });
  protected readonly rows = computed(() => {
    const locale = this.locale();
    const bytes = (value: number | null) =>
      value === null ? null : formatBytes(locale, value).split(' (')[0];
    return (this.report()?.databases ?? []).flatMap((database) =>
      database.collections.map((collection) => ({
        key: `${database.name}.${collection.name}`,
        label: collectionLabel(this.t(), collection.name),
        owner: database.ownerService && readable(database.ownerService),
        state: (
          {
            observed: 'dbObserved',
            missing: 'dbMissing',
            unavailable: 'svcUnavailable',
          } as const
        )[collection.state],
        tone: (collection.state === 'observed'
          ? 'success'
          : collection.state === 'missing'
            ? 'warning'
            : 'error') as Tone,
        documents:
          collection.documents === null
            ? null
            : formatCount(locale, collection.documents),
        data: bytes(collection.dataBytes),
        storage: bytes(collection.storageBytes),
        indexes:
          collection.indexes === null
            ? null
            : `${formatCount(locale, collection.indexes)}${collection.indexBytes === null ? '' : ` · ${bytes(collection.indexBytes)}`}`,
      })),
    );
  });
}

@Component({
  selector: 'erp-admin-nats',
  imports: [Feedback, ListPanel, StatusLabel, TableScroll],
  styles: [ADMINISTRATION_DETAILS_STYLE, SHARED_STYLE],
  template: `
    <section
      erpListPanel
      headingId="admin-nats-title"
      [title]="t()('natsTitle')"
    >
      <p class="observed" role="status">{{ observed() }}</p>
      @if (notice(); as message) {
        <erp-feedback [message]="t()(message)" />
      }
      @if (report(); as value) {
        <dl class="entity-details">
          <dt>{{ t()('natsServer') }}</dt>
          <dd>
            <erp-status-label
              [tone]="value.serverState === 'reachable' ? 'success' : 'error'"
              >{{
                t()(
                  value.serverState === 'reachable'
                    ? 'natsReachable'
                    : 'svcUnavailable'
                )
              }}</erp-status-label
            >
          </dd>
          <dt>JetStream</dt>
          <dd>
            <erp-status-label
              [tone]="readiness(value.jetstreamReadiness).tone"
              >{{
                t()(readiness(value.jetstreamReadiness).label)
              }}</erp-status-label
            >
          </dd>
          @if (value.stream; as stream) {
            <dt>{{ t()('natsStream') }}</dt>
            <dd>
              {{ stream.name }} · {{ count(stream.messages) }}
              {{ t()('natsMessages') }} ·
              {{ bytes(stream.bytes) }}
              @if (stream.maxBytes !== null) {
                / {{ bytes(stream.maxBytes) }}
              }
            </dd>
          }
          <dt>{{ t()('natsStorage') }}</dt>
          <dd>
            {{ t()('natsFile') }} {{ bytes(value.storage.fileBytes) }} ·
            {{ t()('natsMemory') }} {{ bytes(value.storage.memoryBytes) }}
          </dd>
        </dl>
        @if (value.consumers.length) {
          <erp-table-scroll labelledBy="admin-nats-title">
            <table class="workspace-table">
              <thead>
                <tr>
                  <th scope="col">{{ t()('natsConsumer') }}</th>
                  <th scope="col" class="numeric">{{ t()('natsPending') }}</th>
                  <th scope="col" class="numeric">
                    {{ t()('natsAckPending') }}
                  </th>
                  <th scope="col" class="numeric">
                    {{ t()('natsRedelivered') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (consumer of value.consumers; track consumer.name) {
                  <tr>
                    <th scope="row">{{ consumer.name }}</th>
                    @if (consumer.metrics; as metrics) {
                      <td class="numeric">{{ count(metrics.pending) }}</td>
                      <td class="numeric">{{ count(metrics.ackPending) }}</td>
                      <td class="numeric">{{ count(metrics.redelivered) }}</td>
                    } @else {
                      <td class="numeric unknown" colspan="3">
                        {{ t()('svcUnknown') }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
          <p class="observed">{{ t()('natsCountersNote') }}</p>
        }
      }
    </section>
  `,
})
export class AdminNats {
  readonly active = input(true);
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  private readonly read = platformObservation(
    '/v1/admin/nats',
    'platform.nats.read',
    decodeNats,
    this.active,
  );
  protected readonly readiness = (value: Readiness) => READINESS[value];
  protected readonly notice = computed(() =>
    observationNotice(this.read.state()),
  );
  protected readonly report = computed(() => {
    const state = this.read.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? state.value
      : null;
  });
  protected readonly observed = computed(() => {
    const state = this.read.state();
    return state.kind === 'observed' || state.kind === 'stale'
      ? `${this.t()(state.kind === 'stale' ? 'svcStaleSince' : 'svcObservedAt')} ${observedTime(this.locale(), state.observedAt).label}`
      : this.t()('svcAutoRefresh');
  });
  protected count(value: number | null) {
    return value === null
      ? this.t()('svcUnknown')
      : formatCount(this.locale(), value);
  }
  protected bytes(value: number | null) {
    return value === null
      ? this.t()('svcUnknown')
      : formatBytes(this.locale(), value).split(' (')[0];
  }
}
