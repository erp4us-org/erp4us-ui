import { ActionIcon } from './action-icon';
import {
  Component,
  DestroyRef,
  effect,
  inject,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { ArticleApi } from './article-api';
import {
  readMailSettings,
  removeMailSettings,
  saveMailSettings,
  type MailCheck,
  type MailSecurity,
  type MailSettings,
  type MailSettingsEndpoint,
  type MailSettingsInput,
} from './mail-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, Section, StatusLabel } from './ui';

type Side = 'imap' | 'smtp';

const endpointForm = (port: number, tls: MailSecurity, last: string) =>
  new FormGroup({
    host: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(253)],
    }),
    port: new FormControl(port, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(1),
        Validators.max(65535),
      ],
    }),
    tls: new FormControl<MailSecurity>(tls, { nonNullable: true }),
    user: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(256)],
    }),
    password: new FormControl('', { nonNullable: true }),
    // IMAP folder or SMTP sender address.
    last: new FormControl(last, {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(254)],
    }),
  });

const fieldClass = 'm-0 grid min-w-0 content-start gap-1.5';
const groupClass = 'm-0 grid min-w-0 content-start gap-3 border-0 p-0';

// Administration → Mail, set up: an administrator enters the IMAP inbox and
// SMTP account. Documents logs in to both before it saves; passwords are
// write-only. A mailbox from the operator's mail file is shown, not edited.
@Component({
  selector: 'erp-mail-setup',
  host: { class: 'block @container' },
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    ReactiveFormsModule,
    Section,
    StatusLabel,
  ],
  template: `
    <erp-section [title]="t()('mailSetup')">
      @if (readMessage(); as notice) {
        <erp-feedback
          [tone]="notice === 'busy' ? 'neutral' : 'error'"
          [message]="t()(notice)"
        />
        @if (notice === 'mailSetupUnavailable') {
          <button hlmBtn variant="outline" type="button" (click)="load()">
            <erp-action-icon action="retry" />
            {{ t()('mailRetry') }}
          </button>
        }
      }
      @if (settings(); as current) {
        @if (current.source === 'file') {
          <p class="m-0 mb-3">{{ t()('mailSetupFromFile') }}</p>
          <div class="endpoints">
            @for (part of parts; track part.key) {
              @if (current[part.key]; as endpoint) {
                <section [attr.aria-labelledby]="'mail-file-' + part.key">
                  <h3
                    class="m-0 text-sm font-semibold"
                    [id]="'mail-file-' + part.key"
                  >
                    {{ t()(part.label) }}
                  </h3>
                  <dl class="entity-details">
                    <dt>{{ t()('mailServer') }}</dt>
                    <dd>
                      <bdi>{{ endpoint.host }}:{{ endpoint.port }}</bdi>
                    </dd>
                    <dt>{{ t()('mailSecurity') }}</dt>
                    <dd>{{ t()(security(endpoint.tls)) }}</dd>
                    <dt>{{ t()('mailUser') }}</dt>
                    <dd>
                      <bdi>{{ endpoint.user }}</bdi>
                    </dd>
                    <dt>{{ t()('mailPassword') }}</dt>
                    <dd>{{ t()(passwordState(endpoint)) }}</dd>
                    @if (part.key === 'imap') {
                      <dt>{{ t()('mailFolder') }}</dt>
                      <dd>{{ endpoint.folder }}</dd>
                    } @else {
                      <dt>{{ t()('mailFrom') }}</dt>
                      <dd>
                        <bdi>{{ endpoint.from }}</bdi>
                      </dd>
                    }
                  </dl>
                </section>
              }
            }
          </div>
        } @else if (!current.editable) {
          <p class="m-0">{{ t()('mailSetupNotHere') }}</p>
        } @else {
          <p class="m-0 mb-3 text-sm text-muted-foreground">
            {{ t()('mailSetupHelp') }}
          </p>
          <form
            class="grid min-w-0 gap-4"
            [formGroup]="form"
            novalidate
            (ngSubmit)="save()"
          >
            <div class="endpoints">
              @for (part of parts; track part.key) {
                @let group = form.controls[part.key];
                <fieldset
                  class="${groupClass}"
                  [formGroupName]="part.key"
                  [disabled]="busy()"
                >
                  <legend class="mb-1 p-0 text-sm font-semibold">
                    {{ t()(part.label) }}
                  </legend>
                  @if (result(); as checks) {
                    @if (checks[part.key]; as check) {
                      <p class="m-0" role="status">
                        <erp-status-label
                          [tone]="check.ok ? 'success' : 'error'"
                          >{{
                            t()(check.ok ? 'mailTestOk' : 'mailTestFailed')
                          }}</erp-status-label
                        >
                        @if (check.error) {
                          <span class="ms-2 text-sm">{{ check.error }}</span>
                        }
                      </p>
                    }
                  }
                  <p class="${fieldClass}">
                    <label hlmLabel [for]="part.key + '-host'">{{
                      t()('mailHost')
                    }}</label>
                    <input
                      hlmInput
                      [id]="part.key + '-host'"
                      formControlName="host"
                      autocomplete="off"
                      spellcheck="false"
                      maxlength="253"
                      required
                      [placeholder]="part.key + '.example.com'"
                      [attr.aria-invalid]="invalid(part.key, 'host') || null"
                    />
                  </p>
                  <p class="${fieldClass}">
                    <label hlmLabel [for]="part.key + '-port'">{{
                      t()('mailPort')
                    }}</label>
                    <input
                      hlmInput
                      class="w-28"
                      type="number"
                      inputmode="numeric"
                      min="1"
                      max="65535"
                      [id]="part.key + '-port'"
                      formControlName="port"
                      required
                      [attr.aria-invalid]="invalid(part.key, 'port') || null"
                    />
                  </p>
                  <p class="${fieldClass}">
                    <label hlmLabel [for]="part.key + '-tls'">{{
                      t()('mailSecurity')
                    }}</label>
                    <select [id]="part.key + '-tls'" formControlName="tls">
                      @for (option of securities; track option) {
                        <option [value]="option">
                          {{ t()(security(option)) }}
                        </option>
                      }
                    </select>
                  </p>
                  <p class="${fieldClass}">
                    <label hlmLabel [for]="part.key + '-user'">{{
                      t()('mailUser')
                    }}</label>
                    <input
                      hlmInput
                      [id]="part.key + '-user'"
                      formControlName="user"
                      autocomplete="off"
                      spellcheck="false"
                      maxlength="256"
                      required
                      [attr.aria-invalid]="invalid(part.key, 'user') || null"
                    />
                  </p>
                  <div class="${fieldClass}">
                    @if (changing()[part.key]) {
                      <label hlmLabel [for]="part.key + '-password'">{{
                        t()('mailPassword')
                      }}</label>
                      <input
                        hlmInput
                        type="password"
                        [id]="part.key + '-password'"
                        formControlName="password"
                        autocomplete="new-password"
                        maxlength="1024"
                        required
                        [attr.aria-invalid]="
                          invalid(part.key, 'password') || null
                        "
                      />
                      @if (!stored(part.key)) {
                        <small class="text-muted-foreground">{{
                          t()('mailPasswordNotSet')
                        }}</small>
                      }
                      @if (stored(part.key)) {
                        <button
                          hlmBtn
                          variant="link"
                          size="sm"
                          type="button"
                          class="justify-self-start px-0"
                          (click)="keepPassword(part.key)"
                        >
                          <erp-action-icon action="lock" />
                          {{ t()('mailPasswordKeep') }}
                        </button>
                      }
                    } @else {
                      <span
                        class="text-sm font-medium"
                        [id]="part.key + '-password-label'"
                        >{{ t()('mailPassword') }}</span
                      >
                      <p class="m-0 flex flex-wrap items-center gap-3">
                        <span>{{ t()('mailPasswordSet') }}</span>
                        <button
                          hlmBtn
                          variant="outline"
                          size="sm"
                          type="button"
                          [attr.aria-describedby]="part.key + '-password-label'"
                          (click)="changePassword(part.key)"
                        >
                          <erp-action-icon action="edit" />
                          {{ t()('mailPasswordChange') }}
                        </button>
                      </p>
                    }
                  </div>
                  <p class="${fieldClass}">
                    <label hlmLabel [for]="part.key + '-last'">{{
                      t()(part.key === 'imap' ? 'mailFolder' : 'mailFrom')
                    }}</label>
                    <input
                      hlmInput
                      [id]="part.key + '-last'"
                      formControlName="last"
                      autocomplete="off"
                      spellcheck="false"
                      maxlength="254"
                      required
                      [type]="part.key === 'smtp' ? 'email' : 'text'"
                      [attr.aria-invalid]="invalid(part.key, 'last') || null"
                    />
                  </p>
                  @if (group.invalid && submitted()) {
                    <small class="text-destructive">{{
                      t()('mailSetupFix')
                    }}</small>
                  }
                </fieldset>
              }
            </div>
            <erp-feedback
              [tone]="
                saveMessage() === 'mailSetupSaved' ||
                saveMessage() === 'mailSetupSwitchedOff'
                  ? 'success'
                  : saveMessage() === 'mailSetupSaving'
                    ? 'neutral'
                    : 'error'
              "
              [message]="saveText()"
            />
            <div class="flex flex-wrap items-center gap-3">
              <button hlmBtn type="submit" [disabled]="busy()">
                <erp-action-icon action="save" />
                {{ t()('mailSetupSave') }}
              </button>
              @if (current.source === 'panel') {
                @if (confirmingOff()) {
                  <span class="text-sm">{{ t()('mailSetupOffAsk') }}</span>
                  <button
                    hlmBtn
                    variant="destructive"
                    type="button"
                    [disabled]="busy()"
                    (click)="switchOff()"
                  >
                    <erp-action-icon action="power" />
                    {{ t()('mailSetupOff') }}
                  </button>
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    [disabled]="busy()"
                    (click)="confirmingOff.set(false)"
                  >
                    <erp-action-icon action="cancel" />
                    {{ t()('mailSetupCancel') }}
                  </button>
                } @else {
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    [disabled]="busy()"
                    (click)="confirmingOff.set(true)"
                  >
                    <erp-action-icon action="power" />
                    {{ t()('mailSetupOff') }}
                  </button>
                }
              }
            </div>
          </form>
        }
      }
    </erp-section>
  `,
  styles: `
    :host {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .endpoints {
      display: grid;
      gap: var(--space-4);
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    }
  `,
})
export class MailSetup {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  /** After a save or switch-off, so the page can read the status again. */
  readonly changed = output<void>();
  protected readonly parts = [
    { key: 'imap', label: 'mailInbox' },
    { key: 'smtp', label: 'mailOutbox' },
  ] as const;
  protected readonly securities: MailSecurity[] = ['tls', 'starttls', 'none'];
  protected readonly form = new FormGroup({
    imap: endpointForm(993, 'tls', 'INBOX'),
    smtp: endpointForm(587, 'starttls', ''),
  });
  protected readonly settings = signal<MailSettings | null>(null);
  protected readonly readMessage = signal<Message | null>('busy');
  protected readonly changing = signal<Record<Side, boolean>>({
    imap: true,
    smtp: true,
  });
  protected readonly result = signal<Partial<Record<Side, MailCheck>> | null>(
    null,
  );
  protected readonly saveMessage = signal<Message | null>(null);
  private readonly saveDetail = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly confirmingOff = signal(false);
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      this.api.scopedContext();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected saveText() {
    const message = this.saveMessage();
    if (!message) return '';
    const detail = this.saveDetail();
    return detail ? `${this.t()(message)} ${detail}` : this.t()(message);
  }

