import { ActionIcon } from './action-icon';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DocumentDropZone } from './document-drop-zone';
import {
  builtInFileKinds,
  documentFormat,
  drawingKind,
  formatForFile,
} from './document-types';
import { UploadTask, type UploadTaskOwner } from './document-upload-task';
import {
  documentByteLimit,
  documentDescriptionLimit,
  documentGrants,
  documentTitleLimit,
  validDocumentText,
  validFileName,
  type DocumentRecord,
  type DocumentSubject,
} from './documents-api';
import { DocumentsContext } from './documents-context';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';

interface UploadItem {
  readonly key: number;
  readonly task: UploadTask;
  readonly title: FormControl<string>;
  // Set when the file cannot be uploaded at all; the owner is not asked.
  readonly unsupported: Message | null;
}

export interface PublishedDocument {
  readonly documentId: string;
  readonly version: number;
}

function defaultTitle(name: string): string {
  const base = name.trim().replace(/\.[^.]{1,8}$/, '');
  return [...(base || name.trim())].slice(0, documentTitleLimit).join('');
}

@Component({
  selector: 'erp-document-upload',
  imports: [ActionIcon, DocumentDropZone, Feedback, ReactiveFormsModule],
  templateUrl: './document-upload.html',
  styles: `
    .upload-files {
      display: grid;
      gap: var(--space-3);
      padding: 0;
      margin-block: var(--space-3);
      list-style: none;
    }

    .upload-files > li {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
    }

    .file-line {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-2);
      overflow-wrap: anywhere;
    }

    progress {
      inline-size: 100%;
    }

    textarea {
      min-block-size: 4.5rem;
    }
  `,
})
export class DocumentUpload {
  // The record new documents are linked to; also rechecked after publication.
  readonly subject = input<DocumentSubject>();
  // Set to add an immutable version to this document instead of new documents.
  readonly target = input<DocumentRecord>();
  readonly initialFiles = input<readonly File[]>([]);
  // Asks for the file kind up front (Drawing, Supplier quote, …) instead of
  // an optional category under more details.
  readonly askKind = input(false);
  readonly closed = output<void>();
  readonly published = output<readonly PublishedDocument[]>();
  protected readonly documents = inject(DocumentsContext);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly category = new FormControl('', { nonNullable: true });
  protected readonly description = new FormControl('', { nonNullable: true });
  protected readonly items = signal<readonly UploadItem[]>([]);
  protected readonly message = signal<Message | null>(null);
  protected readonly started = signal(false);
  private readonly controller = new AbortController();
  private readonly context = this.documents.context();
  private nextKey = 0;
  private readonly status =
    viewChild.required<ElementRef<HTMLElement>>('status');
  private readonly dropZone = viewChild(DocumentDropZone);
  protected readonly busy = computed(() =>
    this.items().some((item) => item.task.state().kind === 'busy'),
  );
  protected readonly finished = computed(() => {
    const items = this.items();
    return (
      this.started() &&
      items.length > 0 &&
      items.every((item) => {
        const kind = item.task.state().kind;
        return kind === 'done' || kind === 'stopped' || !!item.unsupported;
      })
    );
  });
  protected readonly allDone = computed(() => {
    const items = this.items().filter((item) => !item.unsupported);
    return (
      this.started() &&
      items.length > 0 &&
      items.every((item) => {
        return item.task.state().kind === 'done';
      })
    );
  });
  // The built-in kinds first, in a fixed order, then configured categories.
  protected readonly kindOptions = computed(() => {
    const state = this.documents.categories();
    if (state.kind !== 'ready') return [];
    const builtIn = Object.keys(builtInFileKinds);
    const rank = (code: string) =>
      builtIn.includes(code) ? builtIn.indexOf(code) : builtIn.length;
    return [...state.items]
      .sort((a, b) => rank(a.code) - rank(b.code))
      .map((option) => ({
        code: option.code,
        name: this.documents.categoryName(option.code),
      }));
  });
  protected readonly uploadable = computed(
    () => this.items().filter((item) => !item.unsupported).length,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller.abort());
    afterNextRender(() => {
      this.add(this.initialFiles());
      if (!this.items().length) this.dropZone()?.focus();
    });
    this.documents.loadCategories();
    // Most files on an article are drawings; the person can change it.
    effect(() => {
      const options = this.kindOptions();
      if (
        this.askKind() &&
        !this.category.dirty &&
        !this.category.value &&
        options.some((option) => option.code === drawingKind)
      )
        this.category.setValue(drawingKind);
    });
  }

  private current(): boolean {
    return (
      this.documents.current(this.context, this.controller.signal) &&
      this.documents.can(documentGrants.upload)
    );
  }

  protected add(files: readonly File[]) {
    if (this.started() && !this.target()) return;
    const single = !!this.target();
    const chosen = single ? files.slice(0, 1) : files;
    const added = chosen.map((file): UploadItem => {
      const format = formatForFile(file.name);
      const unsupported: Message | null = !format
        ? 'documentsTypeUnsupported'
        : !format.upload
          ? 'documentsTypeUnsupported'
          : !validFileName(file.name.trim())
            ? 'documentsFileNameInvalid'
            : file.size < 1 || file.size > documentByteLimit
              ? 'documentsFileSizeInvalid'
              : format.maxBytes && file.size > format.maxBytes
                ? 'documentsMailSizeInvalid'
                : null;
      return {
        key: this.nextKey++,
        task: new UploadTask(
          this.taskOwner(),
          file,
          format?.mediaType ?? 'application/octet-stream',
        ),
        title: new FormControl(defaultTitle(file.name), { nonNullable: true }),
        unsupported,
      };
    });
    this.items.update((items) =>
      single ? added : [...items, ...added].slice(0, 20),
    );
    this.message.set(null);
  }

  private taskOwner(): UploadTaskOwner {
    return {
      headers: () => this.documents.headers(),
      current: () => this.current(),
      signal: this.controller.signal,
      subject: this.subject(),
    };
  }

  protected remove(item: UploadItem) {
    if (this.started()) return;
    this.items.update((items) => items.filter((entry) => entry !== item));
  }

  protected formatLabel(item: UploadItem) {
    return this.t()(documentFormat(item.task.mediaType).label);
  }

  protected progress(item: UploadItem): number | null {
    const state = item.task.state();
    return state.kind === 'busy' && state.sent !== undefined
      ? state.sent / Math.max(item.task.file.size, 1)
      : null;
  }

  protected async start() {
    if (this.started() || !this.current()) return;
    const items = this.items().filter((item) => !item.unsupported);
    if (!items.length) {
      this.message.set('documentsNoFiles');
      return;
    }
    const target = this.target();
    const subject = this.subject();
    if (!target && !subject) return;
    const description = this.description.value.trim();
    const category = this.category.value;
    if (!target) {
      const invalid = items.find(
        (item) => !validDocumentText(item.title.value, documentTitleLimit),
      );
      if (invalid) {
        this.message.set('documentsTitleInvalid');
        document.getElementById(`upload-title-${invalid.key}`)?.focus();
        return;
      }
      if (
        description &&
        !validDocumentText(description, documentDescriptionLimit, true)
      ) {
        this.message.set('documentsDescriptionInvalid');
        return;
      }
    }
    this.started.set(true);
    this.message.set(null);
    this.status().nativeElement.focus();
    // One file at a time keeps within the owner's concurrent upload limit.
    for (const item of items) {
      if (!this.current()) return;
      await item.task.start(
        target
          ? {
              document_id: target.document_id,
              expected_version: target.current.version,
            }
          : {
              document: {
                title: item.title.value.trim(),
                ...(description ? { description } : {}),
                ...(category ? { category } : {}),
                references: subject
                  ? [{ kind: subject.kind, id: subject.id }]
                  : [],
              },
            },
      );
    }
    this.report();
  }

  protected async run(action: Promise<void> | void) {
    await action;
    this.report();
  }

  private report() {
    if (!this.current() || this.busy()) return;
    const done = this.items().flatMap((item) => {
      const state = item.task.state();
      return state.kind === 'done'
        ? [{ documentId: state.documentId, version: state.version }]
        : [];
    });
    if (done.length && done.length === this.uploadable())
      this.published.emit(done);
  }

  protected expiry(timestamp: number) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(timestamp);
  }

  protected finish() {
    const done = this.items().flatMap((item) => {
      const state = item.task.state();
      return state.kind === 'done'
        ? [{ documentId: state.documentId, version: state.version }]
        : [];
    });
    if (done.length) this.published.emit(done);
    else this.closed.emit();
  }
}
