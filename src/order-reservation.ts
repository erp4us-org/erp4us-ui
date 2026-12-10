import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideListChecks, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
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
import { Feedback, PageHeading } from './ui';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';

interface Reservation {
  order_id: string;
  line_id: string;
  warehouse_id: string;
  sku: string;
  product_revision: string;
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
    RouterLink,
    LucideListChecks,
    LucideRefreshCw,
    Feedback,
    PageHeading,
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
    <a routerLink="/sales/orders">{{ t()('salesOrders') }}</a>
    @if (accessError(); as error) {
      <erp-feedback tone="error" [message]="t()(error)" />
      @if (error === 'recordScopeSelect' && selectionLabel(); as label) {
        <p>{{ label }}</p>
      }
    } @else {
      <section class="card">
        <erp-feedback [message]="message() ? t()(message()!) : ''" />
        @if (reservation(); as row) {
          <h2>{{ row.sku }} · {{ row.product_revision }}</h2>
          <dl>
            <dt>{{ t()('reservationRequested') }}</dt>
            <dd>{{ row.requested }} {{ row.unit }}</dd>
            <dt>{{ t()('reservationReserved') }}</dt>
            <dd>{{ row.reserved }} {{ row.unit }}</dd>
            <dt>{{ t()('reservationOutstanding') }}</dt>
            <dd>{{ row.outstanding }} {{ row.unit }}</dd>
            <dt>{{ t()('reservationWarehouse') }}</dt>
            <dd>{{ row.warehouse_id }}</dd>
            <dt>{{ t()('reservationEvent') }}</dt>
            <dd>{{ row.source_event_id }}</dd>
          </dl>
        }
        <button
          type="button"
          (click)="refresh.update((n) => n + 1)"
          [disabled]="message() === 'busy'"
        >
          <svg lucideRefreshCw aria-hidden="true"></svg
          >{{ t()('reservationRefresh') }}
        </button>
      </section>
      @if (reservation() && api.canReadMaterialPlan()) {
        <section class="card material-plan">
          <h2>{{ t()('materialPlan') }}</h2>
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
                class="button"
                [routerLink]="link.path"
                [queryParams]="link.scope"
              >
                <svg lucideListChecks aria-hidden="true"></svg>
                {{ t()('materialPlanOpen') }}
              </a>
            }
            @if (shortageSelection(); as selection) {
              <a
                class="button"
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
              type="button"
              class="primary"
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
  readonly t = inject(Preferences).t;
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
    return row !== null && isPreviewProduct(row.sku, row.product_revision);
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
