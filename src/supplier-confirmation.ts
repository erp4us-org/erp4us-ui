import { ActionIcon } from './action-icon';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { DeliveryReliability } from './delivery-reliability';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Values } from './values';
import { receiptId } from './purchase-receipt-api';
import {
  applySupplierConfirmation,
  boundedConfirmationExcerpt,
  type ConfirmationCommand,
  ConfirmationFailure,
  confirmationFieldValidators,
  confirmationPath,
  type ConfirmationPreview,
  type ConfirmationResult,
  type EvidenceField,
  InvalidConfirmationEvidence,
  type DeliveryReliabilityMode,
  previewSupplierConfirmation,
  supplierConfirmationWrite,
  verifySupplierConfirmation,
} from './supplier-confirmation-api';
import { Feedback, PageHeading } from './ui';
import { purchaseProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import {
  purchaseDirectoryRoute,
  readPurchaseDirectory,
} from './purchase-directory-api';
import { recordScopeQuery } from './record-links';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type EvidenceMode = 'paste' | 'direct';

interface Review {
  plan: string;
  mode: EvidenceMode;
  excerpt: string;
  preview: ConfirmationPreview;
}

interface PendingCommand {
  plan: string;
  lineId: string;
  path: string;
  body: ConfirmationCommand;
  previousDate: string | null;
}

@Component({
  imports: [
    ActionIcon,
    HlmTextareaImports,
    HlmInputImports,
    HlmButtonImports,
    PageHeading,
    Feedback,
    DeliveryReliability,
    ProcessStrip,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './supplier-confirmation.html',
  styleUrl: './procurement-review.css',
  styles: `
    .line-context {
      margin-block: 0 var(--space-3);
    }
    .line-context .ordered {
      font-weight: 400;
      color: var(--muted);
    }
    textarea {
      display: block;
      width: 100%;
      resize: vertical;
      border: var(--border-width) solid var(--edge-strong);
      border-radius: var(--radius-sm);
      padding: var(--space-3);
      background: var(--surface);
      color: var(--ink);
      font: inherit;
    }
    pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    select {
      max-inline-size: 100%;
    }
    .confirmation-comparison {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    }
    .confirmation-references {
      display: grid;
      gap: var(--space-2);
    }
  `,
})
export class SupplierConfirmation {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly injector = inject(Injector);
  private readonly preferences = inject(Preferences);
  readonly t = this.preferences.t;

  // Procurement records only the actor ID; the session names only the
  // current actor.
  recordedBy(id: string) {
    return id.toLowerCase() === this.api.actorId()?.toLowerCase()
      ? this.t()('recordedByYou')
      : this.t()('recordedByOther');
  }
  protected readonly format = inject(Values).format;
  private readonly route = inject(ActivatedRoute);
  readonly form = new FormGroup({
    plan: new FormControl('', { nonNullable: true }),
    mode: new FormControl<EvidenceMode>('paste', { nonNullable: true }),
    excerpt: new FormControl('', { nonNullable: true }),
    direct: new FormGroup({
      supplier_code: new FormControl('', { nonNullable: true }),
      purchase_order_id: new FormControl('', { nonNullable: true }),
      purchase_line_id: new FormControl('', { nonNullable: true }),
      proposed_pieces: new FormControl('', { nonNullable: true }),
      proposed_delivery_date: new FormControl('', { nonNullable: true }),
    }),
  });
  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  // Need → Purchase order → Confirmation → Goods receipt; the purchase order
  // links once this form names an exact one.
  readonly stages = computed(() => {
    const order = this.formValue().direct?.purchase_order_id?.trim() ?? '';
    const scope = recordScopeQuery(this.context().grant);
    return purchaseProcess(this.t(), {
      'purchase-order': {
        link:
          receiptId(order) && scope && this.api.canReadPurchaseOrders()
            ? { route: [purchaseDirectoryRoute, order], queryParams: scope }
            : null,
      },
    });
  });
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    grant: this.api.freshCredential() ? this.api.grant() : undefined,
  }));
  readonly scope = computed(() => {
    const grant = this.context().grant;
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly canRead = computed(
    () => !!this.context().grant && this.api.canReadPurchaseOrders(),
  );
  readonly canWrite = computed(
    () =>
      this.canRead() &&
      !!this.context().grant?.permissions.includes(supplierConfirmationWrite),
  );
  readonly review = signal<Review | null>(null);
  readonly result = signal<
    (Pick<PendingCommand, 'plan' | 'lineId'> & ConfirmationResult) | null
  >(null);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly commitmentMode = computed<DeliveryReliabilityMode | null>(() => {
    if (
      !this.canRead() ||
      this.busy() ||
      this.uncertain() ||
      this.context() !== this.reviewContext
    )
      return null;
    if (
      this.identity.purchaseReceiptTiming() &&
      this.api.canReadReceiptAllocation() &&
      this.api.canDiscoverReceiptSource()
    )
      return 'joined';
    return this.identity.deliveryReliabilityFixture() ? 'fixture' : null;
  });
  readonly notice = signal<Message | null>(null);
  readonly invalidDirectField = signal<EvidenceField | null>(null);
  readonly conflict = computed(
    () => this.notice() === 'supplierConfirmationConflict',
  );
  // The purchase order line comes from its link; nobody types its IDs.
  protected readonly purchaseOrdersRoute = purchaseDirectoryRoute;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.context().grant),
  );
  readonly target = signal<{
    plan: string;
    order: string;
    line: string;
  } | null>(null);
  // What the linked line is about, from the purchase order itself.
  readonly lineContext = signal<{
    number: string | null;
    sku: string;
    supplier: string;
    ordered: string;
  } | null>(null);
  private lineRead?: AbortController;
  readonly excerptInput =
    viewChild.required<ElementRef<HTMLTextAreaElement>>('excerptInput');
  private readonly directInputs =
    viewChildren<ElementRef<HTMLInputElement>>('directInput');
  private readonly outcomeHeading =
    viewChild<ElementRef<HTMLElement>>('outcomeHeading');
  private reviewContext?: ReturnType<typeof this.context>;
  private pendingRequest?: AbortController;
  private pendingCommand?: PendingCommand;

  private readonly referenceFields = [
    { key: 'supplier_code', label: 'supplier' },
    { key: 'purchase_order_id', label: 'supplierConfirmationOrder' },
    { key: 'purchase_line_id', label: 'supplierConfirmationLine' },
  ] as const satisfies ReadonlyArray<{ key: EvidenceField; label: Message }>;
  readonly fields: ReadonlyArray<{ key: EvidenceField; label: Message }> = [
    ...this.referenceFields,
    { key: 'proposed_pieces', label: 'supplierConfirmationProposedPieces' },
    {
      key: 'proposed_delivery_date',
      label: 'supplierConfirmationProposedDate',
    },
  ];
  readonly enteredFields = this.fields.filter(
    ({ key }) => key !== 'purchase_order_id' && key !== 'purchase_line_id',
  );
  readonly directLabels: Partial<Record<EvidenceField, Message>> = {
    supplier_code: 'supplierConfirmationSupplierCode',
    proposed_pieces: 'supplierConfirmationEnteredPieces',
  };
  readonly fieldStatus = {
    missing: 'supplierConfirmationMissing',
    ambiguous: 'supplierConfirmationAmbiguous',
    invalid: 'supplierConfirmationInvalid',
  } satisfies Record<string, Message>;

  readonly referenceGaps = computed(() => {
    const fields = this.review()?.preview.fields;
    if (!fields) return [];
    return this.referenceFields.flatMap(({ key, label }) => {
      const evidence = fields[key];
      return evidence.status === 'extracted' ? [] : [{ key, label, evidence }];
    });
  });

  readonly reviewGap = computed<Message | null>(() => {
    const review = this.review();
    if (!review) return null;
    const { resolution, fields, unrecognizedLines } = review.preview;
    if (resolution.status === 'no_match') return 'supplierConfirmationNoMatch';
    if (resolution.status === 'matched' && resolution.quantity_differs)
      return 'supplierConfirmationMismatch';
    if (
      unrecognizedLines.length ||
      Object.values(fields).some((field) => field.status !== 'extracted')
    )
      return 'supplierConfirmationIncomplete';
    if (!this.canWrite()) return 'supplierConfirmationReadOnly';
    return null;
  });

  readonly dateDifference = computed(() => {
    const preview = this.review()?.preview;
    const resolution = preview?.resolution;
    const requested =
      resolution?.status === 'matched'
        ? resolution.current.requested_delivery?.date
        : undefined;
    const proposed = preview?.fields.proposed_delivery_date.value;
    const t = this.t();
    if (!requested || !proposed) return t('supplierConfirmationUnknown');
    // Both dates have been validated as Gregorian dates; UTC midnights make
    // the comparison independent of the browser's timezone and DST.
    const days =
      (Date.parse(`${proposed}T00:00:00Z`) -
        Date.parse(`${requested}T00:00:00Z`)) /
      86_400_000;
    if (days === 0) return t('supplierConfirmationSameDay');
    if (days === 1) return t('supplierConfirmationOneDayLater');
    if (days === -1) return t('supplierConfirmationOneDayEarlier');
    const formatted = new Intl.NumberFormat(this.preferences.locale()).format(
      Math.abs(days),
    );
    return t(
      days > 0
        ? 'supplierConfirmationDaysLater'
        : 'supplierConfirmationDaysEarlier',
    ).replace('{days}', formatted);
  });

  constructor() {
    // A purchase order line link may also arrive while the page is open.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((query) => {
      const plan = query.get('plan');
      const order = query.get('order');
      const line = query.get('line');
      const target = this.target();
      if (
        receiptId(plan) &&
        receiptId(order) &&
        receiptId(line) &&
        (target?.plan !== plan ||
          target.order !== order ||
          target.line !== line) &&
        !this.busy() &&
        !this.uncertain()
      )
        this.prefillIssuedLine(plan, order, line);
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.review.set(null);
      this.result.set(null);
      this.notice.set(null);
      this.invalidDirectField.set(null);
    });
    let previousContext = this.context();
    effect(() => {
      const context = this.context();
      if (context === previousContext) return;
      const hadScope = !!previousContext.grant;
      previousContext = context;
      this.cancel();
      this.review.set(null);
      this.result.set(null);
      this.uncertain.set(false);
      this.pendingCommand = undefined;
      if (hadScope) {
        this.form.reset({ plan: '' }, { emitEvent: false });
        this.target.set(null);
        this.lineRead?.abort();
        this.lineContext.set(null);
        this.invalidDirectField.set(null);
        this.notice.set('supplierConfirmationScopeChanged');
      }
    });
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (
          goal?.kind !== 'confirmation' ||
          !goal.selection ||
          !this.canRead() ||
          this.busy() ||
          this.uncertain()
        )
          return;
        const { plan, order, line } = goal.selection;
        this.prefillIssuedLine(plan, order, line);
      });
    inject(DestroyRef).onDestroy(() => {
      this.cancel();
      this.lineRead?.abort();
    });
  }

  private prefillIssuedLine(plan: string, order: string, line: string) {
    this.target.set({ plan, order, line });
    // Replace any earlier evidence on same-page navigation.
    this.form.reset({
      plan,
      mode: 'direct',
      direct: { purchase_order_id: order, purchase_line_id: line },
    });
    void this.readLineContext(plan, order, line);
  }

  // Prefills the supplier and the ordered quantity; the person still checks them.
  private async readLineContext(plan: string, order: string, line: string) {
    this.lineRead?.abort();
    this.lineContext.set(null);
    const grant = this.context().grant;
    if (!grant || !this.api.credentialStillCurrent()) return;
    const request = new AbortController();
    this.lineRead = request;
    const context = this.context();
    const read = await readPurchaseDirectory(
      this.api.requestHeaders(),
      request.signal,
      { purchase_order_id: order },
      null,
      1,
    );
    const target = this.target();
    if (
      request.signal.aborted ||
      this.context() !== context ||
      target?.plan !== plan ||
      target.order !== order ||
      target.line !== line ||
      read.kind !== 'ready'
    )
      return;
    const saved = read.items.find((item) => item.planId === plan);
    const entry = saved?.order.lines.find(
      (item) => item.purchase_line_id === line,
    );
    if (!saved || !entry) return;
    this.lineContext.set({
      number: saved.number,
      sku: entry.sku,
      supplier: saved.order.supplier.name,
      ordered: this.format().quantity(entry.pieces, entry.unit),
    });
    const direct = this.form.controls.direct.controls;
    if (!direct.supplier_code.value)
      direct.supplier_code.setValue(saved.order.supplier.code);
    if (!direct.proposed_pieces.value)
      direct.proposed_pieces.setValue(entry.pieces);
  }

  async preview() {
    if (!this.canRead() || this.busy() || this.uncertain()) return;
    const { plan: inputPlan, mode, excerpt: pasted } = this.form.getRawValue();
    const plan = inputPlan.trim();
    if (!this.target() || !receiptId(plan)) return;
    const excerpt = mode === 'direct' ? this.directExcerpt() : pasted;
    if (excerpt === null) return;
    if (!boundedConfirmationExcerpt(excerpt)) {
      this.notice.set('supplierConfirmationInputInvalid');
      if (mode === 'paste') this.excerptInput().nativeElement.focus();
      return;
    }
    this.review.set(null);
    this.result.set(null);
    await this.run(
      'supplierConfirmationLoading',
      async (headers, signal, isCurrent) => {
        const preview = await previewSupplierConfirmation(
          plan,
          excerpt,
          headers,
          signal,
        );
        if (preview.resolution.status === 'matched') {
          if (!isCurrent()) return;
          await verifySupplierConfirmation(
            plan,
            preview.resolution,
            headers,
            signal,
          );
        }
        if (!isCurrent()) return;
        this.reviewContext = this.context();
        this.review.set({ plan, mode, excerpt, preview });
        this.notice.set(null);
        this.focusOutcome(isCurrent);
      },
    );
  }

  private directExcerpt(): string | null {
    const direct = this.form.controls.direct.getRawValue();
    const invalid = this.fields.find(
      ({ key }) => !confirmationFieldValidators[key](direct[key].trim()),
    );
    if (invalid) {
      this.invalidDirectField.set(invalid.key);
      this.directInputs()
        .find(({ nativeElement }) => nativeElement.id === invalid.key)
        ?.nativeElement.focus();
      return null;
    }
    // V1 accepts exactly these labels and uses the same excerpt on apply.
    return [
      `Supplier: ${direct.supplier_code.trim()}`,
      `Purchase order: ${direct.purchase_order_id.trim()}`,
      `Line: ${direct.purchase_line_id.trim()}`,
      `Quantity: ${direct.proposed_pieces.trim()} EA`,
      `Delivery date: ${direct.proposed_delivery_date.trim()}`,
      '',
    ].join('\n');
  }

  apply() {
    if (
      this.busy() ||
      !this.canWrite() ||
      this.context() !== this.reviewContext
    )
      return;
    const review = this.review();
    if (this.uncertain()) {
      if (this.pendingCommand) return this.send(this.pendingCommand);
      return;
    }
    if (
      !review ||
      this.reviewGap() ||
      review.preview.resolution.status !== 'matched'
    )
      return;
    const { line, current } = review.preview.resolution;
    const pieces = review.preview.fields.proposed_pieces.value;
    const date = review.preview.fields.proposed_delivery_date.value;
    if (!pieces || !date) return;
    const pending = {
      plan: review.plan,
      lineId: line.purchase_line_id,
      path: confirmationPath(review.plan, line),
      previousDate: current.confirmed_delivery_date,
      body: {
        command_id: crypto.randomUUID(),
        expected_revision: current.revision,
        supplier_id: line.supplier.id,
        supplier_code: line.supplier.code,
        confirmed_pieces: pieces,
        confirmed_delivery_date: date,
        source_excerpt: review.excerpt,
      },
    };
    this.pendingCommand = pending;
    return this.send(pending);
  }

  private send(pending: PendingCommand) {
    return this.run(
      'supplierConfirmationSaving',
      async (headers, signal, isCurrent) => {
        const result = await applySupplierConfirmation(
          pending.path,
          pending.body,
          pending.previousDate,
          headers,
          signal,
        );
        if (!isCurrent()) return;
        this.result.set({
          ...result,
          plan: pending.plan,
          lineId: pending.lineId,
        });
        this.review.set(null);
        this.uncertain.set(false);
        this.pendingCommand = undefined;
        const { direct, excerpt, mode } = this.form.controls;
        if (mode.value === 'direct')
          direct.reset(undefined, { emitEvent: false });
        else excerpt.reset('', { emitEvent: false });
        this.notice.set('supplierConfirmationSaved');
        this.focusOutcome(isCurrent);
      },
    );
  }

  private focusOutcome(isCurrent: () => boolean) {
    afterNextRender(
      () => {
        if (isCurrent()) this.outcomeHeading()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  private cancel() {
    this.pendingRequest?.abort();
    this.pendingRequest = undefined;
    this.busy.set(false);
  }

  private async run(
    progress: 'supplierConfirmationLoading' | 'supplierConfirmationSaving',
    operation: (
      headers: Record<string, string>,
      signal: AbortSignal,
      isCurrent: () => boolean,
    ) => Promise<void>,
  ) {
    if (!this.api.credentialStillCurrent()) return;
    const context = this.context();
    const controller = new AbortController();
    const sameScope = () =>
      this.context() === context && this.api.credentialStillCurrent();
    const isCurrent = () => !controller.signal.aborted && sameScope();
    this.pendingRequest = controller;
    this.busy.set(true);
    this.notice.set(progress);
    try {
      await operation(this.api.requestHeaders(), controller.signal, isCurrent);
    } catch (error) {
      if (!isCurrent()) return;
      this.handleFailure(error, progress === 'supplierConfirmationSaving');
      if (this.review()) this.focusOutcome(isCurrent);
    } finally {
      if (this.pendingRequest === controller) {
        this.pendingRequest = undefined;
        this.busy.set(false);
      }
    }
  }

  private handleFailure(error: unknown, writing: boolean) {
    const status = error instanceof ConfirmationFailure ? error.status : 0;
    const denied = status === 401 || status === 403;
    if (
      writing &&
      (![400, 401, 403, 404, 409].includes(status) ||
        (denied && this.uncertain()))
    ) {
      this.uncertain.set(true);
      this.notice.set(
        denied
          ? 'supplierConfirmationRetryDenied'
          : 'supplierConfirmationUncertain',
      );
      return;
    }
    this.pendingCommand = undefined;
    this.uncertain.set(false);
    if (writing || denied) this.review.set(null);
    const notice: Message =
      !writing && error instanceof InvalidConfirmationEvidence
        ? 'supplierConfirmationInvalidEvidence'
        : denied
          ? 'supplierConfirmationDenied'
          : status === 409
            ? 'supplierConfirmationConflict'
            : status === 404
              ? 'supplierConfirmationNotFound'
              : status === 400
                ? 'supplierConfirmationRejected'
                : 'supplierConfirmationUnavailable';
    this.notice.set(notice);
  }
}
