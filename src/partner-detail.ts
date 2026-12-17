import { ActionIcon } from './action-icon';
import { ActionGroup } from './action-group';
import { WorkspaceRecords } from './workspace-records';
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
  LucideBuilding2,
  LucideFiles,
  LucideHandshake,
  LucideMapPin,
  LucideShoppingCart,
} from '@lucide/angular';
import { ArticleApi, isArticleId } from './article-api';
import { BusinessDocuments } from './business-documents';
import { documentReadGrant } from './documents-api';
import type { Message } from './messages';
import {
  assignPartnerRole,
  partnerAddressesWrite,
  partnerDetailsWrite,
  partnerRead,
  partnerRolesAssign,
  partnersRoute,
  readPartner,
  setPartnerAddresses,
  updatePartnerDetails,
  validAddress,
  type Address,
  type Addresses,
  type PartnerDetailResult,
  type PartnerWriteFailure,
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
import { PartnerRelated } from './partner-related';
import { FactGrid, RecordLayout } from './record-layout';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { Feedback, PageHeading, StatusLabel, type Crumb } from './ui';
import { mailAddress } from './mail-api';
import { PartnerMail } from './partner-mail';
import { DocumentTitle } from './document-title';

const roles: readonly PartnerRole[] = ['customer', 'supplier'];

const normalAddress = (address: Address): Address => ({
  street: address.street.trim(),
  postalCode: address.postalCode.trim(),
  city: address.city.trim(),
  country: address.country.trim().toUpperCase(),
});

function sameAddress(left: Address, right: Address): boolean {
  const a = normalAddress(left);
  const b = normalAddress(right);
  return (
    a.street === b.street &&
    a.postalCode === b.postalCode &&
    a.city === b.city &&
    a.country === b.country
  );
}

const addressGroup = () =>
  new FormGroup({
    street: new FormControl('', { nonNullable: true }),
    postalCode: new FormControl('', { nonNullable: true }),
    city: new FormControl('', { nonNullable: true }),
    country: new FormControl('', { nonNullable: true }),
  });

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
    ActionIcon,
    ActionGroup,
    PartnerMail,
    BusinessDocuments,
    FactGrid,
    Feedback,
    PageHeading,
    PartnerRelated,
    RecordLayout,
    StatusLabel,
    TaskNavigator,
    ReactiveFormsModule,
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
          <erp-action-icon action="retry" />
          {{ t()('partnerReload') }}
        </button>
      }
    }
    @let writeStatus = writeMessage();
    @if (partner() || writeStatus) {
      <erp-feedback [message]="writeStatus ? t()(writeStatus) : ''" />
    }
    @if (partner(); as row) {
      <erp-record-layout>
        <erp-task-navigator
          aside
          id="partner-tasks"
          [label]="t()('recordTasks')"
          [tasks]="tasks()"
          [expanded]="wide()"
        />
        <erp-fact-grid>
          <section
            class="card"
            id="partner-facts"
            aria-labelledby="partner-facts-heading"
          >
            <h2 id="partner-facts-heading">{{ t()('partnerFacts') }}</h2>
            <dl class="entity-details">
              <dt>{{ t()('partnerCode') }}</dt>
              <dd>
                <bdi class="reference">{{ row.code }}</bdi>
              </dd>
              <dt>{{ t()('partnerRole') }}</dt>
              <dd class="roles">
                @for (role of row.roles; track role) {
                  <erp-status-label tone="success">{{
                    t()(role)
                  }}</erp-status-label>
                } @empty {
                  {{ t()('partnerNoRole') }}
                }
              </dd>
              <dt>{{ t()('revision') }}</dt>
              <dd>{{ row.revision }}</dd>
            </dl>
            @if (confirmRole(); as role) {
              <div class="confirm" role="group" aria-labelledby="role-confirm">
                <p id="role-confirm">
                  {{
                    t()(
                      role === 'customer'
                        ? 'partnerAssignCustomerConfirm'
                        : 'partnerAssignSupplierConfirm'
                    )
                  }}
                </p>
                <div class="actions">
                  <button
                    #confirmButton
                    type="button"
                    class="primary"
                    [disabled]="saving()"
                    (click)="assign(row, role)"
                  >
                    <erp-action-icon action="confirm" />
                    {{ t()('partnerAssignConfirm') }}
                  </button>
                  <button
                    type="button"
                    [disabled]="saving()"
                    (click)="confirmRole.set(null)"
                  >
                    <erp-action-icon action="cancel" />
                    {{ t()('cancel') }}
                  </button>
                </div>
              </div>
            } @else if (!editing()) {
              <erp-action-group>
                @if (canEdit()) {
                  <button
                    #editButton
                    type="button"
                    class="primary"
                    (click)="edit(row)"
                  >
                    <erp-action-icon action="edit" />
                    {{ t()('partnerEdit') }}
                  </button>
                }
                @if (missingRoles().length) {
                  <ng-template #more>
                    @for (role of missingRoles(); track role) {
                      <button
                        type="button"
                        [disabled]="saving()"
                        (click)="openConfirm(role)"
                      >
                        <erp-action-icon action="create" />
                        {{
                          t()(
                            role === 'customer'
                              ? 'partnerAssignCustomer'
                              : 'partnerAssignSupplier'
                          )
                        }}
                      </button>
                    }
                  </ng-template>
                }
              </erp-action-group>
            }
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
                    <legend>{{ t()('partnerTerms') }}</legend>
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
                    <erp-action-icon action="save" />
                    {{ t()('partnerSave') }}
                  </button>
                  <button
                    type="button"
                    [disabled]="saving()"
                    (click)="closeEditor()"
                  >
                    <erp-action-icon action="cancel" />
                    {{ t()('cancel') }}
                  </button>
                </div>
              </form>
            }
          </section>
          <section
            class="card"
            id="partner-terms"
            aria-labelledby="partner-terms-heading"
          >
            <h2 id="partner-terms-heading">{{ t()('partnerTerms') }}</h2>
            @if (row.profile; as profile) {
              <dl class="entity-details">
                <dt>{{ t()('partnerContactName') }}</dt>
                <dd>{{ profile.contact }}</dd>
                <dt>{{ t()('mailAddress') }}</dt>
                <dd>
                  @if (mailAddress(profile.contact); as address) {
                    <bdi>{{ address }}</bdi>
                  } @else {
                    {{ t()('mailAddressNone') }}
                  }
                </dd>
                <dt>{{ t()('partnerCurrency') }}</dt>
                <dd>{{ profile.currency }}</dd>
                <dt>{{ t()('language') }}</dt>
                <dd>{{ languageName(profile.language) }}</dd>
                <dt>{{ t()('paymentDays') }}</dt>
                <dd>{{ profile.paymentDays }} {{ t()('partnerDays') }}</dd>
              </dl>
            } @else {
              <p>{{ t()('partnerProfileMissing') }}</p>
            }
          </section>
        </erp-fact-grid>
        @if (row.profile && mailAddress(row.profile.contact); as address) {
          <erp-partner-mail [address]="address" />
        }
        <section
          class="card"
          id="partner-addresses"
          aria-labelledby="partner-addresses-heading"
        >
          <h2 id="partner-addresses-heading">
            {{ t()('partnerAddresses') }}
          </h2>
          @if (editingAddresses()) {
            <form [formGroup]="addressForm" (ngSubmit)="saveAddresses(row)">
              @for (kind of addressKinds; track kind) {
                @if (kind === 'billing' || !addressForm.value.same) {
                  <fieldset [formGroupName]="kind">
                    <legend>
                      {{
                        t()(
                          kind === 'billing'
                            ? 'partnerBilling'
                            : 'deliveryAddress'
                        )
                      }}
                    </legend>
                    <div class="street">
                      <label [for]="kind + '-street'">{{
                        t()('partnerStreet')
                      }}</label>
                      <input
                        [id]="kind + '-street'"
                        formControlName="street"
                        autocomplete="off"
                        required
                      />
                    </div>
                    <div>
                      <label [for]="kind + '-postal'">{{
                        t()('partnerPostalCode')
                      }}</label>
                      <input
                        [id]="kind + '-postal'"
                        formControlName="postalCode"
                        autocomplete="off"
                        required
                      />
                    </div>
                    <div>
                      <label [for]="kind + '-city'">{{
                        t()('partnerCity')
                      }}</label>
                      <input
                        [id]="kind + '-city'"
                        formControlName="city"
                        autocomplete="off"
                        required
                      />
                    </div>
                    <div>
                      <label [for]="kind + '-country'">{{
                        t()('partnerCountry')
                      }}</label>
                      <input
                        [id]="kind + '-country'"
                        class="country"
                        formControlName="country"
                        maxlength="2"
                        autocomplete="off"
                        required
                      />
                    </div>
                  </fieldset>
                }
                @if (kind === 'billing') {
                  <label class="check">
                    <input type="checkbox" formControlName="same" />
                    {{ t()('partnerDeliverySame') }}
                  </label>
                }
              }
              <div class="actions">
                <button type="submit" class="primary" [disabled]="saving()">
                  <erp-action-icon action="save" />
                  {{ t()('partnerAddressesSave') }}
                </button>
                <button
                  type="button"
                  [disabled]="saving()"
                  (click)="closeAddresses()"
                >
                  <erp-action-icon action="cancel" />
                  {{ t()('cancel') }}
                </button>
              </div>
            </form>
          } @else {
            @if (row.addresses; as addresses) {
              <div class="addresses">
                <div>
                  <h3>{{ t()('partnerBilling') }}</h3>
                  <address>
                    {{ addresses.billing.street }}<br />{{
                      addresses.billing.postalCode
                    }}
                    {{ addresses.billing.city }}<br />{{
                      countryName(addresses.billing.country)
                    }}
                  </address>
                </div>
                <div>
                  <h3>{{ t()('deliveryAddress') }}</h3>
                  @if (sameAddress(addresses.billing, addresses.delivery)) {
                    <p>{{ t()('partnerDeliverySame') }}</p>
                  } @else {
                    <address>
                      {{ addresses.delivery.street }}<br />{{
                        addresses.delivery.postalCode
                      }}
                      {{ addresses.delivery.city }}<br />{{
                        countryName(addresses.delivery.country)
                      }}
                    </address>
                  }
                </div>
              </div>
            } @else {
              <p>{{ t()('partnerAddressesMissing') }}</p>
            }
            @if (canEditAddresses() && !editing() && !confirmRole()) {
              <button
                #addressButton
                type="button"
                [disabled]="saving()"
                (click)="editAddresses(row)"
              >
                <erp-action-icon action="edit" />
                {{
                  t()(
                    row.addresses
                      ? 'partnerAddressesEdit'
                      : 'partnerAddressesAdd'
                  )
                }}
              </button>
            }
          }
        </section>
        <erp-partner-related id="partner-related" [partner]="row" />
        @if (canReadDocuments()) {
          <erp-business-documents
            id="partner-documents"
            kind="partner"
            [entityId]="row.id"
            [scope]="documentScope()"
          />
        }
      </erp-record-layout>
    }
  `,
  styles: `
    dd {
      overflow-wrap: anywhere;
    }
    .roles {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .reference {
      white-space: nowrap;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-3);
    }
    .confirm {
      margin-block-start: var(--space-3);
      padding: var(--space-3);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius-sm);
    }
    .confirm p {
      margin: 0;
    }
    .addresses {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: var(--space-4);
    }
    h3 {
      margin: 0 0 var(--space-1);
      font-size: 1rem;
    }
    address {
      font-style: normal;
      overflow-wrap: anywhere;
    }
    .addresses p {
      margin: 0;
      color: var(--muted);
    }
    fieldset {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      min-inline-size: 0;
      margin-block: var(--space-3);
    }
    fieldset .street {
      flex: 1 1 100%;
    }
    form input:not([type='checkbox']) {
      display: block;
      max-inline-size: 100%;
    }
    fieldset .street input {
      inline-size: 100%;
    }
    input.country {
      inline-size: 4rem;
      text-transform: uppercase;
    }
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
  `,
})
export class PartnerDetail {
  private readonly api = inject(ArticleApi);
  protected readonly mailAddress = mailAddress;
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
  private readonly addressButton =
    viewChild<ElementRef<HTMLButtonElement>>('addressButton');
  private readonly confirmButton =
    viewChild<ElementRef<HTMLButtonElement>>('confirmButton');
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly addressKinds = ['billing', 'delivery'] as const;
  protected readonly sameAddress = sameAddress;
  // The task list starts open beside the work and collapsed on phones.
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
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
  protected readonly canEditAddresses = computed(
    () =>
      this.api.grant()?.permissions.includes(partnerAddressesWrite) ?? false,
  );
  protected readonly missingRoles = computed(() => {
    const partner = this.partner();
    const granted =
      this.api.grant()?.permissions.includes(partnerRolesAssign) ?? false;
    return partner && granted
      ? roles.filter((role) => !partner.roles.includes(role))
      : [];
  });
  protected readonly editing = linkedSignal(() => {
    this.request();
    return false;
  });
  protected readonly editingAddresses = linkedSignal(() => {
    this.request();
    return false;
  });
  protected readonly confirmRole = linkedSignal((): PartnerRole | null => {
    this.request();
    return null;
  });
  protected readonly addressForm = new FormGroup({
    billing: addressGroup(),
    delivery: addressGroup(),
    same: new FormControl(true, { nonNullable: true }),
  });
  protected readonly tasks = computed(() => {
    const t = this.t();
    const partner = this.partner();
    if (!partner) return [];
    const tasks: WorkTask[] = [
      {
        id: 'partner',
        label: t('taskPartner'),
        icon: LucideBuilding2,
        fragment: 'partner-facts',
        state: 'done',
      },
      {
        id: 'terms',
        label: t('taskTerms'),
        icon: LucideHandshake,
        fragment: 'partner-terms',
        state: partner.profile ? 'done' : 'optional',
      },
      {
        id: 'addresses',
        label: t('taskAddresses'),
        icon: LucideMapPin,
        fragment: 'partner-addresses',
        state: partner.addresses
          ? 'done'
          : this.canEditAddresses()
            ? 'open'
            : 'optional',
      },
      {
        id: 'related',
        label: t('taskRelated'),
        icon: LucideShoppingCart,
        fragment: 'partner-related',
        state: 'optional',
      },
    ];
    if (this.canReadDocuments())
      tasks.push({
        id: 'documents',
        label: t('taskDocuments'),
        icon: LucideFiles,
        fragment: 'partner-documents',
        state: 'optional',
      });
    return tasks;
  });
  private readonly displayNames = computed(() => {
    const locale = this.preferences.locale();
    const make = (type: 'language' | 'region') => {
      try {
        return new Intl.DisplayNames([locale], { type, fallback: 'code' });
      } catch {
        return null;
      }
    };
    return { language: make('language'), region: make('region') };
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
    inject(DocumentTitle).record(() => this.partner()?.name);
    inject(WorkspaceRecords).watch(() => {
      const partner = this.partner();
      return partner
        ? {
            area: 'partners',
            route: [partnersRoute, partner.id],
            label: partner.name,
          }
        : null;
    });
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

  protected languageName(code: string) {
    try {
      return this.displayNames().language?.of(code) ?? code;
    } catch {
      return code;
    }
  }

  protected countryName(code: string) {
    try {
      return this.displayNames().region?.of(code) ?? code;
    } catch {
      return code;
    }
  }

  protected editAddresses(partner: PartnerRecord) {
    const empty = { street: '', postalCode: '', city: '', country: '' };
    const addresses = partner.addresses;
    this.addressForm.reset({
      billing: addresses?.billing ?? empty,
      delivery: addresses?.delivery ?? empty,
      same: addresses
        ? sameAddress(addresses.billing, addresses.delivery)
        : true,
    });
    this.writeMessage.set(null);
    this.editingAddresses.set(true);
    afterNextRender(() => document.getElementById('billing-street')?.focus(), {
      injector: this.injector,
    });
  }

  protected closeAddresses() {
    this.editingAddresses.set(false);
    afterNextRender(() => this.addressButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async saveAddresses(partner: PartnerRecord) {
    const { billing, delivery, same } = this.addressForm.getRawValue();
    const addresses: Addresses = {
      billing: normalAddress(billing),
      delivery: normalAddress(same ? billing : delivery),
    };
    if (!validAddress(addresses.billing) || !validAddress(addresses.delivery)) {
      this.writeMessage.set('partnerAddressesInvalid');
      return;
    }
    await this.write(
      partner,
      () => this.canEditAddresses(),
      (headers, signal) =>
        setPartnerAddresses(partner, addresses, headers, signal),
      (saved) =>
        !!saved.addresses &&
        sameAddress(saved.addresses.billing, addresses.billing) &&
        sameAddress(saved.addresses.delivery, addresses.delivery),
      'partnerAddressesSaved',
      'partnerAddressesInvalid',
      () => this.closeAddresses(),
    );
  }

  protected openConfirm(role: PartnerRole) {
    this.writeMessage.set(null);
    this.confirmRole.set(role);
    afterNextRender(() => this.confirmButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async assign(partner: PartnerRecord, role: PartnerRole) {
    await this.write(
      partner,
      () => this.missingRoles().includes(role),
      (headers, signal) => assignPartnerRole(partner, role, headers, signal),
      (saved) => saved.roles.includes(role),
      'partnerRoleAssigned',
      'partnerWriteUnsupported',
      () => {
        this.confirmRole.set(null);
        afterNextRender(() => this.editButton()?.nativeElement.focus(), {
          injector: this.injector,
        });
      },
    );
  }

  // One owner command at the reviewed revision, then a readback that must
  // show exactly one new revision with the intended change.
  private async write(
    partner: PartnerRecord,
    allowed: () => boolean,
    command: (
      headers: Record<string, string>,
      signal: AbortSignal,
    ) => Promise<{ kind: 'acknowledged' } | PartnerWriteFailure>,
    applied: (saved: PartnerRecord) => boolean,
    saved: Message,
    invalid: Message,
    close: () => void,
  ) {
    const request = this.request();
    if (
      !request ||
      this.partner() !== partner ||
      this.saving() ||
      !allowed() ||
      !this.api.credentialStillCurrent()
    )
      return;
    const headers = this.api.requestHeaders();
    const signal = this.lifetime.signal;
    const current = () =>
      !signal.aborted &&
      this.request() === request &&
      this.api.credentialStillCurrent();
    this.saving.set(true);
    this.writeMessage.set('busy');
    const outcome = await command(headers, signal);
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
            ? invalid
            : 'partnerWriteUnsupported',
      );
      return;
    }
    const result = await readPartner(headers, signal, request.id);
    if (!current()) return;
    this.loaded.set({ request, result });
    close();
    this.saving.set(false);
    const record = result.kind === 'ready' ? result.partner : null;
    const verified =
      outcome.kind === 'acknowledged' &&
      record?.revision === partner.revision + 1 &&
      record.code === partner.code &&
      applied(record);
    this.writeMessage.set(
      verified
        ? saved
        : outcome.kind === 'conflict'
          ? 'partnerEditStale'
          : 'partnerEditUnverified',
    );
  }
}
