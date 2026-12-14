import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideCheck,
  LucideClipboardList,
  LucideRotateCw,
  LucideSearch,
  LucideX,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  isCountQuantity,
  readCountBasis,
  readStockCounts,
  reconcileStockCount,
  recordStockCount,
  stockCountGrants,
  type CountAdjustment,
  type CountBasis,
  type CountConflict,
  type CountPage,
  type CountWrite,
  type RecordCount,
  type StockCount,
} from './stock-count-api';
import { TableScroll } from './table-scroll';
import { Feedback } from './ui';
import {
  warehouseGrants,
  warehouseItemRevision,
  warehouseText,
  type Location,
  type Warehouse,
  type WarehouseResult,
} from './warehouse-api';

const field = () => new FormControl('', { nonNullable: true });
const countSku = /^[A-Z0-9-]{1,32}(?![\s\S])/;

const readErrors = {
  denied: 'stockCountsDenied',
  missing: 'stockCountsUnavailable',
  failed: 'warehouseReadFailed',
  invalid: 'warehouseInvalid',
  conflict: 'warehouseConflict',
  stale: 'warehouseStale',
  unavailable: 'stockOwnerUnavailable',
} as const satisfies Record<
  Exclude<WarehouseResult<unknown>['kind'], 'ok'>,
  Message
>;

const conflictMessages = {
  stale_snapshot: 'stockCountStale',
  inactive_position: 'stockCountInactive',
  replay_conflict: 'stockCountReplay',
  reservation_conflict: 'stockCountReservationConflict',
  no_discrepancy: 'stockCountNoDiscrepancy',
} as const satisfies Record<CountConflict, Message>;

type Notice = { message: Message; tone: 'neutral' | 'success' | 'error' };

