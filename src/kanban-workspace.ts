import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ArticleApi } from './article-api';
import { kanbanGrants } from './kanban-api';
import { KanbanBoard, type KanbanView } from './kanban-board';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { receiptId } from './purchase-receipt-api';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { Feedback, PageHeading } from './ui';
import { warehouseRoute } from './warehouse-api';

@Component({
  imports: [Feedback, PageHeading, KanbanBoard],
  template: `
    <erp-page-heading
      [title]="t()('kanbanTitle')"
      [description]="t()('kanbanIntro')"
      [crumbs]="crumbs()"
    />
    @if (access(); as error) {
      <erp-feedback [message]="t()(error)" />
      @if (error === 'recordScopeSelect' && linkedLabel()) {
        <p>{{ linkedLabel() }}</p>
      }
    } @else {
      @for (start of boards(); track start) {
        <erp-kanban-board [view]="start" />
      }
    }
  `,
})
export class KanbanWorkspace {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly create = this.route.snapshot.data['create'] === true;
  protected readonly t = inject(Preferences).t;
  private readonly linked = computed(() => recordLinkScope(this.query()));
  protected readonly linkedLabel = computed(() => {
    const linked = this.linked();
    return linked && linked !== 'invalid' ? this.api.scopeLabel(linked) : '';
  });
  protected readonly crumbs = computed(() => [
    {
      label: 'warehouseWorkspace' as const,
      route: warehouseRoute,
      queryParams: recordScopeQuery(this.api.grant()),
    },
  ]);

  protected readonly access = computed<Message | null>(() => {
    const view = this.view();
    const linked = this.linked();
    if (
      linked === 'invalid' ||
      (view.kind !== 'list' && !linked) ||
      ('id' in view && !receiptId(view.id)) ||
      this.query().keys.some(
        (key) => key !== 'tenant' && key !== 'organization',
      )
    )
      return 'recordScopeDenied';
    const grant = this.api.grant();
    if (!grant) return 'warehouseSignIn';
    const scopeError = recordScopeStatus(
      linked,
      grant,
      this.api.grants(),
      kanbanGrants.read,
    );
    if (scopeError) return scopeError;
    return grant.permissions.includes(kanbanGrants.read)
      ? null
      : 'kanbanDenied';
  });

  private readonly view = computed<KanbanView>(() => {
    const point = this.params().get('point');
    const request = this.params().get('request');
    if (point !== null) return { kind: 'point', id: point };
    if (request !== null) return { kind: 'request', id: request };
    return { kind: this.create ? 'create' : 'list' };
  });

  // Recreate the board, command reviews and their request lifetime together.
  protected readonly boards = computed(() => {
    this.api.scopedContext();
    return [{ ...this.view() }];
  });
}
