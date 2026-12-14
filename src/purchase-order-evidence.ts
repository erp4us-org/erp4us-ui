import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideClipboardList,
  LucideListChecks,
  LucidePackage,
  LucidePackageOpen,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { partnersRoute } from './partner-api';
import { Preferences } from './preferences';
import { ProcessStrip, type ProcessStage } from './process-strip';
import { issuedPurchaseRoute } from './purchase-batch-api';
import {
  purchaseSkuPattern,
  type DirectoryOrder,
} from './purchase-directory-api';
import { FactGrid } from './record-layout';
import { partnerCatalogQuery, recordScopeQuery } from './record-links';
import { lookupQuoteArticle } from './supplier-quote-references-api';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, StatusLabel } from './ui';

@Component({
  selector: 'erp-purchase-order-evidence',
  imports: [
    FactGrid,
    Feedback,
    ListPanel,
    LucideArrowUpRight,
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
  readonly dateFormat = input.required<Intl.DateTimeFormat>();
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
  // Procurement reports the order as issued from a reviewed proposal; the
  // receipt stage stays neutral because receipt evidence does not establish
  // whether the order is complete.
  protected readonly stages = computed(() => {
    const t = this.t();
    const saved = this.entry();
    const scope = this.scopeQuery();
    const stages: ProcessStage[] = [
      {
        id: 'proposal',
        label: t('stageProposal'),
        icon: LucideListChecks,
        state: 'done',
        ...(scope
          ? {
              route: [this.batchRoute, saved.planId, saved.batchId],
              queryParams: scope,
            }
          : {}),
      },
      {
        id: 'order',
        label: t('stageOrder'),
        icon: LucideClipboardList,
        state: 'done',
      },
      { id: 'receipt', label: t('stageReceipt'), icon: LucidePackageOpen },
    ];
    return stages;
  });
  protected readonly articleStatus = signal<{
    sku: string;
    message: Message;
  } | null>(null);
  private readonly lifetime = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected date(value: string) {
    return this.dateFormat().format(Date.parse(value)) + ' UTC';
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