@Component({
  selector: 'erp-stock-count',
  imports: [
    Feedback,
    ReactiveFormsModule,
    TableScroll,
    LucideArrowLeft,
    LucideArrowRight,
    LucideCheck,
    LucideClipboardList,
    LucideRotateCw,
    LucideSearch,
    LucideX,
  ],
  template: `
    <p>{{ t()('stockCountsIntro') }}</p>
    @if (page(); as result) {
      @if (result.kind === 'loading') {
        <p role="status">{{ t()('stockCountsLoading') }}</p>
      } @else if (result.kind === 'ok') {
        @if (result.value.rows.length) {
          <erp-table-scroll labelledBy="stock-count-caption">
            <table class="record-table stock-counts">
              <caption id="stock-count-caption">
                {{
                  t()('stockCountsCaption')
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ t()('stockCountRecordedAt') }}</th>
                  <th scope="col">{{ t()('stockCountBin') }}</th>
                  <th scope="col">{{ t()('stockCountItem') }}</th>
                  <th scope="col" class="number">
                    {{ t()('stockCountExpected') }}
                  </th>
                  <th scope="col" class="number">
                    {{ t()('stockCountObserved') }}
                  </th>
                  <th scope="col" class="number">
                    {{ t()('stockCountVariance') }}
                  </th>
                  <th scope="col">{{ t()('stockCountStatus') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of result.value.rows; track row.count_id) {
                  <tr>
                    <td>
                      <time [attr.datetime]="row.recorded_at">{{
                        time(row.recorded_at)
                      }}</time>
                    </td>
                    <td>{{ binName(row.location_id) }}</td>
                    <td>
                      <bdi>{{ row.sku }}</bdi>
                      · {{ row.revision ?? t()('stockNoRevision') }}
                    </td>
                    <td class="number">{{ row.expected_physical }}</td>
                    <td class="number">{{ row.observed_physical }}</td>
                    <td class="number">{{ signed(row.variance) }}</td>
                    <td>
                      {{ t()(statusLabel[row.status]) }}
                      @if (
                        row.status === 'discrepancy' &&
                        canReconcile() &&
                        !adjusting()
                      ) {
                        <button
                          type="button"
                          class="secondary"
                          [disabled]="busy()"
                          (click)="startAdjustment(row)"
                        >
                          <svg lucideCheck aria-hidden="true"></svg
                          >{{ t()('stockCountAdjust') }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        } @else {
          <p>{{ t()('stockCountsEmpty') }}</p>
        }
        <div class="warehouse-toolbar">
          @if (after()) {
            <button
              type="button"
              class="secondary"
              [disabled]="busy()"
              (click)="readPage(null)"
            >
              <svg lucideArrowLeft aria-hidden="true"></svg
              >{{ t()('stockCountsFirst') }}
            </button>
          }
          @if (result.value.next_after; as next) {
            <button
              type="button"
              class="secondary"
              [disabled]="busy()"
              (click)="readPage(next)"
            >
              <svg lucideArrowRight aria-hidden="true"></svg
              >{{ t()('stockCountsNext') }}
            </button>
          }
          <button
            type="button"
            class="secondary"
            [disabled]="busy()"
            (click)="readPage(after())"
          >
            <svg lucideRotateCw aria-hidden="true"></svg
            >{{ t()('warehouseRefresh') }}
          </button>
        </div>
      } @else {
        <erp-feedback tone="error" [message]="t()(readErrors[result.kind])" />
      }
    }

    @if (adjusting(); as adjust) {
      <section class="warehouse-review" aria-labelledby="stock-count-adjust">
        <h3 id="stock-count-adjust" tabindex="-1" #adjustHeading>
          {{ t()('stockCountAdjustHeading') }}
        </h3>
        <p>
          <bdi>{{ adjust.count.sku }}</bdi> ·
          {{ adjust.count.revision ?? t()('stockNoRevision') }} ·
          {{ binName(adjust.count.location_id) }}
        </p>
        <p>
          {{
            t()('stockCountAdjustNote').replace(
              '{variance}',
              signed(adjust.count.variance)
            )
          }}
        </p>
        @if (adjustment(); as posted) {
          <h4>{{ t()('stockCountAdjustment') }}</h4>
          <dl class="entity-details">
            <dt>{{ t()('stockCountBefore') }}</dt>
            <dd>{{ posted.before.physical }} EA</dd>
            <dt>{{ t()('stockCountDelta') }}</dt>
            <dd>{{ signed(posted.warehouse_delta) }} EA</dd>
            <dt>{{ t()('stockCountAfter') }}</dt>
            <dd>{{ posted.after.physical }} EA</dd>
            <dt>{{ t()('stockCountMovement') }}</dt>
            <dd>
              <code>{{ posted.movement_id }}</code>
            </dd>
          </dl>
          <div class="warehouse-toolbar">
            <button type="button" (click)="closeAdjustment()">
              <svg lucideX aria-hidden="true"></svg>{{ t()('close') }}
            </button>
          </div>
        } @else {
          <label for="stock-count-adjust-reason">{{
            t()('stockCountReason')
          }}</label>
          <input
            id="stock-count-adjust-reason"
            [formControl]="adjustReason"
            maxlength="120"
            autocomplete="off"
            aria-describedby="stock-count-adjust-reason-help"
          />
          <small id="stock-count-adjust-reason-help">{{
            t()('stockCountReasonHelp')
          }}</small>
          <div class="warehouse-toolbar">
            <button
              type="button"
              class="primary"
              [disabled]="busy()"
              (click)="postAdjustment()"
            >
              <svg lucideCheck aria-hidden="true"></svg
              >{{
                t()(
                  adjust.body
                    ? 'stockCountRetryAdjustment'
                    : 'stockCountPostAdjustment'
                )
              }}
            </button>
            <button
              type="button"
              [disabled]="busy()"
              (click)="closeAdjustment()"
            >
              <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
            </button>
          </div>
        }
      </section>
    }

    @if (canRecord()) {
      <details [open]="countOpen()" (toggle)="toggled($event)">
        <summary>
          <svg lucideClipboardList aria-hidden="true"></svg
          >{{ t()('stockCountStart') }}
        </summary>
        @if (result(); as recorded) {
          <h3 id="stock-count-result" tabindex="-1" #resultHeading>
            {{ t()('stockCountResult') }}
          </h3>
          <dl class="entity-details">
            <dt>{{ t()('stockCountBin') }}</dt>
            <dd>{{ binName(recorded.location_id) }}</dd>
            <dt>{{ t()('stockCountItem') }}</dt>
            <dd>
              <bdi>{{ recorded.sku }}</bdi> ·
              {{ recorded.revision ?? t()('stockNoRevision') }}
            </dd>
            <dt>{{ t()('stockCountExpected') }}</dt>
            <dd>{{ recorded.expected_physical }} EA</dd>
            <dt>{{ t()('stockCountObserved') }}</dt>
            <dd>{{ recorded.observed_physical }} EA</dd>
            <dt>{{ t()('stockCountVariance') }}</dt>
            <dd>{{ signed(recorded.variance) }} EA</dd>
            <dt>{{ t()('stockCountStatus') }}</dt>
            <dd>{{ t()(statusLabel[recorded.status]) }}</dd>
          </dl>
          <div class="warehouse-toolbar">
            @if (recorded.status === 'discrepancy' && canReconcile()) {
              <button
                type="button"
                class="primary"
                [disabled]="busy() || !!adjusting()"
                (click)="startAdjustment(recorded)"
              >
                <svg lucideCheck aria-hidden="true"></svg
                >{{ t()('stockCountAdjust') }}
              </button>
            }
            <button type="button" [disabled]="busy()" (click)="newCount()">
              <svg lucideClipboardList aria-hidden="true"></svg
              >{{ t()('stockCountStart') }}
            </button>
          </div>
        } @else if (command(); as body) {
          <section
            class="warehouse-review"
            aria-labelledby="stock-count-review"
          >
            <h3 id="stock-count-review" tabindex="-1" #reviewHeading>
              {{ t()('stockCountReviewHeading') }}
            </h3>
            <dl class="entity-details">
              <dt>{{ t()('stockCountBin') }}</dt>
              <dd>{{ binName(body.location_id) }}</dd>
              <dt>{{ t()('stockCountItem') }}</dt>
              <dd>
                <bdi>{{ body.sku }}</bdi> ·
                {{ body.revision ?? t()('stockNoRevision') }}
              </dd>
              <dt>{{ t()('stockCountObserved') }}</dt>
              <dd>{{ body.observed_physical }} EA</dd>
              <dt>{{ t()('stockCountReason') }}</dt>
              <dd>{{ body.reason }}</dd>
            </dl>
            <p>{{ t()('stockCountReviewNote') }}</p>
            <div class="warehouse-toolbar">
              <button
                type="button"
                class="primary"
                [disabled]="busy()"
                (click)="recordCount()"
              >
                <svg lucideCheck aria-hidden="true"></svg
                >{{ t()(uncertain() ? 'stockCountRetry' : 'stockCountRecord') }}
              </button>
              <button type="button" [disabled]="busy()" (click)="editCount()">
                <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
              </button>
            </div>
          </section>
        } @else {
          <form
            class="warehouse-fields"
            [formGroup]="selection"
            (ngSubmit)="readBasis()"
          >
            <label
              >{{ t()('stockCountBinInput') }}
              <select formControlName="bin" required>
                <option value="">{{ t()('stockCountChooseBin') }}</option>
                @for (bin of activeLocations(); track bin.id) {
                  <option [value]="bin.id">
                    {{ bin.code }} · {{ bin.name }}
                  </option>
                }
              </select>
            </label>
            <label
              >{{ t()('warehouseSku')
              }}<input
                formControlName="sku"
                maxlength="32"
                autocomplete="off"
                required
            /></label>
            <label
              >{{ t()('stockRevision')
              }}<input
                formControlName="revision"
                maxlength="32"
                autocomplete="off"
                [placeholder]="t()('stockNoRevision')"
            /></label>
            <button type="submit" [disabled]="busy()">
              <svg lucideSearch aria-hidden="true"></svg
              >{{ t()('stockCountReadExpected') }}
            </button>
          </form>
          @if (basis(); as read) {
            @if (!read.value.snapshot) {
              <p>{{ t()('stockCountNoSnapshot') }}</p>
            } @else if (expected(read.value); as known) {
              <p>
                {{
                  t()('stockCountExpectedNote')
                    .replace('{physical}', known.physical)
                    .replace('{reserved}', known.reserved)
                }}
              </p>
              <form
                class="warehouse-fields"
                [formGroup]="observation"
                (ngSubmit)="review()"
              >
                <label
                  >{{ t()('stockCountObservedInput')
                  }}<input
                    formControlName="observed"
                    inputmode="numeric"
                    autocomplete="off"
                    required
                    aria-describedby="stock-count-observed-help"
                  />
                  <small id="stock-count-observed-help">{{
                    t()('stockCountObservedHelp')
                  }}</small>
                </label>
                <label
                  >{{ t()('stockCountReason')
                  }}<input
                    formControlName="reason"
                    maxlength="120"
                    autocomplete="off"
                    required
                    aria-describedby="stock-count-reason-help"
                  />
                  <small id="stock-count-reason-help">{{
                    t()('stockCountReasonHelp')
                  }}</small>
                </label>
                <button type="submit" class="primary" [disabled]="busy()">
                  <svg lucideArrowRight aria-hidden="true"></svg
                  >{{ t()('stockCountReview') }}
                </button>
              </form>
            } @else {
              <p>{{ t()('stockCountUnknownPhysical') }}</p>
            }
          }
        }
      </details>
    }
    @if (notice(); as shown) {
      <erp-feedback [tone]="shown.tone" [message]="t()(shown.message)" />
    }
  `,
  styleUrl: './warehouse-workspace.css',
  styles: `
    /* Scroll the count table inside its card instead of breaking words. */
    .stock-counts {
      overflow-wrap: normal;
    }
    .stock-counts :is(th, td) {
      white-space: nowrap;
    }
    .stock-counts td:last-child {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
  `,
})
export class StockCountPanel {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly warehouseId = input.required<string>();
  readonly warehouse = input.required<Warehouse | null>();
  readonly locations = input.required<Location[]>();
  /** Emitted after Inventory posted an adjustment, so stock reads refresh. */
  readonly stockChanged = output<void>();
  protected readonly readErrors = readErrors;
  protected readonly statusLabel = {
    matched: 'stockCountMatched',
    discrepancy: 'stockCountDiscrepancy',
    reconciled: 'stockCountReconciled',
  } as const satisfies Record<StockCount['status'], Message>;

