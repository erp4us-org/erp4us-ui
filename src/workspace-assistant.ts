import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideTrash2, LucideX } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { checkImport } from './master-data-import-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import {
  askWorkspaceAssistant,
  validAssistantQuestion,
  type AssistantResult,
} from './workspace-assistant-api';
import type { ProposalCandidate } from './workspace-proposal-api';
import { WorkspaceDocumentSources } from './workspace-document-sources';
import { WorkspaceProposal } from './workspace-proposal';

type Turn = { question: string; result: AssistantResult };
const sourceNames: Readonly<Record<string, Message | undefined>> = {
  sales_order: 'assistantSourceSalesOrder',
  sales_order_availability: 'assistantSourceAvailability',
  purchase_order: 'assistantSourcePurchaseOrder',
  article_stock: 'assistantSourceArticleStock',
  article: 'assistantSourceArticle',
  partner: 'assistantSourcePartner',
  stock_threshold: 'assistantSourceThreshold',
  material_shortages: 'assistantSourceShortages',
};

/** The question with its longest run of words that every candidate's code or
 * name contains replaced by the chosen code; else the question plus the code. */
export function rephrase(
  question: string,
  chosen: ProposalCandidate,
  candidates: readonly ProposalCandidate[],
): string {
  const words = question.split(/(\s+)/);
  const matches = (text: string) =>
    candidates.every((candidate) =>
      [candidate.label, candidate.name].some((value) =>
        value.toLocaleLowerCase().includes(text.toLocaleLowerCase()),
      ),
    );
  let best: [number, number, number] | null = null;
  for (let start = 0; start < words.length; start += 2)
    for (let end = start; end < words.length; end += 2) {
      const text = words
        .slice(start, end + 1)
        .join('')
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!text || !matches(text)) break;
      if (text.length >= 3 && (!best || text.length > best[2]))
        best = [start, end, text.length];
    }
  if (!best) return `${question.trim()} (${chosen.label})`;
  const [start, end] = best;
  const original = words.slice(start, end + 1).join('');
  const core = original.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return [
    ...words.slice(0, start),
    original.replace(core, chosen.label),
    ...words.slice(end + 1),
  ].join('');
}

