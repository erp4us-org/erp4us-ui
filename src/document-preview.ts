import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LucideX } from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import {
  previewContent,
  previewKind,
  type MailPreview,
} from './document-preview-content';
import type { DocumentLink } from './document-table';
import { documentFormat } from './document-types';
import {
  readDocumentVersion,
  type DocumentRecord,
  type DocumentSubject,
} from './documents-api';
import { documentFailure, DocumentsContext } from './documents-context';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { SortHeading, TableSort } from './table-sort';
import { Feedback } from './ui';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: Message }
  | { kind: 'none' }
  | { kind: 'pdf'; url: SafeResourceUrl }
  | { kind: 'image'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'csv'; rows: string[][]; more: boolean }
  | { kind: 'mail'; mail: MailPreview };

// PDFs stay larger than the inert text formats.
const limits = { pdf: 20 * 1024 * 1024, other: 2 * 1024 * 1024 };

// Looks into one document without downloading it: PDF pages in the browser's
// viewer, images, mail as sender, subject and plain text, CSV as a table.
// The bytes are the owner-verified current version; markup is never rendered.
@Component({
  selector: 'erp-document-preview',
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmTableImports,
    RouterLink,
    LucideX,
    SortHeading,
  ],
  template: `
    <dialog
      #dialog
      class="m-auto max-h-[min(56rem,calc(100dvh-2rem))] w-[min(60rem,calc(100vw-2rem))] flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground shadow-lg backdrop:bg-black/35 open:flex max-sm:h-dvh max-sm:max-h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
      aria-labelledby="document-preview-title"
      (close)="closed()"
      (click)="closeOnBackdrop($event)"
    >
      @if (document(); as shown) {
        <div class="flex items-start gap-3">
          <div class="min-w-0 flex-1">
            <h2
              id="document-preview-title"
              class="m-0 text-base font-semibold [overflow-wrap:anywhere]"
            >
              {{ shown.title }}
            </h2>
            <p
              class="m-0 text-sm text-muted-foreground [overflow-wrap:anywhere]"
            >
              {{ shown.current.file_name }} · {{ t()(formatOf(shown).label) }} ·
              {{ documents.size(shown.current.size_bytes) }}
            </p>
          </div>
          <button
            hlmBtn
            variant="ghost"
            size="icon-sm"
            type="button"
            [attr.aria-label]="t()('documentsClosePreview')"
            (click)="close()"
          >
            <svg lucideX aria-hidden="true"></svg>
          </button>
        </div>
        <div class="min-h-0 flex-1 overflow-auto">
          @switch (state().kind) {
            @case ('loading') {
              <erp-feedback [message]="t()('documentsPreviewLoading')" />
            }
            @case ('error') {
              <erp-feedback tone="error" [message]="t()(errorMessage())" />
            }
            @case ('none') {
              <p>{{ t()('documentsNoPreview') }}</p>
            }
          }
          @if (pdf(); as url) {
            <iframe
              class="block h-[70dvh] w-full rounded-md border max-sm:h-[calc(100dvh-10rem)]"
              [src]="url"
              [title]="shown.title"
            ></iframe>
          }
          @if (image(); as url) {
            <img
              class="mx-auto block max-h-[70dvh] max-w-full"
              [src]="url"
              [alt]="shown.title"
            />
          }
          @if (text(); as value) {
            <pre
              class="m-0 rounded-md bg-muted p-3 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"
              >{{ value }}</pre>
          }
          @if (csv(); as table) {
            <table hlmTable [attr.aria-label]="shown.title">
              <thead hlmTHead>
                <tr hlmTr>
                  @for (key of csvColumns(); track key) {
                    <th
                      hlmTh
                      scope="col"
                      [attr.aria-sort]="order.direction(key)"
                    >
                      <erp-sort-heading [order]="order" [column]="key"
                        >{{ t()('csvColumn') }}
                        {{ $index + 1 }}</erp-sort-heading
                      >
                    </th>
                  }
                </tr>
              </thead>
              <tbody hlmTBody>
                @for (row of csvRows(); track row) {
                  <tr hlmTr>
                    @for (cell of row; track $index) {
                      <td hlmTd>{{ cell }}</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
            @if (table.more) {
              <p class="text-sm text-muted-foreground">
                {{ t()('documentsCsvMore') }}
              </p>
            }
          }
          @if (mail(); as message) {
            <dl
              class="m-0 grid grid-cols-[fit-content(30%)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [overflow-wrap:anywhere] [&_dt]:text-muted-foreground"
            >
              <dt>{{ t()('documentsMailFrom') }}</dt>
              <dd class="m-0">{{ message.from }}</dd>
              <dt>{{ t()('documentsMailTo') }}</dt>
              <dd class="m-0">{{ message.to }}</dd>
              <dt>{{ t()('documentsMailSubject') }}</dt>
              <dd class="m-0 font-medium">{{ message.subject }}</dd>
              @if (sent(message); as date) {
                <dt>{{ t()('documentsMailSent') }}</dt>
                <dd class="m-0">{{ date }}</dd>
              }
              @if (message.attachments.length) {
                <dt>{{ t()('documentsMailAttachments') }}</dt>
                <dd class="m-0">{{ message.attachments.join(', ') }}</dd>
              }
            </dl>
            @if (message.body !== null) {
              <pre
                class="mt-3 mb-0 rounded-md bg-muted p-3 font-sans text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"
                >{{ message.body }}</pre>
            } @else {
              <p>{{ t()('documentsMailNoText') }}</p>
            }
          }
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (canDownload()) {
            <button hlmBtn type="button" (click)="download.emit(shown)">
              <erp-action-icon action="download" />
              {{ t()('documentsDownload') }}
            </button>
          }
          @let target = link()(shown);
          <a
            hlmBtn
            variant="outline"
            class="no-underline"
            [routerLink]="target.route"
            [queryParams]="target.queryParams"
            [fragment]="target.fragment"
            (click)="close()"
            ><erp-action-icon action="open" />
            {{ t()('documentsOpenDocument') }}
          </a>
        </div>
      }
    </dialog>
  `,
})
export class DocumentPreview {
  readonly link = input.required<(document: DocumentRecord) => DocumentLink>();
  readonly subject = input<DocumentSubject | null>(null);
  readonly canDownload = input(false);
  readonly download = output<DocumentRecord>();
  protected readonly documents = inject(DocumentsContext);
  protected readonly t = inject(Preferences).t;
  private readonly preferences = inject(Preferences);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly document = signal<DocumentRecord | null>(null);
  protected readonly order = new TableSort();
  // CSV does not guarantee a header. Keep every observed line as data.
  protected readonly csvColumns = computed(() => {
    const width = Math.max(
      0,
      ...(this.csv()?.rows ?? []).map((row) => row.length),
    );
    return Array.from({ length: width }, (_, index) => String(index));
  });
  protected readonly csvRows = computed(() =>
    this.order.rows(this.csv()?.rows ?? [], (row, key) => row[Number(key)]),
  );
  protected readonly state = signal<State>({ kind: 'loading' });
  private controller?: AbortController;
  private url?: string;

