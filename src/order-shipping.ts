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
import { FormArray, FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideFileText, LucideTruck } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  orderShippingGrants as grants,
  readDeliveryNote,
  readOrderShipments,
  shipOrder,
  type Fulfillment,
  type OrderShipments,
  type Shipment,
  type ShippingRead,
  type ShippingWrite,
} from './order-shipping-api';
import { openPdfBlob } from './owner-pdf';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback, StatusLabel } from './ui';

export type ShippingOrder = {
  id: string;
  status: 'draft' | 'confirmed' | 'cancelled';
  lines: {
    id?: string;
    name: string | null;
    sku: string;
    product_revision: string | null;
  }[];
  fulfillment: Fulfillment | null;
};

const readFailures = {
  denied: 'orderShippingReadDenied',
  missing: 'orderShippingReadMissing',
  unavailable: 'orderShippingReadUnavailable',
} as const satisfies Record<Exclude<ShippingRead['kind'], 'ok'>, Message>;
const writeFailures = {
  denied: 'orderShippingWriteDenied',
  missing: 'orderShippingReadMissing',
  conflict: 'orderShippingConflict',
  invalid: 'orderShippingInvalid',
  unknown: 'orderShippingUnknown',
} as const satisfies Record<Exclude<ShippingWrite['kind'], 'ok'>, Message>;
const statusLabels = {
  not_shipped: 'orderShippingNotShipped',
  partly_shipped: 'orderShippingPartlyShipped',
  shipped: 'orderShippingShipped',
} as const satisfies Record<Fulfillment['status'], Message>;

