import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { ArticleApi, type Article } from './article-api';
import { readVersions } from './article-versions-api';
import {
  deliveredUnitRead,
  deliveredUnitsRoute,
  readDeliveredUnits,
  readUnitHistory,
  type DeliveredUnit,
  type UnitChange,
  type UnitHistory,
  type UnitPart,
} from './delivered-unit-api';
import type { Message } from './messages';
import { partnersRoute, readPartner } from './partner-api';
import { Preferences } from './preferences';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { salesOrdersRoute } from './sales-api';
import { Feedback, ListPanel, PageHeading, Section } from './ui';
import { Values } from './values';

type Load =
  | { kind: 'busy' | 'missing' | 'denied' | 'failed' }
  | { kind: 'choose'; units: DeliveredUnit[] }
  | { kind: 'unit'; unit: DeliveredUnit };

interface PartRow {
  key: string;
  sku: string;
  name: string;
  version: string | null;
  quantity: string;
}

// One delivered serial-numbered unit: what shipped, to whom and when, the
// parts recorded at delivery, the parts installed now and the append-only
// service history. Read-only; nothing here changes the record.
@Component({
  selector: 'erp-delivered-unit',
  imports: [
    ActionIcon,
    Feedback,
    HlmButton,
    ListPanel,
    PageHeading,
    RecordCell,
    RecordList,
    RouterLink,
    Section,
  ],
  template: `
    <erp-page-heading [title]="title()" [subtitle]="subtitle()" />
    @let state = load();
    @if (access().error; as error) {
      <erp-feedback [message]="t()(error)" />
    } @else if (state.kind === 'choose') {
      <section
        erpListPanel
        headingId="unit-choice"
        aria-labelledby="unit-choice"
        [title]="t()('unitChoose')"
      >
        <erp-record-list
          [caption]="t()('unitChoose')"
          [hideCaption]="true"
          [rows]="state.units"
          [columns]="choiceColumns()"
          key="id"
        />
      </section>
    } @else if (state.kind === 'unit') {
      @let unit = state.unit;
      <div class="facts">
        <erp-section [title]="t()('unitDelivery')">
          <dl class="entity-details">
            <dt>{{ t()('unitArticle') }}</dt>
            <dd>
              @if (unit.articleId && canOpenArticles()) {
                <a
                  [routerLink]="['/products', unit.articleId]"
                  [queryParams]="scopeQuery()"
                  >{{ articleText(unit.articleId, unit.sku) }}</a
                >
              } @else {
                {{ articleText(unit.articleId, unit.sku) }}
              }
            </dd>
            <dt>{{ t()('unitVersion') }}</dt>
            <dd>{{ unit.version?.label ?? t()('unitNotRecorded') }}</dd>
            <dt>{{ t()('unitCustomer') }}</dt>
            <dd>
              @if (unit.customerId; as customer) {
                @if (customerName(); as name) {
                  <a
                    [routerLink]="[partners, customer]"
                    [queryParams]="scopeQuery()"
                    >{{ name }}</a
                  >
                } @else {
                  {{ t()('unitCustomerUnread') }}
                }
              } @else {
                {{ t()('unitNotRecorded') }}
              }
            </dd>
            <dt>{{ t()('unitDeliveredOn') }}</dt>
            <dd>
              <time [attr.datetime]="unit.shippedAt">{{
                format().instant(unit.shippedAt)
              }}</time>
            </dd>
            @if (api.canReadSales()) {
              <dt>{{ t()('unitOrder') }}</dt>
              <dd>
                <a
                  [routerLink]="[salesOrders, unit.orderId]"
                  [queryParams]="scopeQuery()"
                  >{{ t()('unitOpenOrder') }}</a
                >
              </dd>
            }
          </dl>
        </erp-section>
      </div>
      @if (history(); as record) {
        @if (record.kind === 'ok') {
          <section
            erpListPanel
            headingId="unit-current"
            aria-labelledby="unit-current"
            [title]="t()('unitInstalledNow')"
          >
            <erp-record-list
              [caption]="t()('unitInstalledNow')"
              [hideCaption]="true"
              [rows]="partRows(record.value.current, 'current')"
              [columns]="partColumns()"
              [phoneSort]="false"
              [emptyText]="t()('unitNoParts')"
              key="key"
            />
          </section>
          <section
            erpListPanel
            headingId="unit-delivered"
            aria-labelledby="unit-delivered"
            [title]="t()('unitAsDelivered')"
          >
            <erp-record-list
              [caption]="t()('unitAsDelivered')"
              [hideCaption]="true"
              [rows]="partRows(record.value.delivered, 'delivered')"
              [columns]="partColumns()"
              [phoneSort]="false"
              [emptyText]="t()('unitNoParts')"
              key="key"
            />
          </section>
          <section
            erpListPanel
            headingId="unit-history"
            aria-labelledby="unit-history"
            [title]="t()('unitHistory')"
          >
            <erp-record-list
              [caption]="t()('unitHistory')"
              [hideCaption]="true"
              [rows]="record.value.changes"
              [emptyText]="t()('unitHistoryEmpty')"
              key="revision"
            >
              <ng-template
                [erpCellOf]="record.value.changes"
                erpCell="date"
                [label]="t()('unitChangeDate')"
                [sortValue]="(row) => row.changedAt"
                let-row
                ><time [attr.datetime]="row.changedAt">{{
                  format().instant(row.changedAt)
                }}</time></ng-template
              >
              <ng-template
                [erpCellOf]="record.value.changes"
                erpCell="reason"
                [label]="t()('unitChangeReason')"
                let-row
                >{{ row.reason }}</ng-template
              >
              <ng-template
                [erpCellOf]="record.value.changes"
                erpCell="removed"
                [label]="t()('unitRemoved')"
                let-row
                >{{ partsText(row.removed) }}</ng-template
              >
              <ng-template
                [erpCellOf]="record.value.changes"
                erpCell="installed"
                [label]="t()('unitInstalled')"
                let-row
                >{{ partsText(row.installed) }}</ng-template
              >
            </erp-record-list>
            @if (record.value.nextAfter !== null) {
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                [disabled]="moreBusy()"
                (click)="more(record.value)"
              >
                <erp-action-icon action="history" />
                {{ t()('unitHistoryMore') }}
              </button>
            }
          </section>
        } @else {
          <erp-feedback [message]="t()(historyMessage(record.kind))" />
        }
      } @else {
        <erp-feedback [message]="t()('busy')" />
      }
    } @else {
      <erp-feedback [message]="t()(loadMessage(state.kind))" />
    }
    @if (retryable()) {
      <button
        hlmBtn
        type="button"
        variant="outline"
        size="sm"
        (click)="retry()"
      >
        <erp-action-icon action="retry" />
        {{ t()('unitRetry') }}
      </button>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--section-gap);
    }
    :host > button {
      justify-self: start;
    }
  `,
})
export class DeliveredUnitPage {
  protected readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly partners = partnersRoute;
  protected readonly salesOrders = salesOrdersRoute;
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly serial = computed(() => this.params().get('serial') ?? '');
  private readonly chosen = computed(() => this.query().get('unit'));
  protected readonly access = computed(() => {
    const query = this.query();
    const extra = query.keys.filter(
      (key) => key !== 'tenant' && key !== 'organization' && key !== 'unit',
    );
    const scope = extra.length ? 'invalid' : recordLinkScope(query);
    if (!this.api.freshCredential()) return { error: 'unitSignIn' as Message };
    const status = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      deliveredUnitRead,
    );
    if (status) return { error: status };
    if (!this.api.grant()?.permissions.includes(deliveredUnitRead))
      return { error: 'unitDenied' as Message };
    return { error: null, context: this.api.scopedContext() };
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly canOpenArticles = computed(() =>
    this.api.canSearchArticles(),
  );
  private readonly attempt = signal(0);
  protected readonly load = signal<Load>({ kind: 'busy' });
  protected readonly history = signal<
    | { kind: 'ok'; value: UnitHistory }
    | { kind: 'denied' | 'missing' | 'unavailable' }
    | null
  >(null);
  private readonly articles = signal<ReadonlyMap<string, Article>>(new Map());
  private readonly labels = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly customerName = signal<string | null>(null);
  protected readonly moreBusy = signal(false);

  protected readonly title = computed(() =>
    this.t()('unitSerial').replace('{serial}', this.serial()),
  );
  protected readonly subtitle = computed(() => {
    const state = this.load();
    if (state.kind !== 'unit') return '';
    const { articleId, sku, version } = state.unit;
    return [this.articleText(articleId, sku), version?.label]
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly retryable = computed(() => {
    const state = this.load();
    const history = this.history();
    return (
      !this.access().error &&
      (state.kind === 'failed' ||
        (state.kind === 'unit' && history?.kind === 'unavailable'))
    );
  });
  protected readonly choiceColumns = computed<
    readonly RecordColumn<DeliveredUnit>[]
  >(() => [
    {
      key: 'sku',
      label: this.t()('unitArticle'),
      header: true,
      value: (row) => this.articleText(row.articleId, row.sku),
      link: (row) => ({
        route: [deliveredUnitsRoute, row.serial],
        queryParams: { ...this.scopeQuery(), unit: row.id },
      }),
    },
    {
      key: 'version',
      label: this.t()('unitVersion'),
      value: (row) => row.version?.label ?? this.t()('unitNotRecorded'),
    },
    {
      key: 'shipped',
      label: this.t()('unitDeliveredOn'),
      value: (row) => this.format().instant(row.shippedAt),
      sort: (row) => row.shippedAt,
    },
  ]);
  protected readonly partColumns = computed<readonly RecordColumn<PartRow>[]>(
    () => [
      {
        key: 'sku',
        label: this.t()('sku'),
        header: true,
        summary: 'reference',
        // Like article versions elsewhere: `NM-PLATE-12 · v1.1`.
        value: (row) => (row.version ? `${row.sku} · ${row.version}` : row.sku),
        sort: (row) => row.sku,
      },
      {
        key: 'name',
        label: this.t()('unitPart'),
        summary: 'title',
        value: (row) => row.name,
      },
      {
        key: 'quantity',
        label: this.t()('unitQuantity'),
        numeric: true,
        summary: 'figure',
        value: (row) => row.quantity,
      },
    ],
  );

  constructor() {
    effect((cleanup) => {
      const access = this.access();
      const serial = this.serial();
      const chosen = this.chosen();
      this.attempt();
      this.load.set({ kind: 'busy' });
      this.history.set(null);
      this.customerName.set(null);
      if (access.error || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      void this.read(serial, chosen, access.context, controller.signal);
    });
  }

  private current(context: unknown, signal: AbortSignal) {
    return (
      !signal.aborted &&
      context === this.access().context &&
      this.api.credentialStillCurrent()
    );
  }

  private async read(
    serial: string,
    chosen: string | null,
    context: unknown,
    signal: AbortSignal,
  ) {
    const call = { headers: this.api.requestHeaders(), signal };
    const units = await readDeliveredUnits(serial, call);
    if (!this.current(context, signal)) return;
    if (units.kind !== 'ok') {
      this.load.set({
        kind:
          units.kind === 'denied'
            ? 'denied'
            : units.kind === 'missing'
              ? 'missing'
              : 'failed',
      });
      return;
    }
    const picked = chosen
      ? units.value.filter((unit) => unit.id === chosen)
      : units.value;
    if (!picked.length) {
      this.load.set({ kind: 'missing' });
      return;
    }
    void this.describe(
      picked.flatMap((unit) => (unit.articleId ? [unit.articleId] : [])),
      context,
      signal,
    );
    if (picked.length > 1) {
      this.load.set({ kind: 'choose', units: picked });
      return;
    }
    const [unit] = picked;
    this.load.set({ kind: 'unit', unit });
    if (unit.customerId && this.api.canReadPartners())
      void readPartner(call.headers, signal, unit.customerId).then(
        (partner) => {
          if (partner.kind === 'ready' && this.current(context, signal))
            this.customerName.set(partner.partner.name);
        },
      );
    const history = await readUnitHistory(unit.id, call);
    if (!this.current(context, signal)) return;
    this.history.set(history.kind === 'ok' ? history : { kind: history.kind });
    if (history.kind === 'ok')
      void this.describe(
        [...history.value.delivered, ...history.value.current].map(
          (part) => part.articleId,
        ),
        context,
        signal,
      );
  }

  // Article numbers, names and version labels come from Master Data.
  private async describe(ids: string[], context: unknown, signal: AbortSignal) {
    if (!this.api.canSearchArticles()) return;
    const missing = [...new Set(ids)].filter((id) => !this.articles().has(id));
    const headers = this.api.requestHeaders();
    await Promise.all(
      missing.map(async (id) => {
        const [article, versions] = await Promise.all([
          this.api.get(id, signal),
          readVersions(id, headers, signal),
        ]);
        if (!this.current(context, signal)) return;
        if ('article' in article)
          this.articles.update((known) =>
            new Map(known).set(id, article.article),
          );
        if (versions.kind === 'ok')
          this.labels.update((known) => {
            const next = new Map(known);
            for (const version of versions.value.items)
              if (version.label) next.set(version.id, version.label);
            return next;
          });
      }),
    );
  }

  protected articleText(articleId: string | null, sku?: string) {
    const article = articleId ? this.articles().get(articleId) : undefined;
    return article
      ? `${article.sku} · ${article.name}`
      : (sku ?? this.t()('unitPartUnread'));
  }

  private partLabel(part: UnitPart) {
    const article = this.articles().get(part.articleId);
    return {
      sku: article?.sku ?? null,
      name: article?.name ?? null,
      version: this.labels().get(part.versionId) ?? null,
    };
  }

  protected partRows(parts: readonly UnitPart[], list: string): PartRow[] {
    return parts.map((part, index) => {
      const { sku, name, version } = this.partLabel(part);
      return {
        key: `${list}-${index}`,
        sku: sku ?? '–',
        name: name ?? this.t()('unitPartUnread'),
        version,
        quantity: this.format().quantity(
          part.quantity.value,
          part.quantity.unit,
        ),
      };
    });
  }

  protected partsText(parts: readonly UnitPart[]) {
    if (!parts.length) return '–';
    return parts
      .map((part) => {
        const { sku, version } = this.partLabel(part);
        return `${this.format().quantity(part.quantity.value, part.quantity.unit)} ${
          sku ?? this.t()('unitPartUnread')
        }${version ? ` ${version}` : ''}`;
      })
      .join(', ');
  }

  protected loadMessage(kind: Load['kind']): Message {
    return kind === 'missing'
      ? 'unitNotFound'
      : kind === 'denied'
        ? 'unitDenied'
        : kind === 'failed'
          ? 'unitFailed'
          : 'busy';
  }

  protected historyMessage(kind: 'denied' | 'missing' | 'unavailable') {
    return kind === 'denied'
      ? ('unitDenied' as const)
      : kind === 'missing'
        ? ('unitNotFound' as const)
        : ('unitFailed' as const);
  }

  protected retry() {
    this.attempt.update((value) => value + 1);
  }

  protected async more(page: UnitHistory) {
    const state = this.load();
    if (state.kind !== 'unit' || page.nextAfter === null) return;
    const context = this.access().context;
    const controller = new AbortController();
    this.moreBusy.set(true);
    const next = await readUnitHistory(
      state.unit.id,
      { headers: this.api.requestHeaders(), signal: controller.signal },
      page.nextAfter,
    );
    this.moreBusy.set(false);
    const shown = this.history();
    if (
      next.kind !== 'ok' ||
      !this.current(context, controller.signal) ||
      shown?.kind !== 'ok' ||
      shown.value !== page
    )
      return;
    const changes: UnitChange[] = [
      ...page.changes,
      ...next.value.changes.filter(
        (change) => change.revision > (page.nextAfter ?? 0),
      ),
    ];
    this.history.set({
      kind: 'ok',
      value: { ...next.value, changes },
    });
  }
}

@Component({
  selector: 'erp-delivered-unit-guide',
  template: `
    <p>{{ t()('unitGuideDelivery') }}</p>
    <p>{{ t()('unitGuideHistory') }}</p>
  `,
})
export class DeliveredUnitGuide {
  protected readonly t = inject(Preferences).t;
}
