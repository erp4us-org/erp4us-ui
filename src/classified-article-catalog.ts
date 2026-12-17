import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import {
  readPimCatalog,
  type ArticlePosition,
  type ArticleSort,
  type CatalogArticle,
  type PimFilters,
} from './article-catalog-api';
import {
  classificationInterval,
  listClassifiedArticles,
  maxClassificationFilters,
  nominalFromInput,
  readClassificationFacets,
  searchClassifiedArticles,
  type ClassificationFacet,
  type ClassificationFacets,
  type ClassificationFilter,
  type ClassificationRead,
  type ClassificationReference,
  type ClassifiedArticle,
  type ResolvedClass,
} from './article-classification-api';
import { nominalLabel } from './article-classification-messages';
import { lifecycleLabels } from './article-pim';
import {
  ArticlePimFilters,
  pimFilterForm,
  selectedPimFilters,
} from './article-pim-filters';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { PageStepper, type PageSize } from './page-stepper';
import { Feedback } from './ui';
import { PageSearch, type PageSearchContext } from './page-search';

type Cursor = string | ArticlePosition;
interface PageSelection {
  filters: readonly ClassificationFilter[];
  query: string;
  sort: ArticleSort;
  pim: PimFilters | null;
  after: Cursor | null;
  previous: (Cursor | null)[];
}

function filterRow() {
  return new FormGroup({
    attribute: new FormControl('', { nonNullable: true }),
    value: new FormControl('', { nonNullable: true }),
    interval: new FormControl(false, { nonNullable: true }),
    maximum: new FormControl('', { nonNullable: true }),
  });
}

