import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordLinkScope, recordScopeStatus } from './record-links';
import {
  readPolicyVersionedSupplierQuote,
  supplierQuoteId,
  supplierQuoteRead,
} from './supplier-quote-api';
import { SupplierQuoteEvidenceDetails } from './supplier-quote-evidence';
import { Feedback, PageHeading, Section } from './ui';

type QuoteReadResult = Awaited<
  ReturnType<typeof readPolicyVersionedSupplierQuote>
>;

@Component({
  imports: [
    BusinessDocuments,
    Feedback,
    PageHeading,
    Section,
    SupplierQuoteEvidenceDetails,
  ],
  template: `
    <erp-page-heading [title]="t()('supplierQuoteOpenSaved')" />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    }
    @if (calculation(); as evidence) {
      <erp-section [title]="t()('supplierQuotePolicySnapshot')">
        <erp-supplier-quote-evidence [evidence]="evidence" [savedId]="id()" />
      </erp-section>
      @if (canReadDocuments() && id(); as draftId) {
        <erp-business-documents
          kind="supplier-quotation"
          [entityId]="draftId"
          [scope]="documentScope()"
        />
      }
    }
  `,
})
export class SupplierQuoteDetail {
  private readonly api = inject(ArticleApi);
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  private readonly identity = inject(BrowserIdentity);
  private readonly profileLoading = signal(!this.identity.available());
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly id = computed(() => this.params().get('id'));
  private readonly scope = computed(() =>
    this.query().keys.length === 2 ? recordLinkScope(this.query()) : 'invalid',
  );
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly access = computed(() => {
    const id = this.id();
    const grant = this.api.grant();
    const scope = this.scope();
    if (!supplierQuoteId(id))
      return { error: 'supplierQuoteMissingDraft' } as const;
    if (!scope || scope === 'invalid')
      return { error: 'recordScopeDenied' } as const;
    if (this.identity.available()?.supplierQuoteDrafts !== true)
      return {
        error: this.profileLoading() ? 'busy' : 'supplierQuoteDisabled',
      } as const;
    if (!this.api.freshCredential())
      return { error: 'supplierQuoteSignInRequired' } as const;
    const error = recordScopeStatus(
      scope,
      grant,
      this.api.grants(),
      supplierQuoteRead,
    );
    if (error || !grant) return { error: error ?? 'supplierQuoteDenied' };
    return { id, grant, context: this.api.scopedContext() };
  });
  private readonly loaded = signal<{
    access: ReturnType<SupplierQuoteDetail['access']>;
    result: QuoteReadResult;
  } | null>(null);
  private readonly result = computed(() => {
    const loaded = this.loaded();
    return loaded?.access === this.access() ? loaded.result : null;
  });
  protected readonly calculation = computed(() => {
    const result = this.result();
    return result?.kind === 'ready' ? result.calculation : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const access = this.access();
    if (access.error) return access.error;
    switch (this.result()?.kind) {
      case 'ready':
        return null;
      case 'denied':
        return 'supplierQuoteDenied';
      case 'unknown':
        return 'supplierQuoteMissingDraft';
      case undefined:
        return 'busy';
      default:
        return 'supplierQuoteUnavailable';
    }
  });

  constructor() {
    // A direct loopback entry has not passed through Workspace access yet.
    if (this.profileLoading()) {
      void this.identity.configure().then(() => this.profileLoading.set(false));
    }
    effect((onCleanup) => {
      const access = this.access();
      this.loaded.set(null);
      if (!access.grant || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readPolicyVersionedSupplierQuote(
        {
          headers: this.api.requestHeaders(),
          scope: access.grant,
          signal: controller.signal,
        },
        access.id,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.access() === access &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ access, result });
      });
    });
  }
}
