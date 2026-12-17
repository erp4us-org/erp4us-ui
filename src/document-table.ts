import { Component, computed, inject, input, output } from '@angular/core';
import { LucideDownload } from '@lucide/angular';
import { RouterLink, type Params } from '@angular/router';
import { documentFormat, subjectLabel } from './document-types';
import type { DocumentRecord } from './documents-api';
import { DocumentsContext } from './documents-context';
import { Preferences } from './preferences';
import { RecordList, RecordCell, type RecordColumn } from './record-list';

export interface DocumentLink {
  readonly route: readonly string[];
  readonly queryParams?: Params;
  readonly fragment?: string;
}

// A compact, read-only list of documents. Technical IDs stay out of view;
// each title opens the document's own bookmarkable detail.
@Component({
  selector: 'erp-document-table',
  imports: [RouterLink, RecordList, RecordCell, LucideDownload],
  template: `
    <erp-record-list
      listId="documents"
      [pageOnly]="pageOnly()"
      [columns]="columns()"
      [rows]="rows()"
      [key]="key"
      [caption]="t()('documentsDirectoryResults')"
      [hideCaption]="true"
    >
      <ng-template [erpCellOf]="rows()" erpCell="title" let-document>
        @let target = link()(document);
        <a
          class="document-title"
          [routerLink]="target.route"
          [queryParams]="target.queryParams"
          [fragment]="target.fragment"
        >
          <span>{{ document.title }}</span>
        </a>
        <small>{{ document.current.file_name }}</small>
      </ng-template>
      <ng-template [erpCellOf]="rows()" erpCell="updated" let-document>
        <time [attr.datetime]="document.updated_at">{{
          documents.date(document.updated_at)
        }}</time>
      </ng-template>
      <ng-template [erpCellOf]="rows()" erpCell="download" let-document>
        <button
          type="button"
          [title]="t()('documentsDownload')"
          [attr.aria-disabled]="busy() !== null"
          [attr.aria-label]="
            t()('documentsDownloadLatest') + ' · ' + document.title
          "
          (click)="busy() === null && download.emit(document)"
        >
          <svg lucideDownload aria-hidden="true"></svg>
        </button>
      </ng-template>
    </erp-record-list>
  `,
  styles: `
    /* As a grid item the table must not widen its card; it scrolls instead. */
    :host {
      display: block;
      min-inline-size: 0;
    }

    .document-title {
      white-space: normal;
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      overflow-wrap: anywhere;
    }

    small {
      white-space: normal;
      display: block;
      font-weight: normal;
      color: var(--muted);
      overflow-wrap: anywhere;
    }
  `,
})
export class DocumentTable {
  readonly rows = input.required<readonly DocumentRecord[]>();
  readonly pageOnly = input(false);
  readonly link = input.required<(document: DocumentRecord) => DocumentLink>();
  readonly showLinks = input(false);
  readonly canDownload = input(false);
  readonly busy = input<string | null>(null);
  readonly download = output<DocumentRecord>();
  protected readonly documents = inject(DocumentsContext);
  protected readonly t = inject(Preferences).t;

  protected readonly key = (row: DocumentRecord) => row.document_id;
  protected readonly columns = computed((): RecordColumn<DocumentRecord>[] => {
    const t = this.t();
    const columns: RecordColumn<DocumentRecord>[] = [
      {
        key: 'title',
        label: t('documentsTitle'),
        header: true,
        summary: 'reference',
        sort: (item) => item.title,
      },
      {
        key: 'type',
        summary: 'status',
        label: t('documentsFileType'),
        value: (row) => t(documentFormat(row.current.media_type).label),
      },
      {
        key: 'category',
        summary: 'title',
        label: t('documentsCategory'),
        value: (row) => this.documents.categoryName(row.category),
      },
    ];
    if (this.showLinks())
      columns.push({
        key: 'linked',
        label: t('documentsLinkedTo'),
        value: (row) => this.linkedKinds(row),
      });
    columns.push(
      {
        key: 'size',
        sort: (item) => item.current.size_bytes,
        summary: 'figure',
        label: t('documentsSize'),
        numeric: true,
        value: (row) => this.documents.size(row.current.size_bytes),
      },
      {
        key: 'version',
        label: t('documentsVersion'),
        numeric: true,
        value: (row) => String(row.current.version),
      },
      {
        key: 'updated',
        label: t('documentsUpdated'),
        sort: (item) => item.updated_at,
      },
    );
    if (this.canDownload())
      columns.push({
        key: 'download',
        label: t('documentsActions'),
        hiddenLabel: true,
      });
    return columns;
  });

  protected linkedKinds(document: DocumentRecord) {
    const t = this.t();
    return [
      ...new Set(
        document.references.map((entry) => t(subjectLabel(entry.kind))),
      ),
    ].join(', ');
  }
}
