import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideExternalLink,
  LucideRefreshCw,
  LucideTruck,
} from '@lucide/angular';
import {
  dispatchPieces,
  ExecutionCommand,
  ExecutionHttpError,
  ExecutionPreview,
  ownerId,
  ownerIssue,
  ownerRequest,
  record,
} from './execution-preview-api';
import type { LineRef } from './execution-preview-api';
import type { ExecutionMessage } from './execution-preview-messages';
import { shipmentReviewLink } from './record-links';
import { decodeDispatch, salesDispatchPath } from './sales-dispatch-api';
import { Feedback } from './ui';

type DispatchOrder = {
  revision: number;
  pieces: string;
  shipComplete: boolean;
};
type Dispatch = ReturnType<typeof decodeDispatch>;
type RequestDispatch = { expected_revision: number; pieces: string };

function decodeOrder(raw: unknown, ref: LineRef): DispatchOrder {
  const order = record(raw);
  const line = record(order?.['line']);
  const revision = order?.['revision'];
  const pieces = line?.['pieces'];
  if (
    order?.['id'] !== ref.order ||
    order['status'] !== 'confirmed' ||
    !line ||
    line['id'] !== ref.line ||
    line['sku'] !== 'NM-1000' ||
    line['product_revision'] !== 'A' ||
    line['unit'] !== 'EA' ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    revision > 4_294_967_295 ||
    !dispatchPieces(pieces)
  )
    throw new Error('Unverified confirmed order');
  return {
    revision,
    pieces,
    shipComplete: line['shipment_terms'] === 'ship-complete',
  };
}

function decodeDispatchForOrder(
  raw: unknown,
  ref: LineRef,
  order: DispatchOrder,
): Dispatch {
  const dispatch = decodeDispatch(raw, ref);
  if (dispatch.pieces !== order.pieces || dispatch.revision !== order.revision)
    throw new Error('Unverified dispatch');
  return dispatch;
}

function completeHold(raw: unknown, ref: LineRef, order: DispatchOrder) {
  const value = record(raw);
  if (
    !value ||
    value['order_id'] !== ref.order ||
    value['line_id'] !== ref.line ||
    value['sku'] !== 'NM-1000' ||
    value['product_revision'] !== 'A' ||
    value['unit'] !== 'EA' ||
    value['requested'] !== order.pieces
  )
    throw new Error('Unverified reservation');
  return value['reserved'] === order.pieces && value['outstanding'] === '0';
}

