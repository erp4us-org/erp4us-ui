import { MailConversation } from './mail-conversation';
import { mailWorkGrants } from './mail-work-api';
import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Router, RouterLink } from '@angular/router';
import { LucideFiles, LucideMail } from '@lucide/angular';
import { stepBy } from './actor-name';
import { ArticleApi, salesOrderRead } from './article-api';
import { partnersRoute } from './partner-api';
import { Preferences } from './preferences';
import { purchaseDefinitions, purchaseProcess } from './process-stages';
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
import { RecordLayout } from './record-layout';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import { salesOrdersRoute } from './sales-api';
import { partnerCatalogQuery, recordScopeQuery } from './record-links';
import { lookupQuoteArticle } from './supplier-quote-references-api';
import { RecordList, RecordCell } from './record-list';
import { ListPanel, StatusLabel } from './ui';
import { Values } from './values';
import { supplierConfirmationRoute } from './supplier-confirmation-api';

@Component({
  selector: 'erp-purchase-order-evidence',
  imports: [
    MailConversation,
    ActionIcon,
    HlmButtonImports,
    BusinessDocuments,
    RecordLayout,
    TaskNavigator,
    ListPanel,
    ProcessStrip,
    RouterLink,
    StatusLabel,
    RecordList,
    RecordCell,
  ],
  templateUrl: './purchase-order-evidence.html',
  host: { class: 'grid min-w-0 gap-(--section-gap)' },
})
export class PurchaseOrderEvidence {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly router = inject(Router);
  readonly entry = input.required<DirectoryOrder>();
  protected received(id: string) {
    const receipt = this.entry().evidence.get(id);
    return receipt?.state === 'observed'
      ? Number(receipt.receivedPieces)
      : null;
  }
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
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  // The task list starts open beside the work and collapsed on phones.
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  // This order's own work steps. Procurement reports it as issued; the
  // confirmation and receipt reads do not establish completion, so those
  // steps stay neutral and lead to their records.
  protected readonly tasks = computed((): WorkTask[] => {
    const t = this.t();
    const saved = this.entry();
    const scope = this.scopeQuery();
    const lines = saved.order.lines;
    const receipt = this.stages().find((stage) => stage.id === 'receipt');
    const tasks: WorkTask[] = [
      {
        id: 'need',
        phase: t('stagePurchaseOrder'),
        phaseIcon: purchaseDefinitions['purchase-order'].icon,
        label: t('stageNeed'),
        icon: purchaseDefinitions.need.icon,
        route: scope
          ? [this.batchRoute, saved.planId, saved.batchId]
          : undefined,
        queryParams: scope,
        state: 'done',
      },
      {
        id: 'order',
        phase: t('stagePurchaseOrder'),
        label: t('stagePurchaseOrder'),
        icon: purchaseDefinitions['purchase-order'].icon,
        fragment: 'purchase-order-facts',
        state: 'done',
        done: {
          at: saved.issuedAt,
          outcome: t('taskIssued'),
          by: stepBy(t, this.api.actorId(), saved.issuedBy, saved.issuedByName),
        },
      },
      {
        id: 'confirmation',
        phase: t('stageConfirmation'),
        label: t('stageConfirmation'),
        icon: purchaseDefinitions.confirmation.icon,
        actions: this.awaitingConfirmation()
          ? [
              {
                id: 'confirmation',
                symbol: 'confirm',
                label: t('supplierConfirmationLineEntry'),
                primary: true,
              },
            ]
          : undefined,
        ...(lines.length === 1
          ? {
              route: [this.confirmationRoute],
              queryParams: {
                plan: saved.planId,
                order: saved.order.purchase_order_id,
                line: lines[0].purchase_line_id,
              },
            }
          : { fragment: 'purchase-order-lines' }),
      },
      {
        id: 'receipt',
        phase: t('stageGoodsReceipt'),
        label: t('stageGoodsReceipt'),
        icon: purchaseDefinitions.receipt.icon,
        route: receipt?.route,
        queryParams: receipt?.queryParams,
        fragment: receipt?.route ? undefined : 'purchase-order-lines',
      },
    ];
    if (this.api.grant()?.permissions.includes(mailWorkGrants.read))
      tasks.push({
        id: 'mail',
        label: t('mwSection'),
        icon: LucideMail,
        fragment: 'purchase-order-mail',
        state: 'optional',
      });
    if (this.canReadDocuments())
      tasks.push({
        id: 'documents',
        label: t('taskDocuments'),
        icon: LucideFiles,
        fragment: 'purchase-order-documents',
        state: 'optional',
      });
    return tasks;
  });
  // Until goods arrive, the supplier's delivery dates are the next work.
  private readonly awaitingConfirmation = computed(
    () =>
      ![...this.entry().evidence.values()].some(
        (receipt) => receipt.state === 'observed',
      ),
  );
  protected readonly currentTask = computed(() =>
    this.awaitingConfirmation() ? 'confirmation' : undefined,
  );
  protected reviewDates() {
    const task = this.tasks().find(({ id }) => id === 'confirmation');
    if (task?.route) {
      void this.router.navigate([...task.route], {
        queryParams: task.queryParams,
      });
      return;
    }
    const lines = document.getElementById('purchase-order-lines');
    lines?.scrollIntoView({ block: 'start' });
    lines?.setAttribute('tabindex', '-1');
    lines?.focus({ preventScroll: true });
  }
  protected readonly salesOrder = computed(() => {
    const link = this.salesOrderLink();
    return link
      ? { label: this.t()('processBackToOrder'), ...link }
      : undefined;
  });
  // Article names by SKU, read once per order when Articles are searchable.
  protected readonly articles = signal<
    ReadonlyMap<string, { id: string; name: string }>
  >(new Map());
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
    effect((onCleanup) => {
      const entry = this.entry();
      const context = this.api.scopedContext();
      const headers = this.api.requestHeaders();
      this.articles.set(new Map());
      if (!this.canOpenArticle() || !this.api.credentialStillCurrent()) return;
      const control = new AbortController();
      onCleanup(() => control.abort());
      const signal = AbortSignal.any([control.signal, this.lifetime.signal]);
      void this.readArticles(entry, context, headers, signal);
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

  private async readArticles(
    entry: DirectoryOrder,
    context: unknown,
    headers: Record<string, string>,
    signal: AbortSignal,
  ) {
    const skus = [...new Set(entry.order.lines.map((line) => line.sku))].filter(
      (sku) => purchaseSkuPattern.test(sku),
    );
    const found = await Promise.all(
      skus.map(async (sku) => {
        const result = await lookupQuoteArticle(
          { kind: 'sku', value: sku },
          headers,
          signal,
        );
        const article = result.kind === 'ready' ? result.matches[0] : null;
        return article
          ? ([sku, { id: article.id, name: article.name }] as const)
          : null;
      }),
    );
    if (
      signal.aborted ||
      this.entry() !== entry ||
      this.api.scopedContext() !== context ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.articles.set(new Map(found.filter((item) => item !== null)));
  }
}