  protected async load() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.settings.set(null);
    this.readMessage.set('busy');
    const result = await readMailSettings(this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    if (result.kind !== 'ok') {
      this.readMessage.set(
        result.kind === 'denied' ? 'mailDenied' : 'mailSetupUnavailable',
      );
      return;
    }
    this.readMessage.set(null);
    this.show(result.value);
  }

  /** Fills the form from the owner's answer; passwords are never filled in. */
  private show(settings: MailSettings) {
    this.settings.set(settings);
    this.submitted.set(false);
    this.confirmingOff.set(false);
    this.changing.set({
      imap: !settings.imap?.passwordSet,
      smtp: !settings.smtp?.passwordSet,
    });
    const imap = settings.imap;
    const smtp = settings.smtp;
    this.form.reset({
      imap: imap
        ? {
            host: imap.host,
            port: imap.port,
            tls: imap.tls,
            user: imap.user,
            password: '',
            last: imap.folder ?? 'INBOX',
          }
        : undefined,
      smtp: smtp
        ? {
            host: smtp.host,
            port: smtp.port,
            tls: smtp.tls,
            user: smtp.user,
            password: '',
            last: smtp.from ?? '',
          }
        : undefined,
    });
  }

  protected stored(side: Side) {
    return this.settings()?.[side]?.passwordSet ?? false;
  }

