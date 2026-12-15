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
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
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
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type Review = Extract<Preview, { proposal: unknown }>;

@Component({
  imports: [
    HlmInputImports,
    HlmButtonImports,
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
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly injector = inject(Injector);
  private readonly outcomeHeading =
    viewChild<ElementRef<HTMLElement>>('outcomeHeading');
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly params = toSignal(this.activatedRoute.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.activatedRoute.queryParamMap, {
    requireSync: true,
  });
  readonly t = inject(Preferences).t;
  readonly draftId = computed(() => this.params().get('id'));
  private readonly linkedScope = computed<ReturnType<typeof recordLinkScope>>(
    () => (this.draftId() ? recordLinkScope(this.query()) : null),
  );
  protected readonly linkedScopeLabel = computed(() => {
    const scope = this.linkedScope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  readonly route = manualDraftRoute;
  readonly form = new FormGroup({
    mode: new FormControl<'text' | 'free_text'>('text', { nonNullable: true }),
    text: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    quantity: new FormControl<number | null>(null),
  });
  private readonly context = computed(
    () =>
      ({
        scope: this.api.scopedContext(),
        grant: this.api.freshCredential() ? this.api.grant() : undefined,
        id: this.draftId(),
        linkedScope: this.linkedScope(),
      }) as const,
  );
  readonly canWrite = computed(
    () => this.context().grant?.permissions.includes(manualDraftWrite) ?? false,
  );
  protected readonly canRead = computed(
    () => this.context().grant?.permissions.includes(manualDraftRead) ?? false,
  );
  protected readonly accessError = computed<Message | null>(() => {
    const { id, grant, linkedScope } = this.context();
    if (id === null) return this.canWrite() ? null : 'manualPurchaseDenied';
    if (!isManualDraftId(id)) return 'manualPurchaseNotFound';
    if (!this.api.freshCredential()) return 'manualPurchaseSignInRequired';
    return (
      recordScopeStatus(
        linkedScope,
        grant,
        this.api.grants(),
        manualDraftRead,
      ) ?? (this.canRead() ? null : 'manualPurchaseDenied')
    );
  });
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
  private readonly savedResult = signal<{
    context: ReturnType<ManualPurchase['context']>;
    draft: SavedDraft;
  } | null>(null);
  protected readonly saved = computed(() => {
    const result = this.savedResult();
    return result?.context === this.context() ? result.draft : null;
  });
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
    let previousContext: ReturnType<typeof this.context> | undefined;
    effect(() => {
      const context = this.context();
      const previous = previousContext;
      previousContext = context;
      untracked(() => {
        if (previous) {
          this.cancel();
          this.preview.set(null);
          this.savedResult.set(null);
          this.notice.set(null);
          this.uncertain.set(false);
          this.form.reset(
            { mode: this.canResolveArticle() ? 'text' : 'free_text' },
            { emitEvent: false },
          );
        }
        if (context.id === null) return;
        if (
          !previous ||
          previous.id !== context.id ||
          previous.linkedScope ||
          context.linkedScope
        )
          void this.reopen();
        else this.notice.set('manualPurchaseScopeChanged');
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
        this.savedResult.set(null);
        this.form.reset({ mode: 'text', text: goal.text });
      });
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
    const context = this.context();
    if (
      context.id !== null ||
      !this.canWrite() ||
      this.busy() ||
      this.saved() ||
      this.preview() !== review ||
      context !== this.reviewContext
    )
      return;
    await this.run(
      'manualPurchaseSaving',
      (headers, signal) => saveManualPurchase(review.proposal, headers, signal),
      (draft) => {
        this.savedResult.set({ context, draft });
        this.preview.set(null);
        this.uncertain.set(false);
        this.notice.set('manualPurchaseSaved');
      },
    );
  }

  async reopen() {
    const context = this.context();
    const { id } = context;
    if (this.accessError() || this.busy() || !isManualDraftId(id)) return;
    this.savedResult.set(null);
    await this.run(
      'manualPurchaseOpening',
      (headers, signal) => reopenManualPurchase(id, headers, signal),
      (draft) => {
        this.savedResult.set({ context, draft });
        this.notice.set('manualPurchaseOpened');
      },
    );
  }

  startNew() {
    this.savedResult.set(null);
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
