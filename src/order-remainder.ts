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
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { RecordList, RecordCell } from './record-list';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { isServiceHours, type LineUnit, type SalesOrder } from './sales-api';
import {
  cancelOrderRemainder,
  salesOrderCancelGrant,
  type OrderCommandResult,
} from './sales-order-command-api';
import { Feedback } from './ui';
import { Values } from './values';

const failures: Record<
  Exclude<OrderCommandResult['kind'], 'saved'>,
  Message
> = {
  denied: 'salesOrderCommandDenied',
  missing: 'salesOrderMissing',
  stale: 'salesOrderCommandStale',
  refused: 'remainderRefused',
  invalid: 'salesOrderCommandInvalid',
  unavailable: 'salesOrderCommandUnknown',
};
const maxReason = 500;
// Line names this page has shown, by order and line, so a line a reduction
// removed keeps its name in the Reductions list.
const seenLines = new Map<string, string>();

interface RemainderRow {
  id: string;
  name: string;
  sku: string;
  unit: LineUnit;
  ordered: string;
  // Shipped goods, or the whole service line once marked done.
  delivered: string;
  open: string;
}

/** The open rest of the order a customer no longer wants (erp4us#710): each
 * line can go down to what was delivered, with a reason. Lists the saved
 * reductions below. */
