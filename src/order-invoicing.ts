import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckbox } from '@spartan-ng/helm/checkbox';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import type { OwnerFailure, OwnerWrite } from './owner-client';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import {
  invoiceIssueGrants,
  issueInvoice,
  salesInvoicesRoute,
  type Invoice,
} from './sales-invoice-api';
import type { Fulfillment } from './order-shipping-api';
import { Feedback } from './ui';
import { Values } from './values';

export type InvoicingOrder = {
  id: string;
  revision?: number;
  lines: readonly { id?: string; sku: string; name: string | null }[];
  fulfillment: Fulfillment | null;
};

const failures = {
  denied: 'invoiceIssueDenied',
  missing: 'salesOrderMissing',
  conflict: 'invoiceIssueConflict',
  invalid: 'invoiceIssueRefused',
  unknown: 'invoiceIssueUnknown',
} as const satisfies Record<OwnerFailure<OwnerWrite<Invoice>>, Message>;
// The common German rates; Sales takes one rate per delivered line.
const vatRates = ['19', '7', '0'] as const;

export function canIssueInvoices(permissions: readonly string[]) {
  return invoiceIssueGrants.every((grant) => permissions.includes(grant));
}

// Issue a partial or final invoice from whole delivery notes of a shipped
// order (erp4us#768). Sales prices the delivered quantities, refuses notes
// already billed and decides whether the invoice is final; the page sends
// the person's confirmed choice once and opens the issued invoice.
@Component({
  selector: 'erp-order-invoicing',
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmCheckbox,
    HlmInputImports,
    HlmLabelImports,
    HlmNativeSelectImports,
    ReactiveFormsModule,
  ],
  template: `
    <section
      class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
      aria-labelledby="order-invoicing-title"
    >
      <h2
        #heading
        tabindex="-1"
        class="mt-0 mb-3 text-base font-semibold"
        id="order-invoicing-title"
      >
        {{ t()('stageInvoice') }}
      </h2>
      @if (!open()) {
        <button
          hlmBtn
          variant="outline"
          type="button"
          aria-controls="order-invoicing-form"
          aria-expanded="false"
          (click)="show()"
        >
          <erp-action-icon action="invoice" />
          {{ t()('invoiceCreate') }}
        </button>
      } @else {
        <form
          id="order-invoicing-form"
          class="grid max-w-2xl gap-4"
          (submit)="$event.preventDefault(); issue()"
        >
          <p class="m-0" id="order-invoicing-help">
            {{ t()('invoiceCreateHelp') }}
          </p>
          <fieldset class="grid gap-2">
            <legend class="mb-1 font-medium">
              {{ t()('invoiceChooseNotes') }}
            </legend>
            @for (shipment of shipments(); track shipment.id) {
              <label hlmLabel class="font-normal">
                <hlm-checkbox
                  [checked]="chosen().includes(shipment.id)"
                  [disabled]="busy()"
                  (checkedChange)="choose(shipment.id, $event)"
                />
                <span
                  ><strong>{{ shipment.note }}</strong> ·
                  {{
                    t()('invoiceShippedOn').replace(
                      '{date}',
                      format().instant(shipment.shippedAt)
                    )
                  }}</span
                >
              </label>
            }
          </fieldset>
          @if (billedLines().length) {
            <fieldset class="grid gap-2">
              <legend class="mb-1 font-medium">
                {{ t()('invoiceVatRates') }}
              </legend>
              @for (line of billedLines(); track line.id) {
                <div
                  class="grid items-center gap-1 sm:grid-cols-[minmax(0,1fr)_8rem] sm:gap-3"
                >
                  <label hlmLabel class="font-normal" [for]="'vat-' + line.id"
                    >{{ line.name }}
                    <span class="font-mono text-muted-foreground">{{
                      line.sku
                    }}</span></label
                  >
                  <hlm-native-select
                    [selectId]="'vat-' + line.id"
                    [formControl]="vat(line.id)"
                  >
                    @for (rate of rates; track rate) {
                      <option hlmNativeSelectOption [value]="rate">
                        {{ format().percent(rate) }}
                      </option>
                    }
                  </hlm-native-select>
                </div>
              }
            </fieldset>
          }
          <div class="grid max-w-xs gap-1">
            <label hlmLabel for="order-invoicing-days">{{
              t()('invoicePaymentDaysInput')
            }}</label>
            <input
              hlmInput
              id="order-invoicing-days"
              inputmode="numeric"
              autocomplete="off"
              maxlength="3"
              aria-describedby="order-invoicing-days-hint"
              [formControl]="days"
            />
            <small
              id="order-invoicing-days-hint"
              class="text-muted-foreground"
              >{{ t()('invoicePaymentDaysHint') }}</small
            >
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              hlmBtn
              type="submit"
              aria-describedby="order-invoicing-help"
              [disabled]="busy()"
            >
              <erp-action-icon action="confirm" />
              {{ t()('invoiceIssueConfirm') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="busy()"
              (click)="hide()"
            >
              <erp-action-icon action="cancel" />
              {{ t()('cancel') }}
            </button>
          </div>
        </form>
      }
      <erp-feedback
        [tone]="message() === 'busy' ? 'neutral' : 'error'"
        [message]="message() ? t()(message()!) : ''"
      />
    </section>
  `,
})
export class OrderInvoicing {
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  protected readonly rates = vatRates;
  readonly order = input.required<InvoicingOrder>();
  private readonly heading =
    viewChild<ElementRef<HTMLHeadingElement>>('heading');
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly shipments = computed(
    () => this.order().fulfillment?.shipments ?? [],
  );
  protected readonly chosen = signal<string[]>([]);
  // One VAT rate per order line delivered with a chosen note.
  protected readonly billedLines = computed(() => {
    const chosen = this.chosen();
    const ids = new Set(
      this.shipments()
        .filter((shipment) => chosen.includes(shipment.id))
        .flatMap((shipment) => shipment.lines.map((line) => line.lineId)),
    );
    return this.order().lines.flatMap((line) =>
      line.id && ids.has(line.id)
        ? [{ id: line.id, sku: line.sku, name: line.name ?? line.sku }]
        : [],
    );
  });
  private readonly rateControls = new Map<string, FormControl<string>>();
  protected vat(lineId: string) {
    let control = this.rateControls.get(lineId);
    if (!control) {
      control = new FormControl<string>(vatRates[0], { nonNullable: true });
      this.rateControls.set(lineId, control);
    }
    return control;
  }
  protected readonly days = new FormControl('', { nonNullable: true });
  private command: { key: string; id: string } | null = null;
  private lifetime = new AbortController();

