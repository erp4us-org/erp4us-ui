import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCheck,
  LucideClipboardCheck,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, salesOrderRead } from './article-api';
import type { Message } from './messages';
import {
  admissionPath,
  admissionRead,
  decodeAdmission,
  decodeOrderLifecycle,
  decodeOrderSettlement,
  sameAdmission,
  settlementCommand,
  settlementEffect,
  settlementPath,
  type AdmissionKey,
  type AdmissionCommand,
  type OrderAdmission,
  type OrderLifecycle,
  type SettlementAction,
  type SettlementCommand,
} from './order-admission-api';
import { Preferences } from './preferences';
import { receiptId } from './purchase-receipt-api';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { readSalesOrder, salesOrdersRoute } from './sales-api';
import { Feedback, PageHeading } from './ui';
import {
  decodeWarehouse,
  decodeWarehousePage,
  readWarehouseLayout,
  warehouseGrants,
  warehouseRequest,
  warehouseRoute,
  warehouseText,
  warehousesPath,
  type Location,
  type Page,
  type Warehouse,
  type WarehouseResult,
} from './warehouse-api';

type SalesRead = Awaited<ReturnType<typeof readSalesOrder>>;
type Review = { warehouse: Warehouse; command: AdmissionCommand };
type SettlementReview = {
  phase: 'review' | 'uncertain';
  command: SettlementCommand;
  admission: OrderAdmission;
};
type Layout = { warehouse: Warehouse; locations: Location[] };
type ScopedRequest = {
  signal: AbortSignal;
  headers: Record<string, string>;
  valid: () => boolean;
};
type Snapshot = {
  sales?: SalesRead;
  outcome?: WarehouseResult<OrderAdmission>;
  lifecycle?: WarehouseResult<OrderLifecycle>;
  settlementReview?: SettlementReview;
  settlementNotice?: Message;
  settlementRefreshRequired?: boolean;
  catalog?: WarehouseResult<Page<Warehouse>>;
  layout?: Layout;
  review?: Review;
  notice?: Message;
  uncertain?: boolean;
  refreshRequired?: boolean;
  busy?: boolean;
};

