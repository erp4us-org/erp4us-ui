import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideArrowRight } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { parseWorkspaceGoal } from './workspace-goal';
import type { WorkspaceGoal } from './workspace-goal';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

const examples = [
  ['article', 'workspaceGoalArticleExample'],
  ['purchase', 'workspaceGoalPurchaseExample'],
  ['confirmation', 'workspaceGoalConfirmationExample'],
  ['shortages', 'workspaceGoalShortagesExample'],
] as const satisfies readonly (readonly [WorkspaceGoal['kind'], Message])[];

@Component({
  selector: 'erp-workspace-goal',
  imports: [Feedback, ReactiveFormsModule, LucideArrowRight],
  template: `
    @if (availableExamples().length) {
      <form (submit)="$event.preventDefault(); submit()">
        <label for="workspace-goal">{{ t()('workspaceGoalLabel') }}</label>
        <div class="goal-controls">
          <input
            id="workspace-goal"
            [formControl]="input"
            maxlength="560"
            autocomplete="off"
            enterkeyhint="go"
            [attr.aria-describedby]="
              notice()
                ? 'workspace-goal-hint workspace-goal-notice'
                : 'workspace-goal-hint'
            "
            [attr.aria-invalid]="invalidInput() || null"
            (input)="notice.set(null)"
          />
          <button type="submit" class="primary" [disabled]="busy()">
            <svg lucideArrowRight aria-hidden="true"></svg>
            {{ t()('workspaceGoalOpen') }}
          </button>
        </div>
        <div class="goal-hint" id="workspace-goal-hint">
          <span>{{ t()('workspaceGoalExamples') }}</span>
          <ul role="list">
            @for (example of availableExamples(); track example) {
              <li>{{ t()(example) }}</li>
            }
          </ul>
        </div>
        <erp-feedback
          id="workspace-goal-notice"
          [message]="noticeText()"
          [tone]="invalidInput() ? 'error' : 'neutral'"
        />
      </form>
    } @else {
      <p class="no-goals">{{ t()('workspaceGoalUnavailable') }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      flex: 1 1 100%;
      min-inline-size: 0;
      padding: var(--content-gap);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      background: var(--accent-soft);
    }

    form,
    .no-goals {
      max-inline-size: 52rem;
      margin-inline: auto;
    }

    label {
      margin: 0 0 var(--space-2);
      font-size: clamp(1.25rem, 3vw, 1.65rem);
      line-height: 1.25;
      font-weight: 700;
    }

    .goal-controls {
      display: flex;
      gap: var(--space-2);
    }

    input {
      min-inline-size: 0;
    }

    .goal-hint,
    ul {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-1) var(--space-2);
    }

    .goal-hint {
      margin-block-start: var(--space-2);
      color: var(--muted);
      font-size: 0.85rem;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      padding-inline: var(--space-2);
      border-radius: var(--radius-sm);
      background: var(--surface);
    }

    @media (max-width: 760px) {
      :host {
        padding: var(--space-3);
      }

      .goal-controls {
        flex-direction: column;
      }
    }
  `,
})
export class WorkspaceGoalInput {
  private readonly api = inject(ArticleApi);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  readonly t = inject(Preferences).t;
  readonly input = new FormControl('', { nonNullable: true });
  readonly busy = signal(false);
  readonly notice = signal<Message | null>(null);
  readonly noticeText = computed(() => {
    const notice = this.notice();
    return notice ? this.t()(notice) : '';
  });
  readonly invalidInput = computed(() => {
    const notice = this.notice();
    return notice === 'workspaceGoalEmpty' || notice === 'workspaceGoalClarify';
  });
  readonly availableExamples = computed(() =>
    examples
      .filter(([kind]) => this.navigation.allowsGoal(kind))
      .map(([, message]) => message),
  );

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.input.reset();
      this.notice.set(null);
    });
  }

  async submit() {
    if (this.busy()) return;
    if (!this.input.value.trim()) {
      this.notice.set('workspaceGoalEmpty');
      return;
    }
    const goal = parseWorkspaceGoal(this.input.value);
    if (!goal) {
      this.notice.set('workspaceGoalClarify');
      return;
    }
    if (!this.navigation.allowsGoal(goal.kind)) {
      this.notice.set('workspaceGoalDenied');
      return;
    }
    const scope = this.api.scopedContext();
    this.notice.set(null);
    this.busy.set(true);
    let opened = false;
    try {
      opened = await this.navigation.open(goal);
    } catch {
      // Route failures must not expose the request.
    } finally {
      this.busy.set(false);
    }
    if (scope !== this.api.scopedContext()) return;
    if (opened) this.input.reset();
    else this.notice.set('workspaceGoalNotOpened');
  }
}
