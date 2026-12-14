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
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideRefreshCw,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { DocumentDetail } from './document-detail';
import { DocumentTable, type DocumentLink } from './document-table';
import {
  documentFormat,
  documentFormats,
  documentsRoute,
} from './document-types';
import {
  documentGrants,
  documentSorts,
  listDocuments,
  readDocumentVersion,
  validCategoryCode,
  validDocumentQuery,
  validMediaType,
  type DocumentFilters,
  type DocumentPage,
  type DocumentRecord,
  type DocumentSort,
} from './documents-api';
import { documentFailure, DocumentsContext } from './documents-context';
import { FilterBar, type ActiveFilter } from './filter-bar';
import type { Message } from './messages';
import { PageSearch } from './page-search';
import { Preferences } from './preferences';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { Feedback, ListPanel, PageHeading, type Crumb } from './ui';

const filterKeys = ['q', 'category', 'type', 'sort'] as const;

type Result =
  | { kind: 'loading' }
  | { kind: 'error'; message: Message }
  | { kind: 'ready'; page: DocumentPage };

// Parses the bookmarkable list criteria; anything else makes the link invalid.
function criteria(
  params: Pick<URLSearchParams, 'getAll'> & { keys: readonly string[] },
): DocumentFilters | null {
  if (
    params.keys.some(
      (key) =>
        !['tenant', 'organization', ...filterKeys].includes(key) ||
        params.getAll(key).length !== 1,
    )
  )
    return null;
  const [q] = params.getAll('q');
  const [category] = params.getAll('category');
  const [mediaType] = params.getAll('type');
  const [sort] = params.getAll('sort');
  const matchedSort = documentSorts.find((choice) => choice === sort);
  if (
    (q !== undefined && !validDocumentQuery(q)) ||
    (category !== undefined && !validCategoryCode(category)) ||
    (mediaType !== undefined && !validMediaType(mediaType)) ||
    (sort !== undefined && !matchedSort)
  )
    return null;
  return {
    q: q?.trim(),
    category,
    mediaType,
    sort: matchedSort,
  };
}

