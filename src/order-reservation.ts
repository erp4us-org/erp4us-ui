import { Component, computed, effect, inject, signal } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideListChecks, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, isArticleId, salesOrderRead } from './article-api';
import { ExecutionPreview, isPreviewProduct } from './execution-preview-api';
import { runPins } from './production-run-ref';
import type { Message } from './messages';
import { materialPlansRoute, type MaterialPlan } from './material-plan-api';
import { MaterialPlanQuantities } from './material-plan-quantities';
import { materialShortagesRoute, exactPlan } from './material-shortages-api';
import { Preferences } from './preferences';
import { ProcurementHandoffPanel } from './procurement-handoff';
import { ProductionExecution } from './production-execution';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { PurchaseReceiptPanel } from './purchase-receipt';
import { ProcessStrip } from './process-strip';
import { salesProcess } from './process-stages';
import { FactGrid } from './record-layout';
import { salesOrdersRoute } from './sales-api';
import { Feedback, PageHeading, StatusLabel } from './ui';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
  shipmentLookupRoute,
} from './record-links';

interface Reservation {
  order_id: string;
  line_id: string;
  warehouse_id: string;
  sku: string;
  // null for a Master Data article without a product revision.
  product_revision: string | null;
  unit: string;
  requested: string;
  reserved: string;
  outstanding: string;
  source_event_id: string;
}
interface Access {
  order: string;
  line: string;
  path: string;
  headers: Record<string, string>;
  signal: AbortSignal;
  context: ReturnType<ArticleApi['scopedContext']>;
}

