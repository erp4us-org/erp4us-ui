import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideFilter,
  LucideList,
  LucidePlus,
  LucideRotateCw,
  LucideSearch,
} from '@lucide/angular';
import { ArticleApi, classificationRead } from './article-api';
import {
  classificationAttributesRoute,
  classificationReference,
  classificationRoute,
  createAttributeRoute,
  createClassRoute,
  listClassification,
  readClassificationAttribute,
  readClassificationRevision,
  readLocalizedAttribute,
  resolveClassification,
  validClassificationName,
  type AttributeDefinition,
  type ClassificationCatalog,
  type ClassificationLocale,
  type ClassificationPage,
  type ClassificationRead,
  type ClassificationResolution,
  type LocalizedClassification,
  type ResolvedClass,
} from './article-classification-api';
import { ClassifiedArticleCatalog } from './classified-article-catalog';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { TableScroll } from './table-scroll';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

interface PageSelection {
  name: string;
  after: string | null;
  previous: (string | null)[];
}

interface AttributeRow {
  id: string;
  required?: boolean;
  definition: ClassificationRead<AttributeDefinition>;
}

type ViewRead = ClassificationRead<
  | ClassificationPage
  | ResolvedClass
  | ClassificationResolution
  | AttributeDefinition
  | LocalizedClassification<AttributeDefinition>
>;

