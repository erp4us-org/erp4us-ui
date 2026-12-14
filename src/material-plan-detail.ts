import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideListChecks, LucideRefreshCw } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { MasterDataGlossary } from './master-data-glossary';
import { materialPlanRead, readSavedMaterialPlan } from './material-plan-api';
import { MaterialPlanQuantities } from './material-plan-quantities';
import { exactPlan } from './material-shortages-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { Feedback, PageHeading } from './ui';

type ReadResult = Awaited<ReturnType<typeof readSavedMaterialPlan>>;

@Component({
  imports: [
    Feedback,
    LucideListChecks,
    LucideRefreshCw,
    MaterialPlanQuantities,
    PageHeading,
    RouterLink,
  ],
  template: `
    <erp-page-heading
      [title]="t()('materialPlanDetail')"
      [description]="t()('materialPlanDetailIntro')"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (status === 'materialPlanUnavailable') {
        <button type="button" (click)="retryRead()">
          <svg lucideRefreshCw aria-hidden="true"></svg>
          {{ t()('materialPlanRetry') }}
        </button>
      }
    }
    @if (plan(); as saved) {
      <section class="card" aria-labelledby="saved-plan-product">
        <h2 id="saved-plan-product">
          {{ saved.sku }} · {{ saved.product_revision }}
        </h2>
        <erp-material-plan-quantities [plan]="saved" />
        <dl>
          <dt>{{ t()('shortagesPlanId') }}</dt>
          <dd>{{ saved.id }}</dd>
          <dt>{{ t()('shortagesCreated') }}</dt>
          <dd>
            <time [attr.datetime]="saved.created_at">
              {{ dateFormat().format(createdDate(saved.created_at)) }}
            </time>
          </dd>
          <dt>{{ t()('reservationWarehouse') }}</dt>
          <dd>{{ saved.warehouse_id }}</dd>
          <dt>{{ t()('reservationEvent') }}</dt>
          <dd>{{ saved.source_event_id }}</dd>
        </dl>
        @if (api.canReadReservation()) {
          <a
            class="button"
            [routerLink]="[
              '/sales/orders',
              saved.order_id,
              'reservations',
              saved.line_id,
            ]"
            [queryParams]="scopeQuery()"
          >
            <svg lucideListChecks aria-hidden="true"></svg>
            {{ t()('reservationLink') }}
          </a>
        }
      </section>
    }
  `,
  styles: `
    .card {
      overflow-wrap: anywhere;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0 0 var(--space-2);
    }
  `,
})
export class MaterialPlanDetail {
  protected readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly dateFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.preferences.locale(), {
        dateStyle: 'medium',
        timeStyle: 'long',
        timeZone: 'UTC',
      }),
  );
  protected readonly createdDate = Date.parse;
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const [, order, line, plan] = this.path();
    const selection = exactPlan(order?.path, line?.path, plan?.path);
    const scope = this.scope();
    if (
      !selection ||
      !scope ||
      scope === 'invalid' ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'materialPlanSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      materialPlanRead,
    );
    if (error) return { error };
    return { selection, context: this.api.scopedContext() };
  });
  private readonly retry = signal(0);
  private readonly result = linkedSignal<
    ReturnType<MaterialPlanDetail['access']>,
    ReadResult | null
  >({
    source: this.access,
    computation: () => null,
  });
  protected readonly plan = computed(() => {
    const result = this.result();
    return result?.kind === 'found' ? result.plan : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'found':
        return null;
      case 'denied':
        return 'materialPlanDenied';
      case 'missing':
        return 'materialPlanMissing';
      case 'stale':
        return 'materialPlanStale';
      case 'unavailable':
        return 'materialPlanUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.selection || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readSavedMaterialPlan(
        access.selection,
        this.api.requestHeaders(),
        controller.signal,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.result.set(result);
      });
    });
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
  selector: 'erp-material-plan-guide',
  imports: [MasterDataGlossary],
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ t()('materialPlanGuideQuantities') }}</p>
    <p>{{ t()('materialPlanGuideStock') }}</p>
    <p>{{ t()('materialPlanGuideActions') }}</p>
    <erp-master-data-glossary [entries]="['sku', 'revision', 'stockUnit']" />
  `,
})
export class MaterialPlanGuide {
  protected readonly t = inject(Preferences).t;
}