@Component({
  selector: 'erp-order-remainder',
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    RecordList,
    RecordCell,
    HlmTextareaImports,
    ReactiveFormsModule,
  ],
  template: `
    @if (canCancel()) {
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <button
          hlmBtn
          variant="outline"
          type="button"
          [attr.aria-expanded]="opened()"
          aria-controls="sales-order-remainder"
          [disabled]="busy()"
          (click)="opened.set(!opened())"
        >
          <erp-action-icon action="stop" />
          {{ t()('remainderCancel') }}
        </button>
      </div>
      @if (opened()) {
        <form
          id="sales-order-remainder"
          class="mt-3 grid min-w-0 justify-items-start gap-3"
          aria-labelledby="sales-order-remainder-title"
          (submit)="$event.preventDefault(); submit()"
        >
          <h3 id="sales-order-remainder-title" class="m-0">
            {{ t()('remainderCancel') }}
          </h3>
          @if (!delivered()) {
            <p class="m-0">{{ t()('remainderNothingShipped') }}</p>
          } @else {
            <p id="sales-order-remainder-help" class="m-0">
              {{ t()('remainderHelp') }}
            </p>

            <erp-record-list
              key="id"
              [caption]="t()('remainderCancel')"
              [hideCaption]="true"
              [rows]="rows()"
            >
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => row.name"
                erpCell="remainderLine"
                [label]="t()('remainderLine')"
                let-row
              >
                {{ row.name }}
                <span class="block font-mono text-xs text-muted-foreground">{{
                  row.sku
                }}</span>
              </ng-template>
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => +row.ordered"
                erpCell="remainderOrdered"
                [label]="t()('remainderOrdered')"
                let-row
                numeric
              >
                {{ format().quantity(row.ordered, row.unit) }}
              </ng-template>
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => +row.delivered"
                erpCell="remainderDelivered"
                [label]="t()('remainderDelivered')"
                let-row
                numeric
              >
                {{ format().quantity(row.delivered, row.unit) }}
              </ng-template>
              <ng-template
                [erpCellOf]="rows()"
                [sortValue]="(row) => +row.open"
                erpCell="remainderOpen"
                [label]="t()('remainderOpen')"
                let-row
                numeric
              >
                {{ format().quantity(row.open, row.unit) }}
              </ng-template>
              <ng-template
                [erpCellOf]="rows()"
                erpCell="remainderNewQuantity"
                [sortValue]="(row) => editedQuantity(row)"
                [label]="t()('remainderNewQuantity')"
                let-row
              >
                @if (row.open !== '0') {
                  <span class="flex items-center gap-2">
                    <input
                      hlmInput
                      class="w-24"
                      [attr.inputmode]="
                        row.unit === 'H' ? 'decimal' : 'numeric'
                      "
                      [value]="quantities()[row.id] ?? row.delivered"
                      (input)="setQuantity(row.id, $event)"
                      [attr.aria-label]="
                        t()('remainderNewQuantity') + ': ' + row.name
                      "
                    />
                    <span class="text-muted-foreground">{{
                      row.unit === 'H' ? 'h' : row.unit
                    }}</span>
                  </span>
                } @else {
                  <span class="tabular-nums">{{
                    format().quantity(row.ordered, row.unit)
                  }}</span>
                }
              </ng-template>
            </erp-record-list>
            <label class="grid w-full max-w-xl gap-1">
              {{ t()('remainderReason') }}
              <textarea
                hlmTextarea
                rows="3"
                [maxlength]="maxReason"
                [formControl]="reason"
              ></textarea>
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                hlmBtn
                variant="destructive"
                type="submit"
                aria-describedby="sales-order-remainder-help"
                [disabled]="busy()"
              >
                <erp-action-icon action="confirm" />
                {{ t()('remainderConfirm') }}
              </button>
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="busy()"
                (click)="opened.set(false)"
              >
                <erp-action-icon action="undo" />
                {{ t()('remainderKeep') }}
              </button>
            </div>
          }
        </form>
      }
      <erp-feedback
        [tone]="message() === 'busy' ? 'neutral' : 'error'"
        [message]="message() ? t()(message()!) : ''"
      />
    }
    @if (reductions().length) {
      <h3 id="sales-order-reductions">{{ t()('remainderReductions') }}</h3>
      @for (reduction of reductions(); track reduction.at) {
        <dl
          class="m-0 mb-3 grid grid-cols-[fit-content(45%)_minmax(0,1fr)] gap-x-4 gap-y-2 [&_dt]:text-muted-foreground"
        >
          <dt>{{ t()('remainderReducedAt') }}</dt>
          <dd>{{ format().instant(reduction.at) }}</dd>
          @if (reduction.by; as by) {
            <dt>{{ t()('remainderReducedBy') }}</dt>
            <dd>{{ by }}</dd>
          }
          <dt>{{ t()('remainderReason') }}</dt>
          <dd class="whitespace-pre-line">{{ reduction.reason }}</dd>
          @for (line of reduction.lines; track line.lineId) {
            <dt>{{ line.name }}</dt>
            <dd class="tabular-nums">
              {{ format().quantity(line.from, line.unit) }} →
              {{ format().quantity(line.to, line.unit) }}
            </dd>
          }
        </dl>
      }
    }
  `,
})
export class OrderRemainder {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  readonly order = input.required<{
    id: string;
    status: SalesOrder['status'];
    revision?: number;
    lines: { id?: string; sku: string; name: string | null }[];
    fulfillment: SalesOrder['fulfillment'];
    reductions: SalesOrder['reductions'];
  }>();
  protected readonly opened = signal(false);
  readonly saved = output<void>();
  protected readonly maxReason = maxReason;
  protected readonly message = signal<Message | null>(null);
  protected readonly busy = computed(() => this.message() === 'busy');
  protected readonly reason = new FormControl('', { nonNullable: true });
  protected readonly quantities = signal<Record<string, string>>({});
  protected editedQuantity(row: RemainderRow) {
    if (row.open === '0') return Number(row.ordered);
    const value = untracked(() => this.quantities()[row.id]) ?? row.delivered;
    return value ? Number(value.replace(',', '.')) : null;
  }
  private lifetime = new AbortController();
  private retry: { key: string; id: string } | null = null;

