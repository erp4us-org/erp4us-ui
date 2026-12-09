import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ArticleApi, isArticleId } from './article-api';
import type { Message } from './messages';
import {
  partnerRead,
  partnersRoute,
  readPartner,
  type PartnerDetailResult,
  type PartnerRole,
} from './partner-api';
import { Preferences } from './preferences';
import {
  partnerCatalogQuery,
  partnerRoleParam,
  recordLinkScope,
  recordScopeStatus,
} from './record-links';
import { Feedback, PageHeading, Section, type Crumb } from './ui';

@Component({
  imports: [Feedback, PageHeading, Section],
  template: `
    <erp-page-heading
      [title]="partner()?.name ?? t()('partnerDetail')"
      [crumbs]="crumbs()"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
      @if (status === 'recordScopeSelect' && scopeLabel(); as label) {
        <p>{{ label }}</p>
      }
    }
    @if (partner(); as row) {
      <erp-section [title]="t()('partnerProfile')">
        <dl>
          <dt>{{ t()('partnerCode') }}</dt>
          <dd>{{ row.code }}</dd>
          <dt>{{ t()('partnerRole') }}</dt>
          <dd>
            {{ roleLabels(row.roles) }}
            <small>{{ t()('partnerRoleMeaning') }}</small>
          </dd>
          <dt>{{ t()('revision') }}</dt>
          <dd>
            {{ row.revision }}
            <small>{{ t()('revisionMeaning') }}</small>
          </dd>
          @if (row.profile; as profile) {
            <dt>{{ t()('partnerContactName') }}</dt>
            <dd>{{ profile.contact }}</dd>
            <dt>{{ t()('partnerCurrency') }}</dt>
            <dd>{{ profile.currency }}</dd>
            <dt>{{ t()('language') }}</dt>
            <dd>{{ profile.language }}</dd>
            <dt>{{ t()('paymentDays') }}</dt>
            <dd>
              {{ profile.paymentDays }}
              <small>{{ t()('paymentDaysMeaning') }}</small>
            </dd>
          }
          @if (row.addresses; as addresses) {
            <dt>{{ t()('partnerBilling') }}</dt>
            <dd>{{ formatAddress(addresses.billing) }}</dd>
            <dt>{{ t()('deliveryAddress') }}</dt>
            <dd>{{ formatAddress(addresses.delivery) }}</dd>
          }
        </dl>
        @if (!row.profile) {
          <p>{{ t()('partnerProfileMissing') }}</p>
        }
        @if (!row.addresses) {
          <p>{{ t()('partnerAddressesMissing') }}</p>
        }
      </erp-section>
    }
  `,
  styles: `
    dd {
      overflow-wrap: anywhere;
    }
    small {
      display: block;
      color: var(--muted);
    }
  `,
})
export class PartnerDetail {
  private readonly api = inject(ArticleApi);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly id = computed(() => this.params().get('id') ?? '');
  private readonly scope = computed(() => recordLinkScope(this.query()));
  protected readonly crumbs = computed<readonly Crumb[]>(() => {
    const scope = this.scope();
    return [
      {
        label: 'partners',
        route: partnersRoute,
        queryParams:
          scope && scope !== 'invalid'
            ? partnerCatalogQuery(scope, partnerRoleParam(this.query()))
            : undefined,
      },
    ];
  });
  protected readonly scopeLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  private readonly accessError = computed<Message | null>(() => {
    if (!isArticleId(this.id())) return 'invalidId';
    if (!this.api.freshCredential()) return 'partnerSignInRequired';
    return (
      recordScopeStatus(
        this.scope(),
        this.api.grant(),
        this.api.grants(),
        partnerRead,
      ) ?? (this.api.canReadPartners() ? null : 'partnerGrantRequired')
    );
  });
  private readonly request = computed(() =>
    this.accessError()
      ? null
      : {
          id: this.id(),
          context: this.api.scopedContext(),
        },
  );
  private readonly loaded = signal<{
    request: ReturnType<PartnerDetail['request']>;
    result: PartnerDetailResult;
  } | null>(null);
  private readonly result = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.request === this.request() ? loaded.result : null;
  });
  protected readonly partner = computed(() => {
    const result = this.result();
    return result?.kind === 'ready' ? result.partner : null;
  });
  protected readonly message = computed<Message | null>(() => {
    const error = this.accessError();
    if (error) return error;
    switch (this.result()?.kind) {
      case 'ready':
        return null;
      case 'denied':
        return 'partnerGrantRequired';
      case 'missing':
        return 'partnerNotFound';
      case 'failed':
        return 'partnerUnavailable';
      default:
        return 'busy';
    }
  });

  constructor() {
    effect((onCleanup) => {
      const request = this.request();
      this.loaded.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void readPartner(
        this.api.requestHeaders(),
        controller.signal,
        request.id,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ request, result });
      });
    });
  }

  protected roleLabels(roles: readonly PartnerRole[]) {
    return roles.map((role) => this.t()(role)).join(', ');
  }

  protected formatAddress(address: {
    street: string;
    postalCode: string;
    city: string;
    country: string;
  }) {
    return `${address.street}, ${address.postalCode} ${address.city}, ${address.country}`;
  }
}