  protected readonly activeLocations = computed(() =>
    this.locations().filter((location) => location.active),
  );
  protected readonly canRecord = computed(
    () =>
      !!this.warehouse()?.active &&
      this.allowed(stockCountGrants.record) &&
      this.allowed(warehouseGrants.stock),
  );
  protected readonly canReconcile = computed(() =>
    this.allowed(stockCountGrants.reconcile),
  );
  private readonly context = computed(() => ({
    scope: this.api.scopedContext(),
    warehouse: this.warehouseId(),
  }));
  private currentContext?: ReturnType<typeof this.context>;
  private lifetime = new AbortController();

  protected readonly page = signal<
    WarehouseResult<CountPage> | { kind: 'loading' } | null
  >(null);
  protected readonly after = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly selection = new FormGroup({
    bin: field(),
    sku: field(),
    revision: field(),
  });
  protected readonly observation = new FormGroup({
    observed: field(),
    reason: field(),
  });
  protected readonly basis = signal<{
    location_id: string;
    value: CountBasis;
  } | null>(null);
  protected readonly countOpen = signal(false);
  protected readonly command = signal<RecordCount | null>(null);
  protected readonly uncertain = signal(false);
  protected readonly result = signal<StockCount | null>(null);
  protected readonly adjusting = signal<{
    count: StockCount;
    body: { movement_id: string; reason: string } | null;
  } | null>(null);
  protected readonly adjustment = signal<CountAdjustment | null>(null);
  protected readonly adjustReason = field();

