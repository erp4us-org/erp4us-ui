import {
  Component,
  Injectable,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { RouterLink } from '@angular/router';
import {
  LucideCalendarCheck,
  LucideCheck,
  LucideClipboardList,
  LucideExternalLink,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { BudgetApproval } from './budget-approval';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  decodePurchaseBatch,
  isPurchaseAmount,
  isPurchaseRecordId,
  isPurchaseRevision,
  issuedPurchaseRoute,
  readPurchaseBatch,
  requestPurchaseBatch,
  type PurchaseBatch,
} from './purchase-batch-api';
import { PurchaseBatchEvidence } from './purchase-batch-evidence';
import { recordScopeQuery } from './record-links';
import { supplierConfirmationRoute } from './supplier-confirmation-api';
import { Feedback } from './ui';

interface Access {
  plan: string;
  order: string;
  line: string;
  key: string;
  headers: Record<string, string>;
  control: AbortController;
}
type State =
  | {
      kind:
        | 'checking'
        | 'missing'
        | 'issuing'
        | 'unknown'
        | 'unavailable'
        | 'conflict'
        | 'denied';
    }
  | { kind: 'issued'; batch: PurchaseBatch };

// Keep the command on route reloads in the same verified session. No credentials
// or command state survive sign-out or a full browser reload; GET reopens a
// committed batch after sign-in, and Procurement enforces one batch per plan.
@Injectable({ providedIn: 'root' })
class IssuanceCommands {
  private readonly api = inject(ArticleApi);
  readonly byPlan = computed(() => {
    this.api.credentialGeneration();
    return new Map<string, Map<string, string>>();
  });
}

@Component({
  selector: 'erp-purchase-issuance',
  imports: [
    HlmButtonImports,
    Feedback,
    RouterLink,
    LucideCalendarCheck,
    LucideCheck,
    LucideClipboardList,
    LucideExternalLink,
    LucideRefreshCw,
    LucideX,
    PurchaseBatchEvidence,
  ],
  template: ` <section
    class="purchase-issuance"
    [attr.aria-labelledby]="'purchase-issuance-' + planId()"
  >
    <h3 [id]="'purchase-issuance-' + planId()">
      {{ t()(batch() ? 'purchaseIssued' : 'purchaseIssuance') }}
    </h3>
    <p>{{ t()('purchaseLocalOnly') }}</p>
    <erp-feedback [message]="message() ? t()(message()!) : ''" />

    @if (batch(); as issued) {
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <a
          hlmBtn
          variant="outline"
          [routerLink]="[issuedRoute, issued.plan_id, issued.batch_id]"
          [queryParams]="issuedScope()"
        >
          <svg lucideExternalLink aria-hidden="true"></svg>
          {{ t()('purchaseOpenIssued') }}
        </a>
        <a
          hlmBtn
          variant="outline"
          [routerLink]="confirmationRoute"
          [queryParams]="{ plan: issued.plan_id }"
        >
          <svg lucideCalendarCheck aria-hidden="true"></svg
          >{{ t()('supplierConfirmationEntry') }}
        </a>
      </div>
      <erp-purchase-batch-evidence
        [batch]="issued"
        [confirmationLinks]="true"
      />
    } @else {
      @if (candidate(); as approval) {
        @if (reviewing()) {
          <section [attr.aria-labelledby]="'purchase-review-' + planId()">
            <h4 [id]="'purchase-review-' + planId()">
              {{ t()('purchaseReviewTitle') }}
            </h4>
            <p>
              {{ t()('budgetApprovalBasis') }}: {{ approval.currency }}
              {{ approval.total }} · {{ t()('purchaseTermsVersion') }}:
              {{ approval.terms_revision }} ·
              {{ t()('purchasePolicyVersion') }}: {{ approval.policy_id }} /
              {{ approval.policy_revision }}
            </p>
            <p>{{ t()('purchaseConfirmHelp') }}</p>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <button hlmBtn type="button" (click)="confirm()">
                <svg lucideCheck aria-hidden="true"></svg
                >{{ t()(isRetry() ? 'purchaseRetry' : 'purchaseConfirm') }}
              </button>
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="reviewing.set(false)"
              >
                <svg lucideX aria-hidden="true"></svg
                >{{ t()('purchaseCancelReview') }}
              </button>
            </div>
          </section>
        } @else {
          <button
            hlmBtn
            variant="outline"
            type="button"
            (click)="reviewing.set(true)"
          >
            <svg lucideClipboardList aria-hidden="true"></svg
            >{{ t()(isRetry() ? 'purchaseReviewRetry' : 'purchaseReview') }}
          </button>
        }
      }
      <button
        hlmBtn
        variant="outline"
        type="button"
        (click)="refresh()"
        [disabled]="busy() || !api.freshCredential()"
      >
        <svg lucideRefreshCw aria-hidden="true"></svg
        >{{ t()('purchaseCheckBatch') }}
      </button>
    }
  </section>`,
})
export class PurchaseIssuancePanel {
  // The host can inspect batch state through its view query before Angular
  // binds the references. Until then there is no scoped issuance request.
  readonly planId = input('');
  readonly orderId = input('');
  readonly lineId = input('');
  readonly approval = input<BudgetApproval | null>(null);
  readonly confirmationRoute = supplierConfirmationRoute;
  protected readonly issuedRoute = issuedPurchaseRoute;
  readonly api = inject(ArticleApi);
  readonly t = inject(Preferences).t;
  protected readonly issuedScope = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly commands = inject(IssuanceCommands).byPlan;

  private readonly access = computed<Access | null>(() => {
    const plan = this.planId(),
      order = this.orderId(),
      line = this.lineId();
    const grant = this.api.grant();
    this.api.scopedContext();
    if (
      !grant ||
      !this.api.canReadPurchaseOrders() ||
      !this.api.freshCredential() ||
      ![plan, order, line].every(isPurchaseRecordId)
    )
      return null;
    return {
      plan,
      order,
      line,
      key: `${grant.tenant_id}/${grant.organization_id}/${plan}`,
      headers: this.api.requestHeaders(),
      control: new AbortController(),
    };
  });
  private readonly state = linkedSignal<Access | null, State>({
    source: this.access,
    computation: () => ({ kind: 'checking' }),
  });
  private readonly issueDenied = linkedSignal({
    source: this.access,
    computation: () => false,
  });
  private readonly conflictBasis = linkedSignal<
    Access | null,
    BudgetApproval | null
  >({ source: this.access, computation: () => null });
  readonly batch = computed(() => {
    const state = this.state();
    return state.kind === 'issued' ? state.batch : null;
  });
  readonly busy = computed(() =>
    ['checking', 'issuing'].includes(this.state().kind),
  );
  readonly mayEditDraft = computed(() => this.state().kind === 'missing');
  readonly candidate = computed(() => {
    const access = this.access(),
      approval = this.approval();
    return access &&
      approval?.plan_id === access.plan &&
      approval.state === 'approved' &&
      isPurchaseRecordId(approval.proposal_id) &&
      isPurchaseRecordId(approval.policy_id) &&
      isPurchaseRevision(approval.terms_revision) &&
      isPurchaseRevision(approval.policy_revision) &&
      isPurchaseAmount(approval.total) &&
      this.api.canIssuePurchaseOrders() &&
      !this.issueDenied() &&
      this.state().kind === 'missing' &&
      this.conflictBasis() !== approval
      ? approval
      : null;
  });
  readonly reviewing = linkedSignal({
    source: this.candidate,
    computation: () => false,
  });
  readonly isRetry = computed(() => {
    const access = this.access(),
      approval = this.candidate();
    return (
      !!access &&
      !!approval &&
      this.commands().get(access.key)?.has(this.intentKey(approval)) === true
    );
  });
  readonly message = computed<Message | null>(() => {
    if (!this.api.freshCredential()) return 'purchaseDenied';
    switch (this.state().kind) {
      case 'checking':
      case 'issuing':
        return 'busy';
      case 'denied':
        return 'purchaseDenied';
      case 'unavailable':
        return 'purchaseLookupUnavailable';
      case 'unknown':
        return 'purchaseOutcomeUnknown';
      case 'conflict':
        return 'purchaseIssueConflict';
      case 'missing':
        if (this.issueDenied()) return 'purchaseDenied';
        if (this.conflictBasis() === this.approval() && this.conflictBasis())
          return 'purchaseIssueConflict';
        return this.isRetry() ? 'purchaseRetryHelp' : null;
      case 'issued':
        return null;
    }
  });

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      if (!access) return;
      onCleanup(() => access.control.abort());
      untracked(() => void this.check(access));
    });
  }

  refresh() {
    const access = this.access();
    if (access && !this.busy() && !this.batch()) void this.check(access);
  }

  confirm() {
    const access = this.access(),
      approval = this.candidate();
    if (
      !access ||
      !approval ||
      !this.reviewing() ||
      !this.api.credentialStillCurrent()
    )
      return;
    const map = this.commands();
    const prior = map.get(access.key) ?? new Map<string, string>();
    const key = this.intentKey(approval);
    const command_id = prior.get(key) ?? crypto.randomUUID();
    prior.set(key, command_id);
    map.set(access.key, prior);
    void this.issue(access, approval, command_id);
  }

  private intentKey(approval: BudgetApproval) {
    return `${approval.proposal_id}/${approval.terms_revision}/${approval.policy_id}/${approval.policy_revision}`;
  }

  private isCurrent(access: Access) {
    return (
      !access.control.signal.aborted &&
      access === this.access() &&
      this.api.credentialStillCurrent()
    );
  }

  private async check(access: Access) {
    if (!this.isCurrent(access)) return;
    this.reviewing.set(false);
    this.state.set({ kind: 'checking' });
    const result = await readPurchaseBatch({
      plan: access.plan,
      headers: access.headers,
      signal: access.control.signal,
    });
    if (!this.isCurrent(access)) return;
    if (result.kind === 'denied') this.issueDenied.set(true);
    if (result.kind === 'issued') {
      if (!this.open(access, result.batch))
        this.state.set({ kind: 'unavailable' });
    } else {
      this.state.set(result);
    }
  }

  private async issue(
    access: Access,
    approval: BudgetApproval,
    command_id: string,
  ) {
    this.reviewing.set(false);
    this.state.set({ kind: 'issuing' });
    const { terms_revision, policy_id, policy_revision } = approval;
    try {
      const response = await requestPurchaseBatch(
        {
          plan: access.plan,
          headers: access.headers,
          signal: access.control.signal,
        },
        JSON.stringify({
          command_id,
          terms_revision,
          policy_id,
          policy_revision,
        }),
      );
      if (!this.isCurrent(access)) return;
      if (response.status === 200 || response.status === 201) {
        const batch = await decodePurchaseBatch(response, access.plan);
        if (this.isCurrent(access) && !this.open(access, batch, approval))
          this.state.set({ kind: 'unknown' });
      } else if (response.status === 401 || response.status === 403) {
        this.issueDenied.set(true);
        this.state.set({ kind: 'denied' });
      } else if ([400, 404, 409].includes(response.status)) {
        this.conflictBasis.set(approval);
        this.state.set({ kind: 'conflict' });
      } else this.state.set({ kind: 'unknown' });
    } catch {
      if (this.isCurrent(access)) this.state.set({ kind: 'unknown' });
    }
  }

  private open(
    access: Access,
    batch: PurchaseBatch,
    approval?: BudgetApproval,
  ) {
    if (
      batch.order_id !== access.order ||
      batch.line_id !== access.line ||
      (approval &&
        (batch.proposal_id !== approval.proposal_id ||
          batch.terms_revision !== approval.terms_revision ||
          batch.policy_id !== approval.policy_id ||
          batch.policy_revision !== approval.policy_revision ||
          batch.total !== approval.total))
    )
      return false;
    this.commands().delete(access.key);
    this.state.set({ kind: 'issued', batch });
    return true;
  }
}