// Shipped and open quantities as Sales reports them, the delivery note per
// shipment, and an explicit shipment from Inventory's reserved stock. The page
// ships only on the actor's confirmation and never computes a figure itself.
@Component({
  selector: 'erp-order-shipping',
  imports: [
    Feedback,
    LucideFileText,
    LucideTruck,
    ReactiveFormsModule,
    StatusLabel,
    TableScroll,
  ],
  template: `
    <section class="card" aria-labelledby="order-shipping">
      <h2 id="order-shipping">
        {{ t()('orderShipping') }}
        @if (order().fulfillment; as fulfillment) {
          <erp-status-label [tone]="tone(fulfillment.status)">{{
            t()(statusLabel(fulfillment.status))
          }}</erp-status-label>
        }
      </h2>
      <p>{{ t()('orderShippingIntro') }}</p>
      @if (order().fulfillment; as fulfillment) {
        <erp-table-scroll labelledBy="order-shipping">
          <table class="workspace-table" aria-labelledby="order-shipping">
            <thead>
              <tr>
                <th scope="col">{{ t()('orderShippingLine') }}</th>
                <th scope="col" class="number">
                  {{ t()('orderShippingOrdered') }}
                </th>
                <th scope="col" class="number">
                  {{ t()('orderShippingDone') }}
                </th>
                <th scope="col" class="number">
                  {{ t()('orderShippingOpen') }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (line of fulfillment.lines; track line.lineId) {
                <tr>
                  <th scope="row">{{ lineName(line.lineId) }}</th>
                  <td class="number">{{ pieces(line.ordered) }}</td>
                  <td class="number">{{ pieces(line.shipped) }}</td>
                  <td class="number">{{ pieces(line.open) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </erp-table-scroll>
        <h3>{{ t()('orderShippingShipments') }}</h3>
        @if (fulfillment.shipments.length) {
          <ul class="shipments">
            @for (shipment of fulfillment.shipments; track shipment.id) {
              <li>
                <strong>{{
                  t()('orderShippingNote').replace('{note}', shipment.note)
                }}</strong>
                ·
                {{
                  t()('orderShippingShippedAt').replace(
                    '{date}',
                    instant(shipment.shippedAt)
                  )
                }}
                <ul>
                  @for (line of shipment.lines; track line.lineId) {
                    <li>
                      {{ lineName(line.lineId) }}:
                      {{ pieces(line.quantity) }} EA
                    </li>
                  }
                </ul>
                <button
                  type="button"
                  [disabled]="noteBusy() === shipment.id"
                  (click)="openNote(shipment)"
                >
                  <svg lucideFileText aria-hidden="true"></svg
                  >{{
                    t()('orderShippingOpenNote').replace(
                      '{note}',
                      shipment.note
                    )
                  }}
                </button>
              </li>
            }
          </ul>
        } @else {
          <p>{{ t()('orderShippingNoShipments') }}</p>
        }
      } @else {
        <p>{{ t()('orderShippingNoFulfillment') }}</p>
      }
      <erp-feedback
        [tone]="noteMessage() === 'busy' ? 'neutral' : 'error'"
        [message]="noteMessage() ? t()(noteMessage()!) : ''"
      />

      @if (canShip()) {
        <div class="actions">
          <button
            type="button"
            [attr.aria-expanded]="panelOpen()"
            aria-controls="order-shipping-panel"
            (click)="toggle()"
          >
            <svg lucideTruck aria-hidden="true"></svg
            >{{ t()('orderShippingStart') }}
          </button>
        </div>
      }
      @if (recorded(); as shipment) {
        <erp-feedback
          tone="success"
          [message]="
            t()('orderShippingRecorded').replace('{note}', shipment.note)
          "
        />
      }
      @if (panelOpen()) {
        <div
          id="order-shipping-panel"
          class="panel"
          role="group"
          aria-labelledby="order-shipping-panel-heading"
        >
          <h3 id="order-shipping-panel-heading">
            {{ t()('orderShippingPanel') }}
          </h3>
          <p>{{ t()('orderShippingPanelIntro') }}</p>
          @if (shippable(); as current) {
            @if (anyReady()) {
              <erp-table-scroll labelledBy="order-shipping-panel-heading">
                <table
                  class="workspace-table"
                  aria-labelledby="order-shipping-panel-heading"
                >
                  <thead>
                    <tr>
                      <th scope="col">{{ t()('orderShippingLine') }}</th>
                      <th scope="col" class="number">
                        {{ t()('orderShippingReady') }}
                      </th>
                      <th scope="col" class="number">
                        {{ t()('orderShippingWaiting') }}
                      </th>
                      <th scope="col" class="number">
                        {{ t()('orderShippingNow') }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (
                      line of current.lines;
                      track line.lineId;
                      let i = $index
                    ) {
                      <tr>
                        <th scope="row">{{ lineName(line.lineId) }}</th>
                        <td class="number">{{ pieces(line.ready) }}</td>
                        <td class="number">{{ pieces(line.outstanding) }}</td>
                        <td class="number">
                          <input
                            inputmode="numeric"
                            autocomplete="off"
                            [attr.aria-label]="
                              t()('orderShippingQuantity').replace(
                                '{line}',
                                lineName(line.lineId)
                              )
                            "
                            [formControl]="quantities.at(i)"
                            [readonly]="line.ready === '0' || busy()"
                          />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </erp-table-scroll>
              <div class="actions">
                <button
                  type="button"
                  class="primary"
                  [disabled]="busy()"
                  (click)="ship()"
                >
                  <svg lucideTruck aria-hidden="true"></svg
                  >{{
                    t()('orderShippingConfirm').replace(
                      '{count}',
                      pieces(String(total()))
                    )
                  }}
                </button>
                <button type="button" [disabled]="busy()" (click)="toggle()">
                  {{ t()('orderShippingCancel') }}
                </button>
              </div>
            } @else {
              <p>{{ t()('orderShippingNothingReady') }}</p>
            }
          }
          <erp-feedback
            [tone]="
              panelMessage() === 'busy' ||
              panelMessage() === 'orderShippingSending'
                ? 'neutral'
                : 'error'
            "
            [message]="panelMessage() ? t()(panelMessage()!) : ''"
          />
          @if (readFailed()) {
            <button type="button" (click)="load()">
              {{ t()('orderShippingRetry') }}
            </button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    h2 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .number {
      text-align: end;
    }
    .number input {
      inline-size: 7ch;
      text-align: end;
    }
    .shipments {
      display: grid;
      gap: var(--space-3);
      padding-inline-start: var(--space-4);
    }
    .shipments button {
      margin-block-start: var(--space-1);
    }
    .panel {
      border-block-start: 1px solid var(--edge);
      margin-block-start: var(--space-3);
      padding-block-start: var(--space-2);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block: var(--space-2);
    }
  `,
})
export class OrderShipping {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly String = String;
  readonly order = input.required<ShippingOrder>();
  /** The shipment Inventory last recorded here, kept across Sales re-reads. */
  readonly recorded = input<Shipment | null>(null);
  /** Inventory recorded a shipment; Sales learns it asynchronously. */
  readonly shipped = output<Shipment>();

  protected readonly canShip = computed(() => {
    const held = this.api.grant()?.permissions ?? [];
    return (
      this.order().status === 'confirmed' &&
      held.includes(grants.read) &&
      held.includes(grants.ship)
    );
  });
  protected readonly panelOpen = signal(false);
  protected readonly shippable = signal<OrderShipments | null>(null);
  protected readonly panelMessage = signal<Message | null>(null);
  protected readonly readFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly noteBusy = signal<string | null>(null);
  protected readonly noteMessage = signal<Message | null>(null);
  protected readonly quantities = new FormArray<FormControl<string>>([]);
  private readonly values = signal<string[]>([]);
  protected readonly total = computed(() =>
    this.values().reduce(
      (sum, value) => sum + (/^\d{1,7}$/.test(value.trim()) ? +value : 0),
      0,
    ),
  );
  protected readonly anyReady = computed(
    () => this.shippable()?.lines.some((line) => line.ready !== '0') ?? false,
  );
  private lifetime = new AbortController();
  // Reused only to repeat the same shipment after a lost answer.
  private retry: { key: string; id: string } | null = null;

