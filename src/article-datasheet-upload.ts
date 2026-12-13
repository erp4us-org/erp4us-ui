import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  LucideCheck,
  LucideRefreshCw,
  LucideUpload,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  documentUploadGrant,
  matchesRelease,
  pdfType,
  publishDatasheet,
  readArticleDocument,
  readDocumentVersion,
  readUpload,
  sha256,
  stageDatasheet,
  storeDatasheet,
  validDatasheet,
  type ArticleDocument,
  type UploadDeclaration,
  type UploadReceipt,
} from './article-documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';

type Attempt = { declaration: UploadDeclaration; file: File };
type Tracked = Attempt & { receipt: UploadReceipt };
type UploadState =
  | { kind: 'editing'; message?: Message }
  | { kind: 'busy' | 'stopped'; message: Message }
  | { kind: 'replay'; attempt: Attempt; message: Message }
  | { kind: 'check' | 'send' | 'publish'; tracked: Tracked; message: Message };

function failureMessage(status: number): Message {
  switch (status) {
    case 401:
    case 403:
      return 'documentsDenied';
    case 404:
      return 'documentsMissing';
    case 409:
      return 'documentsStale';
    case 410:
      return 'documentsExpired';
    case 413:
      return 'documentsSizeRejected';
    case 422:
    case 400:
      return 'documentsFileRejected';
    case 429:
      return 'documentsAtCapacity';
    default:
      return 'documentsOutcomeUnknown';
  }
}