  protected passwordState(endpoint: MailSettingsEndpoint): Message {
    return endpoint.passwordSet ? 'mailPasswordSet' : 'mailPasswordNotSet';
  }

  protected security(value: MailSecurity): Message {
    return `mailSecurity_${value}`;
  }

  protected changePassword(side: Side) {
    this.changing.update((current) => ({ ...current, [side]: true }));
  }

  protected keepPassword(side: Side) {
    this.form.controls[side].controls.password.reset('');
    this.changing.update((current) => ({ ...current, [side]: false }));
  }

  protected invalid(side: Side, field: string) {
    if (field === 'password')
      return (
        this.submitted() &&
        this.changing()[side] &&
        !this.form.controls[side].controls.password.value
      );
    const control = this.form.controls[side].get(field);
    return !!control?.invalid && (control.touched || this.submitted());
  }

  private input(): MailSettingsInput | null {
    const { imap, smtp } = this.form.getRawValue();
    const changing = this.changing();
    if (
      this.form.invalid ||
      (changing.imap && !imap.password) ||
      (changing.smtp && !smtp.password)
    )
      return null;
    return {
      imap: {
        host: imap.host.trim(),
        port: Number(imap.port),
        tls: imap.tls,
        user: imap.user.trim(),
        ...(changing.imap ? { password: imap.password } : {}),
        folder: imap.last.trim(),
      },
      smtp: {
        host: smtp.host.trim(),
        port: Number(smtp.port),
        tls: smtp.tls,
        user: smtp.user.trim(),
        ...(changing.smtp ? { password: smtp.password } : {}),
        from: smtp.last.trim(),
      },
    };
  }

