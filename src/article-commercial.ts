import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ArticleApi, type Article } from './article-api';
import {
  articleCommercialWrite,
  articleKinds,
  eurPerEach,
  isEurPerEach,
  isSupplierArticleNumber,
  readArticleCommercial,
  setArticleCommercial,
  type ArticleCommercial,
  type ArticleKind,
  type CommercialInput,
  type CommercialPrice,
  type CommercialRead,
} from './article-commercial-api';
import type { Message } from './messages';
import {
  partnersRoute,
  readPartner,
  type PartnerReference,
} from './partner-api';
import { Preferences } from './preferences';
import { SalesCustomerSearch } from './sales-customer-search';
import { Feedback, Section } from './ui';

type Supplier = Pick<PartnerReference, 'id' | 'code' | 'name'>;
const kindLabels: Record<ArticleKind, Message> = {
  machine: 'articleKindMachine',
  spare_part: 'articleKindSparePart',
  bought_in_part: 'articleKindBoughtInPart',
  service: 'articleKindService',
};

// Shows the Article's commercial facts as Master Data reports them and lets
// an actor with the commercial write grant replace them at the reviewed
// revision. Nothing is derived: prices and supplier come from the owner.
@Component({
  selector: 'erp-article-commercial',
  imports: [
    ActionIcon,
    Feedback,
    ReactiveFormsModule,
    RouterLink,
    SalesCustomerSearch,
    Section,
  ],
  template: `
    <erp-section
      id="article-commercial"
      [title]="t()('articleCommercial')"
      [divided]="true"
    >
      <p>{{ t()('articleCommercialIntro') }}</p>
      @switch (state()) {
        @case ('loading') {
          <erp-feedback tone="neutral" [message]="t()('busy')" />
        }
        @case ('unavailable') {
          <erp-feedback [message]="t()('articleCommercialUnavailable')" />
        }
        @case ('invalid') {
          <erp-feedback [message]="t()('articleCommercialUnreadable')" />
        }
        @case ('none') {
          <p>{{ t()('articleCommercialNone') }}</p>
        }
      }
      @if (facts(); as known) {
        <dl class="entity-details">
          <dt>{{ t()('articleKind') }}</dt>
          <dd>{{ t()(kindLabels[known.kind]) }}</dd>
          <dt>{{ t()('articleSalesPrice') }}</dt>
          <dd>{{ price(known.salesPrice) }}</dd>
          <dt>{{ t()('articlePurchasePrice') }}</dt>
          <dd>{{ price(known.purchasePrice) }}</dd>
          <dt>{{ t()('articlePreferredSupplier') }}</dt>
          <dd>
            @if (known.preferredSupplier; as preferred) {
              @if (supplier(); as named) {
                <a
                  [routerLink]="[partnersRoute, named.id]"
                  [queryParams]="scopeQuery()"
                  ><bdi>{{ named.code }}</bdi> · <bdi>{{ named.name }}</bdi></a
                >
              } @else {
                {{ t()('articleSupplierRecorded') }}
              }
            } @else {
              {{ t()('articleCommercialNotSet') }}
            }
          </dd>
          @if (known.preferredSupplier; as preferred) {
            <dt>{{ t()('articleLeadTime') }}</dt>
            <dd>
              {{ count(preferred.leadTimeDays) }}
              {{ t()('articleLeadTimeDays') }}
            </dd>
            <dt>{{ t()('articleSupplierArticleNumber') }}</dt>
            <dd>
              @if (preferred.supplierArticleNumber; as number) {
                <bdi>{{ number }}</bdi>
              } @else {
                {{ t()('articleCommercialNotSet') }}
              }
            </dd>
          }
          @if (known.kind !== 'service') {
            <dt>{{ t()('articleMinimumStock') }}</dt>
            <dd>
              @if (known.minimumStock !== null) {
                {{ count(+known.minimumStock) }} EA
              } @else {
                {{ t()('articleCommercialNotSet') }}
              }
            </dd>
          }
          @if (known.kind !== 'service') {
            <dt>{{ t()('articleSerialNumbered') }}</dt>
            <dd>
              {{
                t()(
                  known.serialNumbered
                    ? 'articleSerialNumberedYes'
                    : 'articleSerialNumberedNo'
                )
              }}
            </dd>
          }
          @if (known.updatedAt; as at) {
            <dt>{{ t()('articleCommercialChanged') }}</dt>
            <dd>
              <time [attr.datetime]="at">{{ date(at) }}</time>
            </dd>
          }
        </dl>
      }
      @if (canWrite() && !editing() && state() !== 'loading') {
        @if (state() !== 'unavailable' && state() !== 'invalid') {
          <div class="actions">
            <button type="button" (click)="startEdit()">
              <erp-action-icon action="edit" />
              {{ t()('articleCommercialEdit') }}
            </button>
          </div>
        }
      }
      @if (editing()) {
        <form class="form-width" [formGroup]="form" (ngSubmit)="save()">
          <label for="article-commercial-kind">{{ t()('articleKind') }}</label>
          <select id="article-commercial-kind" formControlName="kind">
            @for (kind of kinds; track kind) {
              <option [value]="kind">{{ t()(kindLabels[kind]) }}</option>
            }
          </select>
          @for (field of priceFields; track field.control) {
            <label [for]="'article-commercial-' + field.control"
              >{{ t()(field.label) }}
              @if (service()) {
                ({{ t()('articlePerHour') }})
              }
            </label>
            @if (kept()[field.control]; as saved) {
              <p [id]="'article-commercial-' + field.control">
                {{ price(saved) }} · {{ t()('articlePriceKept') }}
              </p>
            } @else {
              <input
                [id]="'article-commercial-' + field.control"
                [formControlName]="field.control"
                inputmode="decimal"
                autocomplete="off"
                aria-describedby="article-commercial-price-help"
              />
            }
          }
          <small id="article-commercial-price-help">{{
            t()('articlePriceHelp')
          }}</small>
          <!-- A service is never bought from a supplier. -->
          <fieldset [hidden]="service()">
            <legend>{{ t()('articlePreferredSupplier') }}</legend>
            <p>
              @if (chosen(); as picked) {
                <bdi>{{ picked.code }}</bdi> · <bdi>{{ picked.name }}</bdi>
              } @else if (keepRecorded()) {
                {{ t()('articleSupplierRecorded') }}
              } @else {
                {{ t()('articleSupplierChoose') }}
              }
            </p>
            <erp-sales-customer-search
              fieldId="article-commercial-supplier"
              role="supplier"
              [disabled]="busy()"
              (selected)="chooseSupplier($event)"
            />
            @if (chosen() || keepRecorded()) {
              <div class="actions">
                <button type="button" (click)="removeSupplier()">
                  <erp-action-icon action="remove" />
                  {{ t()('articleSupplierRemove') }}
                </button>
              </div>
              <label for="article-commercial-lead-time">{{
                t()('articleLeadTimeInput')
              }}</label>
              <input
                id="article-commercial-lead-time"
                formControlName="leadTime"
                inputmode="numeric"
                autocomplete="off"
                aria-describedby="article-commercial-lead-help"
              />
              <small id="article-commercial-lead-help">{{
                t()('articleLeadTimeHelp')
              }}</small>
              <label for="article-commercial-supplier-number">{{
                t()('articleSupplierArticleNumberInput')
              }}</label>
              <input
                id="article-commercial-supplier-number"
                formControlName="supplierNumber"
                maxlength="64"
                autocomplete="off"
                aria-describedby="article-commercial-supplier-number-help"
              />
              <small id="article-commercial-supplier-number-help">{{
                t()('articleSupplierArticleNumberHelp')
              }}</small>
            }
          </fieldset>
          @if (!service()) {
            <label for="article-commercial-minimum">{{
              t()('articleMinimumStockInput')
            }}</label>
            <input
              id="article-commercial-minimum"
              formControlName="minimumStock"
              inputmode="numeric"
              autocomplete="off"
              aria-describedby="article-commercial-minimum-help"
            />
            <small id="article-commercial-minimum-help">{{
              t()('articleMinimumStockHelp')
            }}</small>
            <label class="check" for="article-commercial-serial">
              <input
                id="article-commercial-serial"
                type="checkbox"
                formControlName="serialNumbered"
                aria-describedby="article-commercial-serial-help"
              />
              {{ t()('articleSerialNumbered') }}
            </label>
            <small id="article-commercial-serial-help">{{
              t()('articleSerialNumberedHelp')
            }}</small>
          }
          <p>{{ t()('articleCommercialReplaces') }}</p>
          <div class="actions">
            <button type="submit" class="primary" [disabled]="busy()">
              <erp-action-icon action="save" />
              {{ t()('articleCommercialSave') }}
            </button>
            <button type="button" (click)="cancel()" [disabled]="busy()">
              <erp-action-icon action="cancel" />
              {{ t()('cancel') }}
            </button>
          </div>
        </form>
      }
      <erp-feedback
        [tone]="
          message() === 'busy' || message() === 'articleCommercialSaved'
            ? 'neutral'
            : 'error'
        "
        [message]="message() ? t()(message()!) : ''"
      />
    </erp-section>
  `,
  styles: `
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .check input {
      inline-size: 1.1rem;
      block-size: 1.1rem;
      min-height: 0;
      margin: 0;
      padding: 0;
      flex: none;
    }
    fieldset {
      display: grid;
      gap: var(--space-2);
      grid-template-columns: minmax(0, 1fr);
      margin-block: var(--space-3);
    }
  `,
})
export class ArticleCommercialFacts {
  readonly article = input.required<Article>();
  /** The Article after a save, with the revision Master Data assigned. */
  readonly refreshedArticle = output<Article>();
  protected readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly kinds = articleKinds;
  protected readonly kindLabels = kindLabels;
  protected readonly partnersRoute = partnersRoute;
  protected readonly priceFields = [
    { control: 'salesPrice', label: 'articleSalesPriceInput' },
    { control: 'purchasePrice', label: 'articlePurchasePriceInput' },
  ] as const;
  private readonly read = signal<CommercialRead | 'loading' | 'unavailable'>(
    'loading',
  );
  protected readonly facts = computed(() => {
    const read = this.read();
    return typeof read === 'object' ? read : null;
  });
  protected readonly state = computed(() => {
    const read = this.read();
    return read === null ? 'none' : typeof read === 'object' ? 'ready' : read;
  });
  protected readonly supplier = signal<Supplier | null>(null);
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly chosen = signal<Supplier | null>(null);
  // The recorded supplier stays unless the actor removes or replaces it.
  protected readonly keepRecorded = signal(false);
  // Prices outside EUR per 1 EA cannot be edited here and are sent unchanged.
  protected readonly kept = signal<{
    salesPrice: CommercialPrice | null;
    purchasePrice: CommercialPrice | null;
  }>({ salesPrice: null, purchasePrice: null });
  protected readonly form = new FormGroup({
    kind: new FormControl<ArticleKind>('machine', { nonNullable: true }),
    salesPrice: new FormControl('', { nonNullable: true }),
    purchasePrice: new FormControl('', { nonNullable: true }),
    leadTime: new FormControl('', { nonNullable: true }),
    supplierNumber: new FormControl('', { nonNullable: true }),
    minimumStock: new FormControl('', { nonNullable: true }),
    serialNumbered: new FormControl(false, { nonNullable: true }),
  });
  // Services are priced per hour and have no preferred supplier.
  protected readonly service = toSignal(
    this.form.controls.kind.valueChanges.pipe(
      map((kind) => kind === 'service'),
    ),
    { initialValue: false },
  );
  protected readonly canWrite = computed(
    () =>
      this.api.freshCredential() &&
      (this.api.grant()?.permissions.includes(articleCommercialWrite) ?? false),
  );
  protected readonly scopeQuery = computed(() => {
    const grant = this.api.grant();
    return grant
      ? { tenant: grant.tenant_id, organization: grant.organization_id }
      : {};
  });
  private controller?: AbortController;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller?.abort());
    effect(() => {
      const { id, revision } = this.article();
      this.api.scopedContext();
      untracked(() => void this.load(id, revision));
    });
    this.form.valueChanges.subscribe(() => {
      if (!this.busy()) this.message.set(null);
    });
  }

  private async load(id: string, revision: number) {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.editing.set(false);
    this.supplier.set(null);
    this.read.set('loading');
    const headers = this.api.requestHeaders();
    const result = await readArticleCommercial(id, headers, controller.signal);
    if (controller.signal.aborted) return;
    // A read of another revision is not this Article's reviewed state.
    if (result.kind !== 'ready' || result.article.revision !== revision) {
      this.read.set('unavailable');
      return;
    }
    this.show(result.commercial, controller);
  }

  private show(commercial: CommercialRead, controller: AbortController) {
    this.read.set(commercial);
    const preferred =
      typeof commercial === 'object' ? commercial?.preferredSupplier : null;
    if (!preferred || !this.api.canReadPartners()) return;
    void readPartner(
      this.api.requestHeaders(),
      controller.signal,
      preferred.partnerId,
    ).then((result) => {
      if (!controller.signal.aborted && result.kind === 'ready')
        this.supplier.set(result.partner);
    });
  }

  protected price(value: CommercialPrice | null) {
    if (!value) return this.t()('articleCommercialNotSet');
    const amount = new Intl.NumberFormat(this.preferences.locale(), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    }).format(Number(value.amount));
    if (value.per.unit === 'H' && value.per.value === '1')
      return `${value.currency} ${amount} ${this.t()('articlePerHour')}`;
    return `${value.currency} ${amount} ${this.t()('articlePricePer')} ${value.per.value} ${value.per.unit}`;
  }

  protected count(value: number) {
    return new Intl.NumberFormat(this.preferences.locale()).format(value);
  }

  protected date(value: string) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }

  protected startEdit() {
    const facts = this.facts();
    const unit = facts?.kind === 'service' ? 'H' : 'EA';
    const editable = (price: CommercialPrice | null | undefined) =>
      price && isEurPerEach(price, unit) ? price.amount : '';
    const foreign = (price: CommercialPrice | null | undefined) =>
      price && !isEurPerEach(price, unit) ? price : null;
    this.kept.set({
      salesPrice: foreign(facts?.salesPrice),
      purchasePrice: foreign(facts?.purchasePrice),
    });
    this.form.reset({
      kind: facts?.kind ?? 'machine',
      salesPrice: editable(facts?.salesPrice),
      purchasePrice: editable(facts?.purchasePrice),
      leadTime:
        facts?.preferredSupplier != null
          ? String(facts.preferredSupplier.leadTimeDays)
          : '',
      supplierNumber: facts?.preferredSupplier?.supplierArticleNumber ?? '',
      minimumStock: facts?.minimumStock ?? '',
      serialNumbered: facts?.serialNumbered ?? false,
    });
    this.chosen.set(facts?.preferredSupplier ? this.supplier() : null);
    this.keepRecorded.set(!!facts?.preferredSupplier && !this.supplier());
    this.message.set(null);
    this.editing.set(true);
  }

  protected cancel() {
    this.editing.set(false);
    this.message.set(null);
  }

  protected chooseSupplier(partner: PartnerReference) {
    // Another supplier has its own article number.
    if (partner.id.toLowerCase() !== this.chosen()?.id.toLowerCase())
      this.form.controls.supplierNumber.reset('');
    this.chosen.set(partner);
    this.keepRecorded.set(false);
  }

  protected removeSupplier() {
    this.chosen.set(null);
    this.keepRecorded.set(false);
    this.form.controls.leadTime.reset('');
    this.form.controls.supplierNumber.reset('');
  }

  private input(facts: ArticleCommercial | null): CommercialInput | null {
    const value = this.form.getRawValue();
    const priced = (
      control: 'salesPrice' | 'purchasePrice',
    ): CommercialPrice | null | 'invalid' => {
      const saved = this.kept()[control];
      if (saved) return saved;
      const text = value[control].trim();
      return text
        ? (eurPerEach(text, value.kind === 'service' ? 'H' : 'EA') ?? 'invalid')
        : null;
    };
    const sales = priced('salesPrice');
    const purchase = priced('purchasePrice');
    if (sales === 'invalid' || purchase === 'invalid') return null;
    const partnerId =
      this.chosen()?.id.toLowerCase() ??
      (this.keepRecorded() ? facts?.preferredSupplier?.partnerId : undefined);
    let supplier: CommercialInput['preferred_supplier'];
    if (partnerId && value.kind !== 'service') {
      const days = value.leadTime.trim();
      if (!/^(?:\d|[1-9]\d|[12]\d\d|3[0-5]\d|36[0-5])$/.test(days)) return null;
      const number = value.supplierNumber.trim();
      if (number && !isSupplierArticleNumber(number)) return null;
      supplier = {
        partner_id: partnerId,
        lead_time_days: Number(days),
        ...(number ? { supplier_article_number: number } : {}),
      };
    }
    // Empty clears the minimum; a service is never stocked.
    const minimum = value.kind === 'service' ? '' : value.minimumStock.trim();
    if (minimum && !/^(?:0|[1-9]\d{0,8})$/.test(minimum)) return null;
    return {
      kind: value.kind,
      minimum_stock: minimum ? { value: minimum, unit: 'EA' } : null,
      // A service never ships, so it has no serial numbers.
      serial_numbered: value.kind !== 'service' && value.serialNumbered,
      ...(sales ? { sales_price: sales } : {}),
      ...(purchase ? { purchase_price: purchase } : {}),
      ...(supplier ? { preferred_supplier: supplier } : {}),
    };
  }

  protected async save() {
    if (this.busy() || !this.canWrite() || !this.api.credentialStillCurrent())
      return;
    const input = this.input(this.facts());
    if (!input) {
      this.message.set('articleCommercialInvalid');
      return;
    }
    const controller = this.controller;
    if (!controller) return;
    const article = this.article();
    this.busy.set(true);
    this.message.set('busy');
    const result = await setArticleCommercial(
      article,
      input,
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'saved') {
      this.editing.set(false);
      this.message.set('articleCommercialSaved');
      this.show(result.commercial, controller);
      // The parent shows the new revision; it re-reads nothing else.
      this.refreshedArticle.emit(result.article);
      return;
    }
    this.message.set(
      result.kind === 'conflict'
        ? 'articleCommercialConflict'
        : result.kind === 'invalid'
          ? 'articleCommercialInvalid'
          : result.kind === 'denied'
            ? 'articleCommercialDenied'
            : result.kind === 'missing'
              ? 'missing'
              : 'unavailable',
    );
  }
}
