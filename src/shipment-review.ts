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
import {
  LucideArrowRight,
  LucideClipboardList,
  LucideFileText,
  LucidePackageCheck,
  LucideRefreshCw,
  LucideTruck,
} from '@lucide/angular';
import { ArticleApi, salesOrderRead } from './article-api';
import { BrowserIdentity } from './browser-identity';
import {
  ExecutionPreview,
  ownerIssue,
  ownerRequest,
} from './execution-preview-api';
import { Preferences } from './preferences';
import { ProcessStrip, type ProcessStage } from './process-strip';
import {
  dispatchLookupRef,
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
  savedDispatchRef,
  shipmentReviewLink,
} from './record-links';
import { decodeSavedDispatch, salesDispatchPath } from './sales-dispatch-api';
import { salesOrdersRoute } from './sales-api';
import { Feedback, PageHeading } from './ui';

type Review =
  | { dispatch: ReturnType<typeof decodeSavedDispatch>; failure?: never }
  | { dispatch?: never; failure: ReturnType<typeof ownerIssue> };

@Component({
  imports: [
    Feedback,
    LucideArrowRight,
    LucideRefreshCw,
    PageHeading,
    ProcessStrip,
    RouterLink,
  ],
  templateUrl: './shipment-review.html',
  styles: `
    section {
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
export class ShipmentReview {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly preview = inject(ExecutionPreview);
  protected readonly text = this.preview.texts;
  protected readonly t = inject(Preferences).t;
  private readonly configured = signal(false);
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() => {
    const query = this.query();
    const scope = query.keys.length === 2 ? recordLinkScope(query) : null;
    return scope === 'invalid' ? null : scope;
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope ? this.api.scopeLabel(scope) : null;
  });
  protected readonly access = computed(() => {
    const path = this.path();
    const [, first, ...selectors] = path.map((segment) => segment.path);
    const saved = savedDispatchRef([first, ...selectors]);
    const ref = first === 'lookup' ? dispatchLookupRef(selectors) : saved;
    const scope = this.scope();
    if (
      !ref ||
      !scope ||
      path.some((segment) => Object.keys(segment.parameters).length)
    )
      return { security: 'recordScopeDenied' } as const;
    if (!this.configured()) return { message: 'busy' } as const;
    if (!this.preview.enabled())
      return { message: 'shipmentReviewUnavailable' } as const;
    if (!this.api.freshCredential())
      return { message: 'shipmentSignIn' } as const;
    const security = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      salesOrderRead,
    );
    if (security) return { security };
    const access = this.preview.access();
    return access?.salesRead
      ? { ref, dispatchId: saved?.dispatchId, scope, headers: access.headers }
      : ({ security: 'recordScopeDenied' } as const);
  });
  protected readonly savedLink = computed(() => {
    const { ref, dispatchId, scope } = this.access();
    const dispatch = this.review()?.dispatch;
    return ref && !dispatchId && dispatch && this.api.credentialStillCurrent()
      ? shipmentReviewLink(ref, dispatch.id, scope)
      : null;
  });
  // The sales flow around the shipped line. The page already requires the
  // Sales order read, so the order is always linked; the line status needs
  // Inventory's reservation read. Only a shipped dispatch marks a state.
  private readonly flowQuery = computed(() =>
    this.access().ref ? recordScopeQuery(this.api.grant()) : undefined,
  );
  protected readonly parent = computed(() => {
    const ref = this.access().ref;
    const query = this.flowQuery();
    return ref && query
      ? {
          label: this.t()('salesOrderDetail'),
          route: [salesOrdersRoute, ref.order],
          queryParams: query,
        }
      : undefined;
  });
  protected readonly stages = computed(() => {
    const t = this.t();
    const ref = this.access().ref;
    const query = this.flowQuery();
    const shipped = this.review()?.dispatch?.state === 'shipped';
    const stages: ProcessStage[] = [
      { id: 'quotation', label: t('stageQuotation'), icon: LucideFileText },
      {
        id: 'order',
        label: t('stageOrder'),
        icon: LucideClipboardList,
        ...(ref && query
          ? { route: [salesOrdersRoute, ref.order], queryParams: query }
          : {}),
      },
      {
        id: 'reservation',
        label: t('stageReservation'),
        icon: LucidePackageCheck,
        ...(ref && query && this.api.canReadReservation()
          ? {
              route: [salesOrdersRoute, ref.order, 'reservations', ref.line],
              queryParams: query,
            }
          : {}),
      },
      {
        id: 'shipment',
        label: t('stageShipment'),
        icon: LucideTruck,
        ...(shipped ? { state: 'done' as const } : {}),
      },
    ];
    return stages;
  });
  private readonly retry = signal(0);
  protected readonly review = linkedSignal<
    ReturnType<ShipmentReview['access']>,
    Review | null
  >({
    source: this.access,
    computation: () => null,
  });

  constructor() {
    void inject(BrowserIdentity)
      .configure()
      .then(() => this.configured.set(true));
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      if (!access.ref || !this.api.credentialStillCurrent()) return;
      this.review.set(null);
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { ref, dispatchId, scope, headers } = access;
      const { signal } = controller;
      const publish = (result: Review) => {
        if (
          !signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.review.set(result);
      };
      void ownerRequest(salesDispatchPath(ref), headers, signal, (raw) => {
        const dispatch = decodeSavedDispatch(raw, ref, scope);
        if (dispatchId && dispatch.id !== dispatchId)
          throw new Error('Unverified dispatch identity');
        return dispatch;
      }).then(
        (dispatch) => publish({ dispatch }),
        (error: unknown) => publish({ failure: ownerIssue(error) }),
      );
    });
  }

  protected refresh() {
    this.retry.update((attempt) => attempt + 1);
  }
}

@Component({
  selector: 'erp-shipment-review-guide',
  template: `
    <p>{{ t()('scopeMeaning') }}</p>
    <p>{{ text().shipmentEvidenceHelp }}</p>
    <p>{{ text().shipmentPartialHelp }}</p>
  `,
})
export class ShipmentReviewGuide {
  protected readonly text = inject(ExecutionPreview).texts;
  protected readonly t = inject(Preferences).t;
}
