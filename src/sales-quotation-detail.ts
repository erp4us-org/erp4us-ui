import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { partnerRead, partnersRoute } from './partner-api';
import {
  LucideCheck,
  LucideClipboardList,
  LucideFileText,
  LucideFiles,
  LucideList,
  LucidePencil,
  LucideRefreshCw,
  LucideSend,
  LucideShoppingCart,
  LucideUserCheck,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { statuses, Values } from './values';
import { ProcessStrip } from './process-strip';
import { salesProcess } from './process-stages';
import { RecordLayout } from './record-layout';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { QuotationOfferForm } from './quotation-offer-form';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { salesOrdersRoute } from './sales-api';
import {
  convertQuotation,
  decideQuotation,
  issueQuotation,
  quotationGrants,
  readQuotationPdf,
  quotationOpen,
  readQuotation,
  salesQuotationsRoute,
  updateQuotation,
  type Quotation,
  type QuotationCommand,
  type QuotationLine,
  type QuotationOfferInput,
  type QuotationRead,
} from './sales-quotation-api';
import { quotationValidity } from './sales-quotations';
import { openPdfBlob } from './owner-pdf';
import { Feedback, PageHeading, Section, StatusLabel } from './ui';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';

type Pending = 'issue' | 'accept' | 'decline' | 'convert' | null;

@Component({
  imports: [
    BusinessDocuments,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    LucideCheck,
    LucideFileText,
    LucidePencil,
    LucideRefreshCw,
    LucideSend,
    LucideShoppingCart,
    LucideX,
    PageHeading,
    ProcessStrip,
    QuotationOfferForm,
    ReactiveFormsModule,
    RecordLayout,
    RouterLink,
    Section,
    StatusLabel,
    RecordCell,
    RecordList,
    TaskNavigator,
  ],
  template: `
    <erp-page-heading
      [title]="reference()"
      [description]="
        quotation()?.offer?.customer?.name ?? t()('quotationDetailIntro')
      "
    />
    <erp-process-strip
      [label]="t()('quotationNavigation')"
      [parent]="parent()"
      [stages]="stages()"
      current="quotation"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
      @if (status === 'quotationUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="retryRead()">
          <svg lucideRefreshCw aria-hidden="true"></svg>
          {{ t()('quotationRetry') }}
        </button>
      }
    }
    @if (quotation(); as saved) {
      <erp-record-layout>
        <erp-task-navigator
          aside
          id="quotation-tasks"
          [label]="t()('recordTasks')"
          [tasks]="tasks()"
          [current]="nextTask()"
          [expanded]="wide()"
        />
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
          id="quotation-offer"
          aria-labelledby="quotation-status"
        >
          <h2
            id="quotation-status"
            class="mt-0 mb-3 text-base font-semibold flex items-center gap-2"
          >
            {{ t()('salesOrderStatus') }}:
            <erp-status-label [tone]="quotations[saved.status].tone">{{
              t()(quotations[saved.status].label)
            }}</erp-status-label>
          </h2>
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('customer') }}</dt>
            <dd>
              @if (partnerScope(); as partnerQuery) {
                <a
                  [routerLink]="[partnersRoute, saved.offer.customer.id]"
                  [queryParams]="partnerQuery"
                  ><bdi>{{ saved.offer.customer.name }}</bdi></a
                >
              } @else {
                <bdi>{{ saved.offer.customer.name }}</bdi>
              }
              ·
              <bdi class="font-mono text-muted-foreground">{{
                saved.offer.customer.code
              }}</bdi>
            </dd>
            <dt>{{ t()('quotationTotal') }}</dt>
            <dd>
              {{ format().money(saved.offer.total, saved.offer.currency) }}
            </dd>
            <dt>{{ t()('quotationValidUntil') }}</dt>
            <dd>
              @if (saved.issuance) {
                <time [attr.datetime]="saved.issuance.validUntil">{{
                  validity(saved.issuance.validUntil)
                }}</time>
              } @else {
                {{ t()('quotationValidityOnIssue') }}
              }
            </dd>
          </dl>
          @if (saved.status === 'draft') {
            <p class="mt-3 mb-0 text-muted-foreground">
              {{ t()('quotationDraftNote') }}
            </p>
          }
          @if (saved.status === 'expired') {
            <p class="mt-3 mb-0 text-muted-foreground">
              {{ t()('quotationExpiredNote') }}
            </p>
          }
          @if (saved.issuance) {
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="openPdf(saved)"
                [disabled]="pdfBusy()"
              >
                <svg lucideFileText aria-hidden="true"></svg
                >{{ t()('quotationOpenPdf') }}
              </button>
            </div>
            <erp-feedback
              [tone]="pdfMessage() === 'busy' ? 'neutral' : 'error'"
              [message]="pdfMessage() ? t()(pdfMessage()!) : ''"
            />
          }
        </section>
        <section
          class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground"
          aria-labelledby="quotation-lines"
        >
          <h2 id="quotation-lines" class="mt-0 mb-3 text-base font-semibold">
            {{ t()('quotationLines') }}
          </h2>
          <erp-record-list
            [caption]="t()('quotationLines')"
            [hideCaption]="true"
            [columns]="lineColumns()"
            [rows]="saved.offer.lines"
            [key]="lineKey"
          >
            <ng-template erpCell="product" let-line>
              {{ line.name }}
              <span class="block font-mono text-xs text-muted-foreground"
                >{{ line.sku
                }}{{
                  line.product_revision ? ' / ' + line.product_revision : ''
                }}</span
              >
            </ng-template>
          </erp-record-list>
          <dl
            class="mt-3 mb-0 ml-auto grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-end"
          >
            @if (saved.offer.discount || saved.offer.lines.length > 1) {
              <dt>{{ t()('quotationSubtotal') }}</dt>
              <dd>
                {{ format().money(saved.offer.subtotal, saved.offer.currency) }}
              </dd>
            }
            @if (saved.offer.discount; as discount) {
              <dt>
                {{ t()('quotationDocumentDiscount') }}
                ({{ format().percent(discount.percent) }})
              </dt>
              <dd>
                − {{ format().money(discount.amount, saved.offer.currency) }}
              </dd>
            }
            <dt>{{ t()('quotationTotal') }}</dt>
            <dd class="font-semibold">
              {{ format().money(saved.offer.total, saved.offer.currency) }}
            </dd>
          </dl>
        </section>

        @if (actionMessage(); as notice) {
          <erp-feedback
            [tone]="notice === 'busy' ? 'neutral' : 'error'"
            [message]="t()(notice)"
          />
          @if (notice === 'quotationStale') {
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="retryRead()"
            >
              <svg lucideRefreshCw aria-hidden="true"></svg>
              {{ t()('quotationReload') }}
            </button>
          }
        }

        @if (editing()) {
          <erp-quotation-offer-form
            headingId="quotation-edit"
            [title]="t()('quotationEdit')"
            [submitLabel]="t()('quotationSaveChanges')"
            [initial]="saved.offer"
            [busy]="busy()"
            [status]="formMessage()"
            (submitted)="update(saved, $event)"
            (cancelled)="editing.set(false)"
          />
        } @else if (actions(); as allowed) {
          @if (allowed.length) {
            <erp-section id="quotation-next" [title]="t()('quotationNextStep')">
              @switch (pending()) {
                @case ('issue') {
                  <form
                    class="grid max-w-xl gap-2"
                    [formGroup]="issueForm"
                    (ngSubmit)="issue(saved)"
                  >
                    <label hlmLabel for="quotation-valid-through">{{
                      t()('quotationValidThrough')
                    }}</label>
                    <input
                      hlmInput
                      class="w-auto"
                      id="quotation-valid-through"
                      type="date"
                      formControlName="validThrough"
                      [min]="today()"
                      aria-describedby="quotation-valid-through-help"
                    />
                    <small
                      id="quotation-valid-through-help"
                      class="text-muted-foreground"
                      >{{ t()('quotationValidThroughHelp') }}</small
                    >
                    <p class="my-1">{{ t()('quotationIssueNote') }}</p>
                    <div class="flex flex-wrap gap-2">
                      <button hlmBtn type="submit" [disabled]="busy()">
                        <svg lucideSend aria-hidden="true"></svg
                        >{{ t()('quotationIssueConfirm') }}
                      </button>
                      <button
                        hlmBtn
                        variant="ghost"
                        type="button"
                        (click)="pending.set(null)"
                        [disabled]="busy()"
                      >
                        <svg lucideX aria-hidden="true"></svg
                        >{{ t()('cancel') }}
                      </button>
                    </div>
                  </form>
                }
                @case ('accept') {
                  <p class="mt-0 mb-3">{{ t()('quotationAcceptNote') }}</p>
                  <div class="flex flex-wrap gap-2">
                    <button
                      hlmBtn
                      type="button"
                      (click)="decide(saved, 'accept')"
                      [disabled]="busy()"
                    >
                      <svg lucideCheck aria-hidden="true"></svg
                      >{{ t()('quotationAcceptConfirm') }}
                    </button>
                    <button
                      hlmBtn
                      variant="ghost"
                      type="button"
                      (click)="pending.set(null)"
                      [disabled]="busy()"
                    >
                      <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
                    </button>
                  </div>
                }
                @case ('decline') {
                  <p class="mt-0 mb-3">{{ t()('quotationDeclineNote') }}</p>
                  <div class="flex flex-wrap gap-2">
                    <button
                      hlmBtn
                      type="button"
                      (click)="decide(saved, 'decline')"
                      [disabled]="busy()"
                    >
                      <svg lucideX aria-hidden="true"></svg
                      >{{ t()('quotationDeclineConfirm') }}
                    </button>
                    <button
                      hlmBtn
                      variant="ghost"
                      type="button"
                      (click)="pending.set(null)"
                      [disabled]="busy()"
                    >
                      {{ t()('cancel') }}
                    </button>
                  </div>
                }
                @case ('convert') {
                  <p class="mt-0 mb-3">{{ t()('quotationConvertNote') }}</p>
                  <label hlmLabel class="mb-3 grid justify-items-start gap-2">
                    {{ t()('quotationConvertDeliveryDate') }}
                    <input
                      hlmInput
                      class="w-auto"
                      type="date"
                      [formControl]="deliveryDate"
                      [min]="today()"
                    />
                  </label>
                  <div class="flex flex-wrap gap-2">
                    <button
                      hlmBtn
                      type="button"
                      (click)="convert(saved)"
                      [disabled]="busy()"
                    >
                      <svg lucideShoppingCart aria-hidden="true"></svg
                      >{{ t()('quotationConvertConfirm') }}
                    </button>
                    <button
                      hlmBtn
                      variant="ghost"
                      type="button"
                      (click)="pending.set(null)"
                      [disabled]="busy()"
                    >
                      <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
                    </button>
                  </div>
                }
                @default {
                  <div class="flex flex-wrap gap-2">
                    @for (action of allowed; track action) {
                      @switch (action) {
                        @case ('edit') {
                          <button
                            hlmBtn
                            variant="outline"
                            type="button"
                            (click)="startEdit()"
                          >
                            <svg lucidePencil aria-hidden="true"></svg
                            >{{ t()('quotationEdit') }}
                          </button>
                        }
                        @case ('issue') {
                          <button
                            hlmBtn
                            type="button"
                            (click)="pending.set('issue')"
                          >
                            <svg lucideSend aria-hidden="true"></svg
                            >{{ t()('quotationIssue') }}
                          </button>
                        }
                        @case ('accept') {
                          <button
                            hlmBtn
                            type="button"
                            (click)="pending.set('accept')"
                          >
                            <svg lucideCheck aria-hidden="true"></svg
                            >{{ t()('quotationAccept') }}
                          </button>
                        }
                        @case ('decline') {
                          <button
                            hlmBtn
                            variant="outline"
                            type="button"
                            (click)="pending.set('decline')"
                          >
                            <svg lucideX aria-hidden="true"></svg
                            >{{ t()('quotationDecline') }}
                          </button>
                        }
                        @case ('convert') {
                          <button
                            hlmBtn
                            type="button"
                            (click)="pending.set('convert')"
                          >
                            <svg lucideShoppingCart aria-hidden="true"></svg
                            >{{ t()('quotationConvert') }}
                          </button>
                        }
                      }
                    }
                  </div>
                }
              }
            </erp-section>
          }
        }

        <erp-section id="quotation-evidence" [title]="t()('quotationEvidence')">
          <dl
            class="m-0 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
          >
            <dt>{{ t()('quotationRevision') }}</dt>
            <dd>{{ saved.revision }}</dd>
            <dt>{{ t()('quotationCreated') }}</dt>
            <dd>
              <time [attr.datetime]="saved.createdAt">{{
                format().instant(saved.createdAt)
              }}</time>
            </dd>
            <dt>{{ t()('quotationUpdated') }}</dt>
            <dd>
              <time [attr.datetime]="saved.updatedAt">{{
                format().instant(saved.updatedAt)
              }}</time>
            </dd>
            @if (saved.issuance; as issued) {
              <dt>{{ t()('quotationIssued') }}</dt>
              <dd>
                <time [attr.datetime]="issued.issuedAt">{{
                  format().instant(issued.issuedAt)
                }}</time>
                · {{ t()('quotationRevision') }} {{ issued.revision }} ·
                {{ actor(issued.issuedBy) }}
              </dd>
            }
            @if (saved.decision; as decision) {
              <dt>
                {{
                  t()(
                    decision.outcome === 'accepted'
                      ? 'quotationAcceptedAt'
                      : 'quotationDeclinedAt'
                  )
                }}
              </dt>
              <dd>
                <time [attr.datetime]="decision.decidedAt">{{
                  format().instant(decision.decidedAt)
                }}</time>
                · {{ t()('quotationRevision') }} {{ decision.revision }} ·
                {{ actor(decision.recordedBy) }}
              </dd>
            }
            @if (saved.conversion; as conversion) {
              <dt>{{ t()('quotationConvertedAt') }}</dt>
              <dd>
                <time [attr.datetime]="conversion.convertedAt">{{
                  format().instant(conversion.convertedAt)
                }}</time>
                · {{ actor(conversion.convertedBy) }}
                @if (canReadOrders()) {
                  ·
                  <a
                    [routerLink]="[ordersRoute, conversion.orderId]"
                    [queryParams]="scopeQuery()"
                    >{{ t()('quotationOpenOrder') }}</a
                  >
                }
              </dd>
            }
          </dl>
          <p class="mt-3 mb-0 text-muted-foreground">
            {{ t()('quotationNoDelivery') }}
          </p>
        </erp-section>
        <details class="text-sm [overflow-wrap:anywhere]">
          <summary class="w-fit cursor-pointer text-muted-foreground">
            {{ t()('quotationId') }}
          </summary>
          <p>
            <code>{{ saved.id }}</code>
          </p>
        </details>
        @if (canReadDocuments()) {
          <erp-business-documents
            id="quotation-documents"
            kind="sales-quotation"
            [entityId]="saved.id"
            [scope]="documentScope()"
          />
        }
      </erp-record-layout>
    }
  `,
})
export class SalesQuotationDetail {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly quotations = statuses.quotation;
  protected readonly ordersRoute = salesOrdersRoute;
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  protected readonly canReadDocuments = computed(() =>
    this.has(documentReadGrant),
  );
  protected readonly canReadOrders = computed(() => this.api.canReadSales());
  protected readonly partnersRoute = partnersRoute;
  // The customer opens as a partner record only for partner readers.
  protected readonly partnerScope = computed(() =>
    this.api.grant()?.permissions.includes(partnerRead)
      ? this.scopeQuery()
      : undefined,
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly route = inject(ActivatedRoute);
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const id = this.path()[2]?.path;
    const scope = this.scope();
    if (
      !id ||
      !isArticleId(id) ||
      !scope ||
      scope === 'invalid' ||
      this.path().some((segment) => Object.keys(segment.parameters).length > 0)
    )
      return { error: 'recordScopeDenied' } as const;
    if (!this.api.freshCredential())
      return { error: 'quotationSignIn' } as const;
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      quotationGrants.read,
    );
    if (error) return { error };
    return { id: id.toLowerCase(), context: this.api.scopedContext() };
  });
  private readonly retry = signal(0);
  private readonly result = linkedSignal<
    ReturnType<SalesQuotationDetail['access']>,
    QuotationRead | null
  >({ source: this.access, computation: () => null });
  protected readonly quotation = computed(() => {
    const result = this.result();
    return result?.kind === 'found' ? result.quotation : null;
  });
  protected readonly editing = signal(false);
  protected readonly pending = signal<Pending>(null);
  protected readonly busy = signal(false);
  protected readonly actionMessage = signal<Message | null>(null);
  protected readonly formMessage = signal<Message | null>(null);
  protected readonly pdfBusy = signal(false);
  protected readonly pdfMessage = signal<Message | null>(null);
  protected readonly issueForm = new FormGroup({
    validThrough: new FormControl('', { nonNullable: true }),
  });
  // Optional requested delivery date for the order (erp4us#657).
  protected readonly deliveryDate = new FormControl('', { nonNullable: true });
  private conversionIds?: { key: string; command: string; order: string };
  private controller?: AbortController;
  private readonly now = signal(Date.now());
  protected readonly actions = computed(() => {
    const saved = this.quotation();
    if (!saved || this.busy()) return [];
    const writeDraft =
      this.has(quotationGrants.draft) &&
      this.api.canReadPartners() &&
      this.api.canPlan();
    const actions: ('edit' | NonNullable<Pending>)[] = [];
    if (saved.status === 'draft') {
      if (writeDraft) actions.push('edit');
      if (this.has(quotationGrants.issue)) actions.push('issue');
    }
    if (quotationOpen(saved, this.now()) && this.has(quotationGrants.decide))
      actions.push('accept', 'decline');
    if (
      saved.status === 'accepted' &&
      !saved.conversion &&
      this.has(quotationGrants.convert) &&
      this.has(quotationGrants.orderDraft)
    )
      actions.push('convert');
    return actions;
  });
  protected readonly parent = computed(() => ({
    label: this.t()('salesQuotations'),
    route: [salesQuotationsRoute],
    queryParams: this.scopeQuery(),
  }));
  // The sales flow this quotation starts. Progress comes from Sales: the
  // quotation's status and its recorded conversion, never from page visits.
  protected readonly stages = computed(() => {
    const t = this.t();
    const saved = this.quotation();
    const scope = this.scopeQuery();
    const order = saved?.conversion;
    return salesProcess(t, {
      quotation: {
        state:
          saved?.status === 'accepted'
            ? 'done'
            : saved?.status === 'declined' || saved?.status === 'expired'
              ? 'blocked'
              : saved
                ? 'current'
                : undefined,
      },
      order: {
        link:
          order && scope && this.canReadOrders()
            ? { route: [salesOrdersRoute, order.orderId], queryParams: scope }
            : null,
        state: order ? 'current' : saved ? 'unavailable' : undefined,
      },
    });
  });
  // The current position is the first task the owner reports as open.
  protected readonly nextTask = computed(
    () => this.tasks().find((task) => task.state === 'open')?.id,
  );
  protected readonly tasks = computed(() => {
    const t = this.t();
    const saved = this.quotation();
    if (!saved) return [];
    const issued = !!saved.issuance;
    const open = quotationOpen(saved, this.now());
    const tasks: WorkTask[] = [
      {
        id: 'offer',
        label: t('taskOffer'),
        icon: LucideFileText,
        fragment: 'quotation-offer',
        state: issued ? 'done' : 'open',
      },
      {
        id: 'issue',
        label: t('taskIssue'),
        icon: LucideSend,
        fragment: issued ? 'quotation-evidence' : 'quotation-next',
        state: issued ? 'done' : 'open',
      },
      {
        id: 'decision',
        label: t('taskDecision'),
        icon: LucideUserCheck,
        fragment:
          saved.decision || !open ? 'quotation-evidence' : 'quotation-next',
        state: saved.decision
          ? 'done'
          : open
            ? 'open'
            : saved.status === 'expired'
              ? 'blocked'
              : 'unavailable',
      },
      {
        id: 'order',
        label: t('taskOrderDraft'),
        icon: LucideClipboardList,
        fragment: saved.conversion ? 'quotation-evidence' : 'quotation-next',
        state: saved.conversion
          ? 'done'
          : saved.status === 'accepted'
            ? 'open'
            : 'unavailable',
      },
    ];
    if (this.canReadDocuments())
      tasks.push({
        id: 'documents',
        label: t('taskDocuments'),
        icon: LucideFiles,
        fragment: 'quotation-documents',
        state: 'optional',
      });
    return tasks;
  });
  // The task list starts open beside the work and collapsed on phones.
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  protected readonly reference = computed(() => {
    const saved = this.quotation();
    if (!saved) return this.t()('quotation');
    return saved.issuance?.number ?? this.t()('quotationUnnumbered');
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.access().error;
    if (error) return error;
    switch (this.result()?.kind) {
      case 'found':
        return null;
      case 'denied':
        return 'quotationReadRequired';
      case 'missing':
        return 'quotationMissing';
      case 'unavailable':
        return 'quotationUnavailable';
      default:
        return 'busy';
    }
  });
  protected readonly format = inject(Values).format;
  protected readonly lineKey = (line: QuotationLine) =>
    String(this.quotation()?.offer.lines.indexOf(line));
  protected readonly lineColumns = computed(
    (): RecordColumn<QuotationLine>[] => {
      const t = this.t();
      const format = this.format();
      const saved = this.quotation();
      const currency = saved?.offer.currency;
      return [
        { key: 'product', label: t('quotationLineProduct'), header: true },
        {
          key: 'pieces',
          label: t('planningPieces'),
          numeric: true,
          value: (line) => format.quantity(line.pieces, line.unit),
        },
        {
          key: 'price',
          label: t('salesUnitPrice'),
          numeric: true,
          value: (line) =>
            format.unitPrice(line.unit_price, line.price_per, 'EA', currency),
        },
        ...(saved && this.hasLineDiscount(saved)
          ? [
              {
                key: 'discount',
                label: t('quotationLineDiscount'),
                numeric: true,
                value: (line: QuotationLine) =>
                  line.discount_percent === null
                    ? '–'
                    : format.percent(line.discount_percent),
              },
            ]
          : []),
        {
          key: 'net',
          label: t('quotationLineNet'),
          numeric: true,
          value: (line) => format.money(line.net, currency),
        },
      ];
    },
  );

  constructor() {
    effect((onCleanup) => {
      const access = this.access();
      this.retry();
      this.editing.set(false);
      this.pending.set(null);
      this.actionMessage.set(null);
      if (!access.id || !this.api.credentialStillCurrent()) return;
      this.result.set(null);
      const controller = new AbortController();
      this.controller = controller;
      onCleanup(() => controller.abort());
      void readQuotation(
        access.id,
        this.api.requestHeaders(),
        controller.signal,
      ).then((result) => {
        if (!controller.signal.aborted && this.access() === access) {
          this.now.set(Date.now());
          this.result.set(result);
        }
      });
    });
  }

  protected hasLineDiscount(quotation: Quotation) {
    return quotation.offer.lines.some((line) => line.discount_percent !== null);
  }

  protected validity(value: string) {
    return quotationValidity(
      value,
      this.preferences.locale(),
      this.t()('quotationThrough'),
    );
  }

  protected today() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }

  // Recorded actor IDs are evidence; the session only names the current actor.
  protected actor(id: string) {
    return id === this.api.actorId()
      ? this.t()('quotationByYou')
      : this.t()('quotationByOtherActor');
  }

  protected retryRead() {
    this.retry.update((attempt) => attempt + 1);
  }

  protected startEdit() {
    this.formMessage.set(null);
    this.actionMessage.set(null);
    this.editing.set(true);
  }

  private async run(
    action: (signal: AbortSignal) => Promise<QuotationCommand>,
    target: 'form' | 'action',
  ) {
    const controller = this.controller;
    if (!controller || this.busy()) return;
    const report = target === 'form' ? this.formMessage : this.actionMessage;
    this.busy.set(true);
    report.set('busy');
    const result = await action(controller.signal);
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'saved') {
      report.set(null);
      this.editing.set(false);
      this.pending.set(null);
      this.now.set(Date.now());
      this.result.set({ kind: 'found', quotation: result.quotation });
      return;
    }
    report.set(this.failure(result.kind));
  }

  private failure(
    kind: 'missing' | 'conflict' | 'invalid' | 'denied' | 'unavailable',
  ): Message {
    switch (kind) {
      case 'conflict':
        return 'quotationStale';
      case 'invalid':
        return 'quotationInvalid';
      case 'denied':
        return 'quotationWriteDenied';
      case 'missing':
        return 'quotationMissing';
      default:
        return 'unavailable';
    }
  }

  protected update(saved: Quotation, offer: QuotationOfferInput) {
    void this.run(
      (signal) =>
        updateQuotation(saved, offer, this.api.requestHeaders(), signal),
      'form',
    );
  }

  protected issue(saved: Quotation) {
    const day = this.issueForm.controls.validThrough.value;
    const [year, month, date] = day.split('-').map(Number);
    // Valid through the chosen local day: Sales stores the exclusive cutoff.
    const cutoff = year ? new Date(year, month - 1, date + 1) : null;
    if (
      !cutoff ||
      Number.isNaN(cutoff.getTime()) ||
      cutoff.getTime() <= Date.now()
    ) {
      this.actionMessage.set('quotationValidityInvalid');
      return;
    }
    void this.run(
      (signal) =>
        issueQuotation(
          saved,
          cutoff.toISOString(),
          this.api.requestHeaders(),
          signal,
        ),
      'action',
    ).then(() => {
      if (this.actionMessage() === 'quotationInvalid')
        this.actionMessage.set('quotationValidityInvalid');
    });
  }

  protected decide(saved: Quotation, outcome: 'accept' | 'decline') {
    void this.run(
      (signal) =>
        decideQuotation(saved, outcome, this.api.requestHeaders(), signal),
      'action',
    );
  }

  protected async convert(saved: Quotation) {
    const controller = this.controller;
    if (!controller || this.busy()) return;
    const date = this.deliveryDate.value;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.actionMessage.set('quotationConvertRefused');
      return;
    }
    // Keep the IDs for this reviewed revision and date so a retry recovers
    // the draft; Sales requires a retry to repeat the delivery date.
    const key = `${saved.id}:${saved.revision}:${date}`;
    if (this.conversionIds?.key !== key)
      this.conversionIds = {
        key,
        command: crypto.randomUUID(),
        order: crypto.randomUUID(),
      };
    this.busy.set(true);
    this.actionMessage.set('busy');
    const result = await convertQuotation(
      saved,
      { ...this.conversionIds, deliveryDate: date || undefined },
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'converted') {
      this.actionMessage.set(null);
      this.pending.set(null);
      this.retryRead();
      return;
    }
    if (result.kind === 'conflict') this.conversionIds = undefined;
    this.actionMessage.set(
      result.kind === 'invalid'
        ? 'quotationConvertRefused'
        : this.failure(result.kind),
    );
  }

  // The PDF is read with the session's credentials and shown from memory;
  // the Workspace neither stores it nor attaches it to Documents.
  protected async openPdf(saved: Quotation) {
    const controller = this.controller;
    if (!controller || this.pdfBusy()) return;
    this.pdfBusy.set(true);
    this.pdfMessage.set('busy');
    const result = await readQuotationPdf(
      saved,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.pdfBusy.set(false);
    if (result.kind !== 'ready') {
      this.pdfMessage.set(
        result.kind === 'denied'
          ? 'quotationReadRequired'
          : result.kind === 'draft'
            ? 'quotationPdfDraft'
            : result.kind === 'missing'
              ? 'quotationMissing'
              : 'quotationPdfUnavailable',
      );
      return;
    }
    this.pdfMessage.set(null);
    openPdfBlob(result.pdf);
  }
}
