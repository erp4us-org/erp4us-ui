import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { parseArticleQuery } from './article-query';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { readStockThreshold, stockThresholdValue } from './stock-threshold-api';
import { TableScroll } from './table-scroll';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type StockResult = Awaited<ReturnType<typeof readStockThreshold>>;
type ReadState = { kind: 'loading' } | StockResult;
interface ReadContext {
  scope: ReturnType<ArticleApi['scopedContext']>;
  warehouse: string | null;
}

const notices = {
  loading: 'stockLoading',
  missing: 'stockMissing',
  denied: 'stockDenied',
  oversize: 'stockOversize',
  stale: 'stockStale',
  unavailable: 'stockOwnerUnavailable',
  failed: 'stockFailed',
} as const satisfies Record<Exclude<ReadState['kind'], 'answer'>, Message>;

@Component({
  imports: [
    Feedback,
    PageHeading,
    ReactiveFormsModule,
    TableScroll,
    LucideSearch,
  ],
  templateUrl: './stock-threshold.html',
  styles: `
    select {
      max-inline-size: 100%;
    }

    .entity-details {
      overflow-wrap: anywhere;
    }
  `,
})
export class StockThreshold {
  private readonly api = inject(ArticleApi);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly warehouse = new FormControl('', { nonNullable: true });
  protected readonly threshold = new FormControl('10', { nonNullable: true });
  protected readonly selectedWarehouse = this.navigation.stockWarehouse;
  protected readonly allowed = computed(() =>
    this.navigation.hasDestination('stock'),
  );
  protected readonly invalid = signal<'warehouse' | 'threshold' | null>(null);
  private readonly warehouseInput =
    viewChild<ElementRef<HTMLSelectElement>>('warehouseInput');
  private readonly thresholdInput =
    viewChild<ElementRef<HTMLInputElement>>('thresholdInput');
  private readonly context = computed<ReadContext>(() => ({
    scope: this.api.scopedContext(),
    warehouse: this.allowed() ? this.selectedWarehouse() : null,
  }));
  private inputContext = this.context();
  private readonly attempt = signal<{
    context: ReadContext;
    warehouse: string;
    threshold: string;
    state: ReadState;
  } | null>(null);
  protected readonly current = computed(() => {
    const attempt = this.attempt();
    return attempt?.context === this.context() ? attempt : null;
  });
  protected readonly notice = computed(() => {
    const state = this.current()?.state;
    if (!state) return '';
    return this.t()(
      state.kind === 'answer'
        ? state.rows.length
          ? 'stockMatches'
          : 'stockEmpty'
        : notices[state.kind],
    );
  });
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  protected readonly numberFormat = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  private pending?: AbortController;
  private expiry?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const context = this.context();
      if (this.inputContext === context) return;
      this.inputContext = context;
      this.clearAnswer();
      this.warehouse.reset();
      this.threshold.reset();
    });
    inject(DestroyRef).onDestroy(() => this.clearAnswer());
    this.navigation.incoming.pipe(takeUntilDestroyed()).subscribe((goal) => {
      if (goal?.kind !== 'stock') return;
      this.inputContext = this.context();
      this.clearAnswer();
      this.warehouse.reset();
      this.threshold.setValue(goal.threshold);
    });
  }

  protected clearAnswer() {
    this.pending?.abort();
    this.pending = undefined;
    clearTimeout(this.expiry);
    this.attempt.set(null);
    this.invalid.set(null);
  }

  protected async submit() {
    this.clearAnswer();
    const context = this.context();
    const { warehouse } = context;
    const threshold = this.threshold.value;
    if (!warehouse || !this.api.credentialStillCurrent()) return;
    if (this.warehouse.value !== warehouse) {
      this.invalid.set('warehouse');
      this.warehouseInput()?.nativeElement.focus();
      return;
    }
    if (!stockThresholdValue(threshold)) {
      this.invalid.set('threshold');
      this.thresholdInput()?.nativeElement.focus();
      return;
    }

    const pending = new AbortController();
    this.pending = pending;
    const query = { context, warehouse, threshold };
    this.attempt.set({ ...query, state: { kind: 'loading' } });
    const state = await readStockThreshold(
      warehouse,
      threshold,
      this.api.requestHeaders(),
      pending.signal,
    );
    if (
      pending.signal.aborted ||
      context !== this.context() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.attempt.set({ ...query, state });
    if (state.kind === 'answer') {
      this.expiry = setTimeout(
        () => {
          this.attempt.set({ ...query, state: { kind: 'stale' } });
        },
        Math.max(0, state.expiresAt - Date.now()),
      );
    }
  }

  protected canLookUp(sku: string) {
    return (
      this.navigation.hasDestination('article') &&
      parseArticleQuery(sku) !== null
    );
  }

  protected formatObservation(timestamp: string) {
    return this.dateFormat().format(Date.parse(timestamp));
  }

  protected lookUp(sku: string) {
    const filter = parseArticleQuery(sku);
    if (
      this.current()?.state.kind === 'answer' &&
      filter &&
      this.api.credentialStillCurrent()
    )
      void this.navigation.open({ kind: 'article', filter });
  }
}
