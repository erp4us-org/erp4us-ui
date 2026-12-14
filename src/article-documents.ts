import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideDownload,
  LucideFileText,
  LucidePlus,
  LucideRefreshCw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  documentDownloadGrant,
  documentHistoryLimit,
  documentReadGrant,
  documentUploadGrant,
  downloadDocumentVersion,
  listArticleDocuments,
  readArticleDocument,
  readDocumentVersion,
  readDocumentVersions,
  type ArticleDocument,
  type DocumentPage,
  type DocumentVersion,
} from './article-documents-api';
import { ArticleDatasheetUpload } from './article-datasheet-upload';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { articleDocumentFragment, recordScopeQuery } from './record-links';
import { Feedback, Section, StatusLabel } from './ui';

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: Message }
  | { kind: 'list'; page: DocumentPage }
  | {
      kind: 'document';
      document: ArticleDocument;
      versions: DocumentVersion[];
    };

function readFailure(status: number): View {
  return {
    kind: 'error',
    message:
      status === 401 || status === 403
        ? 'documentsDenied'
        : status === 404
          ? 'documentsMissing'
          : 'documentsUnavailable',
  };
}

@Component({
  selector: 'erp-article-documents',
  imports: [
    ArticleDatasheetUpload,
    Feedback,
    RouterLink,
    Section,
    StatusLabel,
    LucideArrowLeft,
    LucideArrowRight,
    LucideDownload,
    LucideFileText,
    LucidePlus,
    LucideRefreshCw,
  ],
  templateUrl: './article-documents.html',
  styles: `
    .document-rows {
      padding: 0;
      margin-block: var(--section-gap);
      list-style: none;
    }

    .document-rows li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--space-2);
      padding-block: var(--table-cell-block);
      border-block-end: var(--border-width) solid var(--edge);
    }

    .document-rows li :is(small, a),
    h3 {
      overflow-wrap: anywhere;
    }

    .document-rows small {
      display: block;
    }
  `,
})
export class ArticleDocuments {
  readonly articleId = input.required<string>();
  protected readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  private readonly api = inject(ArticleApi);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fragment = toSignal(this.route.fragment, {
    requireSync: true,
  });
  protected readonly selected = computed(() =>
    articleDocumentFragment(this.fragment()),
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly canUpload = computed(
    () =>
      this.api.canRenameArticles() &&
      !!this.api.grant()?.permissions.includes(documentUploadGrant),
  );
  protected readonly canDownload = computed(
    () => !!this.api.grant()?.permissions.includes(documentDownloadGrant),
  );
  private readonly selection = computed(() => ({
    articleId: this.articleId(),
    documentId: this.selected(),
    context: this.api.scopedContext(),
  }));
  protected readonly view = linkedSignal({
    source: this.selection,
    computation: (): View => ({ kind: 'loading' }),
  });
  protected readonly editing = linkedSignal({
    source: this.selection,
    computation: () => false,
  });
  protected readonly downloading = linkedSignal({
    source: this.selection,
    computation: (): number | null => null,
  });
  protected readonly downloadNotice = linkedSignal({
    source: this.selection,
    computation: (): Message | null => null,
  });
  protected readonly publication = linkedSignal({
    source: () => ({
      articleId: this.articleId(),
      context: this.api.scopedContext(),
    }),
    computation: (): { documentId: string; version: number } | null => null,
  });
  protected readonly historyLimit = documentHistoryLimit;
  private readonly status =
    viewChild.required<ElementRef<HTMLElement>>('status');
  private readonly documentHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('documentHeading');
  private controller?: AbortController;

  constructor() {
    effect((onCleanup) => {
      const selection = this.selection();
      const controller = new AbortController();
      this.controller = controller;
      onCleanup(() => controller.abort());
      untracked(() => void this.load(selection, controller.signal));
    });
  }

  protected versionLabel(version: number): string {
    return `${this.t()('documentsVersion')} ${new Intl.NumberFormat(this.preferences.locale()).format(version)}`;
  }

  protected releasedAt(timestamp: string): string {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(timestamp));
  }

