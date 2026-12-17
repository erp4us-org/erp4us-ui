import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { startWith } from 'rxjs';
import { ArticleApi } from './article-api';
import {
  accent,
  bic,
  companyProfileRead,
  companyProfileWrite,
  country,
  line,
  readCompanyLogo,
  readCompanyProfile,
  saveCompanyProfile,
  validIban,
  vatId,
  type CompanyDetails,
  type CompanyProfile,
  type ProfileRead,
} from './company-profile-api';
import {
  documentGrants,
  publishUpload,
  sha256,
  stageUpload,
  storeUpload,
  type UploadDeclaration,
} from './documents-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, PageHeading } from './ui';
import { formatInstant } from './values';

type Field =
  | 'legal_name'
  | 'street'
  | 'postal_code'
  | 'city'
  | 'country'
  | 'contact'
  | 'vat_id'
  | 'register_entry'
  | 'bank_name'
  | 'iban'
  | 'bic'
  | 'footer_text'
  | 'accent_color';

type Loaded = { kind: 'loading' } | ProfileRead;
type Logo =
  | { kind: 'keep' }
  | { kind: 'none' }
  | {
      kind: 'new';
      ref: { document_id: string; version: number };
      name: string;
      url: string;
    };

const logoTypes = ['image/png', 'image/jpeg'];
const logoLimit = 5 * 1024 * 1024;
const defaultAccent = '#1f6f6b';

const text = () => new FormControl('', { nonNullable: true });

const fieldClass = 'm-0 grid min-w-0 content-start gap-1.5';
const cardClass =
  'min-w-0 rounded-lg border bg-card p-4 text-card-foreground @container';
const groupClass = 'm-0 grid min-w-0 gap-3 border-0 p-0 @md:grid-cols-2';
const legendClass = 'mb-3 p-0 text-base font-semibold';

