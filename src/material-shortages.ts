import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideListChecks } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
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
import { PurchaseSupply } from './purchase-supply';
import { Feedback, PageHeading } from './ui';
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
    PageHeading,
    PurchaseSupply,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './material-shortages.html',
  styles: `
    form,
    .shortage-results,
    .source {
      max-inline-size: 46rem;
    }
    form label {
      display: block;
    }
    form input {
      inline-size: min(100%, 28rem);
    }
    .shortage-results,
    .source {
      overflow-wrap: anywhere;
    }
  `,
})
export class MaterialShortages {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  readonly prefs = inject(Preferences);
  readonly t = this.prefs.t;
  readonly scope = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly allowed = computed(() =>
    this.navigation.hasDestination('shortages'),
  );
  readonly canOpenSource = this.api.canReadReservation;
  readonly purchaseSupplyNotice = computed(() => {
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
    if (!this.allowed()) return 'shortagesDenied';
    const state = this.active()?.state;
    return this.invalid()
      ? 'shortagesExactIds'
      : state
        ? notices[state.kind]
        : null;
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
    const route = inject(ActivatedRoute);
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
    route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (!params.has('plan') || !this.allowed()) return;
      void this.open(
        exactPlan(params.get('order'), params.get('line'), params.get('plan')),
      );
    });
    this.navigation.incoming.pipe(takeUntilDestroyed()).subscribe((goal) => {
      if (goal?.kind === 'shortages') {
        this.clear();
        if (goal.selection) void this.open(goal.selection);
      }
    });
  }

  submit() {
    const { order, line, plan } = this.form.getRawValue();
    void this.open(exactPlan(order, line, plan));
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

  private async open(selection: PlanSelection | null) {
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
