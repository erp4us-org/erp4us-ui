import { Component, effect, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideArrowRight } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { parseWorkspaceGoal } from './workspace-goal';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

@Component({
  selector: 'erp-workspace-goal',
  imports: [ReactiveFormsModule, LucideArrowRight],
  template: `
    <form class="lookup-form" (submit)="$event.preventDefault(); submit()">
      <div>
        <label for="workspace-goal">{{ t()('workspaceGoalLabel') }}</label>
        <input
          id="workspace-goal"
          [formControl]="input"
          maxlength="560"
          autocomplete="off"
          enterkeyhint="go"
          aria-describedby="workspace-goal-hint"
        />
      </div>
      <button type="submit" class="primary" [disabled]="busy()">
        <svg lucideArrowRight aria-hidden="true"></svg>
        {{ t()('workspaceGoalOpen') }}
      </button>
    </form>
    <small id="workspace-goal-hint">
      @if (navigation.allowsGoal('article')) {
        {{ t()('workspaceGoalArticleExample') }}
      }
      @if (navigation.allowsGoal('purchase')) {
        {{ t()('workspaceGoalPurchaseExample') }}
      }
      @if (navigation.allowsGoal('confirmation')) {
        {{ t()('workspaceGoalConfirmationExample') }}
      }
      @if (navigation.allowsGoal('shortages')) {
        {{ t()('workspaceGoalShortagesExample') }}
      }
    </small>
    <p id="workspace-goal-notice" aria-live="polite" aria-atomic="true">
      @if (notice(); as message) {
        {{ t()(message) }}
      }
    </p>
  `,
  styles: `
    :host {
      display: block;
      flex: 1 1 100%;
      min-inline-size: 0;
      max-inline-size: 42rem;
    }
  `,
})
export class WorkspaceGoalInput {
  private readonly api = inject(ArticleApi);
  readonly navigation = inject(WorkspaceGoalNavigation);
  readonly t = inject(Preferences).t;
  readonly input = new FormControl('', { nonNullable: true });
  readonly busy = signal(false);
  readonly notice = signal<Message | null>(null);

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.input.reset();
      this.notice.set(null);
    });
  }

  async submit() {
    if (this.busy()) return;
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
