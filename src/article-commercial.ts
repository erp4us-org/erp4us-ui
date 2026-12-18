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
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
} from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ArticleApi, type Article } from './article-api';
import {
  articleCommercialWrite,
  articleKinds,
  eurPerEach,
  isEurPerEach,
  isSupplierArticleNumber,
  maxPriceBreaks,
  readArticleCommercial,
  setArticleCommercial,
  type ArticleCommercial,
  type ArticleKind,
  type CommercialInput,
  type CommercialPrice,
  type CommercialRead,
  type PriceBreak,
} from './article-commercial-api';
import type { Message } from './messages';
import {
  partnersRoute,
  readPartner,
  type PartnerReference,
} from './partner-api';
import { Preferences } from './preferences';
import { RecordList, type RecordColumn } from './record-list';
import { SalesCustomerSearch } from './sales-customer-search';
import { Feedback, Section } from './ui';
import { Values } from './values';

type Supplier = Pick<PartnerReference, 'id' | 'code' | 'name'>;
type PriceField = 'salesPrice' | 'purchasePrice';
/** One row of a price-by-quantity table; the single price is "from 1". */
type BreakRow = { from: string; unit: string; price: CommercialPrice };
const breakRow = () =>
  new FormGroup({
    from: new FormControl('', { nonNullable: true }),
    price: new FormControl('', { nonNullable: true }),
  });