@Component({
  selector: 'erp-workspace-assistant',
  imports: [
    LucideTrash2,
    LucideX,
    RouterLink,
    WorkspaceDocumentSources,
    WorkspaceProposal,
  ],
  template: `
    @if (open()) {
      @if (context().grant) {
        <div class="actions">
          @if (pending()) {
            <button type="button" (click)="cancel(); focusPrompt.emit()">
              <svg lucideX aria-hidden="true"></svg>
              {{ t()('assistantCancel') }}
            </button>
          }
          @if (pending() || turns().length) {
            <button type="button" (click)="clear(); cleared.emit()">
              <svg lucideTrash2 aria-hidden="true"></svg>
              {{ t()('assistantClear') }}
            </button>
          }
        </div>
        @let message = status();
        <p
          class="feedback"
          [class.sr-only]="
            !message ||
            message === 'workspaceHistoryAssistAnswered' ||
            message === lastNotice()
          "
          role="status"
          aria-atomic="true"
        >
          @if (message) {
            {{ t()(message) }}
          }
        </p>
        @if (turns().length) {
          <ol class="assistant-turns">
            @for (turn of turns(); track turn) {
              <li>
                <h3 dir="auto">{{ turn.question }}</h3>
                @let result = turn.result;
                @if (result.kind === 'notice') {
                  <p>{{ t()(result.message) }}</p>
                } @else {
                  @if (result.kind === 'answer') {
                    <p dir="auto">
                      {{ result.answer ?? t()('assistantWithheld') }}
                    </p>
                    @if (result.missingPermissions.length) {
                      <p class="note">
                        {{
                          t()('assistantMissingPermissions').replace(
                            '{permissions}',
                            result.missingPermissions.join(', ')
                          )
                        }}
                      </p>
                    }
                    @if (result.proposal; as proposal) {
                      <erp-workspace-proposal
                        [proposal]="proposal"
                        [answer]="result.answer"
                      />
                    }
                    @if (result.candidates.length) {
                      <p>{{ t()('assistantCandidates') }}</p>
                      <ul class="candidates">
                        @for (
                          candidate of result.candidates;
                          track candidate.id
                        ) {
                          <li>
                            <button
                              type="button"
                              class="secondary"
                              (click)="
                                choose(
                                  turn.question,
                                  candidate,
                                  result.candidates
                                )
                              "
                            >
                              {{
                                t()(
                                  candidate.resource === 'partner'
                                    ? 'assistantCandidatePartner'
                                    : 'assistantCandidateArticle'
                                )
                              }}:
                              <bdi
                                >{{ candidate.label }} —
                                {{ candidate.name }}</bdi
                              >
                            </button>
                          </li>
                        }
                      </ul>
                    }
                    @if (
                      result.documents.length || result.documentsIncomplete
                    ) {
                      <erp-workspace-document-sources
                        [citations]="result.documents"
                        [incomplete]="result.documentsIncomplete"
                        [headingId]="'assistant-documents-' + $index"
                      />
                    }
                    @if (result.sources.length) {
                      <h4>{{ t()('assistantSources') }}</h4>
                      <ul>
                        @for (source of result.sources; track $index) {
                          <li>
                            {{ t()(sourceName(source.resource)) }}:
                            @if (source.link; as link) {
                              <a
                                [routerLink]="link"
                                [queryParams]="scopeQuery()"
                                (click)="checkLink($event)"
                                ><bdi>{{ source.text }}</bdi></a
                              >
                            } @else {
                              <bdi>{{ source.text }}</bdi>
                            }
                          </li>
                        }
                      </ul>
                    }
                  }
                  @if (
                    result.kind === 'deterministic' || result.evidence.length
                  ) {
                    <h4>{{ t()('assistantEvidence') }}</h4>
                    @for (step of result.evidence; track $index) {
                      @if (step.outcome === 'no_match') {
                        <p>{{ t()('assistantNoMatch') }}</p>
                      } @else if (step.outcome === 'no_evidence') {
                        <p>{{ t()('assistantEvidenceMissing') }}</p>
                      } @else if (step.outcome === 'rejected') {
                        <p>{{ t()('assistantEvidenceRejected') }}</p>
                      }
                      @if (step.records.length) {
                        <ul>
                          @for (record of step.records; track record.id) {
                            <li>
                              <a
                                [routerLink]="[step.catalog, record.id]"
                                [queryParams]="scopeQuery()"
                                (click)="checkLink($event)"
                                ><bdi
                                  >{{ record.code }} — {{ record.name }}</bdi
                                ></a
                              >
                            </li>
                          }
                        </ul>
                      }
                      @if (step.truncated) {
                        <p>{{ t()('assistantEvidenceLimited') }}</p>
                      }
                    }
                  }
                }
              </li>
            }
          </ol>
        }
      } @else {
        <p>{{ t()('workspaceAiUnavailable') }}</p>
      }
    }
  `,
  styles: `
    .actions {
      align-items: flex-start;
    }

    .actions button {
      max-inline-size: 100%;
      text-align: start;
    }

    .assistant-turns {
      padding-inline-start: var(--space-5);
    }

    .assistant-turns > li + li {
      margin-block-start: var(--space-4);
      border-block-start: var(--border-width) solid var(--edge);
      padding-block-start: var(--space-3);
    }

    .assistant-turns h3 {
      font-size: 1rem;
    }

    .candidates {
      list-style: none;
      padding: 0;
      display: grid;
      gap: var(--space-2);
    }

    .candidates button {
      max-inline-size: 100%;
      text-align: start;
    }
  `,
})
export class WorkspaceAssistant {
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  readonly open = input.required<boolean>();
  readonly focusPrompt = output();
  readonly cleared = output();
  // A question for the prompt; the person reviews and sends it.
  readonly draft = output<string>();

