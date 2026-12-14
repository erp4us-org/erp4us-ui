import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  LucidePencil,
  LucideRotateCcw,
  LucideSave,
  LucideX,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import {
  partnerDetailsWrite,
  partnerRead,
  partnersRoute,
  readPartner,
  updatePartnerDetails,
  type PartnerDetailResult,
  type PartnerProfile,
  type PartnerRecord,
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

function sameProfile(
  actual: PartnerProfile | null | undefined,
  expected: PartnerProfile,
): boolean {
  return (
    actual?.contact === expected.contact &&
    actual.currency === expected.currency &&
    actual.language === expected.language &&
    actual.paymentDays === expected.paymentDays
  );
}

@Component({
  imports: [
    BusinessDocuments,
    Feedback,
    PageHeading,
    Section,
    ReactiveFormsModule,
    LucidePencil,
    LucideRotateCcw,
    LucideSave,
    LucideX,
  ],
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
      @if (status === 'partnerUnavailable') {
        <button type="button" (click)="reload.update((value) => value + 1)">
          <svg lucideRotateCcw aria-hidden="true"></svg
          >{{ t()('partnerReload') }}
        </button>
      }
    }
    @let writeStatus = writeMessage();
    @if (partner() || writeStatus) {
      <erp-feedback [message]="writeStatus ? t()(writeStatus) : ''" />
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
        @if (canEdit()) {
          @if (editing()) {
            <form [formGroup]="form" (ngSubmit)="save(row)">
              <label for="edit-partner-name">{{ t()('name') }}</label>
              <input
                #editName
                id="edit-partner-name"
                formControlName="name"
                required
              />
              @if (row.profile) {
                <fieldset>
                  <legend>{{ t()('partnerProfile') }}</legend>
                  <div>
                    <label for="edit-partner-contact">{{
                      t()('partnerContactName')
                    }}</label>
                    <input
                      id="edit-partner-contact"
                      formControlName="contact"
                      required
                    />
                  </div>
                  <div>
                    <label for="edit-partner-currency">{{
                      t()('partnerCurrency')
                    }}</label>
                    <input
                      id="edit-partner-currency"
                      formControlName="currency"
                      maxlength="3"
                      required
                    />
                  </div>
                  <div>
                    <label for="edit-partner-language">{{
                      t()('language')
                    }}</label>
                    <input
                      id="edit-partner-language"
                      formControlName="language"
                      maxlength="2"
                      required
                    />
                  </div>
                  <div>
                    <label for="edit-partner-payment">{{
                      t()('paymentDays')
                    }}</label>
                    <input
                      id="edit-partner-payment"
                      type="number"
                      formControlName="paymentDays"
                      min="0"
                      max="365"
                      step="1"
                      required
                    />
                  </div>
                </fieldset>
              }
              <div class="actions">
                <button type="submit" class="primary" [disabled]="saving()">
                  <svg lucideSave aria-hidden="true"></svg
                  >{{ t()('partnerSave') }}
                </button>
                <button
                  type="button"
                  [disabled]="saving()"
                  (click)="closeEditor()"
                >
                  <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
                </button>
              </div>
            </form>
          } @else {
            <button #editButton type="button" (click)="edit(row)">
              <svg lucidePencil aria-hidden="true"></svg
              >{{ t()('partnerEdit') }}
            </button>
          }
        }
      </erp-section>
      @if (canReadDocuments()) {
        <erp-business-documents
          kind="partner"
          [entityId]="row.id"
          [scope]="documentScope()"
        />
      }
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
    fieldset {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      min-inline-size: 0;
      margin-block: var(--space-3);
    }
    form input {
      display: block;
      max-inline-size: 100%;
    }
  `,
})
export class PartnerDetail {
  private readonly api = inject(ArticleApi);
  // Documents check the owner read again; the grant only hides the section.
  protected readonly documentScope = computed(() => this.api.grant());
  protected readonly canReadDocuments = computed(
    () => this.api.grant()?.permissions.includes(documentReadGrant) ?? false,
  );
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly editName =
    viewChild<ElementRef<HTMLInputElement>>('editName');
  private readonly editButton =
    viewChild<ElementRef<HTMLButtonElement>>('editButton');
  protected readonly t = inject(Preferences).t;
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly id = computed(() => this.params().get('id') ?? '');
  private readonly scope = computed(() => recordLinkScope(this.query()));
  protected readonly reload = signal(0);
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
          attempt: this.reload(),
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
  protected readonly canEdit = computed(
    () => this.api.grant()?.permissions.includes(partnerDetailsWrite) ?? false,
  );
  protected readonly editing = linkedSignal(() => {
    this.request();
    return false;
  });
  protected readonly saving = linkedSignal(() => {
    this.request();
    return false;
  });
  protected readonly writeMessage = linkedSignal((): Message | null => {
    this.request();
    return null;
  });
  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    contact: new FormControl('', { nonNullable: true }),
    currency: new FormControl('', { nonNullable: true }),
    language: new FormControl('', { nonNullable: true }),
    paymentDays: new FormControl<number | null>(null),
  });
  private readonly lifetime = new AbortController();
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
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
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

  protected edit(partner: PartnerRecord) {
    this.form.reset({ name: partner.name, ...partner.profile });
    this.writeMessage.set(null);
    this.editing.set(true);
    afterNextRender(() => this.editName()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected closeEditor() {
    this.editing.set(false);
    afterNextRender(() => this.editButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async save(partner: PartnerRecord) {
    const request = this.request();
    if (
      !request ||
      this.partner() !== partner ||
      !this.editing() ||
      this.saving() ||
      !this.canEdit() ||
      !this.api.credentialStillCurrent()
    )
      return;
    const { name, contact, currency, language, paymentDays } =
      this.form.getRawValue();
    if (this.form.invalid || (partner.profile && paymentDays === null)) {
      this.writeMessage.set('partnerEditInvalid');
      return;
    }
    const profile =
      partner.profile && paymentDays !== null
        ? {
            contact,
            currency: currency.trim().toUpperCase(),
            language: language.trim().toLowerCase(),
            paymentDays,
          }
        : null;
    const changes = {
      name,
      profile:
        profile && !sameProfile(partner.profile, profile) ? profile : null,
    };
    const headers = this.api.requestHeaders();
    const signal = this.lifetime.signal;
    const current = () =>
      !signal.aborted &&
      this.request() === request &&
      this.canEdit() &&
      this.api.credentialStillCurrent();
    this.saving.set(true);
    this.writeMessage.set('busy');
    const outcome = await updatePartnerDetails(
      partner,
      changes,
      headers,
      signal,
    );
    if (!current()) return;
    if (
      outcome.kind === 'denied' ||
      outcome.kind === 'invalid' ||
      outcome.kind === 'unsupported'
    ) {
      this.saving.set(false);
      this.writeMessage.set(
        outcome.kind === 'denied'
          ? 'partnerWriteDenied'
          : outcome.kind === 'invalid'
            ? 'partnerEditInvalid'
            : 'partnerWriteUnsupported',
      );
      return;
    }
    const result = await readPartner(headers, signal, request.id);
    if (!current()) return;
    this.loaded.set({ request, result });
    this.closeEditor();
    this.saving.set(false);
    const saved = result.kind === 'ready' ? result.partner : null;
    const verified =
      outcome.kind === 'acknowledged' &&
      saved?.revision === partner.revision + 1 &&
      saved.code === partner.code &&
      saved.name === changes.name &&
      (!profile || sameProfile(saved.profile, profile));
    this.writeMessage.set(
      verified
        ? 'partnerEditSaved'
        : outcome.kind === 'conflict'
          ? 'partnerEditStale'
          : 'partnerEditUnverified',
    );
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