// The central document list: every document of the selected scope that
// the owners let this user read, found through the Workspace search and the
// filters Documents supports (text, category, file type, order).
@Component({
  imports: [
    DocumentDetail,
    DocumentTable,
    Feedback,
    FilterBar,
    ListPanel,
    PageHeading,
    ReactiveFormsModule,
    LucideChevronLeft,
    LucideChevronRight,
    LucideRefreshCw,
  ],
  templateUrl: './documents-directory.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
  `,
})
export class DocumentsDirectory {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly documents = inject(DocumentsContext);
  protected readonly t = inject(Preferences).t;
  protected readonly formats = documentFormats;
  protected readonly sorts = documentSorts;
  private readonly path = toSignal(this.route.url, { requireSync: true });
  private readonly params = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly documentId = computed(() => {
    const id = this.path()[1]?.path;
    return id && isArticleId(id) ? id.toLowerCase() : id ? 'invalid' : null;
  });
  private readonly scope = computed(() => recordLinkScope(this.params()));
  protected readonly filters = computed(() =>
    this.documentId() ? {} : criteria(this.params()),
  );
  protected readonly access = computed((): Message | null => {
    const scope = this.scope();
    const id = this.documentId();
    if (
      scope === 'invalid' ||
      id === 'invalid' ||
      !this.filters() ||
      (id && (!scope || this.params().keys.length !== 2))
    )
      return 'recordScopeDenied';
    if (!this.api.freshCredential()) return 'documentsSignIn';
    const error = recordScopeStatus(
      scope,
      this.api.grant(),
      this.api.grants(),
      documentGrants.read,
    );
    if (error) return error;
    if (!this.documents.can(documentGrants.read)) return 'documentsDenied';
    if (!id && !this.documents.can(documentGrants.directory))
      return 'documentsDirectoryDenied';
    return null;
  });
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.documents.scope()),
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  protected readonly title = signal<string | null>(null);
  protected readonly crumbs = computed<readonly Crumb[]>(() =>
    this.documentId()
      ? [
          {
            label: 'documentsDirectory',
            route: documentsRoute,
            queryParams: this.scopeQuery(),
          },
        ]
      : [],
  );
  protected readonly form = new FormGroup({
    category: new FormControl('', { nonNullable: true }),
    type: new FormControl('', { nonNullable: true }),
    sort: new FormControl<DocumentSort>('updated_desc', { nonNullable: true }),
  });
  protected readonly activeFilters = computed(() => {
    const filters = this.filters();
    const t = this.t();
    const active: ActiveFilter[] = [];
    if (!filters) return active;
    if (filters.q) active.push({ key: 'q', label: `“${filters.q}”` });
    if (filters.category)
      active.push({
        key: 'category',
        label: `${t('documentsCategory')}: ${this.documents.categoryName(filters.category)}`,
      });
    if (filters.mediaType)
      active.push({
        key: 'type',
        label: `${t('documentsFileType')}: ${t(documentFormat(filters.mediaType).label)}`,
      });
    if (filters.sort && filters.sort !== 'updated_desc')
      active.push({
        key: 'sort',
        label: `${t('documentsSort')}: ${t(this.sortLabel(filters.sort))}`,
      });
    return active;
  });
  private readonly request = computed(() => ({
    filters: this.filters(),
    access: this.access(),
    listing: !this.documentId(),
    context: this.documents.context(),
  }));
  protected readonly cursors = linkedSignal({
    source: this.request,
    computation: (): (string | undefined)[] => [undefined],
  });
  private readonly reload = signal(0);
  protected readonly result = linkedSignal({
    source: () => ({ request: this.request(), cursors: this.cursors() }),
    computation: (): Result => ({ kind: 'loading' }),
  });
  protected readonly downloading = signal<string | null>(null);
  protected readonly notice = linkedSignal({
    source: this.request,
    computation: (): Message | null => null,
  });
  private readonly searchFilters =
    viewChild<TemplateRef<unknown>>('searchFilters');
  protected readonly link = (document: DocumentRecord): DocumentLink => ({
    route: [documentsRoute, document.document_id],
    queryParams: this.scopeQuery(),
  });
  private controller?: AbortController;

  constructor() {
    inject(PageSearch).register({
      label: 'documentsDirectory',
      query: computed(() => this.filters()?.q ?? ''),
      filters: this.searchFilters,
      search: (text) => this.apply(text),
      clear: () => this.clear(),
    });
    effect(() => {
      const filters = this.filters();
      untracked(() =>
        this.form.reset({
          category: filters?.category ?? '',
          type: filters?.mediaType ?? '',
          sort: filters?.sort ?? 'updated_desc',
        }),
      );
    });
    effect(() => {
      if (!this.access()) untracked(() => this.documents.loadCategories());
    });
    effect((onCleanup) => {
      const request = this.request();
      const filters = request.filters;
      const cursor = this.cursors().at(-1);
      this.reload();
      const controller = new AbortController();
      this.controller = controller;
      onCleanup(() => controller.abort());
      if (request.access || !request.listing || !filters) return;
      untracked(() => {
        this.result.set({ kind: 'loading' });
        void listDocuments(
          filters,
          this.documents.headers(),
          controller.signal,
          cursor,
        ).then((result) => {
          if (
            this.request() !== request ||
            !this.documents.current(request.context, controller.signal)
          )
            return;
          this.result.set(
            result.ok
              ? { kind: 'ready', page: result.value }
              : {
                  kind: 'error',
                  message:
                    result.status === 400
                      ? 'documentsFilterRejected'
                      : documentFailure(result.status),
                },
          );
        });
      });
    });
  }

  protected sortLabel(sort: DocumentSort): Message {
    return (
      {
        updated_desc: 'documentsSortUpdated',
        created_desc: 'documentsSortCreated',
        title_asc: 'documentsSortTitleAsc',
        title_desc: 'documentsSortTitleDesc',
      } as const
    )[sort];
  }

  // Criteria live in the link so a result can be bookmarked and reopened.
  protected apply(text = this.filters()?.q ?? '') {
    const q = text.trim();
    if (q && !validDocumentQuery(q)) {
      this.notice.set('documentsQueryInvalid');
      return;
    }
    const { category, type, sort } = this.form.getRawValue();
    void this.router.navigate([documentsRoute], {
      queryParams: {
        ...this.scopeQuery(),
        q: q || undefined,
        category: category || undefined,
        type: type || undefined,
        sort: sort === 'updated_desc' ? undefined : sort,
      },
    });
  }

  protected clear() {
    this.form.reset();
    this.apply('');
  }

  protected removeFilter(key: string) {
    if (key === 'q') return this.apply('');
    if (key === 'category') this.form.controls.category.reset();
    if (key === 'type') this.form.controls.type.reset();
    if (key === 'sort') this.form.controls.sort.reset();
    this.apply();
  }

  protected next(cursor: string) {
    this.cursors.update((cursors) => [...cursors, cursor]);
  }

  protected previous() {
    this.cursors.update((cursors) =>
      cursors.length > 1 ? cursors.slice(0, -1) : cursors,
    );
  }

  protected retry() {
    this.reload.update((count) => count + 1);
  }

  protected async downloadLatest(document: DocumentRecord) {
    const signal = this.controller?.signal;
    const context = this.documents.context();
    if (!signal || this.downloading()) return;
    this.downloading.set(document.document_id);
    this.notice.set('documentsDownloading');
    const version = await readDocumentVersion(
      document.document_id,
      document.current.version,
      this.documents.headers(),
      signal,
    );
    const failure = !this.documents.current(context, signal)
      ? null
      : version.ok
        ? await this.documents.save(version.value, signal)
        : documentFailure(version.status);
    this.downloading.set(null);
    if (this.documents.current(context, signal)) this.notice.set(failure);
  }
}
