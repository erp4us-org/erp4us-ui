import {
  Component,
  afterNextRender,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideClipboardCheck,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, validSku, type Article } from './article-api';
import { pimEditor } from './article-pim-editor';
import { ArticlePimReview } from './article-pim-review';
import {
  findReplacement,
  readSubstitutions,
  substitutionRead,
  substitutionWrite,
  type Replacement,
  type Substitution,
} from './article-substitutions-api';
import type { Message } from './messages';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback, StatusLabel } from './ui';

@Component({
  selector: 'erp-article-substitutions',
  imports: [
    ArticlePimReview,
    Feedback,
    ReactiveFormsModule,
    RouterLink,
    StatusLabel,
    LucideClipboardCheck,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideX,
  ],
  templateUrl: './article-substitutions.html',
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }
    .relation-list {
      padding-inline-start: var(--space-4);
    }
    .relation-list li {
      margin-block: var(--space-2);
    }
  `,
})
export class ArticleSubstitutions {
  readonly article = input.required<Article>();
  protected readonly t = inject(Preferences).t;
  private readonly api = inject(ArticleApi);
  private readonly injector = inject(Injector);
  private readonly lookupField =
    viewChild<ElementRef<HTMLElement>>('lookupField');
  private readonly statusField =
    viewChild<ElementRef<HTMLSelectElement>>('status');
  // The owner's recommendations depend on the source Article lifecycle.
  private readonly articleRevision = computed(() => this.article().revision);
  private readonly id = computed(() => this.article().id);
  protected readonly scope = computed(() => recordScopeQuery(this.api.grant()));
  protected readonly editor = pimEditor(
    this.id,
    substitutionRead,
    substitutionWrite,
    readSubstitutions,
    this.articleRevision,
  );
  protected readonly adding = linkedSignal({
    source: this.editor.value,
    computation: () => false,
  });
  protected readonly target = linkedSignal({
    source: this.editor.value,
    computation: (): Replacement | null => null,
  });
  protected readonly existingTarget = computed(() => {
    const id = this.target()?.id;
    return this.editor
      .value()
      ?.outgoing.some(({ article }) => article.id === id);
  });
  protected readonly notice = linkedSignal({
    source: this.editor.value,
    computation: (): Message | null => null,
  });
  protected readonly sku = new FormControl('', { nonNullable: true });
  protected readonly form = new FormGroup({
    status: new FormControl<'approved' | 'withdrawn'>('approved', {
      nonNullable: true,
    }),
    preferred: new FormControl(false, { nonNullable: true }),
    reason: new FormControl('', { nonNullable: true }),
    applicability: new FormControl('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    until: new FormControl('', { nonNullable: true }),
  });
  private lookup?: AbortController;
  protected readonly searched = toSignal(this.sku.valueChanges, {
    initialValue: '',
  });
  // While adding, the central search looks up the replacement by SKU.
  private readonly pageSearchContext: PageSearchContext = {
    label: 'pimReplacementSku',
    url: 'memory',
    query: this.searched,
    search: (text) => {
      this.clearLookup();
      this.sku.setValue(text.trim());
      void this.find();
    },
    clear: () => {
      this.clearLookup();
      this.sku.reset();
    },
  };

  constructor() {
    const pageSearch = inject(PageSearch);
    effect(() => {
      if (this.adding()) pageSearch.claim(this.pageSearchContext);
      else pageSearch.release(this.pageSearchContext);
    });
    inject(DestroyRef).onDestroy(() => {
      this.lookup?.abort();
      pageSearch.release(this.pageSearchContext);
    });
  }

  protected add() {
    this.sku.reset();
    this.notice.set(null);
    this.adding.set(true);
    afterNextRender(() => this.lookupField()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected clearLookup() {
    this.lookup?.abort();
    this.notice.set(null);
  }

  protected async find() {
    const evidence = this.editor.value();
    if (
      !evidence ||
      !this.editor.canWrite() ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.lookup?.abort();
    const sku = this.sku.value.trim().toUpperCase();
    if (!validSku(sku) || sku === this.article().sku) {
      this.notice.set('pimReplacementSkuInvalid');
      return;
    }
    const request = new AbortController();
    this.lookup = request;
    const context = this.api.scopedContext();
    this.notice.set('busy');
    const result = await findReplacement(
      sku,
      this.api.requestHeaders(),
      request.signal,
    );
    if (
      request.signal.aborted ||
      this.editor.value() !== evidence ||
      !this.adding() ||
      this.api.scopedContext() !== context ||
      !this.api.credentialStillCurrent()
    )
      return;
    if (result.kind !== 'ready') {
      this.notice.set(result.kind === 'denied' ? 'denied' : 'unavailable');
      return;
    }
    const target = result.value;
    if (!target || target.id === this.id()) {
      this.notice.set('articleSearchEmpty');
      return;
    }
    this.edit(
      target,
      evidence.outgoing.find(({ article }) => article.id === target.id),
    );
  }

  protected edit(target: Replacement, relation?: Substitution) {
    this.notice.set(null);
    this.adding.set(false);
    this.target.set(target);
    this.form.reset(relation ?? {});
    afterNextRender(() => this.statusField()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected review() {
    const evidence = this.editor.value();
    const target = this.target();
    if (!evidence || !target || !this.editor.canWrite()) return;
    const current = evidence.outgoing.find(
      ({ article }) => article.id === target.id,
    );
    const { status, preferred, reason, applicability, from, until } =
      this.form.getRawValue();
    const why = reason.trim();
    const note = applicability.trim();
    if (
      !why ||
      [...why].length > 500 ||
      [...note].length > 500 ||
      (from && until && from > until) ||
      (!current && status !== 'approved')
    ) {
      this.notice.set('pimReplacementInvalid');
      return;
    }
    this.notice.set(null);
    const expected_revision = current?.revision ?? 0;
    const isPreferred = status === 'approved' && preferred;
    const t = this.t();
    this.editor.draft.set({
      label: 'pimEditReplacement',
      details: [
        `${this.article().sku} → ${target.sku} · ${target.name}`,
        `${t('revision')}: ${expected_revision}`,
        t(status === 'approved' ? 'pimApproved' : 'pimWithdrawn'),
        t(isPreferred ? 'pimPreferredYes' : 'pimPreferredNo'),
        why,
        note,
        from ? `${t('pimValidFrom')}: ${from}` : '',
        until ? `${t('pimValidUntil')}: ${until}` : '',
      ].filter(Boolean),
      method: 'PUT',
      suffix: `/substitutions/${target.id}`,
      json: {
        expected_revision,
        status,
        preferred: isPreferred,
        reason: why,
        applicability: note || null,
        valid_from: from || null,
        valid_until: until || null,
      },
      matches: ({ outgoing }) =>
        outgoing.some(
          (saved) =>
            saved.article.id === target.id &&
            saved.revision === expected_revision + 1 &&
            saved.status === status &&
            saved.preferred === isPreferred &&
            saved.reason === why &&
            saved.applicability === note &&
            saved.from === from &&
            saved.until === until,
        ),
    });
  }

  protected cancel(heading: HTMLElement) {
    this.clearLookup();
    this.editor.draft.set(null);
    this.adding.set(false);
    this.target.set(null);
    heading.focus();
  }

  protected save(heading: HTMLElement) {
    void this.editor.save();
    heading.focus();
  }
}