  constructor() {
    // A new order revision or scope starts a fresh choice.
    effect(() => {
      const order = this.order();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.busy.set(false);
        this.message.set(null);
        // Sales does not report on the order which notes are billed: the
        // person chooses, and Sales refuses a note billed before.
        this.chosen.set(
          order.fulfillment?.shipments.length === 1
            ? [order.fulfillment.shipments[0].id]
            : [],
        );
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  /** Opens the form and moves focus to it, e.g. from the order's action. */
  show() {
    this.open.set(true);
    afterNextRender(
      () => {
        const heading = this.heading()?.nativeElement;
        heading?.scrollIntoView({ block: 'start' });
        heading?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected hide() {
    this.open.set(false);
    this.message.set(null);
  }

  protected choose(id: string, checked: boolean) {
    this.chosen.update((list) =>
      checked
        ? [...list.filter((item) => item !== id), id]
        : list.filter((item) => item !== id),
    );
  }

  protected async issue() {
    const order = this.order();
    if (this.busy() || order.revision === undefined) return;
    const days = this.days.value.trim();
    const shipmentIds = this.shipments()
      .map((shipment) => shipment.id)
      .filter((id) => this.chosen().includes(id));
    if (
      !shipmentIds.length ||
      (days && (!/^\d{1,3}$/.test(days) || Number(days) > 365))
    ) {
      this.message.set('invoiceIssueInvalid');
      return;
    }
    const input = {
      revision: order.revision,
      shipmentIds,
      vatRates: this.billedLines().map((line) => ({
        lineId: line.id,
        percent: this.vat(line.id).value,
      })),
      ...(days ? { paymentDays: Number(days) } : {}),
    };
    // The same reviewed choice reuses its command, so a lost answer replays.
    const key = JSON.stringify([order.id, input]);
    if (this.command?.key !== key)
      this.command = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.message.set('busy');
    const result = await issueInvoice(
      order.id,
      this.command.id,
      input,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind !== 'ok') {
      if (result.kind !== 'unknown') this.command = null;
      this.message.set(failures[result.kind]);
      return;
    }
    this.command = null;
    this.message.set(null);
    void this.router.navigate([salesInvoicesRoute, result.value.id], {
      queryParams: recordScopeQuery(this.api.grant()),
    });
  }
}
