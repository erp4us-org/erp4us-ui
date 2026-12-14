import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCheck,
  LucideClipboardCheck,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  bomExplorerRoute,
  bomReadGrant,
  readBomDetail,
} from './bom-explorer-api';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { StockRunActualsView } from './stock-run-actuals';
import {
  stockRunCompletion,
  stockRunGrants,
  stockRunPosting,
  stockRunsRoute,
  type StockRunPosting,
} from './stock-run-api';
import {
  postingMatches,
  readRunJournal,
  readRunStock,
  stockRunReadNotice,
} from './stock-run-evidence';
import { TableScroll } from './table-scroll';
import { Feedback, ListPanel, PageHeading, Section, StatusLabel } from './ui';
import {
  readWarehouseLayout,
  warehouseGrants,
  warehouseRoute,
} from './warehouse-api';

@Component({
  selector: 'erp-stock-run-detail',
  imports: [
    BusinessDocuments,
    PageHeading,
    Feedback,
    Section,
    StatusLabel,
    ListPanel,
    TableScroll,
    StockRunActualsView,
    RouterLink,
    LucideClipboardCheck,
    LucideCheck,
    LucideRefreshCw,
    LucideX,
  ],
  templateUrl: './stock-run-detail.html',
  styleUrl: './stock-run.css',
})
export class StockRunDetail {
  readonly id = input.required<string>();
  private readonly api = inject(ArticleApi);
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  private readonly injector = inject(Injector);
  private readonly lifetime = new AbortController();
  private readonly context = this.api.scopedContext();
  protected readonly t = inject(Preferences).t;
  protected readonly scope = computed(() => recordScopeQuery(this.api.grant()));
  protected readonly warehouseRoute = warehouseRoute;
  protected readonly bomRoute = bomExplorerRoute;
  protected readonly crumbs = computed(() => [
    {
      label: 'stockRuns' as const,
      route: stockRunsRoute,
      queryParams: this.scope(),
    },
  ]);
  private readonly headers = computed(() => this.api.requestHeaders());
  protected readonly review = signal(false);
  protected readonly busy = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly notice = signal<Message | null>(null);
  private readonly needsRefresh = signal(false);
  private readonly acknowledged = signal<StockRunPosting | undefined>(
    undefined,
  );
  private readonly reviewTitle =
    viewChild<ElementRef<HTMLElement>>('reviewTitle');
  private readonly reviewButton =
    viewChild<ElementRef<HTMLElement>>('reviewButton');
  private readonly refreshCount = signal(0);

  protected readonly completionRead = resource({
    params: () =>
      this.allowed(stockRunGrants.read)
        ? { id: this.id(), headers: this.headers() }
        : undefined,
    loader: ({ params, abortSignal }) =>
      stockRunCompletion(params.id, params.headers, abortSignal),
  });
  protected readonly postingRead = resource({
    params: () =>
      this.allowed(stockRunGrants.posting)
        ? { id: this.id(), headers: this.headers() }
        : undefined,
    loader: ({ params, abortSignal }) =>
      stockRunPosting(params.id, params.headers, abortSignal),
  });
  protected readonly completion = computed(() => {
    const result = this.completionRead.value();
    return result?.kind === 'ok' ? result.value : undefined;
  });
  protected readonly posting = computed(() => {
    const result = this.postingRead.value();
    return result?.kind === 'ok' ? result.value : this.acknowledged();
  });
  protected readonly mismatch = computed(() => {
    const completion = this.completion();
    const posting = this.posting();
    return !!completion && !!posting && !postingMatches(completion, posting);
  });
  protected readonly basis = resource({
    params: () => {
      const completion = this.completion();
      return completion && this.allowed(bomReadGrant)
        ? { pin: completion, headers: this.headers() }
        : undefined;
    },
    loader: ({ params, abortSignal }) =>
      readBomDetail(
        {
          headers: params.headers,
          signal: abortSignal,
          current: () => this.current(),
        },
        params.pin,
      ),
  });
  protected readonly bom = computed(() => {
    const result = this.basis.value();
    return result &&
      'value' in result &&
      result.value.version === this.completion()?.bom_version
      ? result.value
      : undefined;
  });
  protected readonly position = computed(
    () => this.posting() ?? this.completion(),
  );
  private readonly layout = resource({
    params: () => {
      this.refreshCount();
      const position = this.position();
      return position && this.allowed(warehouseGrants.layout)
        ? { id: position.warehouse_id, headers: this.headers() }
        : undefined;
    },
    loader: ({ params, abortSignal }) =>
      readWarehouseLayout(params.id, params.headers, abortSignal),
  });
  protected readonly positionLoading = this.layout.isLoading;
  protected readonly binLabel = computed(() => {
    const layout = this.layout.value();
    const position = this.position();
    if (layout?.kind !== 'ok' || !position) return null;
    const bin = layout.value.locations.find(
      ({ id }) => id === position.location_id,
    );
    const warehouse = layout.value.warehouse;
    return bin
      ? `${warehouse.name} · ${warehouse.code} / ${bin.name} · ${bin.code}`
      : null;
  });

