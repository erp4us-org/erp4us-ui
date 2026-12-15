import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideListChecks, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, salesOrderRead } from './article-api';
import { ExecutionPreview } from './execution-preview-api';
import { MasterDataGlossary } from './master-data-glossary';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { purchaseProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import { materialShortagesRoute } from './material-shortages-api';
import {
  purchaseDirectoryRoute,
  readPurchaseDirectory,
} from './purchase-directory-api';
import { receiptRead, receiptSourceRead } from './purchase-receipt-api';
import { readSavedReceiptTiming } from './purchase-receipt-checkpoint';
import {
  receiptCheckpointSelection,
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
  shipmentLookupRoute,
} from './record-links';
import { salesOrdersRoute } from './sales-api';
import { Feedback, PageHeading } from './ui';
import { Values } from './values';

type ReadResult = Awaited<ReturnType<typeof readSavedReceiptTiming>>;

@Component({
  imports: [
    HlmButtonImports,
    Feedback,
    LucideListChecks,
    LucideRefreshCw,
    PageHeading,
    ProcessStrip,
    RouterLink,
  ],
  template: `
    <erp-page-heading [title]="title()" />
    @if (access().selection) {
      <erp-process-strip
        [label]="t()('purchaseFlow')"
        [parent]="salesOrder()"
        [stages]="stages()"
        current="receipt"
      />
    }
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    }
    @if (checkpoint(); as saved) {
      @if (access().selection; as identity) {
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="receipt-checkpoint-item"
        >
          <h2
            class="mt-0 mb-3 text-base font-semibold"
            id="receipt-checkpoint-item"
          >
            {{ saved.sku }}{{ saved.revision ? ' · ' + saved.revision : '' }}
          </h2>
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('receiptCheckpointAccepted') }}</dt>
            <dd>{{ format().quantity(saved.acceptedPieces, saved.unit) }}</dd>
            @if (saved.lots.length) {
              <dt>{{ t()('receiptReceivedOn') }}</dt>
              <dd>
                @if (saved.lots.length === 1) {
                  <time [attr.datetime]="saved.lots[0].receivedAt">{{
                    format().instant(saved.lots[0].receivedAt)
                  }}</time>
                } @else {
                  <ul class="lots" [attr.aria-label]="t()('receiptLots')">
                    @for (lot of saved.lots; track $index) {
                      <li>
                        <time [attr.datetime]="lot.receivedAt">{{
                          format().instant(lot.receivedAt)
                        }}</time>
                        <span class="pieces"
                          >·
                          {{ format().quantity(lot.pieces, saved.unit) }}</span
                        >
                      </li>
                    }
                  </ul>
                }
              </dd>
            }
          </dl>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            @if (api.canReadReservation()) {
              <a
                hlmBtn
                variant="outline"
                [routerLink]="[
                  '/sales/orders',
                  identity.plan.order,
                  'reservations',
                  identity.plan.line,
                ]"
                [queryParams]="scopeQuery()"
              >
                <svg lucideListChecks aria-hidden="true"></svg>
                {{ t()('reservationLink') }}
              </a>
            }
            @if (message() !== 'busy') {
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="retryRead()"
              >
                <svg lucideRefreshCw aria-hidden="true"></svg>
                {{ t()('receiptCheckpointRefresh') }}
              </button>
            }
          </div>
        </section>
        <details class="record-provenance">
          <summary>{{ t()('technicalIds') }}</summary>
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('purchaseOrderId') }}</dt>
            <dd>
              <code>{{ identity.line.purchase_order_id }}</code>
            </dd>
            <dt>{{ t()('purchaseLineId') }}</dt>
            <dd>
              <code>{{ identity.line.purchase_line_id }}</code>
            </dd>
            <dt>{{ t()('shortagesPlanId') }}</dt>
            <dd>
              <code>{{ identity.plan.plan }}</code>
            </dd>
          </dl>
        </details>
      }
    } @else if (access().selection && result()) {
      <button hlmBtn variant="outline" type="button" (click)="retryRead()">
        <svg lucideRefreshCw aria-hidden="true"></svg>
        {{ t()('receiptCheckpointRefresh') }}
      </button>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    dd {
      margin: 0;
    }
    .lots {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lots li {
      display: flex;
      flex-wrap: wrap;
      column-gap: 0.35em;
    }
    .lots .pieces {
      white-space: nowrap;
    }
    .actions {
      margin-block-start: var(--space-4);
    }
  `,
})
export class ReceiptCheckpointDetail {
  protected readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  // The purchase order's number where Procurement may be read; the page
  // never shows its technical ID outside the technical disclosure.
  private readonly number = signal<string | null>(null);
  protected readonly title = computed(() => {
    const number = this.number();
    return number
      ? this.t()('receiptCheckpointFor').replace('{number}', number)
      : this.t()('receiptCheckpointTitle');
  });
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.scopeForLabel()),
  );
  private readonly scopeForLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? scope : undefined;
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scopeForLabel();
    return scope ? this.api.scopeLabel(scope) : null;
  });
  private readonly preview = inject(ExecutionPreview);
  // The Goal 1 flow around this receipt. Stages link only where the target
  // owner's read is granted; no stage claims a state this read does not prove.
  protected readonly stages = computed(() => {
    const t = this.t();
    const selection = this.access().selection;
    const plan = selection?.plan;
    const query = this.scopeQuery();
    return purchaseProcess(t, {
      need: {
        link:
          plan && query
            ? {
                route: [
                  materialShortagesRoute,
                  plan.order,
                  plan.line,
                  plan.plan,
                ],
                queryParams: query,
              }
            : null,
      },
      'purchase-order': {
        link:
          selection && query && this.api.canReadPurchaseOrders()
            ? {
                route: [
                  purchaseDirectoryRoute,
                  this.number() ?? selection.line.purchase_order_id,
                ],
                queryParams: query,
              }
            : null,
      },
    });
  });
  // The purchase serves this Sales order; the bar leads back to it.
  protected readonly salesOrder = computed(() => {
    const plan = this.access().selection?.plan;
    const query = this.scopeQuery();
    return plan &&
      query &&
      this.api.grant()?.permissions.includes(salesOrderRead)
      ? {
          label: this.t()('processBackToOrder'),
          route: [salesOrdersRoute, plan.order],
          queryParams: query,
        }
      : undefined;
  });
  protected readonly access = computed(() => {
    const [, ...ids] = this.path();
    const selection = receiptCheckpointSelection(ids.map(({ path }) => path));
    const scope = this.scopeForLabel();
    if (
      !selection ||
      !scope ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'receiptCheckpointSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.canDiscoverReceiptSource() ? this.api.grant() : undefined,
      this.api
        .grants()
        .filter((grant) => grant.permissions.includes(receiptSourceRead)),
      receiptRead,
    );
    if (error) return { error };
    return { selection, scope, context: this.api.scopedContext() };
  });
  private readonly retry = signal(0);
  protected readonly result = linkedSignal<
    ReturnType<ReceiptCheckpointDetail['access']>,
    ReadResult | null
  >({
    source: this.access,
    computation: () => null,
  });
  protected readonly checkpoint = computed(() => {
    const result = this.result();
    return result?.kind === 'verified' ? result.checkpoint : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'verified':
        return null;
      case 'denied':
        return 'receiptDenied';
      case 'missing':
        return 'receiptCheckpointMissing';
      case 'mismatch':
        return 'receiptCheckpointMismatch';
      case 'incomplete':
      case 'unavailable':
        return 'receiptCheckpointUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.selection || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.number.set(null);
      if (untracked(this.api.canReadPurchaseOrders))
        this.readNumber(
          access.selection.line.purchase_order_id,
          controller.signal,
        );
      void readSavedReceiptTiming(
        { ...access.selection, scope: access.scope },
        this.api.requestHeaders(),
        controller.signal,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  private readNumber(id: string, signal: AbortSignal) {
    void readPurchaseDirectory(
      this.api.requestHeaders(),
      signal,
      { purchase_order_id: id },
      null,
      1,
    ).then((read) => {
      if (!signal.aborted && read.kind === 'ready')
        this.number.set(read.items[0]?.number ?? null);
    });
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
  selector: 'erp-receipt-checkpoint-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('receiptCheckpointHelp') }}</p>
    <p>{{ t()('receiptCheckpointBoundary') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision', 'stockUnit']" />
  `,
})
export class ReceiptCheckpointGuide {
  protected readonly t = inject(Preferences).t;
}
