import { Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { previewKind } from './document-preview-content';
import type { DocumentLink } from './document-table';
import { documentFormat } from './document-types';
import type { DocumentRecord } from './documents-api';
import { DocumentsContext } from './documents-context';
import { Preferences } from './preferences';

// The files of one record as a list: name, kind, version, date and who
// uploaded the current version. The name previews PDFs and images and
// downloads everything else; older versions stay on the document's page.
@Component({
  selector: 'erp-document-file-list',
  imports: [RouterLink],
  template: `
    <table class="workspace-table files" [attr.aria-labelledby]="labelledBy()">
      <thead>
        <tr>
          <th scope="col">{{ t()('fileName') }}</th>
          <th scope="col">{{ t()('fileKind') }}</th>
          <th scope="col" class="numeric">{{ t()('fileVersion') }}</th>
          <th scope="col">{{ t()('fileDate') }}</th>
          <th scope="col">{{ t()('fileUploadedBy') }}</th>
          <th scope="col">
            <span class="sr-only">{{ t()('documentsActions') }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        @for (document of rows(); track document.document_id) {
          @let target = link()(document);
          <tr>
            <th scope="row">
              @if (previewable(document) || canDownload()) {
                <button
                  type="button"
                  class="file-name"
                  [attr.aria-haspopup]="previewable(document) ? 'dialog' : null"
                  [attr.title]="
                    t()(previewable(document) ? 'filePreview' : 'fileDownload')
                  "
                  (click)="
                    previewable(document)
                      ? opened.emit(document)
                      : download.emit(document)
                  "
                >
                  {{ document.title }}
                </button>
              } @else {
                <span class="file-name">{{ document.title }}</span>
              }
              <small
                >{{ document.current.file_name }} ·
                {{ t()(formatOf(document).label) }}</small
              >
            </th>
            <td data-cell="kind">
              {{
                documents.categoryName(document.category) ||
                  t()('fileKindOther')
              }}
            </td>
            <td class="numeric" data-cell="version">
              <span class="cell-label">{{ t()('fileVersion') }}</span>
              {{ document.current.version }}
            </td>
            <td data-cell="date">
              <time [attr.datetime]="releasedAt(document)">{{
                documents.date(releasedAt(document))
              }}</time>
            </td>
            <td data-cell="by">{{ uploader(document) }}</td>
            <td class="action">
              @if (canUpload()) {
                <button
                  type="button"
                  [attr.aria-label]="
                    t()('fileNewVersion') + ' · ' + document.title
                  "
                  (click)="newVersion.emit(document)"
                >
                  {{ t()('fileNewVersion') }}
                </button>
              }
              <a
                [routerLink]="target.route"
                [queryParams]="target.queryParams"
                [fragment]="target.fragment"
                [attr.aria-label]="t()('fileVersions') + ' · ' + document.title"
                >{{ t()('fileVersions') }}</a
              >
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      container: file-list / inline-size;
    }
    .files {
      inline-size: 100%;
    }
    .file-name {
      all: unset;
      cursor: pointer;
      font-weight: 600;
      color: var(--accent);
      overflow-wrap: anywhere;
    }
    button.file-name:hover {
      text-decoration: underline;
    }
    button.file-name:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
    }
    th small {
      display: block;
      font-weight: normal;
      color: var(--muted);
      overflow-wrap: anywhere;
    }
    .numeric {
      text-align: end;
      white-space: nowrap;
    }
    tbody th {
      inline-size: 34%;
      min-inline-size: 14rem;
    }
    td[data-cell='kind'],
    td[data-cell='date'] {
      white-space: nowrap;
    }
    .action {
      text-align: end;
    }
    .action > * {
      margin-inline-start: var(--space-2);
      white-space: nowrap;
    }
    .cell-label {
      display: none;
    }
    /* On a phone each file is a small card: name, then kind, version,
       date and uploader on one wrapping line, then the actions. */
    @container file-list (inline-size < 40rem) {
      thead {
        display: none;
      }
      table,
      tbody,
      tr,
      th,
      td {
        display: block;
      }
      tr {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1) var(--space-3);
        padding-block: var(--space-3);
        border-block-end: var(--border-width) solid var(--edge);
      }
      th {
        flex-basis: 100%;
        padding: 0;
        border: 0;
      }
      td {
        padding: 0;
        border: 0;
        color: var(--muted);
        font-size: 0.875rem;
      }
      .numeric {
        text-align: start;
      }
      .cell-label {
        display: inline;
      }
      .action {
        flex-basis: 100%;
        text-align: start;
      }
      .action > * {
        margin-inline: 0 var(--space-3);
      }
    }
  `,
})
export class DocumentFileList {
  readonly rows = input.required<readonly DocumentRecord[]>();
  readonly labelledBy = input.required<string>();
  readonly link = input.required<(document: DocumentRecord) => DocumentLink>();
  readonly canUpload = input(false);
  readonly canDownload = input(false);
  readonly opened = output<DocumentRecord>();
  readonly download = output<DocumentRecord>();
  readonly newVersion = output<DocumentRecord>();
  protected readonly documents = inject(DocumentsContext);
  protected readonly t = inject(Preferences).t;

  protected formatOf(document: DocumentRecord) {
    return documentFormat(document.current.media_type);
  }

  // PDFs, images and plain text open in the preview; other files download.
  protected previewable(document: DocumentRecord) {
    return previewKind(document.current.media_type) !== null;
  }

  protected releasedAt(document: DocumentRecord) {
    return document.released?.at ?? document.updated_at;
  }

  protected uploader(document: DocumentRecord) {
    const released = document.released;
    if (released?.byName) return released.byName;
    if (!released?.by) return '–';
    return released.by === this.documents.actorId()?.toLowerCase()
      ? this.t()('fileByYou')
      : this.t()('fileByOther');
  }
}
