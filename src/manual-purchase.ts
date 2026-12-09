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
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideClipboardCheck,
  LucideRefreshCw,
  LucideSave,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  boundedManualPurchaseText,
  shortPurchaseInput,
} from './manual-purchase-input';
import {
  isManualDraftId,
  manualDraftRead,
  manualDraftRoute,
  manualDraftWrite,
  ManualPurchaseFailure,
  previewManualPurchase,
  reopenManualPurchase,
  saveManualPurchase,
  type Preview,
  type PreviewInput,
  type SavedDraft,
} from './manual-purchase-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type Review = Extract<Preview, { proposal: unknown }>;

@Component({
  imports: [
    PageHeading,
    Feedback,
    RouterLink,
    ReactiveFormsModule,
    LucideArrowUpRight,
    LucideClipboardCheck,
    LucideRefreshCw,
    LucideSave,
  ],
  templateUrl: './manual-purchase.html',
  styleUrl: './procurement-review.css',
})
export class ManualPurchase {
  private readonly api = inject(ArticleApi);
  protected readonly articleScope = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly injector = inject(Injector);
  private readonly outcomeHeading =
    viewChild<ElementRef<HTMLElement>>('outcomeHeading');
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, {
    requireSync: true,
  });
  readonly t = inject(Preferences).t;
  readonly draftId = computed(() => this.params().get('id'));
  readonly route = manualDraftRoute;
  readonly form = new FormGroup({
    mode: new FormControl<'text' | 'free_text'>('text', { nonNullable: true }),
    text: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    quantity: new FormControl<number | null>(null),
  });
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    grant: this.api.freshCredential() ? this.api.grant() : undefined,
    id: this.draftId(),
  }));
  readonly canWrite = computed(
    () => this.context().grant?.permissions.includes(manualDraftWrite) ?? false,
  );
  readonly canRead = computed(
    () => this.context().grant?.permissions.includes(manualDraftRead) ?? false,
  );
  readonly canResolveArticle = computed(
    () =>
      this.context().grant?.permissions.includes('master-data.article.read') ??
      false,
  );
  readonly scope = computed(() => {
    const { grant } = this.context();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  readonly preview = signal<Preview | null>(null);
  readonly saved = signal<SavedDraft | null>(null);
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly notice = signal<Message | null>(null);
  readonly detailLabels = {
    quantity: 'manualPurchaseQuantity',
    unit: 'manualPurchaseUnit',
    supplier: 'supplier',
    price: 'manualPurchasePrice',
  } as const;
  private pending?: AbortController;
  private reviewContext?: ReturnType<typeof this.context>;

  constructor() {
    this.form.controls.mode.setValue(
      this.canResolveArticle() ? 'text' : 'free_text',
    );
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.cancel();
      this.preview.set(null);
      this.notice.set(null);
    });
    let previousContext = this.context();
    effect(() => {
      const context = this.context();
      if (previousContext === context) return;
      const { id } = context;
      const routeChanged = previousContext.id !== id;
      previousContext = context;
      untracked(() => {
        this.cancel();
        this.preview.set(null);
        this.saved.set(null);
        this.notice.set(null);
        this.uncertain.set(false);
        this.form.reset(
          { mode: this.canResolveArticle() ? 'text' : 'free_text' },
          { emitEvent: false },
        );
        if (id !== null) {
          if (routeChanged) void this.reopen();
          else this.notice.set('manualPurchaseScopeChanged');
        }
      });
    });
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (
          goal?.kind !== 'purchase' ||
          this.draftId() ||
          !this.canWrite() ||
          !this.canResolveArticle() ||
          this.busy() ||
          this.uncertain()
        )
          return;
        this.saved.set(null);
        this.form.reset({ mode: 'text', text: goal.text });
      });
    if (this.draftId()) void this.reopen();
    inject(DestroyRef).onDestroy(() => this.cancel());
  }

  previewRequest() {
    const { mode, text, description, quantity } = this.form.getRawValue();
    if (mode === 'text' && this.canResolveArticle()) {
      if (boundedManualPurchaseText(text)) {
        const input = shortPurchaseInput(text.trim()) ?? { kind: 'text', text };
        return this.loadPreview(input);
      }
    } else if (
      mode === 'free_text' &&
      description.trim() &&
      Array.from(description).length <= 240 &&
      !/\p{Cc}/u.test(description) &&
      quantity !== null &&
      Number.isInteger(quantity) &&
      quantity >= 1 &&
      quantity <= 999999
    ) {
      return this.loadPreview({
        kind: 'free_text',
        description: description.trim(),
        quantity,
      });
    }
    this.notice.set('manualPurchaseInputInvalid');
  }

  async loadPreview(input: PreviewInput) {
    if (
      this.draftId() ||
      !this.canWrite() ||
      (input.kind !== 'free_text' && !this.canResolveArticle()) ||
      this.busy() ||
      this.uncertain() ||
      this.saved()
    )
      return;
    this.preview.set(null);
    await this.run(
      'manualPurchasePreviewing',
      (headers, signal) => previewManualPurchase(input, headers, signal),
      (preview) => {
        this.reviewContext = this.context();
        this.preview.set(preview);
        this.notice.set(
          preview.status === 'ambiguous'
            ? 'manualPurchaseAmbiguous'
            : preview.status === 'no_match'
              ? 'manualPurchaseNoMatch'
              : 'manualPurchaseReviewReady',
        );
      },
    );
  }

  async save(review: Review) {
    if (
      !this.canWrite() ||
      this.busy() ||
      this.saved() ||
      this.preview() !== review ||
      this.context() !== this.reviewContext
    )
      return;
    await this.run(
      'manualPurchaseSaving',
      (headers, signal) => saveManualPurchase(review.proposal, headers, signal),
      (draft) => {
        this.saved.set(draft);
        this.preview.set(null);
        this.uncertain.set(false);
        this.notice.set('manualPurchaseSaved');
      },
    );
  }

  async reopen() {
    const id = this.draftId();
    if (!this.canRead() || this.busy()) return;
    if (!isManualDraftId(id)) {
      this.notice.set('manualPurchaseNotFound');
      return;
    }
    this.saved.set(null);
    await this.run(
      'manualPurchaseOpening',
      (headers, signal) => reopenManualPurchase(id, headers, signal),
      (draft) => {
        this.saved.set(draft);
        this.notice.set('manualPurchaseOpened');
      },
    );
  }

  startNew() {
    this.saved.set(null);
    this.form.reset({ mode: this.canResolveArticle() ? 'text' : 'free_text' });
  }

  private cancel() {
    this.pending?.abort();
    this.pending = undefined;
    this.busy.set(false);
  }

  private async run<T>(
    progress:
      | 'manualPurchasePreviewing'
      | 'manualPurchaseSaving'
      | 'manualPurchaseOpening',
    operation: (
      headers: Record<string, string>,
      signal: AbortSignal,
    ) => Promise<T>,
    accept: (result: T) => void,
  ) {
    const context = this.context();
    if (!context.grant || !this.api.credentialStillCurrent()) return;
    const controller = new AbortController();
    this.pending = controller;
    const current = () =>
      this.pending === controller &&
      this.context() === context &&
      this.api.credentialStillCurrent();
    this.busy.set(true);
    this.notice.set(progress);
    try {
      const data = await operation(
        this.api.requestHeaders(),
        controller.signal,
      );
      if (current()) {
        accept(data);
        afterNextRender(
          () => {
            if (
              this.context() === context &&
              this.api.credentialStillCurrent() &&
              !this.busy()
            )
              this.outcomeHeading()?.nativeElement.focus();
          },
          { injector: this.injector },
        );
      }
    } catch (error) {
      if (!current()) return;
      const status = error instanceof ManualPurchaseFailure ? error.status : 0;
      if (status === 401 || status === 403) {
        if (!this.uncertain()) this.preview.set(null);
        this.notice.set(
          this.uncertain() ? 'manualPurchaseUncertain' : 'manualPurchaseDenied',
        );
      } else if (progress === 'manualPurchaseSaving') {
        if (status === 409 || status === 400 || status === 404) {
          this.preview.set(null);
          this.uncertain.set(false);
          this.notice.set(
            status === 409
              ? 'manualPurchaseConflict'
              : 'manualPurchaseRejected',
          );
        } else {
          this.uncertain.set(true);
          this.notice.set('manualPurchaseUncertain');
        }
      } else if (progress === 'manualPurchaseOpening' && status === 404) {
        this.notice.set('manualPurchaseNotFound');
      } else {
        this.notice.set(
          status === 400
            ? 'manualPurchaseInputInvalid'
            : 'manualPurchaseUnavailable',
        );
      }
    } finally {
      if (this.pending === controller) {
        this.pending = undefined;
        this.busy.set(false);
      }
    }
  }
}
