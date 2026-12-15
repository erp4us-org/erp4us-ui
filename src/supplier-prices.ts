import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRefreshCw,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BusinessReferenceSelect } from './business-reference-select';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  previewSupplierPrices,
  readPriceSuppliers,
  supplierPriceHeader,
  supplierPriceMaxBytes,
  supplierPriceRequest,
} from './supplier-prices-api';
import {
  articleReadGrant,
  supplierCatalogImportGrant,
} from './supplier-catalog-api';
import { SupplierCatalogBinding } from './supplier-catalog-binding';
import { TableScroll } from './table-scroll';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type PreviewResult = Awaited<ReturnType<typeof previewSupplierPrices>>;
type PreviewState = { kind: 'loading' } | PreviewResult;
type SupplierPage = Awaited<ReturnType<typeof readPriceSuppliers>>;
type RowOutcome = Extract<
  PreviewResult,
  { kind: 'ready' }
>['rows'][number]['outcome'];
interface PreviewContext {
  scope: ReturnType<ArticleApi['scopedContext']>;
  allowed: boolean;
}

const notices = {
  loading: 'supplierPricesLoading',
  ready: 'supplierPricesReady',
  rejected: 'supplierPricesInputError',
  denied: 'supplierPricesDenied',
  failed: 'supplierPricesFailed',
} as const satisfies Record<PreviewState['kind'], Message>;

@Component({
  imports: [
    PageHeading,
    Feedback,
    TableScroll,
    BusinessReferenceSelect,
    ReactiveFormsModule,
    SupplierCatalogBinding,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRefreshCw,
    LucideSearch,
  ],
  templateUrl: './supplier-prices.html',
  styles: `
    textarea {
      display: block;
      inline-size: 100%;
      resize: vertical;
      padding: var(--space-2) var(--space-3);
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--ink);
      font: inherit;
    }
    code {
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
  `,
})
export class SupplierPrices {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  protected readonly enabled = computed(
    () => this.identity.available()?.supplierPricePreview === true,
  );
  protected readonly allowed = computed(() =>
    this.navigation.hasDestination('supplier-prices'),
  );
  protected readonly t = inject(Preferences).t;
  protected readonly header = supplierPriceHeader;
  protected readonly maxBytes = supplierPriceMaxBytes;
  protected readonly form = new FormGroup({
    supplier: new FormControl('', { nonNullable: true }),
    csv: new FormControl('', { nonNullable: true }),
  });
  protected readonly invalid = signal<'supplier' | 'csv' | null>(null);
  protected readonly outcomeMessages = {
    currentPriceUnknown: 'supplierPricesUnknown',
    duplicateRow: 'supplierPricesDuplicate',
    conflictingRows: 'supplierPricesConflict',
    invalidRow: 'supplierPricesInvalid',
    mappingUnavailable: 'supplierPricesUnavailable',
    mappingNotFound: 'supplierPricesNotFound',
  } as const satisfies Record<RowOutcome['status'], Message>;
  protected readonly invalidReasons = {
    columns: 'supplierPricesColumns',
    supplierItemId: 'supplierPricesItem',
    price: 'supplierPricesPrice',
    currency: 'supplierPricesCurrency',
    unit: 'supplierPricesUnit',
    effectiveDate: 'supplierPricesDate',
  } as const satisfies Record<
    Extract<RowOutcome, { status: 'invalidRow' }>['reason'],
    Message
  >;