  protected async save() {
    if (this.busy()) return;
    this.submitted.set(true);
    this.result.set(null);
    this.saveDetail.set(null);
    const input = this.input();
    if (!input) {
      this.saveMessage.set('mailSetupFix');
      return;
    }
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.saveMessage.set('mailSetupSaving');
    const result = await saveMailSettings(
      input,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    switch (result.kind) {
      case 'ok':
        this.show(result.value);
        this.result.set({
          imap: { ok: true, error: null },
          smtp: { ok: true, error: null },
        });
        this.saveMessage.set('mailSetupSaved');
        this.changed.emit();
        return;
      case 'refused':
        if (result.imap || result.smtp) {
          this.result.set({
            ...(result.imap ? { imap: result.imap } : {}),
            ...(result.smtp ? { smtp: result.smtp } : {}),
          });
          this.saveMessage.set('mailSetupNotSaved');
        } else {
          this.saveMessage.set('mailSetupInvalid');
          this.saveDetail.set(result.detail);
        }
        return;
      case 'conflict':
        this.saveMessage.set('mailSetupConflict');
        this.saveDetail.set(result.detail);
        return;
      case 'denied':
        this.saveMessage.set('mailSetupDenied');
        return;
      default:
        this.saveMessage.set('mailSetupSaveUnavailable');
    }
  }

  protected async switchOff() {
    if (this.busy()) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.result.set(null);
    this.saveDetail.set(null);
    this.saveMessage.set('mailSetupSaving');
    const result = await removeMailSettings(this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.show({
        source: 'none',
        editable: true,
        imap: null,
        smtp: null,
        updatedAt: null,
      });
      this.saveMessage.set('mailSetupSwitchedOff');
      this.changed.emit();
      return;
    }
    this.saveMessage.set(
      result.kind === 'denied'
        ? 'mailSetupDenied'
        : result.kind === 'conflict'
          ? 'mailSetupConflict'
          : 'mailSetupSaveUnavailable',
    );
    this.saveDetail.set(result.kind === 'conflict' ? result.detail : null);
  }
}