// Administration → Company: the letterhead every Sales document prints,
// with a live first-page preview. Master Data checks and stores it; the
// form only mirrors its rules so mistakes show before saving.
@Component({
  selector: 'erp-company-profile',
  host: { class: 'block @container' },
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    HlmTextareaImports,
    PageHeading,
    ReactiveFormsModule,
  ],
  template: `
    <erp-page-heading
      [title]="t()('adminLetterhead')"
      [description]="t()('companyProfileIntro')"
    />
    @let state = loaded();
    @switch (state.kind) {
      @case ('loading') {
        <erp-feedback [message]="t()('companyProfileLoading')" />
      }
      @case ('denied') {
        <erp-feedback tone="error" [message]="t()('companyProfileDenied')" />
      }
      @case ('unavailable') {
        <erp-feedback
          tone="error"
          [message]="t()('companyProfileUnavailable')"
        />
        <button hlmBtn variant="outline" type="button" (click)="reload()">
          <erp-action-icon action="retry" />
          {{ t()('companyProfileRetry') }}
        </button>
      }
    }
    @if (state.kind === 'ok' || state.kind === 'missing') {
      @if (profile(); as current) {
        <p class="mb-4 text-sm text-muted-foreground">
          {{ updated(current.updated_at) }}
        </p>
      } @else {
        <p class="text-muted-foreground">{{ t()('companyProfileNone') }}</p>
      }
      @if (!canWrite()) {
        <p class="text-sm text-muted-foreground">
          {{ t()('companyProfileReadOnly') }}
        </p>
      }
      <div
        class="grid items-start gap-6 @2xl:grid-cols-[minmax(0,1fr)_minmax(14rem,24rem)]"
      >
        <form
          class="grid min-w-0 gap-4"
          [formGroup]="form"
          novalidate
          (ngSubmit)="save()"
        >
          <div class="${cardClass}">
            <fieldset class="${groupClass}" [disabled]="!canWrite() || busy()">
              <legend class="${legendClass}">
                {{ t()('companyProfileCompany') }}
              </legend>
              <p class="${fieldClass} @md:col-span-2">
                <label hlmLabel for="company-legal-name">{{
                  t()('companyProfileLegalName')
                }}</label>
                <input
                  hlmInput
                  id="company-legal-name"
                  formControlName="legal_name"
                  autocomplete="organization"
                  maxlength="120"
                  required
                  [attr.aria-invalid]="invalid('legal_name') || null"
                  [attr.aria-describedby]="hint('legal_name')"
                />
                @if (invalid('legal_name')) {
                  <small
                    id="company-legal_name-error"
                    class="text-destructive"
                    >{{ t()('companyProfileFix') }}</small
                  >
                }
              </p>
              <p class="${fieldClass} @md:col-span-2">
                <label hlmLabel for="company-street">{{
                  t()('companyProfileStreet')
                }}</label>
                <input
                  hlmInput
                  id="company-street"
                  formControlName="street"
                  autocomplete="street-address"
                  maxlength="120"
                  required
                  [attr.aria-invalid]="invalid('street') || null"
                  [attr.aria-describedby]="hint('street')"
                />
                @if (invalid('street')) {
                  <small id="company-street-error" class="text-destructive">{{
                    t()('companyProfileFix')
                  }}</small>
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="company-postal-code">{{
                  t()('companyProfilePostalCode')
                }}</label>
                <input
                  hlmInput
                  id="company-postal-code"
                  formControlName="postal_code"
                  autocomplete="postal-code"
                  maxlength="120"
                  required
                  [attr.aria-invalid]="invalid('postal_code') || null"
                  [attr.aria-describedby]="hint('postal_code')"
                />
                @if (invalid('postal_code')) {
                  <small
                    id="company-postal_code-error"
                    class="text-destructive"
                    >{{ t()('companyProfileFix') }}</small
                  >
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="company-city">{{
                  t()('companyProfileCity')
                }}</label>
                <input
                  hlmInput
                  id="company-city"
                  formControlName="city"
                  autocomplete="address-level2"
                  maxlength="120"
                  required
                  [attr.aria-invalid]="invalid('city') || null"
                  [attr.aria-describedby]="hint('city')"
                />
                @if (invalid('city')) {
                  <small id="company-city-error" class="text-destructive">{{
                    t()('companyProfileFix')
                  }}</small>
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="company-country">{{
                  t()('companyProfileCountry')
                }}</label>
                <input
                  hlmInput
                  id="company-country"
                  class="w-20 uppercase"
                  formControlName="country"
                  autocomplete="country"
                  maxlength="2"
                  required
                  [attr.aria-invalid]="invalid('country') || null"
                  [attr.aria-describedby]="hint('country')"
                />
                @if (invalid('country')) {
                  <small id="company-country-error" class="text-destructive">{{
                    t()('companyProfileFix')
                  }}</small>
                }
              </p>
            </fieldset>
          </div>

          <div class="${cardClass}">
            <fieldset class="${groupClass}" [disabled]="!canWrite() || busy()">
              <legend class="${legendClass}">
                {{ t()('companyProfileContact') }}
              </legend>
              <p class="${fieldClass} @md:col-span-2">
                <label hlmLabel for="company-contact">{{
                  t()('companyProfileContactLines')
                }}</label>
                <textarea
                  hlmTextarea
                  id="company-contact"
                  rows="4"
                  formControlName="contact"
                  aria-describedby="company-contact-hint"
                  [attr.aria-invalid]="invalid('contact') || null"
                ></textarea>
                <small
                  id="company-contact-hint"
                  [class]="
                    invalid('contact')
                      ? 'text-destructive'
                      : 'text-muted-foreground'
                  "
                  >{{ t()('companyProfileContactHint') }}</small
                >
              </p>
            </fieldset>
          </div>

          <div class="${cardClass}">
            <fieldset class="${groupClass}" [disabled]="!canWrite() || busy()">
              <legend class="${legendClass}">
                {{ t()('companyProfileLegal') }}
              </legend>
              <p class="${fieldClass}">
                <label hlmLabel for="company-vat-id">{{
                  t()('companyProfileVatId')
                }}</label>
                <input
                  hlmInput
                  id="company-vat-id"
                  class="uppercase"
                  formControlName="vat_id"
                  maxlength="20"
                  placeholder="DE123456789"
                  [attr.aria-invalid]="invalid('vat_id') || null"
                  [attr.aria-describedby]="hint('vat_id')"
                />
                @if (invalid('vat_id')) {
                  <small id="company-vat_id-error" class="text-destructive">{{
                    t()('companyProfileFix')
                  }}</small>
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="company-register">{{
                  t()('companyProfileRegister')
                }}</label>
                <input
                  hlmInput
                  id="company-register"
                  formControlName="register_entry"
                  maxlength="120"
                  [attr.aria-invalid]="invalid('register_entry') || null"
                  [attr.aria-describedby]="hint('register_entry')"
                />
                @if (invalid('register_entry')) {
                  <small
                    id="company-register_entry-error"
                    class="text-destructive"
                    >{{ t()('companyProfileFix') }}</small
                  >
                }
              </p>
              <p class="${fieldClass} @md:col-span-2">
                <label hlmLabel for="company-footer">{{
                  t()('companyProfileFooter')
                }}</label>
                <input
                  hlmInput
                  id="company-footer"
                  formControlName="footer_text"
                  maxlength="160"
                  aria-describedby="company-footer-hint"
                  [attr.aria-invalid]="invalid('footer_text') || null"
                />
                <small
                  id="company-footer-hint"
                  [class]="
                    invalid('footer_text')
                      ? 'text-destructive'
                      : 'text-muted-foreground'
                  "
                  >{{ t()('companyProfileFooterHint') }}</small
                >
              </p>
            </fieldset>
          </div>

          <div class="${cardClass}">
            <fieldset class="${groupClass}" [disabled]="!canWrite() || busy()">
              <legend class="${legendClass}">
                {{ t()('companyProfileBank') }}
              </legend>
              <p class="${fieldClass} @md:col-span-2">
                <label hlmLabel for="company-bank">{{
                  t()('companyProfileBankName')
                }}</label>
                <input
                  hlmInput
                  id="company-bank"
                  formControlName="bank_name"
                  maxlength="120"
                  [attr.aria-invalid]="invalid('bank_name') || null"
                  [attr.aria-describedby]="hint('bank_name')"
                />
                @if (invalid('bank_name')) {
                  <small
                    id="company-bank_name-error"
                    class="text-destructive"
                    >{{ t()('companyProfileFix') }}</small
                  >
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="company-iban">{{
                  t()('companyProfileIban')
                }}</label>
                <input
                  hlmInput
                  id="company-iban"
                  class="uppercase"
                  formControlName="iban"
                  maxlength="42"
                  spellcheck="false"
                  [attr.aria-invalid]="invalid('iban') || null"
                  [attr.aria-describedby]="hint('iban')"
                />
                @if (invalid('iban')) {
                  <small id="company-iban-error" class="text-destructive">{{
                    t()('companyProfileFix')
                  }}</small>
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="company-bic">{{
                  t()('companyProfileBic')
                }}</label>
                <input
                  hlmInput
                  id="company-bic"
                  class="uppercase"
                  formControlName="bic"
                  maxlength="11"
                  spellcheck="false"
                  [attr.aria-invalid]="invalid('bic') || null"
                  [attr.aria-describedby]="hint('bic')"
                />
                @if (invalid('bic')) {
                  <small id="company-bic-error" class="text-destructive">{{
                    t()('companyProfileFix')
                  }}</small>
                }
              </p>
            </fieldset>
          </div>

          <div class="${cardClass}">
            <fieldset class="${groupClass}" [disabled]="!canWrite() || busy()">
              <legend class="${legendClass}">
                {{ t()('companyProfileLook') }}
              </legend>
              <p class="${fieldClass}">
                <label hlmLabel for="company-accent">{{
                  t()('companyProfileAccent')
                }}</label>
                <input
                  id="company-accent"
                  type="color"
                  class="h-9 w-16 cursor-pointer rounded-md border bg-transparent p-1"
                  formControlName="accent_color"
                />
              </p>
              <div class="${fieldClass} @md:col-span-2">
                <span hlmLabel id="company-logo-label">{{
                  t()('companyProfileLogo')
                }}</span>
                @if (!profile()) {
                  <p class="m-0 text-sm text-muted-foreground">
                    {{ t()('companyProfileLogoFirst') }}
                  </p>
                } @else {
                  <div class="flex flex-wrap items-center gap-3">
                    @if (logoUrl(); as url) {
                      <img
                        class="max-h-12 max-w-40 rounded border bg-white object-contain p-1"
                        [src]="url"
                        [alt]="t()('companyProfileLogo')"
                      />
                    }
                    @if (canUpload()) {
                      <button
                        hlmBtn
                        variant="outline"
                        type="button"
                        aria-describedby="company-logo-hint"
                        (click)="logoFile.click()"
                      >
                        <erp-action-icon action="upload" />
                        {{ t()('companyProfileLogoChoose') }}
                      </button>
                      <input
                        #logoFile
                        id="company-logo-file"
                        hidden
                        type="file"
                        accept="image/png,image/jpeg"
                        (change)="chooseLogo($event)"
                      />
                    }
                    @if (logoUrl()) {
                      <button
                        hlmBtn
                        variant="ghost"
                        type="button"
                        (click)="removeLogo()"
                      >
                        <erp-action-icon action="remove" />
                        {{ t()('companyProfileLogoRemove') }}
                      </button>
                    }
                  </div>
                  <small id="company-logo-hint" class="text-muted-foreground">{{
                    logoNote()
                  }}</small>
                }
              </div>
            </fieldset>
          </div>

          <div role="status">
            @if (message(); as note) {
              <erp-feedback
                [tone]="
                  note === 'companyProfileSaved'
                    ? 'success'
                    : note === 'companyProfileSaving' ||
                        note === 'companyProfileLogoUploading'
                      ? 'neutral'
                      : 'error'
                "
                [message]="t()(note)"
              />
            }
          </div>
          @if (canWrite()) {
            <div class="flex flex-wrap gap-2">
              <button hlmBtn type="submit" [disabled]="busy()">
                <erp-action-icon action="save" />
                {{ t()('companyProfileSave') }}
              </button>
              @if (message() === 'companyProfileConflict') {
                <button
                  hlmBtn
                  variant="outline"
                  type="button"
                  (click)="reload()"
                >
                  <erp-action-icon action="retry" />
                  {{ t()('companyProfileRetry') }}
                </button>
              }
            </div>
          }
        </form>

        <section
          class="grid gap-2 @2xl:sticky @2xl:top-4"
          aria-labelledby="company-preview-title"
        >
          <h2 id="company-preview-title" class="m-0 text-base font-semibold">
            {{ t()('companyProfilePreview') }}
          </h2>
          <p class="m-0 text-sm text-muted-foreground">
            {{ t()('companyProfilePreviewHint') }}
          </p>
          @let draft = preview();
          <div
            class="aspect-[210/297] w-full overflow-hidden rounded-sm border bg-white shadow-sm [container-type:inline-size]"
            role="img"
            [attr.aria-label]="previewLabel()"
          >
            <div
              class="relative size-full text-[2cqw] leading-snug text-neutral-900"
            >
              @if (logoUrl(); as url) {
                <img
                  class="absolute top-[5%] right-[9.5%] max-h-[8%] max-w-[35%] object-contain"
                  [src]="url"
                  alt=""
                />
              }
              <div class="absolute top-[15%] left-[9.5%] w-[40%]">
                <p
                  class="m-0 truncate border-b border-neutral-400 pb-[0.3cqw] text-[1.4cqw]"
                >
                  {{ senderLine() }}
                </p>
                <p class="m-0 mt-[1.5cqw]">
                  {{ t()('companyProfilePreviewCustomer') }}<br />{{
                    t()('companyProfilePreviewCustomerStreet')
                  }}<br />{{ t()('companyProfilePreviewCustomerCity') }}
                </p>
              </div>
              <p
                class="absolute top-[34%] left-[9.5%] m-0 text-[3cqw] font-semibold"
                [style.color]="draft.accent"
              >
                {{ t()('companyProfilePreviewTitle') }}
              </p>
              <div
                class="absolute top-[39%] right-[9.5%] left-[9.5%] border-t-[0.3cqw] pt-[1cqw]"
                [style.border-color]="draft.accent"
              >
                <p class="m-0">{{ t()('companyProfilePreviewLine') }}</p>
                <div class="mt-[1.5cqw] grid gap-[0.8cqw]">
                  <span
                    class="block h-[1cqw] w-[70%] rounded bg-neutral-200"
                  ></span>
                  <span
                    class="block h-[1cqw] w-[55%] rounded bg-neutral-200"
                  ></span>
                  <span
                    class="block h-[1cqw] w-[62%] rounded bg-neutral-200"
                  ></span>
                </div>
              </div>
              <div
                class="absolute right-[9.5%] bottom-[4%] left-[9.5%] border-t-[0.2cqw] pt-[1cqw] text-[1.5cqw] text-neutral-600"
                [style.border-color]="draft.accent"
              >
                <div class="grid grid-cols-3 gap-[2cqw]">
                  <p class="m-0 [overflow-wrap:anywhere]">
                    @for (entry of draft.address; track $index) {
                      {{ entry }}<br />
                    }
                  </p>
                  <p class="m-0 [overflow-wrap:anywhere]">
                    @for (entry of draft.legal; track $index) {
                      {{ entry }}<br />
                    }
                  </p>
                  <p class="m-0 [overflow-wrap:anywhere]">
                    @for (entry of draft.bank; track $index) {
                      {{ entry }}<br />
                    }
                  </p>
                </div>
                @if (draft.footer) {
                  <p class="m-0 mt-[1cqw] text-center">{{ draft.footer }}</p>
                }
              </div>
            </div>
          </div>
        </section>
      </div>
    }
  `,
})
export class CompanyProfilePage {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;

