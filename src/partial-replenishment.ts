import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCheck,
  LucideClipboardCheck,
  LucideRefreshCw,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { positivePieces } from './order-admission-api';
import type { PartialOrderLine } from './partial-order-api';
import {
  decodeReplenishment,
  receiptJournalFragment,
  transferPath,
  type ReplenishmentCommand,
} from './partial-replenishment-api';
import { PartialWarehousePicker } from './partial-warehouse-picker';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { Feedback } from './ui';
import {
  decodeMovementAck,
  decodeStock,
  readWarehouseLayout,
  warehouseGrants,
  warehouseRequest,
  warehouseRoute,
  warehousesPath,
  type Warehouse,
} from './warehouse-api';

type Review = {
  source: Warehouse;
  destination: Warehouse;
  sourceLabel: string;
  destinationLabel: string;
  command: ReplenishmentCommand;
};
type Receipt = NonNullable<ReturnType<typeof decodeReplenishment>>;

@Component({
  selector: 'erp-partial-replenishment',
  imports: [
    Feedback,
    LucideArrowLeft,
    LucideCheck,
    LucideClipboardCheck,
    LucideRefreshCw,
    LucideX,
    PartialWarehousePicker,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './partial-replenishment.html',
  styleUrl: './partial-fulfillment.css',
})
export class PartialReplenishment {
  readonly destinationId = input.required<string>();
  readonly line = input.required<PartialOrderLine>();
  readonly backordered = input.required<string>();
  readonly reference = input.required<string>();
  readonly closed = output<void>();
  readonly recorded = output<string>();
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly warehouseRoute = warehouseRoute;
  protected readonly receiptFragment = receiptJournalFragment;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly lifetime = new AbortController();
  private readonly reviewHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('receiptReview');
  private readonly receiptHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('postedReceipt');
  private readonly formHeading =
    viewChild<ElementRef<HTMLHeadingElement>>('receiptForm');
  private readonly access = computed(() => {
    const grant = this.api.grant();
    return this.api.credentialStillCurrent() &&
      grant &&
      [
        warehouseGrants.layout,
        warehouseGrants.stock,
        warehouseGrants.transfer,
        warehouseGrants.journal,
      ].every((permission) => grant.permissions.includes(permission))
      ? {
          scope: this.api.scopedContext(),
          headers: this.api.requestHeaders(),
          actor: this.api.actorId(),
        }
      : null;
  });
  protected readonly headers = computed(() => this.access()?.headers ?? {});
  protected readonly source = signal<Warehouse | null>(null);
  protected readonly busy = signal(false);
  protected readonly review = signal<Review | null>(null);
  protected readonly uncertain = signal(false);
  protected readonly notice = signal<Message | null>(null);
  protected readonly receipt = signal<Receipt | null>(null);
  protected readonly transferForm = new FormGroup({
    sourceBin: new FormControl('', { nonNullable: true }),
    destinationBin: new FormControl('', { nonNullable: true }),
    pieces: new FormControl('', { nonNullable: true }),
  });
  protected readonly layouts = resource({
    params: () => {
      const source = this.source();
      const access = this.access();
      return source && access
        ? {
            source: source.id,
            destination: this.destinationId(),
            headers: access.headers,
          }
        : undefined;
    },
    loader: async ({ params, abortSignal }) => {
      const [source, destination] = await Promise.all([
        readWarehouseLayout(params.source, params.headers, abortSignal),
        readWarehouseLayout(params.destination, params.headers, abortSignal),
      ]);
      if (source.kind === 'denied' || destination.kind === 'denied')
        return { kind: 'denied' } as const;
      if (source.kind === 'stale' || destination.kind === 'stale')
        return { kind: 'stale' } as const;
      if (
        source.kind !== 'ok' ||
        destination.kind !== 'ok' ||
        !source.value.warehouse.active ||
        !destination.value.warehouse.active
      )
        return { kind: 'unavailable' } as const;
      return {
        kind: 'ok',
        source: {
          ...source.value,
          locations: source.value.locations.filter(({ active }) => active),
        },
        destination: {
          ...destination.value,
          locations: destination.value.locations.filter(({ active }) => active),
        },
      } as const;
    },
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(() =>
      this.transferForm.controls.pieces.setValue(this.backordered()),
    );
    effect(() => this.formHeading()?.nativeElement.focus());
    effect(() => this.reviewHeading()?.nativeElement.focus());
    effect(() => this.receiptHeading()?.nativeElement.focus());
  }

  protected select(source: Warehouse | null) {
    this.transferForm.controls.sourceBin.reset();
    this.transferForm.controls.destinationBin.reset();
    this.notice.set(null);
    this.source.set(source);
  }

  protected reloadLayouts() {
    this.transferForm.controls.sourceBin.reset();
    this.transferForm.controls.destinationBin.reset();
    this.layouts.reload();
  }

  protected cancelReview() {
    if (!this.busy() && !this.uncertain()) this.review.set(null);
  }

  protected close() {
    if (!this.busy() && !this.uncertain()) this.closed.emit();
  }

  protected prepare() {
    const layout = this.layouts.value();
    const {
      sourceBin,
      destinationBin,
      pieces: quantity,
    } = this.transferForm.getRawValue();
    if (layout?.kind !== 'ok' || this.layouts.isLoading() || this.review())
      return;
    const from = layout.source.locations.find(({ id }) => id === sourceBin);
    const to = layout.destination.locations.find(
      ({ id }) => id === destinationBin,
    );
    if (
      !from ||
      !to ||
      !positivePieces(quantity) ||
      Number(quantity) > Number(this.backordered())
    ) {
      this.notice.set('partialInvalidTransfer');
      return;
    }
    return this.run(async (headers, signal, valid) => {
      const source = layout.source.warehouse;
      const destination = layout.destination.warehouse;
      const line = this.line();
      const query = {
        sku: line.sku,
        revision: line.product_revision,
        location_id: from.id,
      };
      const params = new URLSearchParams(query);
      const stock = await warehouseRequest(
        `${warehousesPath}/${source.id}/stock?${params}`,
        headers,
        signal,
        (raw) => decodeStock(raw, source.id, query),
      );
      if (!valid()) return;
      if (
        stock.kind !== 'ok' ||
        !stock.value.total ||
        stock.value.total.physical === null ||
        Number(stock.value.total.available) < Number(quantity)
      ) {
        this.notice.set(
          stock.kind === 'denied' ? 'stockDenied' : 'warehouseMoveEvidence',
        );
        return;
      }
      this.notice.set(null);
      this.review.set({
        source,
        destination,
        sourceLabel: `${source.code} · ${from.code} · ${from.name}`,
        destinationLabel: `${destination.code} · ${to.code} · ${to.name}`,
        command: {
          movement_id: crypto.randomUUID(),
          source_location_id: from.id,
          destination_location_id: to.id,
          expected_revision: source.revision,
          destination_warehouse_id: destination.id,
          destination_expected_revision: destination.revision,
          sku: line.sku,
          revision: line.product_revision,
          unit: line.unit,
          quantity,
          business_reference: this.reference(),
        },
      });
    });
  }

  protected settle(write: boolean) {
    const review = this.review();
    if (!review) return;
    return this.run(async (headers, signal, valid) => {
      const command = review.command;
      const sent = write
        ? await warehouseRequest(
            transferPath(review.source.id),
            headers,
            signal,
            (raw) =>
              decodeMovementAck(raw) === command.movement_id
                ? command.movement_id
                : null,
            { method: 'POST', body: command },
          )
        : null;
      if (!valid()) return;
      const recorded = await warehouseRequest(
        `${transferPath(review.destination.id)}/${command.movement_id}`,
        headers,
        signal,
        (raw) =>
          decodeReplenishment(
            raw,
            review.source.id,
            command,
            this.access()?.actor,
          ),
      );
      if (!valid()) return;
      if (recorded.kind === 'ok') {
        this.review.set(null);
        this.uncertain.set(false);
        this.notice.set(null);
        this.receipt.set(recorded.value);
        this.recorded.emit(recorded.value.movement_id);
        return;
      }
      const rejected =
        sent?.kind === 'denied' ||
        sent?.kind === 'invalid' ||
        sent?.kind === 'conflict' ||
        sent?.kind === 'missing';
      if (rejected && !this.uncertain()) {
        this.review.set(null);
        this.reloadLayouts();
      } else {
        this.uncertain.set(true);
      }
      this.notice.set(
        sent?.kind === 'denied' || recorded.kind === 'denied'
          ? 'stockDenied'
          : this.uncertain()
            ? 'admissionUncertain'
            : 'partialStale',
      );
    });
  }

  private async run(
    task: (
      headers: Record<string, string>,
      signal: AbortSignal,
      valid: () => boolean,
    ) => Promise<void>,
  ) {
    const access = this.access();
    const signal = this.lifetime.signal;
    const valid = () =>
      !signal.aborted &&
      this.access() === access &&
      this.api.credentialStillCurrent();
    if (!access || !valid() || this.busy()) return;
    this.busy.set(true);
    try {
      await task(access.headers, signal, valid);
    } finally {
      if (valid()) this.busy.set(false);
    }
  }
}
