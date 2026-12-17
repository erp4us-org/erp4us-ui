import {
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  type Signal,
} from '@angular/core';
import { ArticleApi } from './article-api';
import type { CatalogPage } from './article-catalog-api';
import {
  type Assignment,
  type ClassificationFacet,
  type ClassificationFilter,
  type ClassificationReference,
  classificationInterval,
  listClassification,
  maxClassificationFilters,
  readAssignment,
  readClassificationFacets,
} from './article-classification-api';
import { nominalLabel } from './article-classification-messages';
import { pooled } from './article-insights-api';
import type { ActiveFilter, ListFacet } from './filter-bar';
import { Preferences } from './preferences';
import { listColumns } from './list-columns';

type Category = ClassificationReference & { name: string };
type Choice = {
  filter: Extract<
    ClassificationFilter,
    {
      type:
        'text' | 'enum' | 'boolean' | 'integer_interval' | 'decimal_interval';
    }
  >;
  name: string;
};

/** Class summaries describe a revision, never just the current page. */
export class CatalogTraits {
  private readonly api = inject(ArticleApi);
  private readonly t = inject(Preferences).t;
  private readonly context = computed(() =>
    this.api.canReadClassification() &&
    this.api.canSearchArticles() &&
    this.enabled()
      ? this.api.scopedContext()
      : null,
  );
  private readonly categories = signal<readonly Category[]>([]);
  private readonly after = linkedSignal({
    source: this.context,
    computation: (): string | null => null,
  });
  private readonly next = signal<string | null>(null);
  readonly discoveryFailed = signal(false);
  private readonly category = linkedSignal({
    source: this.context,
    computation: (): Category | null => null,
  });
  private readonly choices = linkedSignal({
    source: this.category,
    computation: (): Choice[] => [],
  });
  readonly attributes = signal<readonly ClassificationFacet[]>([]);
  private readonly assignments = signal<ReadonlyMap<string, Assignment | null>>(
    new Map(),
  );
  readonly classification = computed(() => {
    const reference = this.category();
    return reference
      ? { reference, filters: this.choices().map((item) => item.filter) }
      : undefined;
  });
  readonly active = computed<ActiveFilter[]>(() => {
    const category = this.category();
    if (!category) return [];
    return [
      { key: 'category', label: category.name },
      ...this.choices().map(({ filter, name }) => ({
        key: filter.attributeId,
        label: `${name}: ${'min' in filter ? `${filter.min} – ${filter.max}${filter.type === 'decimal_interval' ? ' ' + filter.unit : ''}` : nominalLabel(filter, this.t())}`,
      })),
    ];
  });
  readonly columns = listColumns(() => {
    const category = this.category();
    const available = this.attributes().map(
      (attribute) => attribute.attributeId,
    );
    return {
      list: category ? `articles.${category.id}.${category.revision}` : null,
      available,
      defaults: available.slice(0, 2),
    };
  });
  readonly suggested = computed(() =>
    this.attributes().filter((attribute) =>
      this.columns.visible().includes(attribute.attributeId),
    ),
  );
  private readonly needsValues = computed(() => this.suggested().length > 0);
  readonly unavailable = signal(false);

  constructor(
    private readonly enabled: Signal<boolean>,
    page: Signal<CatalogPage | null>,
  ) {
    effect((cleanup) => {
      const context = this.context();
      const after = this.after();
      if (!after) this.categories.set([]);
      this.next.set(null);
      this.discoveryFailed.set(false);
      if (!context) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      void listClassification(
        this.api.requestHeaders(),
        controller.signal,
        'classes',
        '',
        after,
        50,
      ).then((result) => {
        if (controller.signal.aborted || this.context() !== context) return;
        if (result.kind !== 'ready') {
          this.discoveryFailed.set(true);
          return;
        }
        this.next.set(result.value.next);
        this.categories.update((previous) => [
          ...previous,
          ...result.value.items.filter((item) => item.kind === 'class'),
        ]);
      });
    });
    effect((cleanup) => {
      const category = this.category();
      this.attributes.set([]);
      this.unavailable.set(false);
      if (!category) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      void readClassificationFacets(
        this.api.requestHeaders(),
        controller.signal,
        category,
        [],
      ).then((result) => {
        if (controller.signal.aborted || this.category() !== category) return;
        if (result.kind !== 'ready') {
          this.unavailable.set(true);
          return;
        }
        this.attributes.set(
          result.value.attributes
            .filter((attribute) => attribute.recorded > 0)
            .sort(
              (a, b) =>
                Number(b.required) - Number(a.required) ||
                b.recorded - a.recorded,
            ),
        );
      });
    });
    effect((cleanup) => {
      const category = this.category();
      const items = page()?.items;
      this.assignments.set(new Map());
      if (!category || !items?.length || !this.needsValues()) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      const headers = this.api.requestHeaders();
      void pooled(
        items.map((item) => item.id),
        4,
        async (id) => {
          if (controller.signal.aborted) return null;
          const result = await readAssignment(
            headers,
            controller.signal,
            id,
            null,
          );
          const assignment =
            result.kind === 'ready' ? result.value.assignment : null;
          return assignment?.class_id === category.id &&
            assignment.class_revision === category.revision
            ? assignment
            : null;
        },
        (id, value) => {
          if (
            !controller.signal.aborted &&
            this.category() === category &&
            page()?.items === items
          )
            this.assignments.update((rows) => new Map(rows).set(id, value));
        },
      );
    });
  }

