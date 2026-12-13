import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { readBomArticle } from './bom-authoring-api';
import { bomExplorerAccess } from './bom-explorer-access';
import { validSku } from './bom-revision-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordLinkScope } from './record-links';
import { Feedback, PageHeading } from './ui';

@Component({
  imports: [Feedback, PageHeading, RouterLink],
  template: `
    <erp-page-heading
      [title]="t()('bomOpenArticle')"
      [description]="sku() ?? undefined"
    />
    <erp-feedback [message]="t()(access.error() ?? message())" />
    @if (access.error() === 'bomExplorerSignIn') {
      <a routerLink="/local-access" [queryParams]="access.returnQuery()">{{
        t()('access')
      }}</a>
    }
  `,
})
export class BomArticleRoute {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly t = inject(Preferences).t;
  private readonly path = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly sku = computed(() => this.path().get('sku'));
  private readonly scope = computed(() => {
    const params = this.query();
    return validSku(this.sku()) && params.keys.length === 2
      ? (recordLinkScope(params) ?? 'invalid')
      : 'invalid';
  });
  protected readonly access = bomExplorerAccess(this.scope);
  protected readonly message = signal<Message>('busy');

  constructor() {
    effect((onCleanup) => {
      const sku = this.sku();
      if (!validSku(sku) || !this.access.context()) return;
      if (!this.access.canPick()) {
        this.message.set('bomDenied');
        return;
      }
      this.message.set('busy');
      const active = new AbortController();
      onCleanup(() => active.abort());
      const owner = this.access.owner(active.signal);
      if (!owner.current()) return;
      void readBomArticle(owner, sku).then((result) => {
        if (!owner.current() || sku !== this.sku()) return;
        if ('value' in result) {
          void this.router.navigate(['/products', result.value.id], {
            queryParams: this.access.scopeQuery(),
            replaceUrl: true,
          });
        } else {
          this.message.set(result.message);
        }
      });
    });
  }
}
