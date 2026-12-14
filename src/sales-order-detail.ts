import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  LucideClipboardList,
  LucideList,
  LucidePackageCheck,
  LucideRefreshCw,
} from '@lucide/angular';
import { ArticleApi, isArticleId, salesOrderRead } from './article-api';
import { MasterDataGlossary } from './master-data-glossary';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import { admissionRead } from './order-admission-api';
import { PartialFulfillment } from './partial-fulfillment';
import { readPartialOrder, type PartialOrder } from './partial-order-api';
import { Preferences } from './preferences';
import { ProcessNavigator, type ProcessDestination } from './process-navigator';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import {
  readSalesOrderDetail,
  salesAllocationSegment,
  salesOrderKindParam,
  salesOrdersRoute,
  type SalesOrderKind,
} from './sales-api';
import { Feedback, PageHeading, Section, StatusLabel } from './ui';

type ReadResult =
  | Awaited<ReturnType<typeof readSalesOrderDetail>>
  | { kind: 'partial'; order: PartialOrder };

@Component({
  imports: [
    BusinessDocuments,
    Feedback,
    LucideRefreshCw,
    PageHeading,
    PartialFulfillment,
    ProcessNavigator,
    Section,
    StatusLabel,
  ],
  template: `
    <erp-page-heading
      [title]="orderReference() || t()('salesOrderDetail')"
      [description]="
        order()?.customer.name ??
        partialOrder()?.customer.name ??
        t()('salesOrderDetailIntro')
      "
    />
    <erp-process-navigator
      [label]="t()('salesNavigation')"
      [destinations]="destinations()"
      current="order"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (status === 'salesOrderUnavailable') {
        <button type="button" (click)="retryRead()">
          <svg lucideRefreshCw aria-hidden="true"></svg>
          {{ t()('salesRetryOrder') }}
        </button>
      }
    }
    @if (order(); as saved) {
      <section class="card" aria-labelledby="sales-order-status">
        <h2 id="sales-order-status">
          {{ t()('salesOrderStatus') }}:
          <erp-status-label
            [tone]="saved.status === 'confirmed' ? 'success' : 'neutral'"
          >
            {{
              t()(
                saved.status === 'confirmed'
                  ? 'salesStatusConfirmed'
                  : 'salesStatusDraft'
              )
            }}
          </erp-status-label>
        </h2>
        <dl class="entity-details">
          <dt>{{ t()('customer') }}</dt>
          <dd>{{ saved.customer.code }} · {{ saved.customer.name }}</dd>
          <dt>{{ t()('sku') }} / {{ t()('revision') }}</dt>
          <dd>
            @if (saved.line.name) {
              {{ saved.line.name }} ·
            }
            {{ saved.line.sku }} / {{ saved.line.product_revision }}
          </dd>
          <dt>{{ t()('planningPieces') }}</dt>
          <dd>
            {{ piecesFormat().format(+saved.line.pieces) }}
            {{ saved.line.unit }}
          </dd>
          <dt>{{ t()('salesUnitPrice') }}</dt>
          <dd>
            {{ saved.currency }}
            {{ priceFormat().format(+saved.line.unit_price) }}
          </dd>
          <dt>{{ t()('salesOrderTotal') }}</dt>
          <dd>{{ saved.currency }} {{ priceFormat().format(+saved.total) }}</dd>
        </dl>
      </section>
      <details class="record-provenance">
        <summary>{{ t()('salesOrderId') }}</summary>
        <p>
          <code>{{ saved.id }}</code>
        </p>
      </details>
      @if (canReadDocuments()) {
        <erp-business-documents
          kind="sales-order"
          [entityId]="saved.id"
          [scope]="documentScope()"
        />
      }
    }
    @if (partialOrder(); as saved) {
      @if (saved.status === 'confirmed') {
        <erp-partial-fulfillment [order]="saved" />
      } @else {
        <erp-section [title]="t()('partialDelivery')">
          <p>{{ t()('partialDraft') }}</p>
          <ul>
            @for (line of saved.lines; track line.id) {
              <li>
                {{ line.name }} · {{ line.sku }} / {{ line.product_revision }}:
                {{ piecesFormat().format(+line.pieces) }} {{ line.unit }}
              </li>
            }
          </ul>
        </erp-section>
      }
      <details class="record-provenance">
        <summary>{{ t()('salesOrderId') }}</summary>
        <p>
          {{ saved.customer.code }} · <code>{{ saved.id }}</code>
        </p>
      </details>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
  `,
})
export class SalesOrderDetail {
  private readonly api = inject(ArticleApi);
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly piecesFormat = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  // The Sales wire format bounds values to ten euro digits plus two cents
  // digits. Formatting back to cents preserves every supported amount.
  protected readonly priceFormat = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
  );
  protected readonly allocationScope = computed(() => {
    const grant = this.api.grant();
    return grant?.permissions.includes(admissionRead)
      ? recordScopeQuery(grant)
      : undefined;
  });
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly orderKind = computed(() =>
    salesOrderKindParam(this.query()),
  );
  private readonly scope = computed(() => {
    const kind = this.orderKind();
    return kind !== 'invalid' && this.query().keys.length === (kind ? 3 : 2)
      ? recordLinkScope(this.query())
      : 'invalid';
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const id = this.path()[2]?.path;
    const scope = this.scope();
    const kind = this.orderKind();
    if (
      !id ||
      !isArticleId(id) ||
      !scope ||
      scope === 'invalid' ||
      kind === 'invalid' ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'salesOrderSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      salesOrderRead,
    );
    if (error) return { error };
    return { id: id.toLowerCase(), kind, context: this.api.scopedContext() };
  });
  private readonly retry = signal(0);
  private readonly result = linkedSignal<
    ReturnType<SalesOrderDetail['access']>,
    ReadResult | null
  >({
    source: this.access,
    computation: () => null,
  });
  protected readonly order = computed(() => {
    const result = this.result();
    return result?.kind === 'found' ? result.order : null;
  });
  protected readonly partialOrder = computed(() => {
    const result = this.result();
    return result?.kind === 'partial' ? result.order : null;
  });
  protected readonly destinations = computed(() => {
    const t = this.t();
    const order = this.order();
    const scope = this.allocationScope();
    const steps: ProcessDestination[] = [
      {
        id: 'list',
        label: t('salesOrders'),
        icon: LucideList,
        route: [salesOrdersRoute],
      },
      {
        id: 'order',
        label: t('salesOrderDetail'),
        icon: LucideClipboardList,
        route: [],
      },
    ];
    if (order?.allocationSource && scope)
      steps.push({
        id: 'allocation',
        label: t('admissionTitle'),
        icon: LucidePackageCheck,
        route: [
          salesOrdersRoute,
          order.id,
          salesAllocationSegment,
          order.allocationSource.line,
        ],
        queryParams: scope,
      });
    return steps;
  });
  protected readonly orderReference = computed(() => {
    const result = this.result();
    if (result?.kind === 'partial')
      return result.order.orderNumber ?? this.t()('salesUnnumberedDraft');
    if (result?.kind !== 'found') return '';
    if (result.order.status === 'draft')
      return this.t()('salesUnnumberedDraft');
    return (
      result.order.orderNumber ??
      this.t()(
        result.order.orderNumber === null
          ? 'salesUnnumberedLegacy'
          : 'salesNumberUnavailable',
      )
    );
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'found':
      case 'partial':
        return null;
      case 'denied':
        return 'salesReadRequired';
      case 'missing':
        return 'salesOrderMissing';
      case 'unavailable':
        return 'salesOrderUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.id || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { id, kind } = access;
      const headers = this.api.requestHeaders();
      const { signal } = controller;
      void this.readOrder(id, kind, headers, signal).then((result) => {
        if (
          !signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  private async readOrder(
    id: string,
    kind: SalesOrderKind | null,
    headers: Record<string, string>,
    signal: AbortSignal,
  ): Promise<ReadResult> {
    if (kind !== 'partial-delivery') {
      const legacy = await readSalesOrderDetail(id, headers, signal);
      if (kind === 'legacy' || legacy.kind !== 'missing' || signal.aborted)
        return legacy;
    }
    const partial = await readPartialOrder(id, headers, signal);
    switch (partial.kind) {
      case 'ok':
        return { kind: 'partial', order: partial.value };
      case 'missing':
        return { kind: 'missing' };
      case 'denied':
        return { kind: 'denied' };
      default:
        return { kind: 'unavailable' };
    }
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
  selector: 'erp-sales-order-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('salesOrderDetailIntro') }}</p>
    <p>{{ t()('salesOrderGuideStatus') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision', 'stockUnit']" />
  `,
})
export class SalesOrderGuide {
  protected readonly t = inject(Preferences).t;
}