  private readonly context = computed<PreviewContext>(() => ({
    scope: this.api.scopedContext(),
    allowed: this.allowed(),
  }));
  private inputContext = this.context();
  private pending?: AbortController;
  private readonly supplierRead = signal<{
    context: PreviewContext;
    cursor: string | null;
    page: SupplierPage | null;
  } | null>(null);
  protected readonly supplierPage = computed(() => {
    const read = this.supplierRead();
    return read?.context === this.context() ? read.page : null;
  });
  protected readonly supplierCursor = computed(
    () => this.supplierRead()?.cursor ?? null,
  );
  private readonly attempt = signal<{
    context: PreviewContext;
    state: PreviewState;
  } | null>(null);
  protected readonly state = computed(() => {
    const attempt = this.attempt();
    return attempt?.context === this.context() ? attempt.state : null;
  });
  protected readonly scopeChanged = signal(false);
  protected readonly bindingRecorded = signal(false);
  private lastRequest: {
    context: PreviewContext;
    supplier: string;
    request: NonNullable<ReturnType<typeof supplierPriceRequest>>;
  } | null = null;
  protected readonly canBind = computed(() => {
    const permissions = this.api.grant()?.permissions ?? [];
    return (
      permissions.includes(supplierCatalogImportGrant) &&
      permissions.includes(articleReadGrant)
    );
  });
  /** Supplier and item IDs the current preview could not resolve. */
  protected readonly unbound = computed(() => {
    const state = this.state();
    const supplier = this.lastRequest?.supplier;
    if (state?.kind !== 'ready' || !supplier) return null;
    const items = [
      ...new Set(
        state.rows.flatMap((row) =>
          row.proposed && row.outcome.status === 'mappingNotFound'
            ? [row.proposed.supplierItemId]
            : [],
        ),
      ),
    ];
    return items.length ? { supplier, items } : null;
  });
  protected readonly notice = computed(() => {
    const state = this.state();
    if (state) return this.t()(notices[state.kind]);
    return this.scopeChanged() ? this.t()('supplierPricesScopeChanged') : '';
  });

  constructor() {
    effect((onCleanup) => {
      const context = this.context();
      if (this.inputContext !== context) {
        this.inputContext = context;
        this.form.reset();
        this.scopeChanged.set(true);
      }
      if (context.allowed) untracked(() => void this.loadSuppliers(null));
      onCleanup(() => this.supplierController?.abort());
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.clear();
      this.invalid.set(null);
      this.scopeChanged.set(false);
    });
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  private clear() {
    this.pending?.abort();
    this.pending = undefined;
    this.attempt.set(null);
    this.lastRequest = null;
    this.bindingRecorded.set(false);
  }

  private supplierController?: AbortController;

  protected async loadSuppliers(cursor: string | null) {
    const context = this.context();
    if (!context.allowed || !this.api.credentialStillCurrent()) return;
    this.supplierController?.abort();
    const controller = new AbortController();
    this.supplierController = controller;
    if (this.form.controls.supplier.value) this.form.controls.supplier.reset();
    this.supplierRead.set({ context, cursor, page: null });
    const page = await readPriceSuppliers(
      this.api.requestHeaders(),
      controller.signal,
      cursor,
    );
    if (
      controller.signal.aborted ||
      context !== this.context() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.supplierRead.set({ context, cursor, page });
  }

  protected async submit(
    supplierInput: BusinessReferenceSelect,
    csvInput: HTMLTextAreaElement,
  ) {
    if (!this.navigation.hasDestination('supplier-prices') || this.pending)
      return;
    const context = this.context();
    if (context !== this.inputContext) return;
    const { supplier, csv } = this.form.getRawValue();
    const page = this.supplierPage();
    if (
      page?.kind !== 'ready' ||
      !page.items.some((item) => item.id === supplier)
    ) {
      this.invalid.set('supplier');
      supplierInput.focus();
      return;
    }
    const request = supplierPriceRequest(supplier, csv);
    if (!request) {
      this.invalid.set('csv');
      csvInput.focus();
      return;
    }
    this.bindingRecorded.set(false);
    await this.run(context, supplier, request);
  }

  protected async rerun() {
    const last = this.lastRequest;
    const context = this.context();
    if (!last || last.context !== context || this.pending) return;
    this.bindingRecorded.set(true);
    await this.run(context, last.supplier, last.request);
  }

  private async run(
    context: PreviewContext,
    supplier: string,
    request: NonNullable<ReturnType<typeof supplierPriceRequest>>,
  ) {
    this.lastRequest = { context, supplier, request };
    const controller = new AbortController();
    this.pending = controller;
    this.attempt.set({ context, state: { kind: 'loading' } });
    const state = await previewSupplierPrices(
      request,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (this.pending !== controller) return;
    this.pending = undefined;
    if (context !== this.context() || !this.api.credentialStillCurrent())
      return;
    this.attempt.set({ context, state });
  }
}