  protected readonly errorMessage = computed(() => {
    const state = this.state();
    return state.kind === 'error'
      ? state.message
      : 'documentsPreviewUnavailable';
  });
  protected readonly pdf = computed(() => {
    const state = this.state();
    return state.kind === 'pdf' ? state.url : null;
  });
  protected readonly image = computed(() => {
    const state = this.state();
    return state.kind === 'image' ? state.url : null;
  });
  protected readonly text = computed(() => {
    const state = this.state();
    return state.kind === 'text' ? state.text : null;
  });
  protected readonly csv = computed(() => {
    const state = this.state();
    return state.kind === 'csv' ? state : null;
  });
  protected readonly mail = computed(() => {
    const state = this.state();
    return state.kind === 'mail' ? state.mail : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release());
  }

  // Whether a document can be looked into here at all.
  static previewable(document: DocumentRecord) {
    const kind = previewKind(document.current.media_type);
    return (
      !!kind &&
      document.current.size_bytes <=
        (kind === 'pdf' ? limits.pdf : limits.other)
    );
  }

  async open(document: DocumentRecord) {
    this.release();
    this.document.set(document);
    this.state.set({ kind: 'loading' });
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    if (!DocumentPreview.previewable(document) || !this.canDownload()) {
      this.state.set({ kind: 'none' });
      return;
    }
    const controller = new AbortController();
    this.controller = controller;
    const { signal } = controller;
    const version = await readDocumentVersion(
      document.document_id,
      document.current.version,
      this.documents.headers(),
      signal,
    );
    if (signal.aborted) return;
    if (!version.ok) {
      this.state.set({
        kind: 'error',
        message: documentFailure(version.status),
      });
      return;
    }
    const read = await this.documents.read(
      version.value,
      signal,
      this.subject() ?? undefined,
    );
    if (signal.aborted || read === null) return;
    if (typeof read === 'string') {
      this.state.set({ kind: 'error', message: read });
      return;
    }
    const content = previewContent(version.value.media_type, read.bytes);
    if (content.kind === 'pdf' || content.kind === 'image') {
      this.url = URL.createObjectURL(content.blob);
      this.state.set(
        content.kind === 'pdf'
          ? {
              kind: 'pdf',
              url: this.sanitizer.bypassSecurityTrustResourceUrl(this.url),
            }
          : { kind: 'image', url: this.url },
      );
    } else if (content.kind === 'mail') this.state.set(content);
    else if (content.kind === 'csv') this.state.set(content);
    else if (content.kind === 'text') this.state.set(content);
    else this.state.set({ kind: 'none' });
  }

  close() {
    this.dialog().nativeElement.close();
  }

  // Nothing of a closed preview stays in the page.
  protected closed() {
    if (this.dialog().nativeElement.open) return;
    this.release();
    this.document.set(null);
  }

  protected release() {
    this.controller?.abort();
    this.controller = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = undefined;
  }

  protected closeOnBackdrop(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected formatOf(document: DocumentRecord) {
    return documentFormat(document.current.media_type);
  }

  protected sent(mail: MailPreview) {
    const time = Date.parse(mail.date);
    return Number.isFinite(time)
      ? new Intl.DateTimeFormat(this.preferences.locale(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(time)
      : mail.date;
  }
}
