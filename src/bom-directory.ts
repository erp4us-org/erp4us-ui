import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  type TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { bomExplorerAccess } from './bom-explorer-access';
import { BomDraftCreate } from './bom-draft-create';
import {
  bomExplorerRoute,
  readBomDirectory,
  type BomCursor,
  type BomFilters,
  type BomPage,
  type BomResult,
} from './bom-explorer-api';
import { validSku } from './bom-revision-api';
import { FilterBar, type ActiveFilter } from './filter-bar';
import { PageSearch } from './page-search';
import { Term } from './master-data-glossary';
import { Preferences } from './preferences';
import { recordLinkScope } from './record-links';
import {
  RecordList,
  RecordCell,
  RecordHeading,
  type RecordColumn,
} from './record-list';
import { PageStepper, type PageSize } from './page-stepper';
import { Feedback, ListPanel, PageHeading, StatusLabel } from './ui';
import { Values } from './values';

@Component({
  imports: [
    ActionIcon,
    Term,
    BomDraftCreate,
    Feedback,
    FilterBar,
    ListPanel,
    PageHeading,
    StatusLabel,
    RecordList,
    RecordCell,
    RecordHeading,
    PageStepper,
    RouterLink,
    ReactiveFormsModule,
  ],
  templateUrl: './bom-directory.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    :host > details {
      margin-block-end: var(--section-gap);
    }
  `,
})
export class BomDirectory {
  protected readonly format = inject(Values).format;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  protected readonly base = bomExplorerRoute;
  protected readonly pageSize = signal<PageSize>(10);
  protected readonly rowKey = (row: BomPage['items'][number]) => row.identifier;
  protected readonly columns = computed(
    (): RecordColumn<BomPage['items'][number]>[] => {
      const t = this.t();
      return [
        {
          key: 'revision',
          label: t('bomRevision'),
          header: true,
          summary: 'reference',
          value: (row) => row.identifier,
          link: (row) => ({
            route: [this.base, row.sku, row.revision],
            queryParams: this.access.scopeQuery(),
          }),
        },
        {
          key: 'name',
          label: t('name'),
          summary: 'title',
          value: (row) => row.name,
        },
        {
          key: 'status',
          label: t('bomStatusFilter'),
          summary: 'status',
          sort: (row) => row.status,
        },
        {
          key: 'usage',
          label: t('bomUsage'),
          value: (row) =>
            t(row.usage === 'top_level' ? 'bomTopLevel' : 'bomSubassembly'),
        },
        {
          key: 'effectivity',
          label: t('bomEffectiveOn'),
          sort: (row) => row.valid_from,
        },
      ];
    },
  );
  protected readonly facets = computed(() => {
    const t = this.t();
    return [
      ...(this.access.canDraft()
        ? [
            {
              key: 'status',
              label: t('bomStatusFilter'),
              options: [
                { value: 'released', label: t('bomReleasedStatus') },
                { value: 'draft', label: t('bomDraftStatus') },
                { value: 'all', label: t('bomAllStatuses') },
              ],
            },
          ]
        : []),
      {
        key: 'sort',
        label: t('bomOrderBy'),
        options: [
          { value: 'sku', label: t('sku') },
          { value: 'name', label: t('name') },
        ],
      },
    ];
  });
  protected choose({ key, value }: { key: string; value: string }) {
    if (
      key === 'status' &&
      this.access.canDraft() &&
      (value === 'draft' || value === 'all' || value === 'released')
    ) {
      this.status.setValue(value);
      this.criteria.update((current) => ({ ...current, status: value }));
    } else if (key === 'sort' && (value === 'sku' || value === 'name')) {
      this.sort.setValue(value);
      this.criteria.update((current) => ({ ...current, sort: value }));
    }
  }
  private readonly params = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly scope = computed(() => {
    const params = this.params();
    const scope = recordLinkScope(params);
    const q = params.getAll('q');
    const sku = params.getAll('sku');
    return params.keys.some(
      (key) => !['tenant', 'organization', 'q', 'sku'].includes(key),
    ) ||
      q.length + sku.length > 1 ||
      (q.length > 0 && !/^[^\p{Cc}]{1,64}$/u.test(q[0])) ||
      (sku.length > 0 && !validSku(sku[0])) ||
      ((q.length || sku.length) && !scope)
      ? 'invalid'
      : scope;
  });
  protected readonly access = bomExplorerAccess(this.scope);
  protected readonly exactSku = computed(() => this.params().get('sku'));
  protected readonly query = new FormControl('', { nonNullable: true });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  protected readonly status = new FormControl<BomFilters['status']>(
    'released',
    { nonNullable: true },
  );
  protected readonly sort = new FormControl<BomFilters['sort']>('sku', {
    nonNullable: true,
  });
  protected readonly asOf = new FormControl('', { nonNullable: true });
  private readonly criteria = linkedSignal({
    source: () => ({ context: this.access.context(), params: this.params() }),
    computation: ({ params }): BomFilters => ({
      status: untracked(() =>
        this.access.canDraft() ? this.status.value : 'released',
      ),
      sort: untracked(() => this.sort.value),
      asOf: untracked(() => this.asOf.value),
      q: params.get('q') ?? undefined,
      sku: params.get('sku') ?? undefined,
    }),
  });
  protected readonly activeFilters = computed(() => {
    const { status, asOf, q, sort } = this.criteria();
    const t = this.t();
    const filters: ActiveFilter[] = [];
    if (q) filters.push({ key: 'q', label: `“${q}”` });
    if (sort === 'name')
      filters.push({ key: 'sort', label: `${t('bomOrderBy')}: ${t('name')}` });
    if (status !== 'released')
      filters.push({
        key: 'status',
        label: `${t('bomStatusFilter')}: ${t(status === 'draft' ? 'bomDraftStatus' : 'bomAllStatuses')}`,
      });
    if (asOf)
      filters.push({ key: 'asOf', label: `${t('bomEffectiveOn')}: ${asOf}` });
    return filters;
  });
  protected readonly cursors = linkedSignal({
    source: () => [this.criteria(), this.pageSize()],
    computation: (): (BomCursor | null)[] => [null],
  });
  protected readonly result = signal<BomResult<BomPage> | null>(null);
  protected readonly page = computed(() => {
    const result = this.result();
    return result && 'value' in result ? result.value : null;
  });
  protected readonly notice = computed(() => {
    const error = this.access.error();
    if (error) return error;
    const result = this.result();
    if (!result) return 'busy';
    return 'message' in result
      ? result.message
      : result.value.items.length
        ? null
        : 'bomNoRevisions';
  });
  private readonly refresh = signal(0);

  constructor() {
    effect(() => {
      this.access.context();
      untracked(() => {
        this.status.reset();
        this.sort.reset();
        this.asOf.reset();
      });
    });
    effect(() => {
      const q = this.params().get('q') ?? '';
      untracked(() => this.query.reset(q));
    });
    inject(PageSearch).register({
      label: 'bomExplorer',
      placeholder: 'searchPlaceholderBoms',
      url: 'page',
      available: computed(() => !!this.access.context()),
      query: computed(() => this.criteria().q ?? ''),
      filters: this.searchFilters,
      search: (text) => {
        this.query.setValue(text.slice(0, 64));
        this.apply();
      },
      clear: () => this.clearFilters(),
    });
    effect((onCleanup) => {
      const filters = this.criteria();
      const cursor = this.cursors().at(-1) ?? null;
      this.refresh();
      this.result.set(null);
      if (!this.access.context()) return;
      const active = new AbortController();
      onCleanup(() => active.abort());
      const owner = this.access.owner(active.signal);
      if (!owner.current()) return;
      void readBomDirectory(owner, filters, cursor, this.pageSize()).then(
        (result) => {
          if (owner.current()) this.result.set(result);
        },
      );
    });
  }

  protected apply() {
    const term = this.query.value.trim();
    if (term !== (this.params().get('q') ?? '')) {
      // The keyword stays in the link so the result can be bookmarked and reopened.
      void this.router.navigate([this.base], {
        queryParams: { ...this.access.scopeQuery(), q: term || undefined },
      });
      return;
    }
    this.criteria.update((value) => ({
      ...value,
      status: this.access.canDraft() ? this.status.value : 'released',
      sort: this.sort.value,
      asOf: this.asOf.value,
    }));
  }

  protected clearFilters() {
    this.query.reset();
    this.status.reset();
    this.sort.reset();
    this.asOf.reset();
    this.apply();
  }

  protected removeFilter(key: string) {
    if (key === 'q') {
      this.query.reset();
      this.apply();
    } else if (key === 'sort') {
      this.choose({ key, value: 'sku' });
    } else if (key === 'status') {
      this.status.reset();
      this.criteria.update((value) => ({
        ...value,
        status: this.status.value,
      }));
    } else if (key === 'asOf') {
      this.asOf.reset();
      this.criteria.update((value) => ({ ...value, asOf: this.asOf.value }));
    }
  }

  protected move(cursor: BomCursor | null) {
    this.cursors.update((pages) =>
      cursor ? [...pages, cursor] : pages.slice(0, -1),
    );
  }

  protected retry() {
    this.refresh.update((count) => count + 1);
  }
}