  private readonly reviewHeading =
    viewChild<ElementRef<HTMLElement>>('reviewHeading');
  private readonly resultHeading =
    viewChild<ElementRef<HTMLElement>>('resultHeading');
  private readonly adjustHeading =
    viewChild<ElementRef<HTMLElement>>('adjustHeading');

  constructor() {
    effect(() => {
      const context = this.context();
      untracked(() => this.enter(context));
    });
    effect(() => this.reviewHeading()?.nativeElement.focus());
    effect(() => this.resultHeading()?.nativeElement.focus());
    effect(() => this.adjustHeading()?.nativeElement.focus());
    this.selection.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.basis.set(null));
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  private allowed(permission: string) {
    return this.api.grant()?.permissions.includes(permission) ?? false;
  }

  private enter(context: ReturnType<typeof this.context>) {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.currentContext = context;
    this.busy.set(false);
    this.notice.set(null);
    this.selection.reset();
    this.observation.reset();
    this.basis.set(null);
    this.command.set(null);
    this.countOpen.set(false);
    this.uncertain.set(false);
    this.result.set(null);
    this.adjusting.set(null);
    this.adjustment.set(null);
    this.page.set(null);
    this.after.set(null);
    if (context.scope && this.allowed(stockCountGrants.read))
      void this.readPage(null);
  }