@Component({
  imports: [
    DatePipe,
    Feedback,
    PageHeading,
    ReactiveFormsModule,
    RouterLink,
    LucideArrowLeft,
    LucideArrowRight,
    LucideCheck,
    LucideClipboardCheck,
    LucideRefreshCw,
    LucideX,
  ],
  templateUrl: './order-admission-workspace.html',
  styles: `
    section {
      overflow-wrap: anywhere;
    }
    dd {
      margin: 0 0 var(--space-2);
    }
    dt {
      font-weight: 600;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    select {
      display: block;
      max-width: 100%;
      margin-block: var(--space-2);
    }
    textarea {
      display: block;
      width: min(100%, 32rem);
      margin-block: var(--space-2);
    }
    .stock-effects {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
      gap: var(--space-2);
    }
  `,
})
export class OrderAdmissionWorkspace {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly warehouseRoute = warehouseRoute;
  private readonly reviewHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('reviewHeading');
  private readonly resultHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('resultHeading');
  private readonly settlementHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('settlementHeading');
  private readonly settlementReviewHeading = viewChild<
    ElementRef<HTMLHeadingElement>
  >('settlementReviewHeading');
  protected readonly selection = new FormControl('', { nonNullable: true });
  protected readonly reason = new FormControl('', { nonNullable: true });
  private readonly selectedId = toSignal(this.selection.valueChanges, {
    initialValue: '',
  });
  protected readonly scope = computed(() => {
    const scope = recordLinkScope(this.query());
    return this.query().keys.length === 2 && scope !== 'invalid' ? scope : null;
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope ? this.api.scopeLabel(scope) : null;
  });
  protected readonly key = computed(() => {
    const path = this.path();
    const order = path[2]?.path.toLowerCase();
    const line = path[4]?.path.toLowerCase();
    return receiptId(order) &&
      receiptId(line) &&
      path.every(({ parameters }) => Object.keys(parameters).length === 0)
      ? { order, line }
      : null;
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.scope() ?? undefined),
  );
  protected readonly accessMessage = computed<Message | null>(() => {
    const scope = this.scope();
    if (!scope || !this.key()) return 'recordScopeDenied';
    if (!this.api.freshCredential()) return 'salesOrderSignIn';
    const grants = this.api
      .grants()
      .filter(
        ({ permissions }) =>
          permissions.includes(salesOrderRead) &&
          permissions.includes(admissionRead),
      );
    const selected = this.api.grant();
    return recordScopeStatus(
      scope,
      selected && grants.includes(selected) ? selected : undefined,
      grants,
      admissionRead,
    );
  });
  private readonly access = computed(() => {
    const key = this.key();
    return key && !this.accessMessage()
      ? {
          key,
          context: this.api.scopedContext(),
          permissions: this.api.grant()?.permissions ?? [],
        }
      : null;
  });
  protected readonly state = linkedSignal<
    ReturnType<OrderAdmissionWorkspace['access']>,
    Snapshot
  >({
    source: this.access,
    computation: () => ({}),
  });
  private readonly lifetime = linkedSignal({
    source: this.access,
    computation: () => new AbortController(),
  });
  protected readonly mayWrite = computed(
    () =>
      this.access()?.permissions.includes(warehouseGrants.reserve) &&
      this.access()?.permissions.includes(warehouseGrants.layout),
  );
  protected readonly mayReadWarehouse = computed(() =>
    this.access()?.permissions.some(
      (permission) =>
        permission === warehouseGrants.layout ||
        permission === warehouseGrants.stock,
    ),
  );
  private readonly maySettle = computed(() =>
    this.access()?.permissions.includes(warehouseGrants.settle),
  );
  protected readonly order = computed(() => {
    const sales = this.state().sales;
    // Allocation admits a single-line order only (allocationSource is set
    // only then); an order with several lines shows the wrong-line notice.
    const line = sales?.kind === 'found' ? sales.order.line : null;
    return sales?.kind === 'found' && line ? { ...sales.order, line } : null;
  });
  protected readonly salesMessage = computed<Message | null>(() => {
    switch (this.state().sales?.kind) {
      case 'found':
        return this.order()?.allocationSource?.line === this.key()?.line
          ? null
          : 'admissionWrongLine';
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
  protected readonly saved = computed(() => {
    const outcome = this.state().outcome;
    const order = this.order();
    if (
      outcome?.kind !== 'ok' ||
      !order?.allocationSource ||
      this.salesMessage()
    )
      return null;
    const result = outcome.value;
    return result.order_revision === order.allocationSource.revision &&
      result.confirmation_event_id === order.allocationSource.event &&
      result.sku === order.line.sku &&
      result.product_revision === order.line.product_revision &&
      result.requested === order.line.pieces
      ? result
      : null;
  });
  protected readonly outcomeMessage = computed<Message | null>(() => {
    const outcome = this.state().outcome;
    const lifecycle = this.state().lifecycle;
    if (outcome?.kind === 'missing' && outcome.status === 404) {
      if (lifecycle?.kind === 'ok') return 'admissionReadFailed';
      if (lifecycle && lifecycle.kind !== 'missing')
        return this.settlementMessage();
    }
    switch (outcome?.kind) {
      case 'ok':
        return this.saved() ? null : 'admissionReadFailed';
      case 'missing':
        return outcome.status === 404
          ? 'admissionMissing'
          : 'admissionUnsupported';
      case 'denied':
        return 'stockDenied';
      case 'unavailable':
        return 'warehouseReadFailed';
      case undefined:
        return 'busy';
      default:
        return 'admissionReadFailed';
    }
  });
  protected readonly maySubmit = computed(() => {
    const { busy, outcome, review, uncertain } = this.state();
    return (
      Boolean(review) &&
      !busy &&
      this.mayWrite() &&
      !this.salesMessage() &&
      this.state().lifecycle?.kind !== 'conflict' &&
      outcome?.kind !== 'denied' &&
      outcome?.kind !== 'ok' &&
      (uncertain || outcome?.kind === 'missing')
    );
  });
  protected readonly lifecycle = computed(() => {
    const snapshot = this.state().lifecycle;
    return snapshot?.kind === 'ok' ? snapshot.value : null;
  });
  protected readonly settlementMessage = computed<Message | null>(() => {
    switch (this.state().lifecycle?.kind) {
      case 'ok':
        return null;
      case 'missing':
        return 'orderSettlementMissing';
      case 'denied':
        return 'stockDenied';
      case 'conflict':
        return 'orderSettlementLegacy';
      case 'unavailable':
        return 'stockOwnerUnavailable';
      case undefined:
        return 'busy';
      default:
        return 'orderSettlementReadFailed';
    }
  });
  protected readonly canReviewSettlement = computed(() => {
    const lifecycle = this.lifecycle();
    const state = this.state();
    return (
      this.maySettle() &&
      this.saved() &&
      lifecycle?.settlement === null &&
      !state.busy &&
      !state.settlementReview &&
      !state.settlementRefreshRequired
    );
  });
  protected readonly canSubmitSettlement = computed(() => {
    const { busy, lifecycle, settlementReview } = this.state();
    const admission = this.saved();
    if (
      !settlementReview ||
      !admission ||
      !sameAdmission(admission, settlementReview.admission) ||
      busy ||
      !this.maySettle() ||
      lifecycle?.kind === 'denied' ||
      lifecycle?.kind === 'conflict' ||
      this.lifecycle()?.settlement
    )
      return false;
    return (
      settlementReview.phase === 'uncertain' ||
      this.lifecycle()?.revision ===
        settlementReview.command.expected_warehouse_revision
    );
  });
  protected readonly settlementReadOnly = computed(() => !this.maySettle());
  protected readonly stockEffects = computed(() => {
    const terminal = this.lifecycle()?.settlement;
    const review = this.state().settlementReview;
    if (terminal) {
      return {
        total: settlementEffect('', terminal.quantity, terminal.action),
        bins: terminal.effects,
      };
    }
    if (!review) return null;
    const { action, commitments } = review.command;
    return {
      total: settlementEffect('', review.admission.allocated, action),
      bins: commitments.map(({ location_id, quantity }) =>
        settlementEffect(location_id, quantity, action),
      ),
    };
  });
  protected readonly choices = computed(() => {
    const catalog = this.state().catalog;
    return catalog?.kind === 'ok'
      ? catalog.value.rows.filter(({ active }) => active)
      : [];
  });
  protected readonly selectedWarehouse = computed(() =>
    this.choices().find(({ id }) => id === this.selectedId()),
  );
  protected readonly nextPage = computed(() => {
    const catalog = this.state().catalog;
    return catalog?.kind === 'ok' ? catalog.value.next_after : null;
  });
  protected readonly pages = linkedSignal({
    source: this.access,
    computation: (): (string | null)[] => [null],
  });
  protected readonly binNames = computed(
    () =>
      new Map(
        this.state().layout?.locations.map(({ id, code, name }) => [
          id,
          `${code} · ${name}`,
        ]),
      ),
  );

  constructor() {
    effect(() => this.reviewHeading()?.nativeElement.focus());
    effect(() => this.resultHeading()?.nativeElement.focus());
    effect(() => this.settlementHeading()?.nativeElement.focus());
    effect(() => this.settlementReviewHeading()?.nativeElement.focus());
    effect((onCleanup) => {
      const access = this.access();
      const controller = this.lifetime();
      onCleanup(() => controller.abort());
      untracked(() => {
        this.reason.reset();
        if (access) void this.refresh();
      });
    });
  }

  private async run(task: (request: ScopedRequest) => Promise<void>) {
    const access = this.access();
    const signal = this.lifetime().signal;
    const valid = () =>
      !signal.aborted &&
      this.access() === access &&
      this.api.credentialStillCurrent();
    if (!access || !valid() || this.state().busy) return;
    this.update({ busy: true });
    try {
      await task({ signal, headers: this.api.requestHeaders(), valid });
    } finally {
      if (valid()) this.update({ busy: false });
    }
  }

  private update(values: Partial<Snapshot>) {
    this.state.update((state) => ({ ...state, ...values }));
  }

  protected refresh() {
    const key = this.key();
    if (!key) return;
    return this.run(async (request) => {
      const { headers, signal, valid } = request;
      const recover = this.state().uncertain;
      const [sales, outcome] = await Promise.all([
        readSalesOrder(key.order, headers, signal),
        warehouseRequest(admissionPath(key), headers, signal, (raw) =>
          decodeAdmission(raw, key),
        ),
      ]);
      if (!valid()) return;
      this.update({ sales, outcome, layout: undefined, lifecycle: undefined });
      const saved = this.saved();
      if (saved) {
        this.update({
          review: undefined,
          uncertain: false,
          refreshRequired: false,
        });
        await this.readSavedEvidence(key, saved, request);
      } else if (!recover) {
        this.update({
          review: undefined,
          notice: undefined,
          refreshRequired: false,
        });
        if (
          outcome.kind === 'missing' &&
          !this.salesMessage() &&
          outcome.status === 404
        ) {
          // A legacy claim has its own recovery route and cannot be allocated here.
          const lifecycle = await this.readLifecycle(key, request);
          if (!valid()) return;
          this.update({ lifecycle });
          if (lifecycle.kind === 'missing' && this.mayWrite()) {
            this.pages.set([null]);
            await this.catalogPage(null, request);
          }
        }
      }
    });
  }

  private async catalogPage(
    after: string | null,
    { headers, signal, valid }: ScopedRequest,
  ) {
    const params = new URLSearchParams({ limit: '25' });
    if (after) params.set('after', after);
    this.selection.reset();
    const catalog = await warehouseRequest(
      `${warehousesPath}?${params}`,
      headers,
      signal,
      decodeWarehousePage,
    );
    if (valid()) this.update({ catalog });
    return catalog.kind === 'ok';
  }

  protected changePage(next: boolean) {
    return this.run(async (request) => {
      const current = this.pages();
      const cursor = next ? this.nextPage() : current.at(-2);
      if (cursor === undefined || (next && !cursor)) return;
      if ((await this.catalogPage(cursor, request)) && request.valid())
        this.pages.set(next ? [...current, cursor] : current.slice(0, -1));
    });
  }

  protected prepare() {
    const selected = this.selectedWarehouse();
    const source = this.order()?.allocationSource;
    if (
      !selected ||
      !source ||
      !this.mayWrite() ||
      this.salesMessage() ||
      this.outcomeMessage() !== 'admissionMissing' ||
      this.state().review ||
      this.state().refreshRequired
    )
      return;
    return this.run(async ({ headers, signal, valid }) => {
      const result = await warehouseRequest(
        `${warehousesPath}/${selected.id}`,
        headers,
        signal,
        decodeWarehouse,
      );
      if (!valid()) return;
      if (
        result.kind !== 'ok' ||
        result.value.id !== selected.id ||
        !result.value.active
      ) {
        this.update({
          notice:
            result.kind === 'denied'
              ? 'stockDenied'
              : 'admissionWarehouseChanged',
          refreshRequired: true,
        });
        return;
      }
      this.update({
        notice: undefined,
        review: {
          warehouse: result.value,
          command: {
            warehouse_id: result.value.id,
            expected_order_revision: source.revision,
            expected_warehouse_revision: result.value.revision,
          },
        },
      });
    });
  }

  protected cancelReview() {
    if (!this.state().busy && !this.state().uncertain)
      this.update({ review: undefined });
  }

  protected submit() {
    const key = this.key();
    const { review, uncertain } = this.state();
    if (!key || !review || !this.maySubmit()) return;
    return this.run(async (request) => {
      const { headers, signal, valid } = request;
      const path = admissionPath(key);
      const decode = (raw: unknown) => decodeAdmission(raw, key);
      const sent = await warehouseRequest(path, headers, signal, decode, {
        method: 'PUT',
        body: review.command,
      });
      if (!valid()) return;
      const outcome = await warehouseRequest(path, headers, signal, decode);
      if (!valid()) return;
      this.update({ outcome });
      if (this.saved() && outcome.kind === 'ok') {
        this.update({
          review: undefined,
          uncertain: false,
          notice:
            sent.kind === 'conflict' ? 'admissionOriginalFound' : undefined,
        });
        await this.readSavedEvidence(key, outcome.value, request);
        return;
      }
      const unconfirmed =
        sent.kind === 'ok' ||
        sent.kind === 'failed' ||
        sent.kind === 'unavailable';
      const retain = unconfirmed || (uncertain && sent.kind !== 'conflict');
      this.update({
        uncertain: retain,
        review: retain ? review : undefined,
        refreshRequired: true,
        notice:
          sent.kind === 'denied'
            ? 'stockDenied'
            : sent.kind === 'conflict'
              ? 'admissionConflict'
              : sent.kind === 'missing'
                ? 'admissionWriteMissing'
                : unconfirmed
                  ? 'admissionUncertain'
                  : 'admissionReadFailed',
      });
    });
  }

  private readLifecycle(
    key: AdmissionKey,
    { headers, signal }: ScopedRequest,
    admission?: OrderAdmission,
  ) {
    return warehouseRequest(settlementPath(key), headers, signal, (raw) => {
      const lifecycle = decodeOrderLifecycle(raw, key);
      return lifecycle &&
        (!admission || sameAdmission(lifecycle.admission, admission))
        ? lifecycle
        : null;
    });
  }

  private async readSavedEvidence(
    key: AdmissionKey,
    admission: OrderAdmission,
    request: ScopedRequest,
  ) {
    const lifecycle = await this.readLifecycle(key, request, admission);
    if (!request.valid()) return;
    const review = this.state().settlementReview;
    if (review?.phase === 'uncertain') {
      this.recordSettlementRead(lifecycle, review);
    } else {
      this.update({
        lifecycle,
        settlementReview: undefined,
        settlementNotice: undefined,
        settlementRefreshRequired: false,
      });
    }
    await this.readResultLayout(admission, request);
  }

  protected prepareSettlement(action: SettlementAction) {
    const key = this.key();
    const admission = this.saved();
    const reason = this.reason.value;
    if (
      !key ||
      !admission ||
      !this.canReviewSettlement() ||
      (action === 'consume' && admission.allocated === '0')
    )
      return;
    if (!warehouseText(reason)) {
      this.update({ settlementNotice: 'orderSettlementReasonInvalid' });
      return;
    }
    return this.run(async (request) => {
      const lifecycle = await this.readLifecycle(key, request, admission);
      if (!request.valid()) return;
      this.update({ lifecycle, settlementNotice: undefined });
      if (lifecycle.kind !== 'ok' || lifecycle.value.settlement) return;
      this.update({
        settlementReview: {
          phase: 'review',
          admission,
          command: settlementCommand(
            admission,
            lifecycle.value.revision,
            action,
            reason,
          ),
        },
      });
    });
  }

  protected cancelSettlement() {
    if (!this.state().busy && this.state().settlementReview?.phase === 'review')
      this.update({ settlementReview: undefined });
  }

  protected submitSettlement() {
    const key = this.key();
    const review = this.state().settlementReview;
    if (!key || !review || !this.canSubmitSettlement()) return;
    return this.run(async (request) => {
      const { headers, signal, valid } = request;
      const actor = this.api.actorId();
      const sent = await warehouseRequest(
        settlementPath(key),
        headers,
        signal,
        (raw) => {
          const result = decodeOrderSettlement(raw, review.admission);
          return result &&
            result.actor === actor &&
            JSON.stringify(result.intent) === JSON.stringify(review.command)
            ? result
            : null;
        },
        { method: 'PUT', body: review.command },
      );
      if (!valid()) return;
      const lifecycle = await this.readLifecycle(
        key,
        request,
        review.admission,
      );
      if (!valid()) return;
      let rejection: Message | undefined;
      if (review.phase === 'review') {
        switch (sent.kind) {
          case 'conflict':
            rejection = 'orderSettlementStale';
            break;
          case 'denied':
            rejection = 'stockDenied';
            break;
          case 'missing':
            rejection = 'orderSettlementMissing';
            break;
          case 'invalid':
            rejection = 'warehouseInvalid';
            break;
        }
      }
      this.recordSettlementRead(lifecycle, review, rejection);
    });
  }

  private recordSettlementRead(
    lifecycle: WarehouseResult<OrderLifecycle>,
    review: SettlementReview,
    rejection?: Message,
  ) {
    const terminal =
      lifecycle.kind === 'ok' ? lifecycle.value.settlement : null;
    if (!terminal) {
      this.update({
        lifecycle,
        settlementReview: rejection
          ? undefined
          : { ...review, phase: 'uncertain' },
        settlementNotice: rejection ?? 'locatedUncertain',
        settlementRefreshRequired: !!rejection,
      });
      return;
    }
    const matches =
      terminal.actor === this.api.actorId() &&
      JSON.stringify(terminal.intent) === JSON.stringify(review.command);
    this.update({
      lifecycle,
      settlementReview: undefined,
      settlementNotice: matches
        ? 'locatedRecorded'
        : 'orderSettlementOtherDecision',
    });
    this.reason.reset();
  }

  private async readResultLayout(
    admission: OrderAdmission,
    { headers, signal, valid }: ScopedRequest,
  ) {
    if (!this.access()?.permissions.includes(warehouseGrants.layout)) return;
    const layout = await readWarehouseLayout(
      admission.warehouse_id,
      headers,
      signal,
    );
    if (valid())
      this.update({ layout: layout.kind === 'ok' ? layout.value : undefined });
  }
}
