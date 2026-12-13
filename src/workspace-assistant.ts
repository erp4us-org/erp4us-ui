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
import {
  LucideCornerDownLeft,
  LucideSearch,
  LucideSend,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import {
  askWorkspaceAssistant,
  validAssistantQuestion,
  type AssistantResult,
} from './workspace-assistant-api';

type Turn = { question: string; result: AssistantResult };

@Component({
  selector: 'erp-workspace-assistant',
  imports: [
    LucideCornerDownLeft,
    LucideSearch,
    LucideSend,
    LucideTrash2,
    LucideX,
    RouterLink,
  ],
  template: `
    @if (open()) {
      @if (context().grant; as grant) {
        <p>
          <strong>{{ api.scopeLabel(grant) }}</strong>
        </p>
        <p id="assistant-instructions" [class.sr-only]="turns().length">
          {{ t()('assistantIntro') }}
        </p>
        <div class="actions">
          @if (!turns().length) {
            <button type="button" (click)="example.emit()">
              <svg lucideCornerDownLeft aria-hidden="true"></svg>
              {{ t()('assistantExample') }}
            </button>
          }
          <button
            type="button"
            class="primary"
            aria-describedby="assistant-instructions"
            [attr.aria-disabled]="!canAsk() || null"
            (click)="ask()"
          >
            <svg lucideSend aria-hidden="true"></svg>
            {{ t()('assistantAsk') }}
          </button>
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
            !message || message === 'workspaceHistoryAssistAnswered'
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
                  @if (result.kind === 'model') {
                    <p>
                      <strong>{{ t()('assistantModelAnswer') }}</strong>
                    </p>
                    <p dir="auto">
                      {{ result.answer ?? t()('assistantWithheld') }}
                    </p>
                  } @else {
                    <p>{{ t()('pilotDeterministicSource') }}</p>
                  }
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
              </li>
            }
          </ol>
        }
        @if (api.canSearchArticles()) {
          <a class="button" routerLink="/products">
            <svg lucideSearch aria-hidden="true"></svg>
            {{ t()('assistantClassic') }}
          </a>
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
  `,
})
export class WorkspaceAssistant {
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  readonly question = input.required<string>();
  readonly open = input.required<boolean>();
  readonly example = output();
  readonly asked = output();
  readonly focusPrompt = output();
  readonly cleared = output();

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
  private readonly announcement = signal<Message | null>(null);
  protected readonly status = computed(() =>
    this.pending()
      ? 'assistantLoading'
      : this.question().trim() && !validAssistantQuestion(this.question())
        ? 'assistantInputInvalid'
        : this.announcement(),
  );
  protected readonly canAsk = computed(
    () =>
      !this.pending() &&
      !!this.context().grant &&
      validAssistantQuestion(this.question()),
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

  protected checkLink(event: MouseEvent) {
    if (
      !this.api.credentialStillCurrent() ||
      this.transcript()?.context !== this.context()
    ) {
      event.preventDefault();
    }
  }

  protected cancel() {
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

  protected async ask() {
    const context = this.context();
    const question = this.question().trim();
    if (
      !this.open() ||
      !this.canAsk() ||
      !context.grant ||
      !this.api.credentialStillCurrent()
    )
      return;

    const controller = new AbortController();
    const isCurrent = () =>
      !controller.signal.aborted &&
      this.pending() === controller &&
      this.open() &&
      this.context() === context &&
      this.api.credentialStillCurrent();
    this.pending.set(controller);
    this.announcement.set(null);
    this.asked.emit();
    const result = await askWorkspaceAssistant(
      question,
      context.grant,
      this.api.requestHeaders(),
      controller.signal,
      isCurrent,
    );
    if (!isCurrent()) return;
    this.pending.set(null);
    this.transcript.set({
      context,
      turns: [...this.turns(), { question, result }].slice(-10),
    });
    this.announcement.set(
      result.kind === 'notice'
        ? result.message
        : 'workspaceHistoryAssistAnswered',
    );
  }
}
