import { signal } from '@angular/core';
import {
  matchesRelease,
  publishUpload,
  readDocument,
  readDocumentVersion,
  readUpload,
  sha256,
  stageUpload,
  storeUpload,
  type DocumentSubject,
  type UploadDeclaration,
  type UploadReceipt,
} from './documents-api';
import type { Message } from './messages';

type Attempt = { declaration: UploadDeclaration; file: File };
type Tracked = Attempt & { receipt: UploadReceipt };
export type UploadTarget =
  | {
      document: {
        title: string;
        description?: string;
        category?: string;
        references: DocumentSubject[];
      };
    }
  | { document_id: string; expected_version: number };
export type UploadTaskState =
  | { kind: 'ready'; message?: Message }
  | { kind: 'busy'; message: Message; sent?: number }
  | { kind: 'stopped'; message: Message }
  | { kind: 'replay'; attempt: Attempt; message: Message }
  | { kind: 'check' | 'send' | 'publish'; tracked: Tracked; message: Message }
  | { kind: 'done'; documentId: string; version: number };

export interface UploadTaskOwner {
  headers(): Record<string, string>;
  // False after leaving the view, a scope or session change, or losing the grant.
  current(): boolean;
  readonly signal: AbortSignal;
  readonly subject?: DocumentSubject;
}

export function uploadFailure(status: number): Message {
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

// One file's way into Documents. The command ID and declaration are fixed
// when the user starts the upload, so every retry repeats the same request.
// The explicit start, retry and resume continue through publication; a
// status check only reads and then offers the next step.
export class UploadTask {
  readonly state = signal<UploadTaskState>({ kind: 'ready' });

  constructor(
    private readonly owner: UploadTaskOwner,
    readonly file: File,
    readonly mediaType: string,
  ) {}

  async start(target: UploadTarget) {
    if (!this.owner.current() || this.state().kind !== 'ready') return;
    const file = this.file;
    this.state.set({ kind: 'busy', message: 'documentsPreparing' });
    let hash: string;
    let commandId: string;
    try {
      hash = await sha256(await file.arrayBuffer());
      commandId = crypto.randomUUID();
    } catch {
      if (this.owner.current())
        this.state.set({ kind: 'stopped', message: 'documentsUnavailable' });
      return;
    }
    if (!this.owner.current()) return;
    await this.stage({
      file,
      declaration: {
        command_id: commandId,
        file_name: file.name.trim(),
        size_bytes: file.size,
        media_type: this.mediaType,
        sha256: hash,
        ...target,
      },
    });
  }

  async retryStage() {
    const state = this.state();
    if (this.owner.current() && state.kind === 'replay')
      await this.stage(state.attempt);
  }

  async resume() {
    const state = this.state();
    if (this.owner.current() && state.kind === 'send')
      await this.send(state.tracked);
  }

  private async stage(attempt: Attempt) {
    this.state.set({ kind: 'busy', message: 'documentsStaging' });
    const result = await stageUpload(
      attempt.declaration,
      this.owner.headers(),
      this.owner.signal,
    );
    if (!this.owner.current()) return;
    if (!result.ok) {
      this.state.set(
        result.status === 0 || result.status >= 500
          ? { kind: 'replay', attempt, message: 'documentsStageUnknown' }
          : {
              kind: 'stopped',
              message:
                result.status === 409
                  ? 'documentsConflictClosed'
                  : uploadFailure(result.status),
            },
      );
      return;
    }
    await this.accept({ ...attempt, receipt: result.value }, true);
  }

  private async send(tracked: Tracked) {
    this.state.set({ kind: 'busy', message: 'documentsUploading', sent: 0 });
    const { receipt, declaration, file } = tracked;
    const result = await storeUpload(
      receipt,
      declaration,
      file,
      this.owner.headers(),
      this.owner.signal,
      (sent) => {
        const state = this.state();
        if (state.kind === 'busy' && this.owner.current())
          this.state.set({ ...state, sent });
      },
    );
    if (!this.owner.current()) return;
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
    await this.accept({ ...tracked, receipt: result.value }, true);
  }

  async check() {
    const state = this.state();
    if (!this.owner.current() || state.kind !== 'check') return;
    this.state.set({ kind: 'busy', message: 'documentsChecking' });
    const { tracked } = state;
    const result = await readUpload(
      tracked.receipt,
      tracked.declaration,
      this.owner.headers(),
      this.owner.signal,
    );
    if (!this.owner.current()) return;
    if (!result.ok) {
      this.state.set({
        kind: 'check',
        tracked,
        message: uploadFailure(result.status),
      });
      return;
    }
    await this.accept(
      { ...tracked, receipt: result.value },
      false,
      state.message === 'documentsStale',
    );
  }

  private async accept(tracked: Tracked, proceed: boolean, conflict = false) {
    switch (tracked.receipt.state) {
      case 'staged':
        if (proceed) await this.send(tracked);
        else
          this.state.set({ kind: 'send', tracked, message: 'documentsStaged' });
        break;
      case 'stored':
        if (proceed) await this.publish(tracked);
        else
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
          message: conflict
            ? 'documentsConflictClosed'
            : 'documentsFileRejected',
        });
        break;
    }
  }

  private async readRelease(tracked: Tracked) {
    this.state.set({ kind: 'busy', message: 'documentsChecking' });
    const { declaration, receipt } = tracked;
    const versionNumber =
      'expected_version' in declaration ? declaration.expected_version + 1 : 1;
    const headers = this.owner.headers();
    const signal = this.owner.signal;
    const [document, version] = await Promise.all([
      readDocument(receipt.documentId, headers, signal, this.owner.subject),
      readDocumentVersion(receipt.documentId, versionNumber, headers, signal),
    ]);
    if (!this.owner.current()) return;
    if (
      document.ok &&
      version.ok &&
      document.value.current.version >= versionNumber &&
      matchesRelease(version.value, declaration)
    )
      this.state.set({
        kind: 'done',
        documentId: receipt.documentId,
        version: versionNumber,
      });
    else
      this.state.set({
        kind: 'check',
        tracked,
        message: uploadFailure(
          !document.ok ? document.status : !version.ok ? version.status : 0,
        ),
      });
  }

  async publishStored() {
    const state = this.state();
    if (this.owner.current() && state.kind === 'publish')
      await this.publish(state.tracked);
  }

  private async publish(tracked: Tracked) {
    this.state.set({ kind: 'busy', message: 'documentsPublishing' });
    const result = await publishUpload(
      tracked.receipt,
      tracked.declaration,
      this.owner.headers(),
      this.owner.signal,
    );
    if (!this.owner.current()) return;
    if (result.ok)
      this.state.set({
        kind: 'done',
        documentId: result.value.document.document_id,
        version: result.value.version.version,
      });
    else this.failedWrite(tracked, result.status);
  }

  private failedWrite(tracked: Tracked, status: number) {
    this.state.set(
      status === 413 || status === 410
        ? { kind: 'stopped', message: uploadFailure(status) }
        : { kind: 'check', tracked, message: uploadFailure(status) },
    );
  }
}