  protected readonly stock = resource({
    params: () => {
      this.refreshCount();
      const position = this.position();
      const completion = this.completion();
      const posting = this.posting();
      const items =
        posting?.movements ??
        (completion
          ? [
              ...completion.inputs,
              { sku: completion.sku, revision: completion.revision },
            ]
          : []);
      return position && this.allowed(warehouseGrants.stock) && items.length
        ? { position, items, headers: this.headers() }
        : undefined;
    },
    loader: ({ params, abortSignal }) =>
      Promise.all(
        params.items.map(async ({ sku, revision }) => ({
          sku,
          revision,
          read: await readRunStock(
            params.position,
            { sku, revision },
            params.headers,
            abortSignal,
          ),
        })),
      ),
  });
  protected readonly journal = resource({
    params: () => {
      this.refreshCount();
      const posting = this.posting();
      return posting && this.allowed(warehouseGrants.journal)
        ? { posting, headers: this.headers() }
        : undefined;
    },
    loader: ({ params, abortSignal }) =>
      readRunJournal(params.posting, params.headers, abortSignal),
  });
  protected readonly canPost = computed(
    () =>
      this.allowed(stockRunGrants.read) &&
      this.allowed(stockRunGrants.posting) &&
      this.allowed(stockRunGrants.post),
  );
  protected readonly canReview = computed(
    () =>
      this.canPost() &&
      this.completion() &&
      !this.posting() &&
      !this.uncertain() &&
      !this.needsRefresh() &&
      !this.completionRead.isLoading() &&
      !this.postingRead.isLoading() &&
      this.postingMissing(),
  );
  private readonly postingMissing = computed(() => {
    const result = this.postingRead.value();
    return result?.kind === 'missing' && result.status === 404;
  });
  protected readonly readNotice = stockRunReadNotice;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected allowed(permission: string) {
    return this.api.grant()?.permissions.includes(permission) === true;
  }

  protected refresh() {
    if (this.busy() || !this.current()) return;
    if (!this.uncertain()) {
      this.review.set(false);
      this.notice.set(null);
    }
    this.needsRefresh.set(false);
    this.completionRead.reload();
    this.postingRead.reload();
    this.basis.reload();
    this.refreshCount.update((count) => count + 1);
  }

  protected prepare() {
    if (!this.canReview() || !this.current()) return;
    this.review.set(true);
    afterNextRender(() => this.reviewTitle()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected cancel() {
    if (this.busy() || this.uncertain()) return;
    this.review.set(false);
    afterNextRender(() => this.reviewButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async post() {
    if (
      !this.current() ||
      !this.review() ||
      this.busy() ||
      this.posting() ||
      this.postingRead.isLoading() ||
      !this.canPost() ||
      (!this.uncertain() && !this.canReview())
    )
      return;
    this.busy.set(true);
    this.notice.set(null);
    const result = await stockRunPosting(
      this.id(),
      this.headers(),
      this.lifetime.signal,
      true,
    );
    if (!this.current()) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.acknowledged.set(result.value);
      this.uncertain.set(false);
      this.refresh();
    } else if (result.kind === 'failed' || result.kind === 'unavailable') {
      this.uncertain.set(true);
    } else {
      this.needsRefresh.set(true);
      if (!this.uncertain()) this.review.set(false);
      this.notice.set(
        result.kind === 'denied'
          ? 'stockRunDenied'
          : result.kind === 'conflict'
            ? 'stockRunPostConflict'
            : 'stockRunPostRejected',
      );
    }
  }

  private current() {
    return (
      !this.lifetime.signal.aborted &&
      this.context === this.api.scopedContext() &&
      this.api.credentialStillCurrent()
    );
  }
}