  protected readonly form = new FormGroup({
    legal_name: text(),
    street: text(),
    postal_code: text(),
    city: text(),
    country: text(),
    contact: text(),
    vat_id: text(),
    register_entry: text(),
    bank_name: text(),
    iban: text(),
    bic: text(),
    footer_text: text(),
    accent_color: new FormControl(defaultAccent, { nonNullable: true }),
  });
  private readonly values = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { requireSync: true },
  );

  protected readonly loaded = signal<Loaded>({ kind: 'loading' });
  protected readonly profile = computed(() => {
    const state = this.loaded();
    return state.kind === 'ok' ? state.value : null;
  });
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  private readonly errors = signal<ReadonlySet<Field>>(new Set());
  private readonly reloads = signal(0);
  private readonly logo = signal<Logo>({ kind: 'keep' });
  private readonly storedLogo = signal<string | null>(null);
  private controller?: AbortController;

  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  protected readonly canWrite = computed(() =>
    this.permissions().includes(companyProfileWrite),
  );
  protected readonly canUpload = computed(
    () =>
      this.canWrite() &&
      this.permissions().includes(documentGrants.upload) &&
      this.permissions().includes(companyProfileRead),
  );

  protected readonly logoUrl = computed(() => {
    const logo = this.logo();
    if (logo.kind === 'none') return null;
    return logo.kind === 'new' ? logo.url : this.storedLogo();
  });
  protected readonly logoNote = computed(() => {
    const logo = this.logo();
    const t = this.t();
    if (logo.kind === 'new')
      return t('companyProfileLogoNew').replace('{name}', logo.name);
    if (logo.kind === 'none') return t('companyProfileLogoRemoved');
    return t('companyProfileLogoHint');
  });

  protected readonly preview = computed(() => {
    const value = this.values();
    const contact = lines(value.contact ?? '');
    const place = [value.postal_code, value.city]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' ');
    const t = this.t();
    const vat = compact(value.vat_id ?? '');
    const iban = compact(value.iban ?? '');
    return {
      accent: accent.test(value.accent_color ?? '')
        ? value.accent_color
        : defaultAccent,
      address: [value.legal_name, value.street, place, ...contact]
        .map((entry) => entry?.trim())
        .filter(Boolean),
      legal: [
        value.register_entry?.trim(),
        vat ? `${t('companyProfileVatId')} ${vat}` : '',
      ].filter(Boolean),
      bank: [
        value.bank_name?.trim(),
        iban ? `IBAN ${groups(iban)}` : '',
        value.bic?.trim() ? `BIC ${value.bic.trim().toUpperCase()}` : '',
      ].filter(Boolean),
      footer: value.footer_text?.trim() ?? '',
    };
  });
  protected readonly senderLine = computed(() => {
    const value = this.values();
    return [
      value.legal_name,
      value.street,
      [value.postal_code, value.city].filter((part) => part?.trim()).join(' '),
    ]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly previewLabel = computed(() =>
    [
      this.t()('companyProfilePreviewTitle'),
      ...this.preview().address,
      ...this.preview().legal,
      ...this.preview().bank,
      this.preview().footer,
    ]
      .filter(Boolean)
      .join(', '),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.controller?.abort();
      this.revokeLogos();
    });
    effect((onCleanup) => {
      this.api.scopedContext();
      this.reloads();
      const canRead = this.permissions().includes(companyProfileRead);
      untracked(() => {
        this.controller?.abort();
        this.message.set(null);
        this.errors.set(new Set());
        this.revokeLogos();
        this.logo.set({ kind: 'keep' });
        this.storedLogo.set(null);
        if (!canRead || !this.api.credentialStillCurrent()) {
          this.loaded.set({ kind: 'denied' });
          return;
        }
        const controller = new AbortController();
        this.controller = controller;
        this.loaded.set({ kind: 'loading' });
        void readCompanyProfile(
          this.api.requestHeaders(),
          controller.signal,
        ).then((read) => {
          if (controller.signal.aborted) return;
          this.show(read.kind === 'ok' ? read.value : null);
          this.loaded.set(read);
        });
      });
      onCleanup(() => this.controller?.abort());
    });
  }

  protected reload() {
    this.reloads.update((value) => value + 1);
  }

  protected invalid(field: Field) {
    return this.errors().has(field);
  }

  protected hint(field: Field) {
    return this.invalid(field) ? `company-${field}-error` : null;
  }

  protected updated(instant: string) {
    return this.t()('companyProfileUpdated').replace(
      '{date}',
      formatInstant(this.preferences.locale(), instant),
    );
  }

  protected async chooseLogo(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const profile = this.profile();
    const controller = this.controller;
    if (!file || !profile || !controller || this.busy()) return;
    if (!logoTypes.includes(file.type) || file.size > logoLimit || !file.size) {
      this.message.set('companyProfileLogoFailed');
      return;
    }
    this.busy.set(true);
    this.message.set('companyProfileLogoUploading');
    const ref = await this.upload(file, profile.id, controller.signal);
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (!ref) {
      this.message.set('companyProfileLogoFailed');
      return;
    }
    this.revokeNew();
    this.logo.set({
      kind: 'new',
      ref,
      name: file.name,
      url: URL.createObjectURL(file),
    });
    this.message.set(null);
  }

  protected removeLogo() {
    this.revokeNew();
    this.logo.set({ kind: 'none' });
  }

  protected async save() {
    const controller = this.controller;
    const state = this.loaded();
    if (
      !controller ||
      this.busy() ||
      !this.canWrite() ||
      (state.kind !== 'ok' && state.kind !== 'missing')
    )
      return;
    const details = this.details();
    if (!details) {
      this.message.set('companyProfileInvalid');
      return;
    }
    const profile = this.profile();
    const logo = this.logo();
    const reference =
      logo.kind === 'new'
        ? logo.ref
        : logo.kind === 'none' || !profile?.logo
          ? null
          : {
              document_id: profile.logo.document_id,
              version: profile.logo.version,
            };
    this.busy.set(true);
    this.message.set('companyProfileSaving');
    const saved = await saveCompanyProfile(
      details,
      profile?.revision ?? 0,
      reference,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (saved.kind !== 'ok') {
      this.message.set(
        saved.kind === 'conflict'
          ? 'companyProfileConflict'
          : saved.kind === 'invalid'
            ? 'companyProfileInvalid'
            : saved.kind === 'denied'
              ? 'companyProfileDenied'
              : 'companyProfileSaveFailed',
      );
      return;
    }
    this.revokeLogos();
    this.logo.set({ kind: 'keep' });
    this.storedLogo.set(null);
    this.show(saved.value);
    this.loaded.set(saved);
    this.message.set('companyProfileSaved');
  }

  // Mirrors Master Data's rules; marks every field that would be refused.
  private details(): CompanyDetails | null {
    const value = this.form.getRawValue();
    const errors = new Set<Field>();
    const required = (field: Field, entry: string, max = 120) => {
      if (!line(entry.trim(), max)) errors.add(field);
      return entry.trim();
    };
    const optional = (field: Field, entry: string, max = 120) => {
      const trimmed = entry.trim();
      if (trimmed && !line(trimmed, max)) errors.add(field);
      return trimmed || undefined;
    };
    const legal_name = required('legal_name', value.legal_name);
    const address = {
      street: required('street', value.street),
      postal_code: required('postal_code', value.postal_code),
      city: required('city', value.city),
      country: value.country.trim().toUpperCase(),
    };
    if (!country.test(address.country)) errors.add('country');
    const contact = lines(value.contact);
    if (contact.length > 4 || !contact.every((entry) => line(entry)))
      errors.add('contact');
    const vat = compact(value.vat_id);
    if (vat && !vatId.test(vat)) errors.add('vat_id');
    const register_entry = optional('register_entry', value.register_entry);
    const footer_text = optional('footer_text', value.footer_text, 160);
    const bankName = value.bank_name.trim();
    const iban = compact(value.iban);
    const bicValue = compact(value.bic);
    const hasBank = !!(bankName || iban || bicValue);
    if (hasBank) {
      if (!line(bankName)) errors.add('bank_name');
      if (!validIban(iban)) errors.add('iban');
      if (bicValue && !bic.test(bicValue)) errors.add('bic');
    }
    if (!accent.test(value.accent_color)) errors.add('accent_color');
    this.errors.set(errors);
    if (errors.size) return null;
    return {
      legal_name,
      address,
      ...(contact.length ? { contact_lines: contact } : {}),
      ...(vat ? { vat_id: vat } : {}),
      ...(register_entry ? { register_entry } : {}),
      ...(hasBank
        ? {
            bank: {
              bank_name: bankName,
              iban,
              ...(bicValue ? { bic: bicValue } : {}),
            },
          }
        : {}),
      ...(footer_text ? { footer_text } : {}),
      accent_color: value.accent_color.toLowerCase(),
    };
  }

  private show(profile: CompanyProfile | null) {
    this.form.reset({
      legal_name: profile?.legal_name ?? '',
      street: profile?.address.street ?? '',
      postal_code: profile?.address.postal_code ?? '',
      city: profile?.address.city ?? '',
      country: profile?.address.country ?? 'DE',
      contact: profile?.contact_lines?.join('\n') ?? '',
      vat_id: profile?.vat_id ?? '',
      register_entry: profile?.register_entry ?? '',
      bank_name: profile?.bank?.bank_name ?? '',
      iban: profile?.bank ? groups(profile.bank.iban) : '',
      bic: profile?.bank?.bic ?? '',
      footer_text: profile?.footer_text ?? '',
      accent_color: profile?.accent_color ?? defaultAccent,
    });
    const controller = this.controller;
    if (!profile?.logo || !controller) return;
    void readCompanyLogo(
      profile.revision,
      this.api.requestHeaders(),
      controller.signal,
    ).then((blob) => {
      if (!blob || controller.signal.aborted) return;
      this.storedLogo.set(URL.createObjectURL(blob));
    });
  }

  private async upload(file: File, profileId: string, signal: AbortSignal) {
    const headers = this.api.requestHeaders();
    const bytes = await file.arrayBuffer();
    const declaration: UploadDeclaration = {
      command_id: crypto.randomUUID(),
      file_name: file.name.slice(0, 200) || 'logo',
      media_type: file.type,
      size_bytes: file.size,
      sha256: await sha256(bytes),
      document: {
        title: this.t()('companyProfileLogo'),
        references: [{ kind: 'company-profile', id: profileId }],
      },
    };
    const staged = await stageUpload(declaration, headers, signal);
    if (!staged.ok) return null;
    const stored = await storeUpload(
      staged.value,
      declaration,
      file,
      headers,
      signal,
      () => undefined,
    );
    if (!stored.ok) return null;
    const released = await publishUpload(
      stored.value,
      declaration,
      headers,
      signal,
    );
    return released.ok
      ? {
          document_id: released.value.version.document_id,
          version: released.value.version.version,
        }
      : null;
  }

  private revokeNew() {
    const logo = this.logo();
    if (logo.kind === 'new') URL.revokeObjectURL(logo.url);
  }

  private revokeLogos() {
    this.revokeNew();
    const stored = this.storedLogo();
    if (stored) URL.revokeObjectURL(stored);
  }
}

function lines(value: string) {
  return value
    .split('\n')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function compact(value: string) {
  return value.replace(/\s+/gu, '').toUpperCase();
}

function groups(iban: string) {
  return compact(iban).replace(/(.{4})(?=.)/gu, '$1 ');
}