@Component({
  selector: 'erp-article-datasheet-upload',
  imports: [
    ReactiveFormsModule,
    LucideCheck,
    LucideRefreshCw,
    LucideUpload,
    LucideX,
    Feedback,
  ],
  templateUrl: './article-datasheet-upload.html',
})
export class ArticleDatasheetUpload {
  readonly articleId = input.required<string>();
  readonly target = input<ArticleDocument>();
  readonly closed = output<void>();
  readonly published = output<{ documentId: string; version: number }>();
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly title = new FormControl('', { nonNullable: true });
  protected readonly file = new FormControl<File | null>(null);
  protected readonly state = signal<UploadState>({ kind: 'editing' });
  private readonly api = inject(ArticleApi);
  private readonly controller = new AbortController();
  private readonly context = this.api.scopedContext();
  private readonly status =
    viewChild.required<ElementRef<HTMLElement>>('status');
  private readonly titleInput =
    viewChild<ElementRef<HTMLInputElement>>('titleInput');
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller.abort());
    afterNextRender(() =>
      (this.titleInput() ?? this.picker())?.nativeElement.focus(),
    );
  }

  private current(): boolean {
    return (
      !this.controller.signal.aborted &&
      this.context === this.api.scopedContext() &&
      this.api.credentialStillCurrent() &&
      this.api.canRenameArticles() &&
      !!this.api.grant()?.permissions.includes(documentUploadGrant)
    );
  }

  protected expiry(receipt: UploadReceipt) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(receipt.expiresAt);
  }

  protected async start() {
    if (!this.current() || this.state().kind !== 'editing') return;
    const target = this.target();
    const title = this.title.value.trim();
    if (
      !target &&
      (!title || [...title].length > 200 || /\p{Cc}/u.test(title))
    ) {
      this.state.set({ kind: 'editing', message: 'documentsTitleInvalid' });
      this.titleInput()?.nativeElement.focus();
      return;
    }
    const file = this.file.value;
    if (!file || !validDatasheet(file)) {
      this.state.set({ kind: 'editing', message: 'documentsFileInvalid' });
      this.picker()?.nativeElement.focus();
      return;
    }
    this.busy('documentsPreparing');
    let hash: string;
    let commandId: string;
    try {
      hash = await sha256(await file.arrayBuffer());
      commandId = crypto.randomUUID();
    } catch {
      if (this.current())
        this.state.set({ kind: 'stopped', message: 'documentsUnavailable' });
      return;
    }
    if (!this.current()) return;
    await this.stage(
      {
        file,
        declaration: {
          command_id: commandId,
          file_name: file.name.trim(),
          size_bytes: file.size,
          media_type: pdfType,
          sha256: hash,
          ...(target
            ? {
                document_id: target.document_id,
                expected_version: target.current.version,
              }
            : {
                document: {
                  title,
                  references: [{ kind: 'article', id: this.articleId() }],
                },
              }),
        },
      },
      true,
    );
  }

  protected retryStage() {
    const state = this.state();
    if (this.current() && state.kind === 'replay')
      void this.stage(state.attempt, false);
  }

  private async stage(attempt: Attempt, send: boolean) {
    this.busy('documentsStaging');
    const result = await stageDatasheet(
      attempt.declaration,
      this.api.requestHeaders(),
      this.controller.signal,
    );
    if (!this.current()) return;
    if (!result.ok) {
      this.state.set(
        result.status === 0 || result.status >= 500
          ? { kind: 'replay', attempt, message: 'documentsStageUnknown' }
          : {
              kind: 'stopped',
              message:
                result.status === 409
                  ? 'documentsConflictClosed'
                  : failureMessage(result.status),
            },
      );
      return;
    }
    const tracked = { ...attempt, receipt: result.value };
    if (send && tracked.receipt.state === 'staged') await this.send(tracked);
    else await this.acceptReceipt(tracked);
  }

  protected resume() {
    const state = this.state();
    if (this.current() && state.kind === 'send') void this.send(state.tracked);
  }

  private async send(tracked: Tracked) {
    this.busy('documentsUploading');
    const { receipt, declaration, file } = tracked;
    const result = await storeDatasheet(
      receipt,
      declaration,
      file,
      this.api.requestHeaders(),
      this.controller.signal,
    );
    if (!this.current()) return;
    if (!result.ok) {
      if (result.status === 422)
        this.state.set({ kind: 'stopped', message: 'documentsFileRejected' });
      else if (result.status === 409)
        this.state.set({
          kind: 'check',
          tracked,
          message: 'documentsTransferConflict',
        });
      else this.failedWrite(tracked, result.status);
      return;
    }
    await this.acceptReceipt({ ...tracked, receipt: result.value });
  }

  protected async check() {
    const state = this.state();
    if (!this.current() || state.kind !== 'check') return;
    this.busy('documentsChecking');
    const { tracked } = state;
    const result = await readUpload(
      tracked.receipt,
      tracked.declaration,
      this.api.requestHeaders(),
      this.controller.signal,
    );
    if (!this.current()) return;
    if (!result.ok) {
      this.state.set({
        kind: 'check',
        tracked,
        message: failureMessage(result.status),
      });
      return;
    }
    await this.acceptReceipt(
      { ...tracked, receipt: result.value },
      state.message === 'documentsStale',
    );
  }

  private async acceptReceipt(tracked: Tracked, conflicted = false) {
    switch (tracked.receipt.state) {
      case 'staged':
        this.state.set({ kind: 'send', tracked, message: 'documentsStaged' });
        break;
      case 'stored':
        this.state.set({
          kind: 'publish',
          tracked,
          message: 'documentsStored',
        });
        break;
      case 'released':
        await this.readRelease(tracked);
        break;
      case 'expired':
        this.state.set({ kind: 'stopped', message: 'documentsExpired' });
        break;
      case 'rejected':
        this.state.set({
          kind: 'stopped',
          message: conflicted
            ? 'documentsConflictClosed'
            : 'documentsFileRejected',
        });
        break;
    }
  }

  private async readRelease(tracked: Tracked) {
    this.busy('documentsChecking');
    const { declaration, receipt } = tracked;
    const versionNumber =
      'expected_version' in declaration ? declaration.expected_version + 1 : 1;
    const headers = this.api.requestHeaders();
    const signal = this.controller.signal;
    const [document, version] = await Promise.all([
      readArticleDocument(
        this.articleId(),
        receipt.documentId,
        headers,
        signal,
      ),
      readDocumentVersion(receipt.documentId, versionNumber, headers, signal),
    ]);
    if (!this.current()) return;
    if (
      document.ok &&
      version.ok &&
      document.value.current.version >= versionNumber &&
      matchesRelease(version.value, declaration)
    )
      this.published.emit({
        documentId: receipt.documentId,
        version: versionNumber,
      });
    else
      this.state.set({
        kind: 'check',
        tracked,
        message: failureMessage(
          !document.ok ? document.status : !version.ok ? version.status : 0,
        ),
      });
  }

  protected async publish() {
    const state = this.state();
    if (!this.current() || state.kind !== 'publish') return;
    this.busy('documentsPublishing');
    const { tracked } = state;
    const result = await publishDatasheet(
      this.articleId(),
      tracked.receipt,
      tracked.declaration,
      this.api.requestHeaders(),
      this.controller.signal,
    );
    if (!this.current()) return;
    if (result.ok)
      this.published.emit({
        documentId: result.value.document.document_id,
        version: result.value.version.version,
      });
    else this.failedWrite(tracked, result.status);
  }

  private failedWrite(tracked: Tracked, status: number) {
    this.state.set(
      status === 413 || status === 410
        ? { kind: 'stopped', message: failureMessage(status) }
        : { kind: 'check', tracked, message: failureMessage(status) },
    );
  }

  private busy(message: Message) {
    this.state.set({ kind: 'busy', message });
    this.status().nativeElement.focus();
  }
}