  constructor() {
    this.quantities.valueChanges.subscribe(() =>
      this.values.set(this.quantities.getRawValue()),
    );
    effect(() => {
      this.order().id;
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.retry = null;
        this.panelOpen.set(false);
        this.shippable.set(null);
        this.panelMessage.set(null);
        this.noteMessage.set(null);
        this.noteBusy.set(null);
        this.busy.set(false);
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected toggle() {
    if (this.panelOpen()) {
      this.panelOpen.set(false);
      this.retry = null;
      return;
    }
    this.panelOpen.set(true);
    void this.load();
  }

  protected async load() {
    const signal = this.lifetime.signal;
    const id = this.order().id;
    this.shippable.set(null);
    this.readFailed.set(false);
    this.panelMessage.set('busy');
    const result = await readOrderShipments(
      id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind !== 'ok') {
      this.panelMessage.set(readFailures[result.kind]);
      this.readFailed.set(true);
      return;
    }
    // Start from what is ready: the actor lowers it for a partial shipment.
    this.quantities.clear({ emitEvent: false });
    for (const line of result.value.lines)
      this.quantities.push(new FormControl(line.ready, { nonNullable: true }), {
        emitEvent: false,
      });
    this.values.set(this.quantities.getRawValue());
    this.shippable.set(result.value);
    this.panelMessage.set(null);
  }

  private chosen() {
    const current = this.shippable();
    if (!current) return null;
    const lines: { lineId: string; quantity: string }[] = [];
    for (const [index, line] of current.lines.entries()) {
      const value = this.quantities.at(index).value.trim();
      if (!/^(?:0|[1-9]\d{0,6})$/.test(value) || +value > +line.ready)
        return null;
      if (value !== '0') lines.push({ lineId: line.lineId, quantity: value });
    }
    return lines.length ? lines : null;
  }

  protected async ship() {
    if (this.busy()) return;
    const lines = this.chosen();
    if (!lines) {
      this.panelMessage.set('orderShippingInvalidQuantity');
      return;
    }
    const id = this.order().id;
    const key = JSON.stringify([id, lines]);
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.panelMessage.set('orderShippingSending');
    const result = await shipOrder(
      id,
      this.retry.id,
      lines,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.panelMessage.set('orderShippingUnknown');
      return;
    }
    this.retry = null;
    if (result.kind === 'ok') {
      this.panelOpen.set(false);
      this.panelMessage.set(null);
      this.shipped.emit(result.value);
      return;
    }
    // Refused or stale: show Inventory's current figures with the reason.
    await this.load();
    if (!signal.aborted) this.panelMessage.set(writeFailures[result.kind]);
  }

  protected async openNote(shipment: Shipment) {
    if (this.noteBusy()) return;
    const signal = this.lifetime.signal;
    this.noteBusy.set(shipment.id);
    this.noteMessage.set('busy');
    const result = await readDeliveryNote(
      this.order().id,
      shipment.id,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.noteBusy.set(null);
    if (result.kind === 'ready') {
      this.noteMessage.set(null);
      openPdfBlob(result.pdf);
      return;
    }
    this.noteMessage.set(
      result.kind === 'denied'
        ? 'orderShippingNoteDenied'
        : result.kind === 'missing'
          ? 'orderShippingNoteMissing'
          : 'orderShippingNoteUnavailable',
    );
  }

  protected lineName(lineId: string) {
    const line = this.order().lines.find(
      (entry) => entry.id?.toLowerCase() === lineId.toLowerCase(),
    );
    if (!line) return lineId;
    const code = line.product_revision
      ? `${line.sku} / ${line.product_revision}`
      : line.sku;
    return line.name ? `${line.name} (${code})` : code;
  }

  protected statusLabel(status: Fulfillment['status']): Message {
    return statusLabels[status];
  }

  protected tone(status: Fulfillment['status']) {
    return status === 'shipped'
      ? 'success'
      : status === 'partly_shipped'
        ? 'warning'
        : 'neutral';
  }

  protected pieces(value: string) {
    return new Intl.NumberFormat(this.preferences.locale()).format(+value);
  }

  protected instant(value: string) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }
}