@Component({
  imports: [
    RouterLink,
    ReactiveFormsModule,
    LucideArrowLeft,
    LucideArrowRight,
    LucideFilter,
    LucideList,
    LucidePlus,
    LucideRotateCw,
    LucideSearch,
    ClassifiedArticleCatalog,
    TableScroll,
    Feedback,
    PageHeading,
  ],
  templateUrl: './article-classification.html',
  styles: `
    section {
      overflow-wrap: anywhere;
    }
    form {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    form > div {
      flex: 1 1 18rem;
      min-inline-size: 0;
    }
    form small,
    th small {
      display: block;
    }
    th small {
      font-weight: normal;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: var(--space-2);
      border-block-end: var(--border-width) solid var(--edge);
      text-align: start;
      vertical-align: top;
    }
    .actions {
      margin-block-start: var(--space-3);
    }
    button[aria-disabled='true'] {
      color: var(--muted);
      cursor: default;
    }
  `,
})
export class ArticleClassification {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly linkedScope = computed(() => recordLinkScope(this.query()));

  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly canSearchArticles = this.api.canSearchArticles;
  protected readonly canDefine = this.api.canDefineClassification;
  protected readonly createAttributeRoute = createAttributeRoute;
  protected readonly createClassRoute = createClassRoute;
  protected readonly classesRoute = classificationRoute;
  protected readonly attributesRoute = classificationAttributesRoute;
  protected readonly catalog: ClassificationCatalog =
    this.route.snapshot.data['attributes'] === true ? 'attributes' : 'classes';
  protected readonly exact = this.route.snapshot.data['exact'] === true;
  protected readonly reference = computed(() => {
    const reference = classificationReference(
      this.params().get('id'),
      this.params().get('revision'),
    );
    return this.catalog === 'attributes' && reference?.revision !== 1
      ? null
      : reference;
  });
  protected readonly detailRoute =
    this.catalog === 'attributes' ? this.attributesRoute : this.classesRoute;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly canonicalQuery = computed(() => ({
    ...this.scopeQuery(),
    view: 'canonical',
  }));
  protected readonly canonicalDetail = computed(
    () => this.exact && this.query().get('view') === 'canonical',
  );
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly linkedScopeLabel = computed(() => {
    const scope = this.linkedScope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  protected readonly accessError = computed<Message | null>(() => {
    if (this.exact && (!this.reference() || !this.linkedScope()))
      return 'classificationInvalidLink';
    if (!this.api.signedIn()) return 'classificationSignIn';
    return (
      recordScopeStatus(
        this.linkedScope(),
        this.api.grant(),
        this.api.grants(),
        classificationRead,
      ) ??
      (this.api.canReadClassification() ? null : 'classificationGrantRequired')
    );
  });

  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    query: this.query(),
    accessError: this.accessError(),
  }));
  protected readonly selection = linkedSignal({
    source: this.context,
    computation: (): PageSelection => ({ name: '', after: null, previous: [] }),
  });
  protected readonly legacy = linkedSignal({
    source: this.context,
    computation: () => false,
  });
  private readonly term = linkedSignal({
    source: () => ({
      context: this.context(),
      locale: this.preferences.locale(),
    }),
    computation: (): { text: string; locale: ClassificationLocale } | null =>
      null,
  });
  protected readonly appliedTerm = computed(() => this.term()?.text);
  protected readonly name = new FormControl('', { nonNullable: true });
  protected readonly invalidName = signal(false);
  private readonly attempt = signal(0);
  private readonly request = computed(() => {
    const context = this.context();
    if (context.accessError) return null;
    const attempt = this.attempt();
    if (this.exact) {
      const reference = this.reference();
      return reference
        ? {
            kind: 'revision' as const,
            context,
            attempt,
            reference,
            locale: this.canonicalDetail() ? null : this.preferences.locale(),
          }
        : null;
    }
    if (!this.legacy()) {
      const term = this.term();
      return term ? { kind: 'resolve' as const, context, attempt, term } : null;
    }
    return {
      kind: 'catalog' as const,
      context,
      attempt,
      selection: this.selection(),
    };
  });
  private readonly loaded = signal<{
    request: NonNullable<ReturnType<ArticleClassification['request']>>;
    read: ViewRead;
  } | null>(null);
  private readonly result = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.request === this.request() ? loaded.read : null;
  });
  protected readonly page = computed(() => {
    const read = this.result();
    return read?.kind === 'ready' && 'items' in read.value ? read.value : null;
  });
  protected readonly published = computed(() => {
    const read = this.result();
    return read?.kind === 'ready' && 'slots' in read.value ? read.value : null;
  });
  protected readonly resolution = computed(() => {
    const read = this.result();
    return read?.kind === 'ready' && 'outcome' in read.value
      ? read.value
      : null;
  });
  protected readonly candidates = computed(
    () =>
      this.resolution()?.matches ??
      this.page()?.items.flatMap((item) =>
        item.kind === 'class'
          ? [{ id: item.id, revision: item.revision, label: item.name }]
          : [],
      ) ??
      [],
  );
  protected readonly attribute = computed(() => {
    const read = this.result();
    if (read?.kind !== 'ready') return null;
    if ('resource' in read.value)
      return { ...read.value.resource, name: read.value.label };
    return 'constraint' in read.value ? read.value : null;
  });
  protected readonly localizedAttribute = computed(() => {
    const read = this.result();
    return read?.kind === 'ready' && 'resource' in read.value
      ? read.value
      : null;
  });
  protected readonly attributes = computed<AttributeRow[]>(() => {
    const published = this.published();
    if (published) return published.slots;
    const definition = this.attribute();
    const reference = this.reference();
    if (definition && reference)
      return [
        { id: reference.id, definition: { kind: 'ready', value: definition } },
      ];
    return (
      this.page()?.items.flatMap((item) =>
        item.kind === 'attribute'
          ? [
              {
                id: item.id,
                definition: { kind: 'ready', value: item.definition },
              },
            ]
          : [],
      ) ?? []
    );
  });
  protected readonly canRetry = computed(
    () =>
      this.result()?.kind === 'unavailable' ||
      this.attributes().some(
        ({ definition }) => definition.kind === 'unavailable',
      ),
  );
  protected readonly canReadCanonical = computed(
    () =>
      this.result()?.kind === 'route-unavailable' ||
      this.attributes().some(
        ({ definition }) => definition.kind === 'route-unavailable',
      ),
  );
  protected readonly feedback = computed<Message>(() => {
    const resolution = this.resolution();
    if (resolution) {
      if (resolution.outcome === 'ambiguous') return 'classificationAmbiguous';
      return resolution.outcome === 'none'
        ? 'classificationNoTerm'
        : 'classificationUnique';
    }
    if (this.canReadCanonical()) return 'classificationLocalizedUnavailable';
    switch (this.result()?.kind) {
      case 'denied':
        return 'classificationDenied';
      case 'unknown':
        return this.catalog === 'classes'
          ? 'classificationUnknown'
          : 'classificationUnknownAttribute';
      case 'unavailable':
        return this.appliedTerm()
          ? 'classificationDiscoveryUnavailable'
          : 'classificationUnavailable';
      case 'unsupported':
        return 'classificationUnsupported';
      case 'ready':
        if (this.exact)
          return this.attribute()
            ? 'classificationAttributeLoaded'
            : this.attributes().some(
                  ({ definition }) => definition.kind !== 'ready',
                )
              ? 'classificationPartial'
              : 'classificationRevisionLoaded';
        return this.page()?.items.length
          ? 'classificationPageLoaded'
          : 'classificationEmpty';
      default:
        return this.request() ? 'busy' : 'classificationSearchPrompt';
    }
  });
  protected readonly typeLabel = {
    text: 'classificationText',
    integer: 'classificationInteger',
    decimal: 'classificationDecimal',
    enum: 'classificationEnum',
    boolean: 'classificationBoolean',
    multi_select: 'classificationMultiSelect',
  } as const satisfies Record<
    AttributeDefinition['constraint']['type'],
    Message
  >;

  constructor() {
    this.name.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.invalidName.set(false));
    if (!this.exact && this.catalog === 'classes')
      inject(WorkspaceGoalNavigation)
        .incoming.pipe(takeUntilDestroyed())
        .subscribe((goal) => {
          if (
            goal?.kind !== 'article-classes' &&
            goal?.kind !== 'classified-articles'
          )
            return;
          this.name.reset();
          this.term.set(null);
          const { name, after } = this.selection();
          if (name || after)
            this.selection.set({ name: '', after: null, previous: [] });
        });
    effect(() => {
      this.context();
      this.name.reset();
    });
    effect((onCleanup) => {
      const request = this.request();
      this.loaded.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      const signal = controller.signal;
      let read: Promise<ViewRead>;
      switch (request.kind) {
        case 'revision':
          read =
            this.catalog === 'classes'
              ? readClassificationRevision(
                  headers,
                  signal,
                  request.reference,
                  request.locale,
                )
              : request.locale
                ? readLocalizedAttribute(
                    headers,
                    signal,
                    request.reference.id,
                    request.locale,
                  )
                : readClassificationAttribute(
                    headers,
                    signal,
                    request.reference.id,
                    null,
                  );
          break;
        case 'resolve':
          read = resolveClassification(
            headers,
            signal,
            this.catalog,
            request.term.locale,
            request.term.text,
          );
          break;
        case 'catalog':
          read = listClassification(
            headers,
            signal,
            this.catalog,
            request.selection.name,
            request.selection.after,
          );
          break;
      }
      void read.then((result) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ request, read: result });
      });
    });
  }

  protected filter(input: HTMLInputElement) {
    const name = this.name.value;
    if ((!this.legacy() || name !== '') && !validClassificationName(name)) {
      this.invalidName.set(true);
      input.focus();
      return;
    }
    if (this.legacy()) this.selection.set({ name, after: null, previous: [] });
    else this.term.set({ text: name, locale: this.preferences.locale() });
  }

  protected toggleLegacy() {
    this.legacy.update((legacy) => !legacy);
    this.term.set(null);
    this.selection.set({ name: '', after: null, previous: [] });
    this.name.reset();
  }

  protected previousPage() {
    const { name, previous } = this.selection();
    if (this.page() && previous.length)
      this.selection.set({
        name,
        after: previous.at(-1) ?? null,
        previous: previous.slice(0, -1),
      });
  }

  protected nextPage() {
    const next = this.page()?.next;
    const { name, after, previous } = this.selection();
    if (next)
      this.selection.set({ name, after: next, previous: [...previous, after] });
  }

  protected retry() {
    this.attempt.update((value) => value + 1);
  }
}
