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
import { RecordList, RecordCell } from './record-list';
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
  imports: [Feedback, ListPanel, StatusLabel, RecordList, RecordCell],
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
          <erp-record-list
            listId="admin.databases"
            [caption]="t()('dbTitle')"
            [hideCaption]="true"
            [rows]="rows()"
            key="key"
          >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.label"
              erpCell="dbCollection"
              [label]="t()('dbCollection')"
              let-row
              ><span [title]="row.key">{{ row.label }}</span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.owner"
              erpCell="dbOwner"
              [label]="t()('dbOwner')"
              let-row
              ><span [class.unknown]="!row.owner">
                {{ row.owner ?? t()('svcUnknown') }}
              </span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => t()(row.state)"
              erpCell="dbState"
              [label]="t()('dbState')"
              let-row
              ><erp-status-label [tone]="row.tone">{{
                t()(row.state)
              }}</erp-status-label></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.collection.documents"
              erpCell="dbDocuments"
              [label]="t()('dbDocuments')"
              let-row
              numeric
              ><span [class.unknown]="row.documents === null">
                {{ row.documents ?? t()('svcUnknown') }}
              </span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.collection.dataBytes"
              erpCell="dbData"
              [label]="t()('dbData')"
              let-row
              numeric
              ><span [class.unknown]="row.data === null">
                {{ row.data ?? t()('svcUnknown') }}
              </span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.collection.storageBytes"
              erpCell="dbStorage"
              [label]="t()('dbStorage')"
              let-row
              numeric
              ><span [class.unknown]="row.storage === null">
                {{ row.storage ?? t()('svcUnknown') }}
              </span></ng-template
            >
            <ng-template
              [erpCellOf]="rows()"
              [sortValue]="(row) => row.collection.indexes"
              erpCell="dbIndexes"
              [label]="t()('dbIndexes')"
              let-row
              numeric
              ><span [class.unknown]="row.indexes === null">
                {{ row.indexes ?? t()('svcUnknown') }}
              </span></ng-template
            >
          </erp-record-list>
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
        collection,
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
  imports: [Feedback, ListPanel, StatusLabel, RecordList, RecordCell],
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
          <erp-record-list
            listId="admin.messaging"
            [caption]="t()('natsTitle')"
            [hideCaption]="true"
            [rows]="value.consumers"
            key="name"
          >
            <ng-template
              [erpCellOf]="value.consumers"
              [sortValue]="(consumer) => consumer.name"
              erpCell="natsConsumer"
              [label]="t()('natsConsumer')"
              let-consumer
              >{{ consumer.name }}</ng-template
            >
            <ng-template
              [erpCellOf]="value.consumers"
              [sortValue]="(consumer) => consumer.metrics?.pending"
              erpCell="natsPending"
              [label]="t()('natsPending')"
              let-consumer
              numeric
            >
              @if (consumer.metrics; as metrics) {
                {{ count(metrics.pending) }}
              } @else {
                {{ t()('svcUnknown') }}
              }
            </ng-template>
            <ng-template
              [erpCellOf]="value.consumers"
              [sortValue]="(consumer) => consumer.metrics?.ackPending"
              erpCell="natsAckPending"
              [label]="t()('natsAckPending')"
              let-consumer
              numeric
            >
              @if (consumer.metrics; as metrics) {
                {{ count(metrics.ackPending) }}
              } @else {
                {{ t()('svcUnknown') }}
              }
            </ng-template>
            <ng-template
              [erpCellOf]="value.consumers"
              [sortValue]="(consumer) => consumer.metrics?.redelivered"
              erpCell="natsRedelivered"
              [label]="t()('natsRedelivered')"
              let-consumer
              numeric
            >
              @if (consumer.metrics; as metrics) {
                {{ count(metrics.redelivered) }}
              } @else {
                {{ t()('svcUnknown') }}
              }
            </ng-template>
          </erp-record-list>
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