  protected readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    grant: this.api.signedIn() ? this.api.grant() : undefined,
  }));
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.context().grant),
  );
  private readonly transcript = signal<{
    context: ReturnType<WorkspaceAssistant['context']>;
    turns: Turn[];
  } | null>(null);
  protected readonly turns = computed(() => {
    const transcript = this.transcript();
    return transcript?.context === this.context() ? transcript.turns : [];
  });
  protected readonly pending = signal<AbortController | null>(null);
  readonly working = computed(() => this.pending() !== null);
  private readonly announcement = signal<Message | null>(null);
  // The latest turn already shows its notice; the status only announces it.
  protected readonly lastNotice = computed(() => {
    const result = this.turns().at(-1)?.result;
    return result?.kind === 'notice' ? result.message : null;
  });
  protected readonly status = computed(() =>
    this.pending() ? 'assistantLoading' : this.announcement(),
  );

  constructor() {
    effect(() => {
      this.context();
      this.stop();
      this.transcript.set(null);
      this.announcement.set(null);
    });
    effect(() => {
      if (!this.open()) {
        this.stop();
        this.announcement.set(null);
      }
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected sourceName(resource: string): Message {
    return (
      (Object.hasOwn(sourceNames, resource) && sourceNames[resource]) ||
      'assistantSourceOther'
    );
  }

  protected checkLink(event: MouseEvent) {
    if (
      !this.api.credentialStillCurrent() ||
      this.transcript()?.context !== this.context()
    ) {
      event.preventDefault();
    }
  }

  // Put the chosen record's exact code in place of the ambiguous words, so
  // the next question names it; the person sends it.
  protected choose(
    question: string,
    chosen: ProposalCandidate,
    candidates: readonly ProposalCandidate[],
  ) {
    this.draft.emit(rephrase(question, chosen, candidates));
  }

  cancel() {
    this.stop();
    this.announcement.set('assistantCancelled');
  }

  protected clear() {
    this.stop();
    this.transcript.set(null);
    this.announcement.set('assistantCleared');
  }

  private stop() {
    untracked(this.pending)?.abort();
    this.pending.set(null);
  }

  // A file is a spreadsheet to import (erp4us#682): Master Data checks it
  // first, then the assistant answers with the dry run and a proposal.
  async ask(text: string, file?: File) {
    const context = this.context();
    const question = text.trim();
    if (
      this.pending() ||
      !validAssistantQuestion(question) ||
      !context.grant ||
      !this.api.credentialStillCurrent()
    )
      return;

    const controller = new AbortController();
    const isCurrent = () =>
      !controller.signal.aborted &&
      this.pending() === controller &&
      this.context() === context &&
      this.api.credentialStillCurrent();
    this.pending.set(controller);
    this.announcement.set(null);
    let result: AssistantResult;
    const upload = file
      ? await checkImport(file, this.api.requestHeaders(), controller.signal)
      : null;
    if (upload?.kind === 'unreadable')
      result = {
        kind: 'answer',
        answer: this.t()('importUnreadable').replace('{detail}', upload.detail),
        evidence: [],
        sources: [],
        documents: [],
        documentsIncomplete: false,
        missingPermissions: [],
        proposal: null,
        candidates: [],
      };
    else if (upload && upload.kind !== 'ok')
      result = {
        kind: 'notice',
        message: (
          {
            'too-large': 'importTooLarge',
            type: 'importWrongType',
            denied: 'importDenied',
            unavailable: 'importUploadFailed',
            conflict: 'importUploadFailed',
          } as const
        )[upload.kind],
      };
    else
      result = await askWorkspaceAssistant(
        question,
        context.grant,
        this.api.requestHeaders(),
        controller.signal,
        isCurrent,
        upload?.value.id,
      );
    if (!isCurrent()) return;
    this.pending.set(null);
    const shown = file ? `${question}: ${file.name}` : question;
    this.transcript.set({
      context,
      turns: [...this.turns(), { question: shown, result }].slice(-10),
    });
    this.announcement.set(
      result.kind === 'notice'
        ? result.message
        : 'workspaceHistoryAssistAnswered',
    );
  }
}