  private current(
    selection: ReturnType<ArticleDocuments['selection']>,
    signal: AbortSignal,
  ): boolean {
    return (
      !signal.aborted &&
      this.selection() === selection &&
      this.api.credentialStillCurrent() &&
      this.api.canSearchArticles() &&
      !!this.api.grant()?.permissions.includes(documentReadGrant)
    );
  }

  protected refresh(cursor?: string) {
    const signal = this.controller?.signal;
    if (
      !signal ||
      this.view().kind === 'loading' ||
      this.downloading() !== null
    )
      return;
    this.status().nativeElement.focus();
    void this.load(this.selection(), signal, cursor);
  }

  private async load(
    selection: ReturnType<ArticleDocuments['selection']>,
    signal: AbortSignal,
    cursor?: string,
  ) {
    if (!this.current(selection, signal)) return;
    this.view.set({ kind: 'loading' });
    this.downloadNotice.set(null);
    const { articleId, documentId } = selection;
    const headers = this.api.requestHeaders();
    if (!documentId) {
      const result = await listArticleDocuments(
        articleId,
        headers,
        signal,
        cursor,
      );
      if (this.current(selection, signal))
        this.view.set(
          result.ok
            ? { kind: 'list', page: result.value }
            : readFailure(result.status),
        );
      return;
    }
    const result = await readArticleDocument(
      articleId,
      documentId,
      headers,
      signal,
    );
    if (!this.current(selection, signal)) return;
    if (!result.ok) {
      this.view.set(readFailure(result.status));
      return;
    }
    const document = result.value;
    const versions = await readDocumentVersions(documentId, headers, signal);
    if (!this.current(selection, signal)) return;
    if (!versions.ok) {
      this.view.set(readFailure(versions.status));
      return;
    }
    if (
      versions.value.length !==
      Math.min(document.current.version, documentHistoryLimit)
    ) {
      this.view.set({ kind: 'error', message: 'documentsHistoryChanged' });
      return;
    }
    if (document.current.version > documentHistoryLimit) {
      const latest = await readDocumentVersion(
        documentId,
        document.current.version,
        headers,
        signal,
      );
      if (!this.current(selection, signal)) return;
      if (!latest.ok) {
        this.view.set(readFailure(latest.status));
        return;
      }
      versions.value.push(latest.value);
    }
    this.view.set({
      kind: 'document',
      document,
      versions: versions.value.reverse(),
    });
    afterNextRender(
      () => {
        if (this.current(selection, signal))
          this.documentHeading()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  protected async download(version: DocumentVersion) {
    const selection = this.selection();
    const signal = this.controller?.signal;
    if (
      !signal ||
      !this.current(selection, signal) ||
      !this.canDownload() ||
      this.downloading() !== null ||
      version.document_id !== selection.documentId
    )
      return;
    this.downloading.set(version.version);
    this.downloadNotice.set('documentsDownloading');
    const headers = this.api.requestHeaders();
    // Recheck the Article link before requesting bytes; Documents then rechecks
    // all current owner references on both grant and redemption.
    const document = await readArticleDocument(
      selection.articleId,
      version.document_id,
      headers,
      signal,
    );
    if (!this.current(selection, signal)) return;
    const result = document.ok
      ? await downloadDocumentVersion(version, headers, signal)
      : document;
    if (!this.current(selection, signal)) return;
    this.downloading.set(null);
    if (!result.ok) {
      this.downloadNotice.set(
        result.status === 401 || result.status === 403
          ? 'documentsDenied'
          : 'documentsDownloadFailed',
      );
      return;
    }
    this.downloadNotice.set(null);
    const url = URL.createObjectURL(result.value.blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = result.value.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  protected closeUpload() {
    this.editing.set(false);
    this.refresh();
  }

  protected showRelease(release: { documentId: string; version: number }) {
    this.editing.set(false);
    this.publication.set(release);
    this.status().nativeElement.focus();
    if (this.selected() === release.documentId) this.refresh();
    else
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: this.scopeQuery(),
        queryParamsHandling: 'merge',
        fragment: `document-${release.documentId}`,
      });
  }
}