  private valid(signal: AbortSignal) {
    return (
      !signal.aborted &&
      this.context() === this.currentContext &&
      this.api.credentialStillCurrent()
    );
  }

  private async run(task: (signal: AbortSignal) => Promise<void>) {
    const signal = this.lifetime.signal;
    if (this.busy() || !this.valid(signal)) return;
    this.busy.set(true);
    try {
      await task(signal);
    } finally {
      if (this.valid(signal)) this.busy.set(false);
    }
  }

  protected binName(id: string) {
    const bin = this.locations().find((row) => row.id === id);
    return bin ? `${bin.code} · ${bin.name}` : id;
  }

  protected signed(value: string) {
    return value.startsWith('-') || value === '0' ? value : `+${value}`;
  }

  protected time(value: string) {
    return new Intl.DateTimeFormat(this.preferences.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }

  protected expected(basis: CountBasis) {
    const bucket = basis.stock.buckets.find(
      ({ location_id }) => location_id === basis.stock.location_id,
    );
    return bucket?.physical != null && bucket.reserved != null
      ? { physical: bucket.physical, reserved: bucket.reserved }
      : null;
  }

  protected async readPage(after: string | null) {
    if (!this.allowed(stockCountGrants.read)) return;
    await this.run(async (signal) => {
      this.page.set({ kind: 'loading' });
      const result = await readStockCounts(
        this.warehouseId(),
        after,
        this.api.requestHeaders(),
        signal,
      );
      if (!this.valid(signal)) return;
      this.after.set(after);
      this.page.set(result);
    });
  }

  protected async readBasis() {
    const { bin, sku, revision } = this.selection.getRawValue();
    const item = sku.trim();
    const version = revision.trim();
    if (
      !this.activeLocations().some(({ id }) => id === bin) ||
      !countSku.test(item) ||
      (version && !warehouseItemRevision.test(version))
    ) {
      this.notice.set({ message: 'warehouseInvalid', tone: 'error' });
      return;
    }
    await this.run(async (signal) => {
      this.notice.set(null);
      this.basis.set(null);
      const result = await readCountBasis(
        this.warehouseId(),
        { sku: item, revision: version || null, location_id: bin },
        this.api.requestHeaders(),
        signal,
      );
      if (!this.valid(signal)) return;
      if (result.kind !== 'ok') {
        this.notice.set({
          message:
            result.kind === 'missing'
              ? 'warehouseMissing'
              : readErrors[result.kind],
          tone: 'error',
        });
        return;
      }
      this.observation.reset();
      this.basis.set({ location_id: bin, value: result.value });
    });
  }

  protected review() {
    const read = this.basis();
    const snapshot = read?.value.snapshot;
    const { observed, reason } = this.observation.getRawValue();
    const count = observed.trim();
    if (!read || !snapshot || !this.expected(read.value)) return;
    if (!isCountQuantity(count) || !warehouseText(reason)) {
      this.notice.set({ message: 'stockCountInvalid', tone: 'error' });
      return;
    }
    this.notice.set(null);
    this.uncertain.set(false);
    this.command.set({
      count_id: crypto.randomUUID(),
      location_id: read.location_id,
      sku: read.value.stock.sku,
      revision: read.value.stock.revision,
      unit: 'EA',
      snapshot,
      observed_physical: count,
      reason,
    });
  }

  protected toggled(event: Event) {
    if (event.target instanceof HTMLDetailsElement)
      this.countOpen.set(event.target.open);
  }

  protected editCount() {
    this.command.set(null);
    this.uncertain.set(false);
    this.notice.set(null);
  }

  protected newCount() {
    this.result.set(null);
    this.command.set(null);
    this.basis.set(null);
    this.observation.reset();
    this.notice.set(null);
  }

  private writeNotice(result: Exclude<CountWrite<unknown>, { kind: 'ok' }>) {
    if (result.kind === 'conflict')
      return result.code ? conflictMessages[result.code] : 'warehouseConflict';
    return result.kind === 'missing'
      ? 'warehouseMissing'
      : result.kind === 'denied'
        ? 'stockCountsDenied'
        : result.kind === 'invalid'
          ? 'stockCountInvalid'
          : 'stockCountUncertain';
  }

  protected async recordCount() {
    const body = this.command();
    if (!body || !this.canRecord()) return;
    await this.run(async (signal) => {
      const result = await recordStockCount(
        this.warehouseId(),
        body,
        this.api.requestHeaders(),
        signal,
      );
      if (!this.valid(signal)) return;
      if (result.kind === 'ok') {
        this.uncertain.set(false);
        this.command.set(null);
        this.basis.set(null);
        this.result.set(result.value);
        this.notice.set({
          message: result.created
            ? 'stockCountRecorded'
            : 'stockCountRecordedAgain',
          tone: 'success',
        });
        this.busy.set(false);
        await this.readPage(this.after());
        return;
      }
      const uncertain =
        result.kind === 'failed' || result.kind === 'unavailable';
      this.uncertain.set(uncertain);
      if (!uncertain) {
        this.command.set(null);
        if (result.kind === 'conflict' && result.code === 'stale_snapshot')
          this.basis.set(null);
      }
      this.notice.set({ message: this.writeNotice(result), tone: 'error' });
    });
  }

  protected startAdjustment(count: StockCount) {
    this.adjustment.set(null);
    this.adjustReason.reset();
    this.notice.set(null);
    this.adjusting.set({ count, body: null });
  }

  protected closeAdjustment() {
    this.adjusting.set(null);
    this.adjustment.set(null);
    this.notice.set(null);
  }

  protected async postAdjustment() {
    const adjust = this.adjusting();
    if (!adjust || !this.canReconcile()) return;
    const body = adjust.body ?? {
      movement_id: crypto.randomUUID(),
      reason: this.adjustReason.value,
    };
    if (!warehouseText(body.reason)) {
      this.notice.set({ message: 'stockCountInvalid', tone: 'error' });
      return;
    }
    await this.run(async (signal) => {
      const result = await reconcileStockCount(
        adjust.count,
        body,
        this.api.requestHeaders(),
        signal,
      );
      if (!this.valid(signal)) return;
      if (result.kind === 'ok') {
        this.adjusting.set({ count: adjust.count, body });
        this.adjustment.set(result.value);
        this.notice.set({ message: 'stockCountAdjusted', tone: 'success' });
        if (this.result()?.count_id === adjust.count.count_id)
          this.result.set(null);
        this.stockChanged.emit();
        this.busy.set(false);
        await this.readPage(this.after());
        return;
      }
      const uncertain =
        result.kind === 'failed' || result.kind === 'unavailable';
      // Keep the identical movement for a retry; a refused one starts over.
      this.adjusting.set({
        count: adjust.count,
        body: uncertain ? body : null,
      });
      this.notice.set({ message: this.writeNotice(result), tone: 'error' });
    });
  }
}
