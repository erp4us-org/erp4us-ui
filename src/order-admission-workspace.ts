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
  type AdmissionCommand,
  type OrderAdmission,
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
  warehousesPath,
  type Location,
  type Page,
  type Warehouse,
  type WarehouseResult,
} from './warehouse-api';

type SalesRead = Awaited<ReturnType<typeof readSalesOrder>>;
type Review = { warehouse: Warehouse; command: AdmissionCommand };
type Layout = { warehouse: Warehouse; locations: Location[] };
type ScopedRequest = {
  signal: AbortSignal;
  headers: Record<string, string>;
  valid: () => boolean;
};
type Snapshot = {
  sales?: SalesRead;
  outcome?: WarehouseResult<OrderAdmission>;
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
  `,
})
export class OrderAdmissionWorkspace {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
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
  protected readonly selection = new FormControl('', { nonNullable: true });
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
  protected readonly order = computed(() => {
    const sales = this.state().sales;
    return sales?.kind === 'found' ? sales.order : null;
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
      result.sku === order.sku &&
      result.product_revision === order.productRevision &&
      result.requested === order.pieces
      ? result
      : null;
  });
  protected readonly outcomeMessage = computed<Message | null>(() => {
    const outcome = this.state().outcome;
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
      outcome?.kind !== 'denied' &&
      outcome?.kind !== 'ok' &&
      (uncertain || outcome?.kind === 'missing')
    );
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
    effect((onCleanup) => {
      const access = this.access();
      const controller = this.lifetime();
      onCleanup(() => controller.abort());
      if (access) void untracked(() => this.refresh());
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
    return this.run(async ({ headers, signal, valid }) => {
      const recover = this.state().uncertain;
      const [sales, outcome] = await Promise.all([
        readSalesOrder(key.order, headers, signal),
        warehouseRequest(admissionPath(key), headers, signal, (raw) =>
          decodeAdmission(raw, key),
        ),
      ]);
      if (!valid()) return;
      this.update({ sales, outcome });
      if (this.saved() && outcome.kind === 'ok') {
        this.update({
          review: undefined,
          uncertain: false,
          refreshRequired: false,
        });
        await this.readResultLayout(outcome.value, { headers, signal, valid });
      } else if (!recover) {
        this.update({
          review: undefined,
          notice: undefined,
          refreshRequired: false,
        });
        if (
          outcome.kind === 'missing' &&
          !this.salesMessage() &&
          outcome.status === 404 &&
          this.mayWrite()
        ) {
          this.pages.set([null]);
          await this.catalogPage(null, { headers, signal, valid });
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
        await this.readResultLayout(outcome.value, request);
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
