import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, isArticleId, salesOrderRead } from './article-api';
import { MasterDataGlossary } from './master-data-glossary';
import type { Message } from './messages';
import { admissionRead } from './order-admission-api';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import {
  listSalesOrders,
  readSalesOrder,
  salesAllocationSegment,
  salesOrdersRoute,
} from './sales-api';
import { Feedback, PageHeading } from './ui';

type ExactRead = Awaited<ReturnType<typeof readSalesOrder>>;
type ReadResult =
  | Exclude<ExactRead, { kind: 'found' }>
  | (Extract<ExactRead, { kind: 'found' }> & {
      number: string | null | undefined;
    });

@Component({
  imports: [Feedback, LucideRefreshCw, PageHeading, RouterLink],
  template: `
    <erp-page-heading
      [title]="t()('salesOrderDetail')"
      [description]="t()('salesOrderDetailIntro')"
    />
    <p>
      <a [routerLink]="salesOrdersRoute">{{ t()('salesOrders') }}</a>
    </p>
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
      <section class="card" aria-labelledby="sales-order-reference">
        <h2 id="sales-order-reference">{{ orderReference() }}</h2>
        <h3>
          {{ t()('salesOrderStatus') }}:
          {{
            t()(
              saved.status === 'confirmed'
                ? 'salesStatusConfirmed'
                : 'salesStatusDraft'
            )
          }}
        </h3>
        <dl>
          <dt>{{ t()('customer') }}</dt>
          <dd>{{ saved.customerCode }} · {{ saved.customerName }}</dd>
          <dt>{{ t()('sku') }} / {{ t()('revision') }}</dt>
          <dd>
            @if (saved.productName) {
              {{ saved.productName }} ·
            }
            {{ saved.sku }} / {{ saved.productRevision }}
          </dd>
          <dt>{{ t()('planningPieces') }}</dt>
          <dd>{{ piecesFormat().format(+saved.pieces) }} {{ saved.unit }}</dd>
          <dt>{{ t()('salesUnitPrice') }}</dt>
          <dd>
            {{ saved.currency }} {{ priceFormat().format(+saved.unitPrice) }}
          </dd>
          <dt>{{ t()('salesOrderTotal') }}</dt>
          <dd>{{ saved.currency }} {{ priceFormat().format(+saved.total) }}</dd>
          <dt>{{ t()('salesOrderId') }}</dt>
          <dd>{{ saved.id }}</dd>
        </dl>
        @if (saved.allocationSource; as source) {
          @if (allocationScope(); as scope) {
            <a
              [routerLink]="[
                salesOrdersRoute,
                saved.id,
                allocationSegment,
                source.line,
              ]"
              [queryParams]="scope"
              >{{ t()('admissionTitle') }}</a
            >
          }
        }
      </section>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--space-2);
    }
  `,
})
export class SalesOrderDetail {
  private readonly api = inject(ArticleApi);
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
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly allocationSegment = salesAllocationSegment;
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
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const id = this.path()[2]?.path;
    const scope = this.scope();
    if (
      !id ||
      !isArticleId(id) ||
      !scope ||
      scope === 'invalid' ||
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
    return { id: id.toLowerCase(), context: this.api.scopedContext() };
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
  protected readonly orderReference = computed(() => {
    const result = this.result();
    if (result?.kind !== 'found') return '';
    if (result.order.status === 'draft')
      return this.t()('salesUnnumberedDraft');
    return (
      result.number ??
      this.t()(
        result.number === null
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
      const { id } = access;
      const headers = this.api.requestHeaders();
      const { signal } = controller;
      void readSalesOrder(id, headers, signal).then(async (result) => {
        let number: string | null | undefined;
        if (
          result.kind === 'found' &&
          result.order.status === 'confirmed' &&
          !signal.aborted
        ) {
          const directory = await listSalesOrders(headers, signal, {
            field: 'order_id',
            value: id,
          });
          if (directory.kind === 'ready') {
            const row = directory.page.items[0];
            if (row?.status === 'confirmed') number = row.orderNumber;
          }
        }
        if (
          !signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.result.set(
            result.kind === 'found' ? { ...result, number } : result,
          );
      });
    });
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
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