@Component({
  selector: 'erp-sales-dispatch',
  imports: [
    HlmInputImports,
    HlmButtonImports,
    Feedback,
    ReactiveFormsModule,
    RouterLink,
    LucideExternalLink,
    LucideRefreshCw,
    LucideTruck,
  ],
  template: `
    @let labels = text();
    <section
      class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]"
      data-testid="dispatch-panel"
      aria-labelledby="dispatch-heading"
    >
      <h3 id="dispatch-heading">{{ labels.dispatch }}</h3>
      <div
        data-testid="dispatch-status"
        [attr.data-dispatch]="dispatch()?.state ?? null"
      >
        <erp-feedback [message]="busy() ? labels.busy : (notice() ?? '')" />
        @if (dispatch(); as saved) {
          <erp-feedback
            [message]="
              saved.state === 'pending'
                ? labels.dispatchPending
                : labels.dispatchShipped
            "
          />
          <p>{{ saved.pieces }} EA · {{ saved.id }}</p>
          @if (saved.state === 'shipped') {
            <p>
              {{ labels.dispatchPosting }}: {{ saved.postingId }} ·
              <time [attr.datetime]="saved.postedAt">{{ saved.postedAt }}</time>
            </p>
          }
        }
      </div>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        @if (reviewLink(); as link) {
          <a
            hlmBtn
            variant="outline"
            [routerLink]="link.path"
            [queryParams]="link.query"
          >
            <svg lucideExternalLink aria-hidden="true"></svg>
            {{ labels.openShipmentReview }}
          </a>
        }
        <button
          hlmBtn
          variant="outline"
          type="button"
          data-testid="dispatch-refresh"
          [disabled]="busy()"
          (click)="refresh()"
        >
          <svg lucideRefreshCw aria-hidden="true"></svg
          >{{ labels.dispatchRefresh }}
        </button>
      </div>
      @if (preview.access()?.dispatch && canSubmit() && order(); as confirmed) {
        <form class="max-w-2xl" (submit)="submit($event)">
          <p>{{ labels.dispatchHelp }} {{ confirmed.pieces }} EA.</p>
          <label for="dispatch-pieces">{{ labels.dispatchPieces }}</label>
          <fieldset [disabled]="busy() || !!pending()">
            <input
              hlmInput
              id="dispatch-pieces"
              data-testid="dispatch-pieces"
              inputmode="numeric"
              maxlength="4"
              autocomplete="off"
              [formControl]="pieces"
              required
            />
          </fieldset>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <button
              hlmBtn
              type="submit"
              data-testid="dispatch-submit"
              [disabled]="busy()"
            >
              <svg lucideTruck aria-hidden="true"></svg
              >{{ pending() ? labels.retry : labels.dispatchSubmit }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
  styles: `
    section {
      overflow-wrap: anywhere;
    }
  `,
})
export class SalesDispatch {
  readonly orderId = input.required<string>();
  readonly lineId = input.required<string>();
  readonly preview = inject(ExecutionPreview);
  readonly text = this.preview.texts;
  readonly pieces = new FormControl('', { nonNullable: true });
  readonly busy = signal(false);
  readonly order = signal<DispatchOrder | null>(null);
  readonly pending = signal<ExecutionCommand<RequestDispatch> | null>(null);
  readonly canSubmit = signal(false);
  private readonly issue = signal<ExecutionMessage | null>(null);
  readonly notice = computed(() => {
    const key = this.issue();
    return key ? this.text()[key] : null;
  });
  private readonly basis = computed(() => {
    const ref = { order: this.orderId(), line: this.lineId() };
    const access = this.preview.access();
    if (!access?.salesRead || !ownerId(ref.order) || !ownerId(ref.line))
      return null;
    const orderPath = `/v1/sales/orders/${ref.order}`;
    return {
      ref,
      access,
      orderPath,
      path: salesDispatchPath(ref),
    };
  });
  readonly dispatch = linkedSignal<
    NonNullable<ReturnType<SalesDispatch['basis']>> | null,
    Dispatch | null
  >({
    source: this.basis,
    computation: () => null,
  });
  protected readonly reviewLink = computed(() => {
    const saved = this.dispatch();
    const basis = this.basis();
    return saved && basis
      ? shipmentReviewLink(basis.ref, saved.id, basis.access.scope)
      : null;
  });
  private current?: {
    basis: NonNullable<ReturnType<SalesDispatch['basis']>>;
    signal: AbortSignal;
  };

  constructor() {
    effect((onCleanup) => {
      const basis = this.basis();
      this.order.set(null);
      this.pending.set(null);
      this.issue.set(null);
      this.busy.set(false);
      this.canSubmit.set(false);
      this.pieces.reset();
      this.current = undefined;
      if (!basis) return;
      const lifetime = new AbortController();
      onCleanup(() => lifetime.abort());
      this.current = { basis, signal: lifetime.signal };
      untracked(() => void this.refresh());
    });
  }

  private active(
    current: typeof this.current,
  ): current is NonNullable<typeof this.current> {
    return (
      !!current &&
      !current.signal.aborted &&
      this.basis() === current.basis &&
      this.preview.credentialStillCurrent()
    );
  }

  async refresh() {
    const current = this.current;
    if (!this.active(current) || this.busy()) return;
    this.busy.set(true);
    this.canSubmit.set(false);
    this.issue.set(null);
    this.order.set(null);
    this.dispatch.set(null);
    const {
      basis: { ref, access, orderPath, path },
      signal,
    } = current;
    try {
      const order = await ownerRequest(
        orderPath,
        access.headers,
        signal,
        (raw) => decodeOrder(raw, ref),
      );
      if (!this.active(current)) return;
      if (!order.shipComplete) {
        this.issue.set('dispatchTermsMissing');
        return;
      }
      this.order.set(order);
      const dispatch = await ownerRequest(path, access.headers, signal, (raw) =>
        decodeDispatchForOrder(raw, ref, order),
      );
      if (!this.active(current)) return;
      this.dispatch.set(dispatch);
      this.pending.set(null);
    } catch (error) {
      if (!this.active(current)) return;
      const issue = ownerIssue(error);
      const order = this.order();
      if (issue === 'absent' && order) {
        const pending = this.pending();
        if (pending && order.revision !== pending.payload.expected_revision) {
          this.issue.set('conflict');
          return;
        }
        if (pending) {
          this.issue.set('uncertain');
          this.canSubmit.set(true);
        } else if (access.dispatch) {
          await this.checkHold(current, order);
        } else {
          this.issue.set('dispatchAbsent');
        }
      } else {
        this.issue.set(issue === 'absent' ? 'conflict' : issue);
      }
    } finally {
      if (this.active(current)) this.busy.set(false);
    }
  }

  private async checkHold(
    current: NonNullable<typeof this.current>,
    order: DispatchOrder,
  ) {
    const {
      basis: { ref, access },
      signal,
    } = current;
    try {
      const held = await ownerRequest(
        `/v1/inventory/reservations/${ref.order}/${ref.line}`,
        access.headers,
        signal,
        (raw) => completeHold(raw, ref, order),
      );
      if (!this.active(current)) return;
      this.issue.set(held ? 'dispatchAbsent' : 'dispatchHoldMissing');
      this.canSubmit.set(held);
    } catch (error) {
      if (!this.active(current)) return;
      const issue = ownerIssue(error);
      this.issue.set(issue === 'absent' ? 'dispatchHoldMissing' : issue);
    }
  }

  async submit(event: Event) {
    event.preventDefault();
    const current = this.current;
    const order = this.order();
    if (
      !this.active(current) ||
      this.busy() ||
      !this.canSubmit() ||
      !order?.shipComplete ||
      !current.basis.access.dispatch
    )
      return;
    const {
      basis: { ref, access, path },
      signal,
    } = current;
    let command = this.pending();
    if (!command) {
      const pieces = this.pieces.value;
      if (!dispatchPieces(pieces)) {
        this.issue.set('dispatchInvalid');
        return;
      }
      command = new ExecutionCommand({
        expected_revision: order.revision,
        pieces,
      });
    }
    this.busy.set(true);
    this.issue.set(null);
    try {
      const dispatch = await ownerRequest(
        path,
        access.headers,
        signal,
        (raw) => decodeDispatchForOrder(raw, ref, order),
        command.body(),
      );
      if (!this.active(current)) return;
      this.dispatch.set(dispatch);
      this.canSubmit.set(false);
      this.pending.set(null);
    } catch (error) {
      if (!this.active(current)) return;
      const issue = ownerIssue(error);
      const wrongQuantity =
        error instanceof ExecutionHttpError &&
        error.code === 'ship_complete_required';
      this.pending.set(issue === 'unavailable' ? command : null);
      this.canSubmit.set(wrongQuantity || issue === 'unavailable');
      this.issue.set(
        wrongQuantity
          ? 'dispatchFullRequired'
          : issue === 'unavailable'
            ? 'uncertain'
            : issue === 'absent'
              ? 'conflict'
              : issue,
      );
    } finally {
      if (this.active(current)) this.busy.set(false);
    }
  }
}
