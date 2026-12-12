import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucidePlus, LucideSave, LucideX } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  partnerRegister,
  partnersRoute,
  registerPartner,
  type PartnerRole,
} from './partner-api';
import { Preferences } from './preferences';
import { partnerCatalogQuery } from './record-links';
import { Feedback } from './ui';

@Component({
  selector: 'erp-register-partner',
  imports: [Feedback, ReactiveFormsModule, LucidePlus, LucideSave, LucideX],
  template: `
    <section class="card" aria-labelledby="register-partner-heading">
      <h2 id="register-partner-heading">{{ t()('partnerCreate') }}</h2>
      @if (open()) {
        <form [formGroup]="form" (ngSubmit)="save()">
          <label for="register-partner-code">{{ t()('partnerCode') }}</label>
          <input
            #codeInput
            id="register-partner-code"
            formControlName="code"
            required
            maxlength="32"
          />
          <label for="register-partner-name">{{ t()('name') }}</label>
          <input id="register-partner-name" formControlName="name" required />
          <fieldset>
            <legend>{{ t()('partnerRole') }}</legend>
            <label
              ><input type="checkbox" formControlName="customer" />
              {{ t()('customer') }}</label
            >
            <label
              ><input type="checkbox" formControlName="supplier" />
              {{ t()('supplier') }}</label
            >
          </fieldset>
          <div class="actions">
            <button
              type="submit"
              class="primary"
              [disabled]="saving() || uncertain()"
            >
              <svg lucideSave aria-hidden="true"></svg>{{ t()('partnerSave') }}
            </button>
            <button type="button" [disabled]="saving()" (click)="cancel()">
              <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
            </button>
          </div>
        </form>
      } @else {
        <button
          #openButton
          type="button"
          (click)="begin()"
          [disabled]="uncertain()"
        >
          <svg lucidePlus aria-hidden="true"></svg>{{ t()('partnerCreate') }}
        </button>
      }
      @let status = message();
      @if (open() || status) {
        <erp-feedback [message]="status ? t()(status) : ''" />
      }
    </section>
  `,
  styles: `
    fieldset {
      margin-block: var(--space-3);
      min-inline-size: 0;
    }
    form > input {
      display: block;
      max-inline-size: 100%;
    }
  `,
})
export class RegisterPartner {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly codeInput =
    viewChild<ElementRef<HTMLInputElement>>('codeInput');
  private readonly openButton =
    viewChild<ElementRef<HTMLButtonElement>>('openButton');
  protected readonly t = inject(Preferences).t;
  readonly role = input.required<PartnerRole | ''>();
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    role: this.role(),
  }));
  protected readonly open = linkedSignal(() => {
    this.context();
    return false;
  });
  protected readonly saving = linkedSignal(() => {
    this.context();
    return false;
  });
  protected readonly message = linkedSignal((): Message | null => {
    this.context();
    return null;
  });
  protected readonly uncertain = computed(
    () => this.message() === 'partnerCreateUncertain',
  );
  private readonly lifetime = new AbortController();
  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true }),
    customer: new FormControl(false, { nonNullable: true }),
    supplier: new FormControl(false, { nonNullable: true }),
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected begin() {
    this.form.reset({
      customer: this.role() === 'customer',
      supplier: this.role() === 'supplier',
    });
    this.message.set(null);
    this.open.set(true);
    afterNextRender(() => this.codeInput()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected cancel() {
    this.open.set(false);
    afterNextRender(() => this.openButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async save() {
    const grant = this.api.grant();
    if (
      !this.open() ||
      this.saving() ||
      this.uncertain() ||
      !grant?.permissions.includes(partnerRegister) ||
      !this.api.credentialStillCurrent()
    )
      return;
    const { code, name, customer, supplier } = this.form.getRawValue();
    const roles: PartnerRole[] = [];
    if (customer) roles.push('customer');
    if (supplier) roles.push('supplier');
    const context = this.context();
    this.saving.set(true);
    this.message.set('busy');
    const result = await registerPartner(
      { code: code.trim().toUpperCase(), name: name.trim(), roles },
      this.api.requestHeaders(),
      this.lifetime.signal,
    );
    if (
      this.lifetime.signal.aborted ||
      this.context() !== context ||
      !this.api.credentialStillCurrent()
    )
      return;
    this.saving.set(false);
    switch (result.kind) {
      case 'created':
        this.open.set(false);
        this.message.set('partnerCreatedOpening');
        await this.router.navigate([partnersRoute, result.partner.id], {
          queryParams: partnerCatalogQuery(
            grant,
            context.role && roles.includes(context.role) ? context.role : null,
          ),
        });
        return;
      case 'conflict':
        this.message.set('partnerCodeConflict');
        return;
      case 'invalid':
        this.message.set('partnerCreateInvalid');
        return;
      case 'denied':
        this.message.set('partnerWriteDenied');
        return;
      case 'unsupported':
        this.message.set('partnerWriteUnsupported');
        return;
      case 'uncertain':
        this.message.set('partnerCreateUncertain');
    }
  }
}
