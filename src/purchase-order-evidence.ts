import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideCalendarCheck,
  LucidePackage,
} from '@lucide/angular';
import { ArticleApi, salesOrderRead } from './article-api';
import type { Message } from './messages';
import { partnersRoute } from './partner-api';
import { Preferences } from './preferences';
import { purchaseProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import {
  decodePurchaseBatch,
  issuedPurchaseRoute,
  requestPurchaseBatch,
} from './purchase-batch-api';
import {
  purchaseSkuPattern,
  type DirectoryOrder,
} from './purchase-directory-api';
import { FactGrid } from './record-layout';
import { salesOrdersRoute } from './sales-api';
import { partnerCatalogQuery, recordScopeQuery } from './record-links';
import { lookupQuoteArticle } from './supplier-quote-references-api';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, StatusLabel } from './ui';
import { Values } from './values';
import { supplierConfirmationRoute } from './supplier-confirmation-api';

@Component({
  selector: 'erp-purchase-order-evidence',
  imports: [
    FactGrid,
    Feedback,
    ListPanel,
    LucideArrowUpRight,
    LucideCalendarCheck,
    LucidePackage,
    ProcessStrip,
    RouterLink,
    StatusLabel,
    TableScroll,
  ],
  templateUrl: './purchase-order-evidence.html',
  styles: `
    :host {
      display: grid;
      gap: var(--section-gap);
      min-inline-size: 0;
    }
    .workspace-table {
      min-inline-size: 32rem;
    }
    .workspace-table td {
      vertical-align: top;
    }
    .line-ref {
      display: block;
      margin-block-end: var(--space-2);
    }
    .receipt-facts {
      margin-block: var(--space-2) 0;
    }
    summary {
      cursor: pointer;
    }
    .supplier {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .code {
      margin-inline-start: var(--space-2);
      color: var(--muted);
      white-space: nowrap;
    }
    .hint {
      margin-block: var(--space-2) 0;
      color: var(--muted);
    }
    .total {
      font-weight: 600;
    }
  `,
})
export class PurchaseOrderEvidence {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  readonly entry = input.required<DirectoryOrder>();
  protected readonly format = inject(Values).format;
  protected readonly confirmationRoute = supplierConfirmationRoute;
  protected readonly supplierRoute = partnersRoute;
  protected readonly batchRoute = issuedPurchaseRoute;
  protected readonly canOpenSupplier = this.api.canReadPartners;
  protected readonly canOpenArticle = this.api.canSearchArticles;
  protected readonly supplierQuery = computed(() =>
    partnerCatalogQuery(this.api.grant(), 'supplier'),
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  // The sales order line this purchase was planned for, from Procurement's own
  // issued batch (same purchase order read). Unknown until that read matches.
  protected readonly salesLine = signal<{
    order: string;
    line: string;
  } | null>(null);
  protected readonly salesOrderLink = computed(() => {
    const line = this.salesLine();
    const scope = this.scopeQuery();
    return line &&
      scope &&
      this.api.grant()?.permissions.includes(salesOrderRead)
      ? { route: [salesOrdersRoute, line.order], queryParams: scope }
      : null;
  });
  // Procurement reports the order as issued from a reviewed proposal; the
  // receipt stage stays neutral because receipt evidence does not establish
  // whether the order is complete. It leads to the sales line status, which
  // holds the receipt checkpoint, when Inventory's reservation read exists.
  protected readonly stages = computed(() => {
    const t = this.t();
    const saved = this.entry();
    const scope = this.scopeQuery();
    const line = this.salesLine();
    const receipt =
      line && scope && this.api.canReadReservation()
        ? {
            route: [salesOrdersRoute, line.order, 'reservations', line.line],
            queryParams: scope,
          }
        : null;
    return purchaseProcess(t, {
      need: {
        link: scope
          ? {
              route: [this.batchRoute, saved.planId, saved.batchId],
              queryParams: scope,
            }
          : null,
        state: 'done',
      },
      'purchase-order': { state: 'done' },
      receipt: { link: receipt },
    });
  });
  protected readonly salesOrder = computed(() => {
    const link = this.salesOrderLink();
    return link
      ? { label: this.t()('processBackToOrder'), ...link }
      : undefined;
  });
  protected readonly articleStatus = signal<{
    sku: string;
    message: Message;
  } | null>(null);
  private readonly lifetime = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const entry = this.entry();
      const context = this.api.scopedContext();
      const headers = this.api.requestHeaders();
      this.salesLine.set(null);
      if (!this.api.credentialStillCurrent()) return;
      const control = new AbortController();
      onCleanup(() => control.abort());
      const signal = AbortSignal.any([control.signal, this.lifetime.signal]);
      void this.readSalesLine(entry, context, headers, signal);
    });
  }

  private async readSalesLine(
    entry: DirectoryOrder,
    context: unknown,
    headers: Record<string, string>,
    signal: AbortSignal,
  ) {
    try {
      const response = await requestPurchaseBatch({
        plan: entry.planId,
        headers,
        signal,
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        return;
      }
      const batch = await decodePurchaseBatch(response, entry.planId);
      if (
        signal.aborted ||
        this.entry() !== entry ||
        this.api.scopedContext() !== context ||
        batch.batch_id !== entry.batchId ||
        !batch.purchase_orders.some(
          (order) => order.purchase_order_id === entry.order.purchase_order_id,
        )
      )
        return;
      this.salesLine.set({ order: batch.order_id, line: batch.line_id });
    } catch {
      // Without the batch the sales line stays unknown; nothing is claimed.
    }
  }

  protected date(value: string) {
    return this.format().instant(value);
  }

  protected async openArticle(sku: string) {
    if (
      !this.canOpenArticle() ||
      !this.api.credentialStillCurrent() ||
      !purchaseSkuPattern.test(sku) ||
      this.articleStatus()?.message === 'busy'
    )
      return;
    const context = this.api.scopedContext();
    const entry = this.entry();
    const queryParams = this.scopeQuery();
    this.articleStatus.set({ sku, message: 'busy' });
    const result = await lookupQuoteArticle(
      { kind: 'sku', value: sku },
      this.api.requestHeaders(),
      this.lifetime.signal,
    );
    if (
      this.lifetime.signal.aborted ||
      this.entry() !== entry ||
      this.api.scopedContext() !== context ||
      !this.api.credentialStillCurrent()
    )
      return;
    const article = result.kind === 'ready' ? result.matches[0] : undefined;
    if (article) {
      this.articleStatus.set(null);
      await this.router.navigate(['/products', article.id], { queryParams });
      return;
    }
    this.articleStatus.set({
      sku,
      message:
        result.kind === 'denied'
          ? 'articleSearchDenied'
          : result.kind === 'unknown'
            ? 'articleSearchEmpty'
            : 'articleSearchUnavailable',
    });
  }
}