@Component({
  imports: [
    HlmButtonImports,
    RouterLink,
    LucideListChecks,
    LucideRefreshCw,
    Feedback,
    FactGrid,
    PageHeading,
    ProcessStrip,
    StatusLabel,
    ProcurementHandoffPanel,
    PurchaseReceiptPanel,
    ProductionExecution,
    MaterialPlanQuantities,
  ],
  template: `
    <erp-page-heading
      [title]="t()('reservationLink')"
      [description]="t()('reservationIntro')"
    />
    <erp-process-strip
      [label]="t()('salesNavigation')"
      [parent]="parent()"
      [stages]="stages()"
      current="reservation"
    />
    @if (accessError(); as error) {
      <erp-feedback tone="error" [message]="t()(error)" />
      @if (error === 'recordScopeSelect' && selectionLabel(); as label) {
        <p>{{ label }}</p>
      }
    } @else {
      <erp-fact-grid>
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          aria-labelledby="reservation-heading"
        >
          <erp-feedback [message]="message() ? t()(message()!) : ''" />
          @if (reservation(); as row) {
            <h2 id="reservation-heading">
              {{ row.sku
              }}{{ row.product_revision ? ' · ' + row.product_revision : '' }}
            </h2>
            <p>
              @if (row.outstanding === '0') {
                <erp-status-label tone="success">{{
                  t()('supplyReserved')
                }}</erp-status-label>
              } @else {
                <erp-status-label tone="warning"
                  >{{ number(row.outstanding) }} {{ row.unit }}
                  {{ t()('supplyMissing') }}</erp-status-label
                >
              }
            </p>
            <dl
              class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
            >
              <dt>{{ t()('reservationRequested') }}</dt>
              <dd>{{ number(row.requested) }} {{ row.unit }}</dd>
              <dt>{{ t()('reservationReserved') }}</dt>
              <dd>{{ number(row.reserved) }} {{ row.unit }}</dd>
              <dt>{{ t()('reservationOutstanding') }}</dt>
              <dd>{{ number(row.outstanding) }} {{ row.unit }}</dd>
            </dl>
            <details>
              <summary>{{ t()('reservationTrace') }}</summary>
              <dl
                class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
              >
                <dt>{{ t()('reservationWarehouse') }}</dt>
                <dd class="font-mono text-muted-foreground">
                  {{ row.warehouse_id }}
                </dd>
                <dt>{{ t()('reservationEvent') }}</dt>
                <dd class="font-mono text-muted-foreground">
                  {{ row.source_event_id }}
                </dd>
              </dl>
            </details>
          } @else {
            <h2 id="reservation-heading">{{ t()('stageReservation') }}</h2>
          }
          <button
            hlmBtn
            variant="ghost"
            type="button"
            (click)="refresh.update((n) => n + 1)"
            [disabled]="message() === 'busy'"
          >
            <svg lucideRefreshCw aria-hidden="true"></svg
            >{{ t()('reservationRefresh') }}
          </button>
        </section>
      </erp-fact-grid>
      @if (reservation() && api.canReadMaterialPlan()) {
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] material-plan"
        >
          <h2 class="mt-0 mb-3 text-base font-semibold">
            {{ t()('materialPlan') }}
          </h2>
          <p>{{ t()('materialPlanIntro') }}</p>
          <erp-feedback [message]="planMessage() ? t()(planMessage()!) : ''" />
          @if (
            goals.savedOffersGoal() && !plan() && !planBusy() && !planMessage()
          ) {
            <erp-feedback [message]="t()('workspaceSavedOffersNoDraft')" />
          }
          @if (plan(); as stored) {
            @if (savedPlanLink(); as link) {
              <a
                hlmBtn
                variant="outline"
                [routerLink]="link.path"
                [queryParams]="link.scope"
              >
                <svg lucideListChecks aria-hidden="true"></svg>
                {{ t()('materialPlanOpen') }}
              </a>
            }
            @if (shortageSelection(); as selection) {
              <a
                hlmBtn
                variant="outline"
                [routerLink]="[
                  shortagesRoute,
                  selection.order,
                  selection.line,
                  selection.plan,
                ]"
              >
                <svg lucideListChecks aria-hidden="true"></svg
                >{{ t()('materialShortages') }}
              </a>
            }
            <erp-material-plan-quantities [plan]="stored" />
            @if (reservation(); as row) {
              <erp-procurement-handoff
                [orderId]="row.order_id"
                [lineId]="row.line_id"
                [planId]="stored.id"
                [hasShortages]="hasShortages(stored)"
              />
            }
            @if (receivingPlan(); as context) {
              <erp-purchase-receipt
                [orderId]="context.order"
                [lineId]="context.line"
                [planId]="context.plan"
              />
              @if (preview.access()?.readiness && isPreviewReservation()) {
                <h3>{{ preview.texts().heading }}</h3>
                @for (sku of previewPins(stored); track sku) {
                  <erp-production-execution
                    [orderId]="context.order"
                    [lineId]="context.line"
                    [planId]="context.plan"
                    [sku]="sku"
                  />
                }
              }
            }
          } @else if (
            api.canCreateMaterialPlan() && reservation()?.outstanding !== '0'
          ) {
            <button
              hlmBtn
              type="button"
              (click)="planMaterials()"
              [disabled]="planBusy()"
            >
              <svg lucideListChecks aria-hidden="true"></svg
              >{{ t()('materialPlanCreate') }}
            </button>
          }
        </section>
      }
    }
  `,
  styles: [
    `
      .material-plan {
        overflow: auto;
      }
    `,
  ],
})
export class OrderReservation {
  readonly api = inject(ArticleApi);
  readonly preview = inject(ExecutionPreview);
  protected readonly goals = inject(WorkspaceGoalNavigation);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;
  private readonly numberFormat = computed(
    () => new Intl.NumberFormat(this.preferences.locale()),
  );
  readonly shortagesRoute = materialShortagesRoute;
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  private readonly reference = computed(() => {
    const params = this.params();
    const order = params?.get('orderId');
    const line = params?.get('lineId');
    return order && line && isArticleId(order) && isArticleId(line)
      ? { order: order.toLowerCase(), line: line.toLowerCase() }
      : null;
  });
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() => recordLinkScope(this.query()));
  protected readonly selectionLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  protected readonly accessError = computed((): Message | null => {
    if (!this.api.freshCredential()) return 'reservationDenied';
    const scope = this.scope();
    if (scope)
      return recordScopeStatus(
        scope,
        this.api.grant(),
        this.api.grants(),
        'inventory.reservation.read',
      );
    return this.api.canReadReservation() ? null : 'reservationDenied';
  });
  readonly refresh = signal(0);
  readonly message = signal<Message | null>(null);
  readonly reservation = signal<Reservation | null>(null);
  readonly plan = signal<MaterialPlan | null>(null);
  readonly planMessage = signal<Message | null>(null);
  readonly planBusy = signal(false);
  private readonly receiptBasis = signal<Access | null>(null);
  readonly receivingPlan = computed(() => {
    const access = this.receiptBasis(),
      plan = this.plan(),
      row = this.reservation(),
      reference = this.reference();
    if (
      !access ||
      access.signal.aborted ||
      access.context !== this.api.scopedContext() ||
      !this.api.freshCredential() ||
      reference?.order !== access.order ||
      reference.line !== access.line ||
      plan?.order_id !== access.order ||
      plan.line_id !== access.line ||
      row?.order_id !== access.order ||
      row.line_id !== access.line
    )
      return null;
    return { order: access.order, line: access.line, plan: plan.id };
  });
  readonly shortageSelection = computed(() => {
    const selection = this.receivingPlan();
    return this.goals.hasDestination('shortages') && selection
      ? exactPlan(selection.order, selection.line, selection.plan)
      : null;
  });
  protected readonly savedPlanLink = computed(() => {
    const stored = this.receivingPlan();
    const scope = recordScopeQuery(this.api.grant());
    const exact = stored && exactPlan(stored.order, stored.line, stored.plan);
    if (
      !exact ||
      !scope ||
      this.accessError() ||
      !this.api.canReadMaterialPlan()
    )
      return null;
    return {
      path: [materialPlansRoute, exact.order, exact.line, exact.plan],
      scope,
    };
  });
  private access?: Access;
  // Links only where the target owner's read is granted in this scope.
  private readonly orderScope = computed(() => {
    const grant = this.api.grant();
    return grant?.permissions.includes(salesOrderRead)
      ? recordScopeQuery(grant)
      : undefined;
  });
  protected readonly parent = computed(() => {
    const reference = this.reference();
    const scope = this.orderScope();
    return reference && scope
      ? {
          label: this.t()('salesOrderDetail'),
          route: [salesOrdersRoute, reference.order],
          queryParams: scope,
        }
      : { label: this.t()('salesOrders'), route: [salesOrdersRoute] };
  });
  // The sales flow around this line. Only the reservation read sets a state;
  // quotation and shipment stay neutral because this page does not read them.
  protected readonly stages = computed(() => {
    const t = this.t();
    const reference = this.reference();
    const row = this.reservation();
    const scope = this.orderScope();
    const shipment =
      reference && this.preview.access()?.salesRead
        ? recordScopeQuery(this.api.grant())
        : undefined;
    return salesProcess(t, {
      order: {
        link:
          reference && scope
            ? { route: [salesOrdersRoute, reference.order], queryParams: scope }
            : null,
      },
      reservation: {
        state: row ? (row.outstanding === '0' ? 'done' : 'current') : undefined,
      },
      shipment: {
        link:
          reference && shipment
            ? {
                route: [shipmentLookupRoute, reference.order, reference.line],
                queryParams: shipment,
              }
            : null,
      },
    });
  });

  protected number(value: string) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? this.numberFormat().format(parsed) : value;
  }

  constructor() {
    effect((onCleanup) => {
      this.refresh();
      const reference = this.reference();
      const context = this.api.scopedContext();
      const error = this.accessError();
      const canReadPlan = this.api.canReadMaterialPlan();
      const headers = this.api.requestHeaders();
      this.access = undefined;
      this.reservation.set(null);
      this.message.set(null);
      this.plan.set(null);
      this.receiptBasis.set(null);
      this.planMessage.set(null);
      this.planBusy.set(false);
      if (error) return;
      if (!reference) {
        this.message.set('reservationMissing');
        return;
      }
      const control = new AbortController();
      onCleanup(() => control.abort());
      const { order, line } = reference;
      this.access = {
        order,
        line,
        path: `/v1/inventory/reservations/${order}/${line}`,
        headers,
        signal: control.signal,
        context,
      };
      this.message.set('busy');
      void this.load(this.access, canReadPlan);
    });
  }

  private async load(access: Access, canReadPlan: boolean) {
    const { path, headers, signal } = access;
    try {
      for (let attempt = 0; attempt < 5 && !signal.aborted; attempt++) {
        if (attempt)
          await new Promise<void>((resolve) => setTimeout(resolve, 750));
        if (signal.aborted) return;
        const response = await fetch(path, {
          headers,
          signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
          cache: 'no-store',
          redirect: 'error',
        });
        if (response.status === 404) continue;
        const row: Reservation | null = response.ok
          ? await response.json()
          : null;
        if (!signal.aborted && this.isCurrent(access)) {
          const matches =
            row?.order_id === access.order && row.line_id === access.line;
          this.reservation.set(matches ? row : null);
          this.message.set(
            matches
              ? null
              : response.status === 401 || response.status === 403
                ? 'reservationDenied'
                : 'unavailable',
          );
          if (matches && canReadPlan) void this.readPlan(access, 'GET');
        }
        return;
      }
      if (!signal.aborted) this.message.set('reservationMissing');
    } catch {
      if (!signal.aborted) this.message.set('unavailable');
    }
  }

  private isCurrent(access: Access) {
    const reference = this.reference();
    return (
      this.api.scopedContext() === access.context &&
      this.api.credentialStillCurrent() &&
      !this.accessError() &&
      reference?.order === access.order &&
      reference.line === access.line
    );
  }

  hasShortages(plan: MaterialPlan) {
    return plan.materials.some((row) => row.uncovered !== '0');
  }

  isPreviewReservation() {
    const row = this.reservation();
    return (
      row?.product_revision != null &&
      isPreviewProduct(row.sku, row.product_revision)
    );
  }

  previewPins(plan: MaterialPlan) {
    return runPins.filter((sku) =>
      plan.production.some((row) => row.sku === sku && row.revision === 'A'),
    );
  }

  planMaterials() {
    if (
      this.access &&
      this.isCurrent(this.access) &&
      this.api.canCreateMaterialPlan() &&
      !this.planBusy()
    ) {
      void this.readPlan(this.access, 'POST');
    }
  }

  private async readPlan(access: Access, method: 'GET' | 'POST') {
    const { path, headers, signal } = access;
    this.planBusy.set(true);
    this.planMessage.set('busy');
    try {
      const response = await fetch(`${path}/material-plan`, {
        method,
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        cache: 'no-store',
        redirect: 'error',
      });
      const plan: MaterialPlan | null = response.ok
        ? await response.json()
        : null;
      if (!signal.aborted && this.isCurrent(access)) {
        this.plan.set(plan);
        this.receiptBasis.set(plan ? access : null);
        this.planMessage.set(
          plan || (method === 'GET' && response.status === 404)
            ? null
            : response.status === 409
              ? 'materialPlanConflict'
              : 'unavailable',
        );
      }
    } catch {
      if (!signal.aborted) this.planMessage.set('unavailable');
    } finally {
      if (!signal.aborted) this.planBusy.set(false);
    }
  }
}
