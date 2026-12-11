import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideFilter,
  LucideRotateCw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  listClassifiedArticles,
  validClassificationName,
  type ClassificationRead,
  type ClassificationReference,
  type ClassifiedArticlePage,
  type ExactClassificationFilter,
  type ResolvedClass,
} from './article-classification-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback } from './ui';

interface PageSelection {
  filter: ExactClassificationFilter | null;
  after: string | null;
  previous: (string | null)[];
}

@Component({
  selector: 'erp-classified-article-catalog',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Feedback,
    LucideFilter,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRotateCw,
  ],
  templateUrl: './classified-article-catalog.html',
  styles: `
    section {
      margin-block: var(--space-3);
      overflow-wrap: anywhere;
    }
    form,
    .catalog-actions {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    form > div {
      flex: 1 1 14rem;
      min-inline-size: 0;
    }
    select,
    input {
      inline-size: 100%;
    }
    small {
      display: block;
    }
    .exact-value {
      white-space: pre-wrap;
    }
    button[aria-disabled='true'] {
      color: var(--muted);
      cursor: default;
    }
  `,
})
export class ClassifiedArticleCatalog {
  private readonly api = inject(ArticleApi);
  readonly reference = input.required<ClassificationReference>();
  readonly slots = input.required<ResolvedClass['slots']>();
  protected readonly t = inject(Preferences).t;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly form = new FormGroup({
    attribute: new FormControl('', { nonNullable: true }),
    value: new FormControl('', { nonNullable: true }),
  });
  private readonly attribute = toSignal(
    this.form.controls.attribute.valueChanges,
    { initialValue: '' },
  );
  protected readonly selectedSlot = computed(() =>
    this.slots().find(({ id }) => id === this.attribute()),
  );
  protected readonly definition = computed(
    () => this.selectedSlot()?.definition,
  );
  protected readonly constraint = computed(() => {
    const definition = this.definition();
    return definition?.kind === 'ready' ? definition.value.constraint : null;
  });
  protected readonly unsupported = computed(() => {
    switch (this.constraint()?.type) {
      case 'decimal':
      case 'integer':
        return 'classifiedUnsupported';
      case 'text':
      case 'enum':
        return null;
      default:
        switch (this.definition()?.kind) {
          case 'unknown':
            return 'classificationUnknownAttribute';
          case 'unavailable':
            return 'classificationUnavailableAttribute';
          default:
            return null;
        }
    }
  });
  protected readonly ambiguousNames = computed(() => {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    for (const { definition } of this.slots()) {
      if (definition.kind !== 'ready') continue;
      const { name } = definition.value;
      if (seen.has(name)) duplicates.add(name);
      seen.add(name);
    }
    return duplicates;
  });
  protected readonly invalidValue = signal(false);
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    reference: this.reference(),
  }));
  protected readonly selection = linkedSignal({
    source: this.context,
    computation: (): PageSelection | null => null,
  });
  private readonly attempt = signal(0);
  private readonly request = computed(() => {
    const context = this.context();
    const selection = this.selection();
    if (
      !selection ||
      !this.api.canSearchArticles() ||
      !this.api.canReadClassification()
    )
      return null;
    return { context, selection, attempt: this.attempt() };
  });
  private readonly loaded = signal<{
    request: NonNullable<ReturnType<ClassifiedArticleCatalog['request']>>;
    read: ClassificationRead<ClassifiedArticlePage>;
  } | null>(null);
  private readonly result = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.request === this.request() ? loaded.read : null;
  });
  protected readonly page = computed(() => {
    const read = this.result();
    return read?.kind === 'ready' ? read.value : null;
  });
  protected readonly canRetry = computed(
    () => this.result()?.kind === 'unavailable',
  );
  protected readonly feedback = computed<Message | null>(() => {
    if (!this.request()) return null;
    switch (this.result()?.kind) {
      case 'denied':
        return 'classifiedDenied';
      case 'unknown':
        return 'classificationUnknown';
      case 'unavailable':
        return 'classifiedUnavailable';
      case 'incompatible':
        return 'classifiedIncompatible';
      case 'ready':
        return this.page()?.items.length
          ? 'classifiedPageLoaded'
          : 'classifiedEmpty';
      default:
        return 'busy';
    }
  });

  constructor() {
    this.form.controls.attribute.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.value.reset());
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.invalidValue.set(false);
      this.selection.set(null);
    });
    effect((onCleanup) => {
      const request = this.request();
      this.loaded.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { filter, after } = request.selection;
      void listClassifiedArticles(
        this.api.requestHeaders(),
        controller.signal,
        request.context.reference,
        filter,
        after,
      ).then((read) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ request, read });
      });
    });
  }

  protected search(form: HTMLFormElement) {
    const { attribute, value } = this.form.getRawValue();
    const constraint = this.constraint();
    let filter: ExactClassificationFilter | null = null;
    if (attribute) {
      if (constraint?.type !== 'text' && constraint?.type !== 'enum') return;
      if (
        !validClassificationName(value) ||
        (constraint.type === 'enum' && !constraint.choices.includes(value))
      ) {
        this.invalidValue.set(true);
        form.querySelector<HTMLElement>('#classified-value')?.focus();
        return;
      }
      filter = { attributeId: attribute, type: constraint.type, value };
    }
    this.selection.set({ filter, after: null, previous: [] });
  }

  protected previousPage() {
    const selection = this.selection();
    if (this.page() && selection?.previous.length)
      this.selection.set({
        ...selection,
        after: selection.previous.at(-1) ?? null,
        previous: selection.previous.slice(0, -1),
      });
  }

  protected nextPage() {
    const next = this.page()?.next;
    const selection = this.selection();
    if (next && selection)
      this.selection.set({
        ...selection,
        after: next,
        previous: [...selection.previous, selection.after],
      });
  }

  protected retry() {
    this.attempt.update((value) => value + 1);
  }
}
