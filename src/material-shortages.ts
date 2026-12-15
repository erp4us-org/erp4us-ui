import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
  type ElementRef,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { salesOrdersRoute } from './sales-api';
import {
  LucideArrowLeft,
  LucideListChecks,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi, salesOrderRead } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { materialPlanRead } from './material-plan-api';
import {
  exactPlan,
  readCurrentAllocation,
  readFrozenShortages,
  type AllocationResult,
  type PlanSelection,
  type ShortageResult,
} from './material-shortages-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { PurchaseSupply } from './purchase-supply';
import { ShortagePaths } from './shortage-paths';
import { supplierQuoteRead } from './supplier-quote-api';
import { Feedback, PageHeading } from './ui';
import { purchaseProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type RequestState = { kind: 'busy' } | ShortageResult;
type AllocationRead = { kind: 'busy' } | AllocationResult;
type AllocationState = { kind: 'disabled' } | AllocationRead;
const notices: Record<RequestState['kind'], Message> = {
  busy: 'busy',
  historical: 'shortagesLoaded',
  denied: 'shortagesDenied',
  missing: 'shortagesMissing',
  stale: 'shortagesStale',
  unavailable: 'shortagesUnavailable',
};
const allocationNotices: Record<
  Exclude<AllocationState['kind'], 'partial'>,
  Message
> = {
  busy: 'allocationLoading',
  disabled: 'allocationDisabled',
  denied: 'allocationDenied',
  stale: 'allocationStale',
  unavailable: 'allocationUnavailable',
  observed: 'allocationObserved',
};
const partialNotices: Record<
  Extract<AllocationResult, { kind: 'partial' }>['reason'],
  Message
> = {
  missing_structure: 'allocationMissingStructure',
  not_waiting: 'allocationNotWaiting',
  execution_started: 'allocationExecutionStarted',
};

@Component({
  imports: [
    Feedback,
    LucideArrowLeft,
    LucideListChecks,
    LucideSearch,
    PageHeading,
    ProcessStrip,
    PurchaseSupply,
    ReactiveFormsModule,
    RouterLink,
    ShortagePaths,
  ],
  templateUrl: './material-shortages.html',
  styles: `
    form,
    .source {
      max-inline-size: 42rem;
      margin-block: var(--content-gap);
    }
    form label {
      display: block;
    }
    form input {
      inline-size: min(100%, 28rem);
    }
    .evidence-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
      gap: var(--content-gap);
      align-items: start;
      max-inline-size: 64rem;
      margin-block: var(--content-gap);
    }
    .evidence-grid > section,
    .source {
      overflow-wrap: anywhere;
    }
    .current {
      border-block-start: 3px solid var(--info);
    }
    .evidence-row {
      border-block-start: 1px solid var(--edge);
      margin-block: var(--space-4);
    }
    .evidence-row h3 {
      margin-block: var(--space-3);
    }
    .quantities {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3) var(--space-5);
      margin-block: var(--space-3);
    }
    .quantities dd {
      margin: 0;
      font-weight: 700;
      font-size: 1.15rem;
    }
    summary {
      cursor: pointer;
      padding-block: var(--space-2);
      font-weight: 600;
    }
    .source dd {
      margin-inline-start: 0;
      margin-block-end: var(--space-2);
    }
    erp-purchase-supply {
      display: block;
      margin-block: var(--space-3);
    }
  `,
})
export class MaterialShortages {
  protected readonly salesRoute = salesOrdersRoute;
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly routeParams = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly routeQuery = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly linkedScope = computed(() => {
    const query = this.routeQuery();
    const scope = recordLinkScope(query);
    return scope && query.keys.length !== 2 ? 'invalid' : scope;
  });
  protected readonly linkedScopeLabel = computed(() => {
    const scope = this.linkedScope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly linkedScopeNotice = computed(() => {
    const scope = this.linkedScope();
    if (!scope) return null;
    if (scope !== 'invalid' && !this.api.signedIn())
      return 'materialPlanSignIn';
    return recordScopeStatus(
      scope,
      this.api.canExplainMaterialShortages() ? this.api.grant() : undefined,
      this.api
        .grants()
        .filter((grant) =>
          grant.permissions.includes('manufacturing.plan.read'),
        ),
      materialPlanRead,
    );
  });
  protected readonly reservationScope = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly identity = inject(BrowserIdentity);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly injector = inject(Injector);
  private readonly resultHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('resultHeading');
  readonly prefs = inject(Preferences);
  readonly t = this.prefs.t;
  readonly scope = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly allowed = computed(
    () =>
      this.navigation.hasDestination('shortages') && !this.linkedScopeNotice(),
  );
  readonly canOpenSource = this.api.canReadReservation;
  protected readonly canFindOffers = computed(
    () =>
      this.identity.available()?.plannedQuoteSelection === true &&
      this.api.canReadProposal() &&
      this.api.canSearchArticles() &&
      !!this.api.grant()?.permissions.includes(supplierQuoteRead),
  );
  readonly receiptFixture = this.identity.purchaseReceiptCheckpointFixture;
  readonly purchaseSupplyNotice = computed<Message | null>(() => {
    if (!this.identity.purchaseSupplyEvidence())
      return 'purchaseSupplyDisabled';
    if (!this.api.freshCredential() || !this.api.canReadPurchaseOrders())
      return 'purchaseSupplyDenied';
    return null;
  });
  readonly idPattern =
    '(?!00000000-0000-0000-0000-000000000000$)[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
  readonly fields = [
    { key: 'order', label: 'shortagesOrderId' },
    { key: 'line', label: 'shortagesLineId' },
    { key: 'plan', label: 'shortagesPlanId' },
  ] as const;
  readonly form = new FormGroup({
    order: new FormControl('', { nonNullable: true }),
    line: new FormControl('', { nonNullable: true }),
    plan: new FormControl('', { nonNullable: true }),
  });
  private inputContext = this.api.scopedContext();
  private pending?: AbortController;
  private readonly request = signal<{
    context: ReturnType<ArticleApi['scopedContext']>;
    selection: PlanSelection;
    state: RequestState;
  } | null>(null);
  private readonly allocationResult = signal<AllocationRead | null>(null);
  readonly allocation = computed<AllocationState>(() => {
    if (!this.identity.currentLeafAllocation()) return { kind: 'disabled' };
    if (!this.canReadAllocation()) return { kind: 'denied' };
    return this.allocationResult() ?? { kind: 'unavailable' };
  });
  private readonly canReadAllocation = computed(
    () =>
      this.api.canReadMaterialPlan() &&
      this.api
        .grant()
        ?.permissions.includes('inventory.production-readiness.read') === true,
  );
  readonly allocationNotice = computed(() => {
    const state = this.allocation();
    return state.kind === 'partial'
      ? partialNotices[state.reason]
      : allocationNotices[state.kind];
  });
  private readonly invalid = signal(false);
  readonly active = computed(() => {
    const request = this.request();
    return this.allowed() && request?.context === this.api.scopedContext()
      ? request
      : null;
  });
  readonly notice = computed(() => {
    if (!this.allowed()) return this.linkedScopeNotice() ?? 'shortagesDenied';
    const state = this.active()?.state;
    return this.invalid()
      ? 'shortagesExactIds'
      : state
        ? notices[state.kind]
        : null;
  });
  // The need step of the purchase; it serves the Sales order it was planned for.
  readonly stages = computed(() =>
    purchaseProcess(this.t(), {
      need: { state: this.active()?.selection ? 'current' : undefined },
    }),
  );
  readonly salesOrder = computed(() => {
    const selection = this.active()?.selection;
    const scope = this.reservationScope();
    return selection &&
      scope &&
      this.api.grant()?.permissions.includes(salesOrderRead)
      ? {
          label: this.t()('processBackToOrder'),
          route: [salesOrdersRoute, selection.order],
          queryParams: scope,
        }
      : undefined;
  });
  readonly sourceLink = computed(() => {
    const selection = this.active()?.selection;
    return this.canOpenSource() && selection
      ? ['/sales/orders', selection.order, 'reservations', selection.line]
      : null;
  });
  private readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(
        this.prefs.locale() === 'de' ? 'de-DE' : 'en-US',
        {
          dateStyle: 'medium',
          timeStyle: 'long',
          timeZone: 'UTC',
        },
      ),
  );
  private readonly quantityFormat = computed(
    () =>
      new Intl.NumberFormat(this.prefs.locale() === 'de' ? 'de-DE' : 'en-US'),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pending?.abort());
    effect(() => {
      if (this.api.scopedContext() !== this.inputContext || !this.allowed())
        this.clear();
    });
    effect(() => {
      if (!this.identity.currentLeafAllocation())
        this.allocationResult.set(null);
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.pending?.abort();
      this.request.set(null);
      this.allocationResult.set(null);
      this.invalid.set(false);
    });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (this.linkedScope() || !params.has('plan') || !this.allowed()) return;
      void this.open(
        exactPlan(params.get('order'), params.get('line'), params.get('plan')),
      );
    });
    effect(() => {
      if (!this.linkedScope() || !this.allowed()) return;
      const params = this.routeParams();
      this.api.scopedContext();
      untracked(
        () =>
          void this.open(
            exactPlan(
              params.get('order'),
              params.get('line'),
              params.get('plan'),
            ),
          ),
      );
    });
    this.navigation.incoming.pipe(takeUntilDestroyed()).subscribe((goal) => {
      if (goal?.kind === 'shortages') {
        this.clear();
        if (goal.selection) void this.open(goal.selection);
      }
    });
  }

  submit(form: HTMLFormElement) {
    if (this.active()?.state.kind === 'busy') return;
    const { order, line, plan } = this.form.getRawValue();
    const focused = form.ownerDocument.activeElement;
    void this.open(
      exactPlan(order, line, plan),
      form.contains(focused) ? focused : null,
    );
  }

  formatDate(timestamp: string): string {
    return this.dateFormat().format(Date.parse(timestamp));
  }

  formatQuantity(pieces: string): string {
    return this.quantityFormat().format(Number(pieces));
  }

  private clear() {
    this.pending?.abort();
    this.request.set(null);
    this.allocationResult.set(null);
    this.invalid.set(false);
    this.form.reset(undefined, { emitEvent: false });
    this.inputContext = this.api.scopedContext();
  }

  private async open(
    selection: PlanSelection | null,
    formControlWithFocus: Element | null = null,
  ) {
    if (!this.allowed()) return;
    this.pending?.abort();
    this.request.set(null);
    this.allocationResult.set(null);
    this.invalid.set(!selection);
    if (!selection) return;
    this.inputContext = this.api.scopedContext();
    this.form.setValue(selection, { emitEvent: false });
    const controller = new AbortController();
    this.pending = controller;
    const context = this.inputContext;
    const headers = this.api.requestHeaders();
    const isCurrent = () =>
      !controller.signal.aborted &&
      context === this.api.scopedContext() &&
      this.allowed();
    this.request.set({ context, selection, state: { kind: 'busy' } });
    const state = await readFrozenShortages(
      selection,
      headers,
      controller.signal,
    ).catch((): ShortageResult => ({ kind: 'unavailable' }));
    if (!isCurrent()) return;
    this.request.set({ context, selection, state });
    if (state.kind === 'historical' && formControlWithFocus) {
      afterNextRender(
        () => {
          if (
            isCurrent() &&
            formControlWithFocus.ownerDocument.activeElement ===
              formControlWithFocus
          )
            this.resultHeading()?.nativeElement.focus();
        },
        { injector: this.injector },
      );
    }
    if (
      state.kind !== 'historical' ||
      !this.identity.currentLeafAllocation() ||
      !this.canReadAllocation()
    )
      return;

    const configuration = this.identity.available();
    this.allocationResult.set({ kind: 'busy' });
    const allocation = await readCurrentAllocation(
      selection,
      state.evidence,
      headers,
      controller.signal,
    ).catch((): AllocationResult => ({ kind: 'unavailable' }));
    if (isCurrent() && configuration === this.identity.available())
      this.allocationResult.set(allocation);
  }
}
