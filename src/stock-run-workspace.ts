import { Component, computed, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideArrowRight } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { bomExplorerRoute, bomReadGrant } from './bom-explorer-api';
import { validRevision, validSku, type RevisionPin } from './bom-revision-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { receiptId } from './purchase-receipt-api';
import {
  recordLinkScope,
  recordReturnTarget,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { stockRunGrants, stockRunsRoute } from './stock-run-api';
import { StockRunDetail } from './stock-run-detail';
import { StockRunRecord } from './stock-run-record';
import { Feedback, PageHeading, Section } from './ui';
import { warehouseGrants } from './warehouse-api';

type View =
  | { kind: 'home' }
  | { kind: 'run'; id: string }
  | { kind: 'record'; pin: RevisionPin };

@Component({
  imports: [
    Feedback,
    PageHeading,
    Section,
    RouterLink,
    ReactiveFormsModule,
    LucideArrowRight,
    StockRunRecord,
    StockRunDetail,
  ],
  template: `
    @if (error(); as error) {
      <erp-page-heading [title]="t()('stockRuns')" />
      <erp-feedback [message]="t()(error)" />
      @if (error === 'stockRunSignIn') {
        <a routerLink="/local-access" [queryParams]="returnQuery()">{{
          t()('access')
        }}</a>
      } @else if (error === 'recordScopeSelect' && linkedLabel()) {
        <p>{{ linkedLabel() }}</p>
      }
    } @else {
      @for (start of sessions(); track start) {
        @switch (start.view.kind) {
          @case ('record') {
            <erp-stock-run-record [pin]="start.view.pin" />
          }
          @case ('run') {
            <erp-stock-run-detail [id]="start.view.id" />
          }
          @case ('home') {
            <erp-page-heading
              [title]="t()('stockRuns')"
              [description]="t()('stockRunIntro')"
            />
            @if (canRecord()) {
              <erp-section [title]="t()('stockRunBrowse')">
                <p>{{ t()('stockRunBrowseHint') }}</p>
                <a [routerLink]="bomRoute" [queryParams]="scopeQuery()">{{
                  t()('bomExplorer')
                }}</a>
              </erp-section>
            } @else {
              <erp-feedback [message]="t()('stockRunReadOnly')" />
            }
            <details class="card">
              <summary>{{ t()('stockRunLookup') }}</summary>
              <form
                class="actions"
                (submit)="$event.preventDefault(); openRun()"
              >
                <label for="stock-run-id">{{ t()('stockRunId') }}</label>
                <input
                  id="stock-run-id"
                  type="text"
                  [formControl]="runId"
                  maxlength="36"
                  autocomplete="off"
                />
                <button type="submit" [disabled]="runId.invalid">
                  <svg lucideArrowRight aria-hidden="true"></svg
                  >{{ t()('stockRunOpen') }}
                </button>
              </form>
            </details>
          }
        }
      }
    }
  `,
  styles: `
    details {
      margin-block-start: var(--section-gap);
    }
    input {
      inline-size: min(100%, 38ch);
    }
  `,
})
export class StockRunWorkspace {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly t = inject(Preferences).t;
  protected readonly bomRoute = bomExplorerRoute;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly runId = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      (control) => (receiptId(control.value) ? null : { runId: true }),
    ],
  });
  protected readonly returnQuery = computed(() => ({
    returnTo: recordReturnTarget(
      this.router.lastSuccessfulNavigation()?.finalUrl?.toString(),
    ),
  }));
  private readonly linked = computed(() => recordLinkScope(this.query()));
  protected readonly linkedLabel = computed(() => {
    const linked = this.linked();
    return linked && linked !== 'invalid' ? this.api.scopeLabel(linked) : '';
  });
  protected readonly canRecord = computed(() => {
    const grant = this.api.grant();
    return [
      stockRunGrants.read,
      stockRunGrants.complete,
      stockRunGrants.unitRoles,
      bomReadGrant,
      warehouseGrants.layout,
    ].every((permission) => grant?.permissions.includes(permission));
  });
  private readonly view = computed<View | null>(() => {
    const params = this.params();
    if (this.route.snapshot.data['record'] === true) {
      const sku = params.get('sku');
      const revision = params.get('revision');
      return validSku(sku) && validRevision(revision)
        ? { kind: 'record', pin: { sku, revision } }
        : null;
    }
    const id = params.get('id');
    if (id !== null) return receiptId(id) ? { kind: 'run', id } : null;
    return { kind: 'home' };
  });
  protected readonly error = computed<Message | null>(() => {
    const linked = this.linked();
    const view = this.view();
    if (
      !view ||
      linked === 'invalid' ||
      (!linked && view.kind !== 'home') ||
      this.query().keys.some(
        (key) => key !== 'tenant' && key !== 'organization',
      )
    )
      return 'recordScopeDenied';
    const grant = this.api.grant();
    if (!this.api.freshCredential() || !grant) return 'stockRunSignIn';
    const access = [stockRunGrants.read, stockRunGrants.posting].map(
      (permission) =>
        recordScopeStatus(linked, grant, this.api.grants(), permission) ??
        (grant.permissions.includes(permission) ? null : 'stockRunReadDenied'),
    );
    if (access.every((result) => result !== null))
      return access.includes('recordScopeSelect')
        ? 'recordScopeSelect'
        : access[0];
    return view.kind === 'record' && !this.canRecord()
      ? 'stockRunReadOnly'
      : null;
  });

  // A new route, session or scope gets a new lifetime for reads and command reviews.
  protected readonly sessions = computed(() => {
    this.api.scopedContext();
    const view = this.view();
    if (!view || this.error()) return [];
    return [{ view }];
  });

  protected openRun() {
    const id = this.runId.value;
    if (receiptId(id) && !this.error())
      void this.router.navigate([stockRunsRoute, id], {
        queryParams: this.scopeQuery(),
      });
  }
}
