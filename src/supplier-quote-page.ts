import { Component, computed, inject, linkedSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { QuoteEntryPreview } from './quote-entry-preview';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import type { WorkspaceQuoteProposal } from './workspace-quote-proposal';

@Component({
  imports: [Feedback, PageHeading, QuoteEntryPreview],
  template: `
    <erp-page-heading [title]="t()('supplierQuoteTitle')" />
    @if (enabled()) {
      <erp-quote-entry-preview [authorized]="true" [proposal]="proposal()" />
    } @else {
      <erp-feedback [message]="t()('supplierQuoteDisabled')" />
    }
  `,
})
export class SupplierQuotePage {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  protected readonly enabled = computed(
    () => this.identity.available()?.supplierQuoteDrafts === true,
  );
  protected readonly t = inject(Preferences).t;
  protected readonly proposal = linkedSignal<WorkspaceQuoteProposal | null>(
    () => {
      this.api.scopedContext();
      this.api.freshCredential();
      return null;
    },
  );

  constructor() {
    // The routed page is active at NavigationEnd, before its form is rendered.
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (goal?.kind === 'supplier-quote' && this.enabled())
          this.proposal.set(goal.proposal);
      });
  }
}