type BreakRowForm = ReturnType<typeof breakRow>;
// Master Data's plain reasons for refused breaks (erp4us#803), translated.
const breakDetails: Record<string, Message> = {
  'Price breaks need a price from the first unit': 'articleBreaksNeedPrice',
  'At most 10 price breaks per price': 'articleBreaksMax',
  'A price break uses the currency and unit of its price':
    'articleBreaksSameUnit',
  'Price breaks start above one unit and ascend': 'articleBreaksAscend',
};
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
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    HlmNativeSelectImports,
    HlmTableImports,
    ReactiveFormsModule,
    RecordList,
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
        @if (breakLists().length) {
          <div class="price-breaks">
            @for (list of breakLists(); track list.key) {
              <div class="min-w-0">
                <h3
                  [id]="'article-breaks-' + list.key"
                  class="mt-4 mb-2 text-sm font-semibold"
                >
                  {{ t()(list.title) }}
                </h3>
                <erp-record-list
                  [caption]="t()(list.title)"
                  [hideCaption]="true"
                  [phoneSort]="false"
                  [columns]="breakColumns()"
                  [rows]="list.rows"
                  key="from"
                />
              </div>
            }
          </div>
        }
      }
      @if (canWrite() && !editing() && state() !== 'loading') {
        @if (state() !== 'unavailable' && state() !== 'invalid') {
          <div class="mt-4 flex flex-wrap gap-2">
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="startEdit()"
            >
              <erp-action-icon action="edit" />
              {{ t()('articleCommercialEdit') }}
            </button>
          </div>
        }
      }
      @if (editing()) {
        <form
          class="form-width mt-4 grid gap-4"
          [formGroup]="form"
          (ngSubmit)="save()"
        >
          <div class="field">
            <label hlmLabel for="article-commercial-kind">{{
              t()('articleKind')
            }}</label>
            <hlm-native-select
              selectId="article-commercial-kind"
              class="min-w-0 max-w-full"
              formControlName="kind"
            >
              @for (kind of kinds; track kind) {
                <option hlmNativeSelectOption [value]="kind">
                  {{ t()(kindLabels[kind]) }}
                </option>
              }
            </hlm-native-select>
          </div>
          @for (field of priceFields; track field.control) {
            <div class="field">
              <label hlmLabel [for]="'article-commercial-' + field.control"
                >{{ t()(field.label) }}
                @if (service()) {
                  ({{ t()('articlePerHour') }})
                }
              </label>
              @if (kept()[field.control]; as saved) {
                <p class="m-0" [id]="'article-commercial-' + field.control">
                  {{ price(saved) }} · {{ t()('articlePriceKept') }}
                </p>
              } @else {
                <input
                  hlmInput
                  [id]="'article-commercial-' + field.control"
                  [formControlName]="field.control"
                  inputmode="decimal"
                  autocomplete="off"
                  aria-describedby="article-commercial-price-help"
                />
                @let rows = breaks[field.control].controls;
                <div
                  class="break-editor"
                  role="group"
                  [attr.aria-labelledby]="
                    'article-commercial-' + field.control + '-breaks'
                  "
                >
                  <span
                    class="text-sm font-medium"
                    [id]="'article-commercial-' + field.control + '-breaks'"
                    >{{ t()(field.breaks) }}</span
                  >
                  @if (rows.length) {
                    <table hlmTable class="w-auto">
                      <thead hlmTHead>
                        <tr hlmTr>
                          <th hlmTh scope="col" class="whitespace-normal">
                            {{ t()('articleBreakFromInput') }}
                            ({{ service() ? 'h' : 'EA' }})
                          </th>
                          <th hlmTh scope="col" class="whitespace-normal">
                            {{
                              t()(
                                service()
                                  ? 'articleBreakPriceHour'
                                  : 'articleBreakPriceInput'
                              )
                            }}
                          </th>
                          <th hlmTh scope="col" class="whitespace-normal">
                            <span class="sr-only">{{
                              t()('articleBreakActions')
                            }}</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody hlmTBody>
                        <tr hlmTr>
                          <td hlmTd>1</td>
                          <td hlmTd class="text-muted-foreground">
                            {{ t()('articleBreakSinglePrice') }}
                          </td>
                          <td hlmTd></td>
                        </tr>
                        @for (row of rows; track row; let i = $index) {
                          <tr hlmTr>
                            <td hlmTd>
                              <input
                                hlmInput
                                class="w-24"
                                [formControl]="row.controls.from"
                                inputmode="numeric"
                                autocomplete="off"
                                [attr.aria-label]="
                                  t()('articleBreakFromInput') +
                                  ', ' +
                                  t()('articleBreakRow') +
                                  ' ' +
                                  (i + 2)
                                "
                              />
                            </td>
                            <td hlmTd>
                              <input
                                hlmInput
                                class="w-28"
                                [formControl]="row.controls.price"
                                inputmode="decimal"
                                autocomplete="off"
                                [attr.aria-label]="
                                  t()('articleBreakUnitPrice') +
                                  ', ' +
                                  t()('articleBreakRow') +
                                  ' ' +
                                  (i + 2)
                                "
                              />
                            </td>
                            <td hlmTd>
                              <button
                                hlmBtn
                                variant="ghost"
                                size="sm"
                                type="button"
                                [attr.aria-label]="
                                  t()('articleBreakRemoveRow') + ' ' + (i + 2)
                                "
                                [disabled]="busy()"
                                (click)="removeBreak(field.control, i)"
                              >
                                <erp-action-icon action="delete" />
                                <span class="max-sm:sr-only">{{
                                  t()('articleBreakRemove')
                                }}</span>
                              </button>
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  }
                  <div>
                    <button
                      hlmBtn
                      variant="outline"
                      size="sm"
                      type="button"
                      [disabled]="busy() || rows.length >= maxBreaks"
                      (click)="addBreak(field.control)"
                    >
                      <erp-action-icon action="create" />
                      {{ t()('articleBreakAdd') }}
                    </button>
                  </div>
                </div>
              }
            </div>
          }
          <small
            id="article-commercial-price-help"
            class="-mt-2 text-muted-foreground"
            >{{ t()('articlePriceHelp') }} {{ t()('articleBreakHelp') }}</small
          >
          <!-- A service is never bought from a supplier. -->
          <fieldset class="field" [hidden]="service()">
            <legend class="text-sm font-semibold">
              {{ t()('articlePreferredSupplier') }}
            </legend>
            <p class="m-0">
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
              <div>
                <button
                  hlmBtn
                  variant="ghost"
                  size="sm"
                  type="button"
                  (click)="removeSupplier()"
                >
                  <erp-action-icon action="remove" />
                  {{ t()('articleSupplierRemove') }}
                </button>
              </div>
              <label hlmLabel for="article-commercial-lead-time">{{
                t()('articleLeadTimeInput')
              }}</label>
              <input
                hlmInput
                id="article-commercial-lead-time"
                formControlName="leadTime"
                inputmode="numeric"
                autocomplete="off"
                aria-describedby="article-commercial-lead-help"
              />
              <small
                id="article-commercial-lead-help"
                class="text-muted-foreground"
                >{{ t()('articleLeadTimeHelp') }}</small
              >
              <label hlmLabel for="article-commercial-supplier-number">{{
                t()('articleSupplierArticleNumberInput')
              }}</label>
              <input
                hlmInput
                id="article-commercial-supplier-number"
                formControlName="supplierNumber"
                maxlength="64"
                autocomplete="off"
                aria-describedby="article-commercial-supplier-number-help"
              />
              <small
                id="article-commercial-supplier-number-help"
                class="text-muted-foreground"
                >{{ t()('articleSupplierArticleNumberHelp') }}</small
              >
            }
          </fieldset>
          @if (!service()) {
            <div class="field">
              <label hlmLabel for="article-commercial-minimum">{{
                t()('articleMinimumStockInput')
              }}</label>
              <input
                hlmInput
                id="article-commercial-minimum"
                formControlName="minimumStock"
                inputmode="numeric"
                autocomplete="off"
                aria-describedby="article-commercial-minimum-help"
              />
              <small
                id="article-commercial-minimum-help"
                class="text-muted-foreground"
                >{{ t()('articleMinimumStockHelp') }}</small
              >
            </div>
            <div class="field">
              <label class="check" for="article-commercial-serial">
                <input
                  id="article-commercial-serial"
                  type="checkbox"
                  formControlName="serialNumbered"
                  aria-describedby="article-commercial-serial-help"
                />
                {{ t()('articleSerialNumbered') }}
              </label>
              <small
                id="article-commercial-serial-help"
                class="text-muted-foreground"
                >{{ t()('articleSerialNumberedHelp') }}</small
              >
            </div>
          }
          <p class="m-0">{{ t()('articleCommercialReplaces') }}</p>
          <div class="flex flex-wrap gap-2">
            <button hlmBtn type="submit" [disabled]="busy()">
              <erp-action-icon action="save" />
              {{ t()('articleCommercialSave') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="cancel()"
              [disabled]="busy()"
            >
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
        [message]="feedback()"
      />
    </erp-section>
  `,
  styles: `
    .field {
      display: grid;
      gap: var(--space-2);
      grid-template-columns: minmax(0, 1fr);
    }
    .field small {
      margin: 0;
    }
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 500;
      margin: 0;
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
      margin: 0;
    }
    .break-editor {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      padding-inline-start: var(--space-3);
      border-inline-start: var(--border-width) solid var(--edge);
    }
    /* Wide enough for RecordList's table layout; a phone shows cards. */
    .price-breaks {
      display: grid;
      max-inline-size: 36rem;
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
  private readonly format = inject(Values).format;
  protected readonly maxBreaks = maxPriceBreaks;
  protected readonly priceFields = [
    {
      control: 'salesPrice',
      label: 'articleSalesPriceInput',
      breaks: 'articleSalesBreaks',
    },
    {
      control: 'purchasePrice',
      label: 'articlePurchasePriceInput',
      breaks: 'articlePurchaseBreaks',
    },
  ] as const;
  // Quantity breaks being edited, one list per price.
  protected readonly breaks: Record<PriceField, FormArray<BreakRowForm>> = {
    salesPrice: new FormArray<BreakRowForm>([]),
    purchasePrice: new FormArray<BreakRowForm>([]),
  };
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
  // Master Data's reason for a refusal it did not explain in known terms.
  private readonly detail = signal<string | null>(null);
  protected readonly feedback = computed(() => {
    const message = this.message();
    if (!message) return '';
    const detail = this.detail();
    return detail
      ? `${this.t()(message)} ${this.t()('articleCommercialReason')}: ${detail}`
      : this.t()(message);
  });
  /** The saved prices by quantity, only for a price that has breaks. */
  protected readonly breakLists = computed(() => {
    const facts = this.facts();
    if (!facts) return [];
    const lists = [
      {
        key: 'sales',
        title: 'articleSalesBreaksTitle' as Message,
        price: facts.salesPrice,
        breaks: facts.salesPriceBreaks,
      },
      {
        key: 'purchase',
        title: 'articlePurchaseBreaksTitle' as Message,
        price: facts.purchasePrice,
        breaks: facts.purchasePriceBreaks,
      },
    ];
    return lists
      .filter((list) => list.breaks.length)
      .map((list) => ({
        key: list.key,
        title: list.title,
        rows: [
          ...(list.price
            ? [{ from: '1', unit: list.price.per.unit, price: list.price }]
            : []),
          ...list.breaks.map((step): BreakRow => ({
            from: step.from.value,
            unit: step.from.unit,
            price: step.price,
          })),
        ],
      }));
  });
  protected readonly breakColumns = computed((): RecordColumn<BreakRow>[] => {
    const t = this.t();
    const format = this.format();
    return [
      {
        key: 'from',
        label: t('articleBreakFrom'),
        header: true,
        value: (row) => format.quantity(row.from, row.unit),
      },
      {
        key: 'price',
        label: t('articleBreakUnitPrice'),
        numeric: true,
        value: (row) =>
          format.unitPrice(
            row.price.amount,
            row.price.per.value,
            row.price.per.unit,
            row.price.currency,
          ),
      },
    ];
  });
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
    const clear = () => {
      if (this.busy()) return;
      this.message.set(null);
      this.detail.set(null);
    };
    this.form.valueChanges.subscribe(clear);
    for (const rows of Object.values(this.breaks))
      rows.valueChanges.subscribe(clear);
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
    const fill = (field: PriceField, steps: PriceBreak[] | undefined) => {
      const rows = this.breaks[field];
      rows.clear({ emitEvent: false });
      // Breaks of a kept price stay as saved and are not edited here.
      if (this.kept()[field]) return;
      for (const step of steps ?? []) {
        const row = breakRow();
        row.setValue({ from: step.from.value, price: step.price.amount });
        rows.push(row, { emitEvent: false });
      }
    };
    fill('salesPrice', facts?.salesPriceBreaks);
    fill('purchasePrice', facts?.purchasePriceBreaks);
    this.chosen.set(facts?.preferredSupplier ? this.supplier() : null);
    this.keepRecorded.set(!!facts?.preferredSupplier && !this.supplier());
    this.message.set(null);
    this.editing.set(true);
  }

  protected cancel() {
    this.editing.set(false);
    this.message.set(null);
    this.detail.set(null);
  }

  protected addBreak(field: PriceField) {
    const rows = this.breaks[field];
    if (rows.length < maxPriceBreaks) rows.push(breakRow());
  }

  protected removeBreak(field: PriceField, index: number) {
    this.breaks[field].removeAt(index);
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

  // The breaks to send for a price: omitted (kept) when nothing was or is
  // set, else the complete ascending list, or why the rows cannot be sent.
  private steps(
    field: PriceField,
    price: CommercialPrice | null,
    stored: PriceBreak[],
  ): PriceBreak[] | undefined | Message {
    if (this.kept()[field]) return undefined;
    const rows = this.breaks[field]
      .getRawValue()
      .map((row) => ({ from: row.from.trim(), price: row.price.trim() }))
      .filter((row) => row.from || row.price);
    if (!rows.length) return stored.length ? [] : undefined;
    if (!price) return 'articleBreaksNeedPrice';
    if (rows.length > maxPriceBreaks) return 'articleBreaksMax';
    const unit = price.per.unit === 'H' ? 'H' : 'EA';
    let previous = 1;
    const steps: PriceBreak[] = [];
    for (const row of rows) {
      if (!/^[1-9]\d{0,8}$/.test(row.from)) return 'articleBreakFromInvalid';
      if (Number(row.from) <= previous) return 'articleBreaksAscend';
      const stepPrice = eurPerEach(row.price, unit);
      if (!stepPrice) return 'articleBreakPriceInvalid';
      previous = Number(row.from);
      steps.push({ from: { value: row.from, unit }, price: stepPrice });
    }
    return steps;
  }

  private input(facts: ArticleCommercial | null): CommercialInput | Message {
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
    if (sales === 'invalid' || purchase === 'invalid')
      return 'articleCommercialInvalid';
    const salesSteps = this.steps(
      'salesPrice',
      sales,
      facts?.salesPriceBreaks ?? [],
    );
    if (typeof salesSteps === 'string') return salesSteps;
    const purchaseSteps = this.steps(
      'purchasePrice',
      purchase,
      facts?.purchasePriceBreaks ?? [],
    );
    if (typeof purchaseSteps === 'string') return purchaseSteps;
    const partnerId =
      this.chosen()?.id.toLowerCase() ??
      (this.keepRecorded() ? facts?.preferredSupplier?.partnerId : undefined);
    let supplier: CommercialInput['preferred_supplier'];
    if (partnerId && value.kind !== 'service') {
      const days = value.leadTime.trim();
      if (!/^(?:\d|[1-9]\d|[12]\d\d|3[0-5]\d|36[0-5])$/.test(days))
        return 'articleCommercialInvalid';
      const number = value.supplierNumber.trim();
      if (number && !isSupplierArticleNumber(number))
        return 'articleCommercialInvalid';
      supplier = {
        partner_id: partnerId,
        lead_time_days: Number(days),
        ...(number ? { supplier_article_number: number } : {}),
      };
    }
    // Empty clears the minimum; a service is never stocked.
    const minimum = value.kind === 'service' ? '' : value.minimumStock.trim();
    if (minimum && !/^(?:0|[1-9]\d{0,8})$/.test(minimum))
      return 'articleCommercialInvalid';
    return {
      kind: value.kind,
      minimum_stock: minimum ? { value: minimum, unit: 'EA' } : null,
      // A service never ships, so it has no serial numbers.
      serial_numbered: value.kind !== 'service' && value.serialNumbered,
      ...(sales ? { sales_price: sales } : {}),
      ...(purchase ? { purchase_price: purchase } : {}),
      ...(salesSteps ? { sales_price_breaks: salesSteps } : {}),
      ...(purchaseSteps ? { purchase_price_breaks: purchaseSteps } : {}),
      ...(supplier ? { preferred_supplier: supplier } : {}),
    };
  }

  protected async save() {
    if (this.busy() || !this.canWrite() || !this.api.credentialStillCurrent())
      return;
    const input = this.input(this.facts());
    this.detail.set(null);
    if (typeof input === 'string') {
      this.message.set(input);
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
    if (result.kind === 'invalid') {
      // A known reason reads in the actor's language; another is shown as
      // Master Data gave it.
      const known = result.detail ? breakDetails[result.detail] : undefined;
      this.message.set(known ?? 'articleCommercialInvalid');
      this.detail.set(known ? null : result.detail);
      return;
    }
    this.message.set(
      result.kind === 'conflict'
        ? 'articleCommercialConflict'
        : result.kind === 'denied'
          ? 'articleCommercialDenied'
          : result.kind === 'missing'
            ? 'missing'
            : 'unavailable',
    );
  }
}
