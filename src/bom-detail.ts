import { ActionIcon } from './action-icon';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import { bomExplorerAccess } from './bom-explorer-access';
import { BomProcess } from './bom-process';
import { BomDraftCreate } from './bom-draft-create';
import { BomDraftEditor } from './bom-draft-editor';
import {
  bomExplorerRoute,
  readBomDetail,
  type BomDetailRecord,
  type BomResult,
} from './bom-explorer-api';
import { validRevision, validSku } from './bom-revision-api';
import { Preferences } from './preferences';
import { recordLinkScope, recordScopeQuery } from './record-links';
import {
  eligibleStockRunBom,
  stockRunGrants,
  stockRunsRoute,
} from './stock-run-api';
import { Feedback, PageHeading, Section, StatusLabel, type Crumb } from './ui';
import { warehouseGrants } from './warehouse-api';
import { Values } from './values';
import { DocumentTitle } from './document-title';

@Component({
  imports: [
    ActionIcon,
    BomProcess,
    BomDraftCreate,
    BomDraftEditor,
    Feedback,
    PageHeading,
    Section,
    StatusLabel,
    RouterLink,
  ],
  templateUrl: './bom-detail.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .facts {
      display: grid;
      gap: var(--section-gap);
    }
  `,
})
export class BomDetail {
  protected readonly format = inject(Values).format;
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  protected readonly base = bomExplorerRoute;
  protected readonly stockRuns = stockRunsRoute;
  protected readonly canRecordRun = computed(() => {
    const bom = this.detail();
    const permissions = this.api.grant()?.permissions;
    return (
      bom &&
      eligibleStockRunBom(bom) &&
      [
        stockRunGrants.read,
        stockRunGrants.complete,
        stockRunGrants.unitRoles,
        warehouseGrants.layout,
      ].every((permission) => permissions?.includes(permission))
    );
  });
  private readonly path = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly pin = computed(() => {
    const sku = this.path().get('sku');
    const revision = this.path().get('revision');
    return validSku(sku) && validRevision(revision) ? { sku, revision } : null;
  });
  private readonly scope = computed(() => {
    const params = this.query();
    return this.pin() && params.keys.length === 2
      ? (recordLinkScope(params) ?? 'invalid')
      : 'invalid';
  });
  protected readonly access = bomExplorerAccess(this.scope);
  protected readonly crumbs = computed<readonly Crumb[]>(() => [
    {
      label: 'bomExplorer',
      route: this.base,
      queryParams: recordScopeQuery(this.access.typedScope()),
    },
  ]);
  protected readonly result = signal<BomResult<BomDetailRecord> | null>(null);
  protected readonly detail = computed(() => {
    const result = this.result();
    return result && 'value' in result ? result.value : null;
  });
  protected readonly notice = computed(() => {
    const result = this.result();
    return (
      this.access.error() ??
      (!result ? 'busy' : 'message' in result ? result.message : null)
    );
  });
  private readonly refresh = signal(0);
  protected readonly connectEditor = (signal: AbortSignal) => {
    const pin = this.pin();
    const owner = this.access.owner(signal);
    return { ...owner, current: () => owner.current() && this.pin() === pin };
  };

  constructor() {
    inject(DocumentTitle).record(() => this.detail()?.identifier);
    effect((onCleanup) => {
      const pin = this.pin();
      this.refresh();
      this.result.set(null);
      if (!pin || !this.access.context()) return;
      const active = new AbortController();
      onCleanup(() => active.abort());
      const owner = this.access.owner(active.signal);
      if (!owner.current()) return;
      void readBomDetail(owner, pin).then((result) => {
        if (owner.current()) this.result.set(result);
      });
    });
  }

  protected retry() {
    this.refresh.update((count) => count + 1);
  }

  protected discardCompleted() {
    void this.router.navigate([this.base], {
      queryParams: this.access.scopeQuery(),
    });
  }
}