@Component({
  selector: 'erp-classified-article-catalog',
  imports: [
    ActionIcon,
    ReactiveFormsModule,
    RouterLink,
    Feedback,
    ArticlePimFilters,
    PageStepper,
  ],
  templateUrl: './classified-article-catalog.html',
  styles: `
    section {
      margin-block: var(--space-3);
      overflow-wrap: anywhere;
    }
    fieldset,
    .catalog-actions {
      display: flex;
      align-items: end;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    fieldset {
      min-inline-size: 0;
      margin: 0 0 var(--space-3);
    }
    fieldset > div {
      flex: 1 1 14rem;
      min-inline-size: 0;
    }
    select,
    input {
      inline-size: 100%;
    }
    .interval-choice input {
      inline-size: auto;
    }
    small {
      display: block;
    }
    .exact-value {
      white-space: pre-wrap;
    }
    .applied-filters {
      margin-block: var(--space-3);
    }
    .facets dl {
      display: grid;
      gap: var(--space-1) 0;
    }
    .facets dt {
      font-weight: 600;
      margin-block-start: var(--space-2);
    }
    .facets dd {
      margin: 0;
    }
    .facets :is(ul, p) {
      margin-block: 0;
    }
  `,
})
export class ClassifiedArticleCatalog {
  private readonly api = inject(ArticleApi);
  readonly reference = input.required<ClassificationReference>();
  readonly slots = input.required<ResolvedClass['slots']>();
  readonly className = input.required<string>();
  readonly scopeLabel = input.required<string>();
  protected readonly t = inject(Preferences).t;
  protected readonly lifecycleLabels = lifecycleLabels;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly form = new FormGroup({
    query: new FormControl('', { nonNullable: true }),
    sort: new FormControl<ArticleSort>('relevance', { nonNullable: true }),
    filters: new FormArray([filterRow()]),
    pim: pimFilterForm(),
  });
  protected readonly filters = this.form.controls.filters;
  private readonly edits = toSignal(this.form.valueChanges);
  protected readonly attributes = computed(() => {
    this.edits();
    return this.filters.getRawValue().map(({ attribute }) => attribute);
  });
  private readonly slotsById = computed(
    () => new Map(this.slots().map((slot) => [slot.id, slot.definition])),
  );
  protected readonly hasMembership = computed(() =>
    this.slots().some(({ id }) => this.isMembership(id)),
  );
  protected readonly canAdd = computed(() => {
    const supported = this.slots().filter(
      ({ definition }) =>
        definition.kind === 'ready' &&
        definition.value.constraint.type !== 'multi_select',
    ).length;
    return (
      !this.attributes().some((id) => this.isMembership(id)) &&
      this.attributes().length < Math.min(maxClassificationFilters, supported)
    );
  });
  protected readonly unsupported = computed(() =>
    this.attributes().map((attribute): Message | null => {
      if (!attribute) return null;
      const definition = this.slotsById().get(attribute);
      if (definition?.kind === 'unknown')
        return 'classificationUnknownAttribute';
      return definition?.kind === 'ready'
        ? null
        : 'classificationUnavailableAttribute';
    }),
  );
  protected readonly hasUnsupported = computed(() =>
    this.unsupported().some((message) => message !== null),
  );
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
  protected readonly invalid = signal<{
    index: number;
    field: 'attribute' | 'value';
    message: Message;
  } | null>(null);
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    reference: this.reference(),
  }));
  protected readonly selection = linkedSignal({
    source: this.context,
    computation: (): PageSelection | null => null,
  });
  private readonly attempt = signal(0);
  protected readonly pageSize = signal<PageSize>(25);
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
    read: ClassificationRead<{
      items: (ClassifiedArticle | CatalogArticle)[];
      next: Cursor | null;
      truncated?: boolean;
    }>;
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
      case 'unsupported':
        if (this.selection()?.pim) return 'pimCatalogUnsupported';
        return this.selection()?.query
          ? 'classifiedTextUnsupported'
          : 'classifiedUnsupported';
      case 'incompatible':
        return 'classifiedIncompatible';
      case 'ready':
        if (this.page()?.truncated) return 'catalogTruncated';
        return this.page()?.items.length
          ? 'classifiedPageLoaded'
          : 'classifiedEmpty';
      default:
        return 'busy';
    }
  });

  /** Facets depend on the class and attribute filters, not on paging. */
  private readonly facetRequest = computed(
    () => {
      const selection = this.selection();
      if (
        !selection ||
        !this.api.canSearchArticles() ||
        !this.api.canReadClassification()
      )
        return null;
      return {
        context: this.context(),
        filters: selection.filters,
        attempt: this.attempt(),
      };
    },
    {
      equal: (left, right) =>
        left === right ||
        (!!left &&
          !!right &&
          left.context === right.context &&
          left.filters === right.filters &&
          left.attempt === right.attempt),
    },
  );
  protected readonly facets =
    signal<ClassificationRead<ClassificationFacets> | null>(null);
  protected readonly facetNotice = computed<Message | null>(() => {
    if (!this.facetRequest()) return null;
    switch (this.facets()?.kind) {
      case undefined:
        return 'classifiedFacetsLoading';
      case 'ready':
        return null;
      case 'denied':
        return 'classifiedFacetsDenied';
      case 'incompatible':
        return this.selection()?.filters.some(
          ({ type }) => type === 'multi_select',
        )
          ? 'classifiedFacetsMembership'
          : 'classifiedFacetsUnavailable';
      case 'unsupported':
      case 'unknown':
        return 'classifiedFacetsUnsupported';
      default:
        return 'classifiedFacetsUnavailable';
    }
  });

  private readonly searchForm =
    viewChild<ElementRef<HTMLFormElement>>('searchForm');
  // Text comes from the central search; the page keeps only its filters.
  private readonly pageSearchContext: PageSearchContext = {
    label: 'findArticlesByClassification',
    placeholder: 'searchPlaceholderArticles',
    url: 'memory',
    query: computed(() => this.selection()?.query ?? ''),
    search: (text) => this.searchText(text),
    clear: () => this.searchText(''),
  };

  private searchText(text: string) {
    const form = this.searchForm()?.nativeElement;
    if (!form) return;
    this.form.controls.query.setValue(text.trim());
    this.search(form);
  }

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    effect((onCleanup) => {
      const request = this.facetRequest();
      this.facets.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readClassificationFacets(
        this.api.requestHeaders(),
        controller.signal,
        request.context.reference,
        request.filters,
      ).then((read) => {
        if (
          !controller.signal.aborted &&
          this.facetRequest() === request &&
          this.api.credentialStillCurrent()
        )
          this.facets.set(read);
      });
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.invalid.set(null);
      this.selection.set(null);
    });
    effect((onCleanup) => {
      const request = this.request();
      this.loaded.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { filters, after, query, sort, pim } = request.selection;
      const headers = this.api.requestHeaders();
      const reference = request.context.reference;
      const readPage = pim
        ? readPimCatalog(
            query,
            pim,
            typeof after === 'object' ? after : null,
            sort,
            headers,
            controller.signal,
            { reference, filters },
            this.pageSize(),
          ).then((result) => {
            if ('page' in result)
              return { kind: 'ready' as const, value: result.page };
            const kind = {
              denied: 'denied',
              invalid: 'incompatible',
              pimCatalogUnsupported: 'unsupported',
              unavailable: 'unavailable',
              listUnavailable: 'unavailable',
              catalogSortUnavailable: 'unsupported',
            } as const;
            return { kind: kind[result.error] };
          })
        : query
          ? searchClassifiedArticles(
              headers,
              controller.signal,
              reference,
              filters,
              query,
              sort,
              typeof after === 'object' ? after : null,
              this.pageSize(),
            )
          : listClassifiedArticles(
              headers,
              controller.signal,
              reference,
              filters,
              typeof after === 'string' ? after : null,
              this.pageSize(),
            );
      void readPage.then((read) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ request, read });
      });
    });
  }

  protected facetName(facet: ClassificationFacet) {
    return this.slotsById().has(facet.attributeId)
      ? this.slotName(facet.attributeId)
      : facet.name;
  }

  protected facetValue(value: string | boolean) {
    return typeof value === 'boolean'
      ? this.t()(value ? 'classificationTrue' : 'classificationFalse')
      : value;
  }

  protected constraint(attribute: string) {
    const definition = this.slotsById().get(attribute);
    return definition?.kind === 'ready' ? definition.value.constraint : null;
  }

  protected isMembership(attribute: string) {
    return this.constraint(attribute)?.type === 'multi_select';
  }

  protected slotName(attribute: string) {
    const definition = this.slotsById().get(attribute);
    if (definition?.kind !== 'ready') return attribute;
    const { name } = definition.value;
    return this.ambiguousNames().has(name) ? `${name} (${attribute})` : name;
  }

  protected filterLabel(filter: ClassificationFilter): string {
    if (filter.type === 'integer_interval')
      return `${filter.min} – ${filter.max}`;
    if (filter.type === 'decimal_interval')
      return `${filter.min} – ${filter.max} ${filter.unit}`;
    return filter.type === 'multi_select'
      ? filter.value
      : nominalLabel(filter, this.t());
  }

  protected addFilter(form: HTMLFormElement) {
    if (!this.canAdd()) return;
    this.filters.push(filterRow());
    this.focusAttribute(form, this.filters.length - 1);
  }

  protected removeFilter(form: HTMLFormElement, index: number) {
    if (this.filters.length === 1) {
      this.filters.at(0).reset();
      this.focusAttribute(form, 0);
      return;
    }
    this.filters.removeAt(index);
    this.focusAttribute(form, Math.min(index, this.filters.length - 1));
  }

  protected resetFilters(form: HTMLFormElement) {
    while (this.filters.length > 1) this.filters.removeAt(1);
    this.form.reset({ query: this.form.controls.query.value });
    this.focusAttribute(form, 0);
  }

  private focusAttribute(form: HTMLFormElement, index: number) {
    requestAnimationFrame(() =>
      form
        .querySelector<HTMLElement>(`#classified-attribute-${index}`)
        ?.focus(),
    );
  }

  protected search(form: HTMLFormElement) {
    const rows = this.filters.getRawValue();
    const query = this.form.controls.query.value.trim();
    const sort = this.form.controls.sort.value;
    const pim = selectedPimFilters(this.form.controls.pim);
    if ([...query].length > 120 || /\p{Cc}/u.test(query)) {
      this.invalid.set({
        index: -1,
        field: 'value',
        message: 'catalogInvalid',
      });
      return;
    }
    const filters: ClassificationFilter[] = [];
    for (const [
      index,
      { attribute, value, interval, maximum },
    ] of rows.entries()) {
      if (!attribute && rows.length === 1) break;
      if (
        !attribute ||
        filters.some(({ attributeId }) => attributeId === attribute)
      ) {
        this.reject(
          form,
          index,
          'attribute',
          attribute ? 'classifiedDuplicate' : 'classifiedChooseAttribute',
        );
        return;
      }
      const constraint = this.constraint(attribute);
      if (!constraint) return;
      if (pim && constraint.type === 'multi_select') {
        this.reject(form, index, 'attribute', 'pimMembershipIncompatible');
        return;
      }
      if (query && constraint.type === 'multi_select') {
        this.reject(form, index, 'attribute', 'classifiedTextMembership');
        return;
      }
      if (constraint.type === 'multi_select' && rows.length !== 1) {
        this.reject(form, index, 'attribute', 'classifiedMembershipHint');
        return;
      }
      if (
        interval &&
        (constraint.type === 'decimal' || constraint.type === 'integer')
      ) {
        const criterion = classificationInterval(
          attribute,
          constraint,
          value,
          maximum,
        );
        if (!criterion) {
          this.reject(form, index, 'value', 'classifiedInvalidInterval');
          return;
        }
        filters.push(criterion);
        continue;
      }
      const nominal =
        constraint.type === 'multi_select'
          ? constraint.allowed_ids.includes(value)
            ? { type: constraint.type, value }
            : null
          : nominalFromInput(constraint, value);
      if (!nominal) {
        this.reject(form, index, 'value', 'classifiedInvalidValue');
        return;
      }
      filters.push({ attributeId: attribute, ...nominal });
    }
    this.selection.set({
      filters,
      query,
      sort,
      pim,
      after: null,
      previous: [],
    });
  }

  private reject(
    form: HTMLFormElement,
    index: number,
    field: 'attribute' | 'value',
    message: Message,
  ) {
    this.invalid.set({ index, field, message });
    form.querySelector<HTMLElement>(`#classified-${field}-${index}`)?.focus();
  }

  protected resize(size: PageSize) {
    this.pageSize.set(size);
    this.selection.update(
      (view) => view && { ...view, after: null, previous: [] },
    );
  }

  protected previousPage() {
    const selection = this.selection();
    if (selection?.previous.length)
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