  sortValue(id: string, attributeId: string) {
    const nominal = this.assignments()
      .get(id)
      ?.values.find((item) => item.attribute_id === attributeId)?.nominal;
    if (!nominal) return null;
    if (nominal.type === 'integer' || nominal.type === 'decimal')
      return Number(nominal.value);
    return nominalLabel(nominal, this.t());
  }

  value(id: string, attributeId: string) {
    const assignment = this.assignments().get(id);
    if (assignment === undefined) return '…';
    if (!assignment) return this.t()('svcUnknown');
    const item = assignment.values.find(
      (value) => value.attribute_id === attributeId,
    );
    return item ? nominalLabel(item.nominal, this.t()) : '—';
  }

  facets(showCounts: boolean): ListFacet[] {
    if (!this.categories().length) return [];
    const facets: ListFacet[] = [
      {
        key: 'category',
        label: this.t()('catalogCategory'),
        options: [
          ...this.categories().map(({ id, name }) => ({
            value: id,
            label: name,
          })),
          ...(this.next()
            ? [{ value: 'more', label: this.t()('catalogMoreCategories') }]
            : []),
        ],
      },
    ];
    for (const attribute of this.attributes()) {
      if (
        this.choices().length >= maxClassificationFilters &&
        !this.choices().some(
          ({ filter }) => filter.attributeId === attribute.attributeId,
        )
      )
        continue;
      if (attribute.range) {
        const key = attribute.attributeId;
        const selected = this.choices().find(
          (item) => item.filter.attributeId === key,
        )?.filter;
        const bounds =
          selected && 'min' in selected ? selected : attribute.range;
        facets.push({
          key,
          label: attribute.unit
            ? `${attribute.name} (${attribute.unit})`
            : attribute.name,
          options: [],
          range: {
            min: String(bounds.min),
            max: String(bounds.max),
            valid: (min, max) => !!this.interval(attribute, min, max),
          },
        });
        continue;
      }
      if (attribute.type !== 'enum' && attribute.type !== 'boolean') continue;
      const options = attribute.values
        .filter((item) => item.count > 0)
        .map(({ value, count }) => ({
          value: String(value),
          label:
            typeof value === 'string'
              ? value
              : this.t()(value ? 'classificationTrue' : 'classificationFalse'),
          count: showCounts && !this.choices().length ? count : undefined,
        }));
      if (options.length)
        facets.push({
          key: attribute.attributeId,
          label: attribute.name,
          options,
        });
    }
    return facets;
  }

  choose(key: string, value: string) {
    if (key === 'category' && value === 'more') {
      this.after.set(this.next());
      return false;
    }
    if (key === 'category') {
      this.category.set(
        this.categories().find((category) => category.id === value) ?? null,
      );
      return true;
    }
    const facet = this.attributes().find(
      (attribute) => attribute.attributeId === key,
    );
    const item = facet?.values.find((option) => String(option.value) === value);
    if (!facet || !item) return false;
    const filter: Choice['filter'] =
      typeof item.value === 'boolean'
        ? { attributeId: key, type: 'boolean', value: item.value }
        : { attributeId: key, type: 'enum', value: item.value };
    return this.replace(facet, filter);
  }

  private interval(facet: ClassificationFacet, min: string, max: string) {
    if (facet.type === 'integer')
      return classificationInterval(
        facet.attributeId,
        { type: 'integer' },
        min,
        max,
      );
    if (facet.type === 'decimal' && facet.unit)
      return classificationInterval(
        facet.attributeId,
        { type: 'decimal', unit: facet.unit },
        min,
        max,
      );
    return null;
  }

  range(key: string, min: string, max: string) {
    const facet = this.attributes().find(
      (attribute) => attribute.attributeId === key,
    );
    if (!facet) return false;
    const filter = this.interval(facet, min, max);
    return !!filter && 'min' in filter && this.replace(facet, filter);
  }

  private replace(facet: ClassificationFacet, filter: Choice['filter']) {
    const key = facet.attributeId;
    const remaining = this.choices().filter(
      (entry) => entry.filter.attributeId !== key,
    );
    if (remaining.length >= maxClassificationFilters) return false;
    this.choices.set([...remaining, { filter, name: facet.name }]);
    return true;
  }

  remove(key: string) {
    if (key === 'category') this.category.set(null);
    else
      this.choices.update((entries) =>
        entries.filter((entry) => entry.filter.attributeId !== key),
      );
  }
}
