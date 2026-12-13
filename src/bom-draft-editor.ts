import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  LucideCheck,
  LucideFileCheck,
  LucidePencil,
  LucideRefreshCw,
  LucideSave,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import type { Article } from './article-api';
import { BomArticlePicker } from './bom-article-picker';
import {
  changeDraft,
  validateDraft,
  type DraftReport,
} from './bom-authoring-api';
import { validBomPieces } from './bom-analysis-api';
import type {
  BomDetailRecord,
  BomLine,
  BomOwner,
  BomResult,
  StructureIssue,
} from './bom-explorer-api';
import { validRevision } from './bom-revision-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, Section } from './ui';

type DraftChange = Parameters<typeof changeDraft>[2];

@Component({
  selector: 'erp-bom-draft-editor',
  imports: [
    BomArticlePicker,
    Feedback,
    Section,
    ReactiveFormsModule,
    LucideCheck,
    LucideFileCheck,
    LucidePencil,
    LucideRefreshCw,
    LucideSave,
    LucideTrash2,
    LucideX,
  ],
  templateUrl: './bom-draft-editor.html',
  styles: `
    :host {
      display: grid;
      gap: var(--section-gap);
    }
    li .actions {
      margin-block: var(--space-2);
    }
    .form-width {
      margin-block: var(--space-2);
    }
  `,
})
export class BomDraftEditor {
  readonly draft = input.required<BomDetailRecord>();
  readonly connect = input.required<(signal: AbortSignal) => BomOwner>();
  readonly canPick = input.required<boolean>();
  readonly canRelease = input.required<boolean>();
  readonly refreshed = output<BomDetailRecord>();
  readonly discarded = output<void>();
  readonly readCurrent = output<void>();
  protected readonly t = inject(Preferences).t;
  protected readonly busy = signal(false);
  protected readonly needsRead = signal(false);
  protected readonly notice = signal<Message | null>(null);
  protected readonly issueCode = signal<string | undefined>(undefined);
  protected readonly issues = signal<StructureIssue[]>([]);
  protected readonly report = signal<DraftReport | null>(null);
  protected readonly review = signal<DraftChange | null>(null);
  protected readonly component = signal<{ sku: string; name: string } | null>(
    null,
  );
  protected readonly from = new FormControl('', { nonNullable: true });
  protected readonly to = new FormControl('', { nonNullable: true });
  protected readonly note = new FormControl('', { nonNullable: true });
  protected readonly pieces = new FormControl('1', { nonNullable: true });
  protected readonly revision = new FormControl('', { nonNullable: true });
  private readonly lifetime = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(() => {
      const item = this.draft();
      this.resetEvidence();
      this.needsRead.set(false);
      this.component.set(null);
      this.revision.reset();
      this.pieces.reset();
      this.from.reset(item.valid_from ?? '');
      this.to.reset(item.valid_to ?? '');
      this.note.reset(item.note ?? '');
    });
  }

  protected chooseArticle(article: Article | null) {
    this.component.set(article);
    this.revision.reset();
    this.pieces.reset();
  }

  protected edit(line: BomLine, quantity: HTMLInputElement) {
    this.component.set(line);
    this.revision.setValue(line.revision ?? '');
    this.pieces.setValue(String(line.pieces));
    quantity.focus();
  }

  protected saveLine() {
    const component = this.component();
    const revision = this.revision.value;
    if (!component || !this.canPick()) return;
    if (
      !validBomPieces(this.pieces.value) ||
      (revision && !validRevision(revision))
    ) {
      this.notice.set('bomComponentInvalid');
      return;
    }
    void this.change({
      kind: 'set',
      sku: component.sku,
      pieces: Number(this.pieces.value),
      revision: revision || undefined,
    });
  }

  protected saveProperties() {
    void this.change({
      kind: 'properties',
      valid_from: this.from.value || null,
      valid_to: this.to.value || null,
      note: this.note.value || null,
    });
  }

  protected async validate() {
    if (!this.canPick() || this.busy() || this.needsRead()) return;
    const item = this.draft();
    const owner = this.connect()(this.lifetime.signal);
    if (!owner.current()) return;
    this.resetEvidence();
    this.busy.set(true);
    const result = await validateDraft(owner, item);
    if (!owner.current()) return;
    this.busy.set(false);
    if ('message' in result) {
      this.error(
        result.message === 'bomUnknown'
          ? { message: 'bomValidationUnavailable' }
          : result,
      );
    } else if (result.value.version !== item.version) {
      this.error({ message: 'bomStale' });
    } else {
      this.report.set(result.value);
      this.issues.set(result.value.issues);
      this.notice.set(
        result.value.valid ? 'bomValidationPassed' : 'bomValidationBlocked',
      );
    }
  }

  protected async change(decision: DraftChange) {
    if (this.busy() || this.needsRead()) return;
    const item = this.draft();
    if (
      decision.kind === 'release' &&
      (!this.canRelease() ||
        this.report()?.version !== item.version ||
        !this.report()?.valid)
    )
      return;
    const owner = this.connect()(this.lifetime.signal);
    if (!owner.current()) return;
    this.resetEvidence();
    this.busy.set(true);
    const result = await changeDraft(owner, item, decision);
    if (!owner.current()) return;
    this.busy.set(false);
    if ('message' in result) {
      this.error(result);
    } else if (result.value === 'discarded') {
      this.discarded.emit();
    } else {
      this.refreshed.emit(result.value);
    }
  }

  private resetEvidence() {
    this.notice.set(null);
    this.issueCode.set(undefined);
    this.issues.set([]);
    this.review.set(null);
    this.report.set(null);
  }

  private error(result: Extract<BomResult<unknown>, { message: Message }>) {
    this.notice.set(result.message);
    this.issueCode.set(result.code);
    this.issues.set(result.issues ?? []);
    this.needsRead.set(
      result.message === 'bomStale' ||
        result.message === 'bomUnknown' ||
        result.message === 'bomReadMissing' ||
        result.code === 'revision_released',
    );
  }
}
