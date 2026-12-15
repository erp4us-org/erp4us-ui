import { NgComponentOutlet } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { documentFormat } from './document-types';
import type { DocumentRecord } from './documents-api';
import { DocumentsContext } from './documents-context';
import { Preferences } from './preferences';

// A record's attachments as small cards: file type, title, category and
// date. A card opens the preview; download and the full document live there.
@Component({
  selector: 'erp-document-cards',
  imports: [NgComponentOutlet],
  template: `
    <ul
      class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2 p-0"
      [attr.aria-labelledby]="labelledBy()"
    >
      @for (document of rows(); track document.document_id) {
        @let format = formatOf(document);
        <li class="min-w-0">
          <button
            type="button"
            class="flex h-full w-full cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 text-start text-card-foreground transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            aria-haspopup="dialog"
            (click)="opened.emit(document)"
          >
            <span
              class="grid size-9 flex-none place-items-center rounded-md bg-muted text-primary [&>svg]:size-5"
              aria-hidden="true"
            >
              <ng-container *ngComponentOutlet="format.icon" />
            </span>
            <span class="grid min-w-0 gap-0.5">
              <span class="font-medium [overflow-wrap:anywhere]">{{
                document.title
              }}</span>
              <span class="text-xs text-muted-foreground">
                {{ t()(format.label) }}
                @if (documents.categoryName(document.category); as category) {
                  · {{ category }}
                }
              </span>
              <span class="text-xs text-muted-foreground">
                <time [attr.datetime]="document.updated_at">{{
                  documents.date(document.updated_at)
                }}</time>
              </span>
            </span>
          </button>
        </li>
      }
    </ul>
  `,
})
export class DocumentCards {
  readonly rows = input.required<readonly DocumentRecord[]>();
  readonly labelledBy = input.required<string>();
  readonly opened = output<DocumentRecord>();
  protected readonly documents = inject(DocumentsContext);
  protected readonly t = inject(Preferences).t;

  protected formatOf(document: DocumentRecord) {
    return documentFormat(document.current.media_type);
  }
}
