import { NgComponentOutlet } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { LucideDownload } from '@lucide/angular';
import { documentFormat, subjectLabel } from './document-types';
import type { DocumentRecord } from './documents-api';
import { DocumentsContext } from './documents-context';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';

export interface DocumentLink {
  readonly route: readonly string[];
  readonly queryParams?: Params;
  readonly fragment?: string;
}

// A compact, read-only list of documents. Technical IDs stay out of view;
// each title opens the document's own bookmarkable detail.
@Component({
  selector: 'erp-document-table',
  imports: [LucideDownload, NgComponentOutlet, RouterLink, TableScroll],
  template: `
    <erp-table-scroll [labelledBy]="labelledBy()">
      <table class="workspace-table" [attr.aria-labelledby]="labelledBy()">
        <thead>
          <tr>
            <th scope="col">{{ t()('documentsTitle') }}</th>
            <th scope="col">{{ t()('documentsFileType') }}</th>
            <th scope="col">{{ t()('documentsCategory') }}</th>
            @if (showLinks()) {
              <th scope="col">{{ t()('documentsLinkedTo') }}</th>
            }
            <th scope="col" class="numeric minor">
              {{ t()('documentsSize') }}
            </th>
            <th scope="col" class="numeric minor">
              {{ t()('documentsVersion') }}
            </th>
            <th scope="col">{{ t()('documentsUpdated') }}</th>
            @if (canDownload()) {
              <th scope="col">
                <span class="sr-only">{{ t()('documentsActions') }}</span>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (document of rows(); track document.document_id) {
            @let format = formatOf(document);
            @let target = link()(document);
            <tr>
              <th scope="row">
                <a
                  class="document-title"
                  [routerLink]="target.route"
                  [queryParams]="target.queryParams"
                  [fragment]="target.fragment"
                >
                  <ng-container *ngComponentOutlet="format.icon" />
                  <span>{{ document.title }}</span>
                </a>
                <small>{{ document.current.file_name }}</small>
              </th>
              <td class="word">{{ t()(format.label) }}</td>
              <td class="word">
                {{ documents.categoryName(document.category) }}
              </td>
              @if (showLinks()) {
                <td>{{ linkedKinds(document) }}</td>
              }
              <td class="numeric minor">
                {{ documents.size(document.current.size_bytes) }}
              </td>
              <td class="numeric minor">{{ document.current.version }}</td>
              <td class="word">
                <time [attr.datetime]="document.updated_at">{{
                  documents.date(document.updated_at)
                }}</time>
              </td>
              @if (canDownload()) {
                <td class="action">
                  <button
                    type="button"
                    [attr.aria-disabled]="busy() !== null"
                    [attr.aria-label]="
                      t()('documentsDownloadLatest') + ' · ' + document.title
                    "
                    (click)="busy() === null && download.emit(document)"
                  >
                    <svg lucideDownload aria-hidden="true"></svg
                    >{{ t()('documentsDownload') }}
                  </button>
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </erp-table-scroll>
  `,
  styles: `
    /* As a grid item the table must not widen its card; it scrolls instead. */
    :host {
      display: block;
      min-inline-size: 0;
      container: document-table / inline-size;
    }

    tbody th {
      min-inline-size: 12rem;
    }

    /* Beside a task list, size and version give way to the title. */
    @container document-table (inline-size < 60rem) {
      .minor {
        display: none;
      }
    }
    .workspace-table {
      min-inline-size: 40rem;
    }

    .document-title {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      overflow-wrap: anywhere;
    }

    .document-title ::ng-deep svg {
      flex: none;
      inline-size: 1.1em;
      block-size: 1.1em;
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

    /* Short labels and dates keep whole words; the table scrolls instead. */
    .word {
      white-space: nowrap;
      overflow-wrap: normal;
    }

    .action {
      text-align: end;
    }

    .action button {
      white-space: nowrap;
    }
  `,
})
export class DocumentTable {
  readonly rows = input.required<readonly DocumentRecord[]>();
  readonly labelledBy = input.required<string>();
  readonly link = input.required<(document: DocumentRecord) => DocumentLink>();
  readonly showLinks = input(false);
  readonly canDownload = input(false);
  readonly busy = input<string | null>(null);
  readonly download = output<DocumentRecord>();
  protected readonly documents = inject(DocumentsContext);
  protected readonly t = inject(Preferences).t;

  protected formatOf(document: DocumentRecord) {
    return documentFormat(document.current.media_type);
  }

  protected linkedKinds(document: DocumentRecord) {
    const t = this.t();
    return [
      ...new Set(
        document.references.map((entry) => t(subjectLabel(entry.kind))),
      ),
    ].join(', ');
  }
}