  protected readonly rows = computed((): RemainderRow[] => {
    const order = this.order();
    const fulfillment = order.fulfillment;
    if (!fulfillment) return [];
    return order.lines.flatMap((line): RemainderRow[] => {
      if (!line.id) return [];
      const base = { id: line.id, name: line.name ?? line.sku, sku: line.sku };
      const goods = fulfillment.lines.find((item) => item.lineId === line.id);
      if (goods)
        return [
          {
            ...base,
            unit: 'EA' as const,
            ordered: goods.ordered,
            delivered: goods.shipped,
            open: goods.open,
          },
        ];
      const service = fulfillment.services.find(
        (item) => item.lineId === line.id,
      );
      return service
        ? [
            {
              ...base,
              unit: 'H' as const,
              ordered: service.hours,
              delivered: service.done ? service.hours : '0',
              open: service.done ? '0' : service.hours,
            },
          ]
        : [];
    });
  });
  protected readonly delivered = computed(() =>
    this.rows().some((row) => row.delivered !== '0'),
  );
  // Offered on a confirmed order with something still open.
  protected readonly canCancel = computed(() => {
    const order = this.order();
    return (
      order.status === 'confirmed' &&
      order.revision !== undefined &&
      (this.api.grant()?.permissions.includes(salesOrderCancelGrant) ??
        false) &&
      this.rows().some((row) => row.open !== '0') &&
      // Before anything is delivered the whole order is cancelled instead.
      this.delivered()
    );
  });
  protected readonly reductions = computed(() => {
    const order = this.order();
    const actor = this.api.actorId();
    return order.reductions.map((reduction) => ({
      at: reduction.reducedAt,
      reason: reduction.reason,
      by:
        reduction.reducedByName ??
        (actor && reduction.reducedBy === actor
          ? this.t()('remainderYou')
          : null),
      lines: reduction.lines.map((line) => {
        const saved = order.lines.find((item) => item.id === line.lineId);
        if (saved) return { ...line, name: saved.name ?? saved.sku };
        // Sales names a removed line since erp4us#724; for older reductions
        // the name is known only if this page showed the line before.
        const seen =
          line.name ?? line.sku ?? seenLines.get(`${order.id}/${line.lineId}`);
        return {
          ...line,
          name: seen
            ? this.t()('remainderRemovedNamed').replace('{name}', seen)
            : this.t()('remainderRemovedLine'),
        };
      }),
    }));
  });

  constructor() {
    effect(() => {
      const order = this.order();
      for (const line of order.lines)
        if (line.id)
          seenLines.set(`${order.id}/${line.id}`, line.name ?? line.sku);
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.retry = null;
        this.message.set(null);
        this.quantities.set({});
        this.reason.setValue('');
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected setQuantity(id: string, event: Event) {
    const value = (event.target as HTMLInputElement).value.trim();
    this.quantities.update((all) => ({ ...all, [id]: value }));
  }

  // The lines to send, or null when every line goes to what was delivered.
  private lines() {
    const entered = this.quantities();
    const rows = this.rows().filter((row) => row.open !== '0');
    const wanted = rows.map((row) => ({
      row,
      quantity: (entered[row.id] ?? row.delivered).replace(',', '.'),
    }));
    const valid = wanted.every(({ row, quantity }) => {
      const shape =
        row.unit === 'H'
          ? quantity === '0' || isServiceHours(quantity)
          : /^(?:0|[1-9]\d{0,3})$/.test(quantity);
      return (
        shape &&
        Number(quantity) >= Number(row.delivered) &&
        Number(quantity) <= Number(row.ordered)
      );
    });
    if (!valid) return 'invalid' as const;
    if (wanted.every(({ row, quantity }) => quantity === row.delivered))
      return null;
    const reduced = wanted.filter(
      ({ row, quantity }) => Number(quantity) < Number(row.ordered),
    );
    if (!reduced.length) return 'nothing' as const;
    return reduced.map(({ row, quantity }) => ({
      id: row.id,
      quantity,
      unit: row.unit,
    }));
  }

  protected async submit() {
    if (this.busy() || !this.canCancel()) return;
    const order = this.order();
    const revision = order.revision;
    if (revision === undefined) return;
    const reason = this.reason.value.trim();
    if (!reason || reason.length > maxReason) {
      this.message.set('remainderReasonRequired');
      return;
    }
    const lines = this.lines();
    if (lines === 'invalid' || lines === 'nothing') {
      this.message.set(
        lines === 'invalid' ? 'remainderInvalid' : 'remainderNothing',
      );
      return;
    }
    const key = JSON.stringify([order.id, revision, reason, lines]);
    if (this.retry?.key !== key) this.retry = { key, id: crypto.randomUUID() };
    const signal = this.lifetime.signal;
    this.message.set('busy');
    const result = await cancelOrderRemainder(
      { id: order.id, revision },
      this.retry.id,
      reason,
      lines,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === 'saved') {
      this.retry = null;
      this.message.set(null);
      this.opened.set(false);
      this.saved.emit();
      return;
    }
    if (result.kind !== 'unavailable') this.retry = null;
    this.message.set(failures[result.kind]);
  }
}
