import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideClipboardPen,
  LucideFileUp,
  LucideListChecks,
  LucidePackageCheck,
  LucideRotateCcw,
} from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { ArticleApi } from './article-api';
import {
  stockCorrectionGrants,
  stockImportRoute,
} from './master-data-import-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { RecordLayout } from './record-layout';
import { salesOrdersRoute } from './sales-api';
import { readOrderLabels } from './sales-order-labels';
import {
  bookStockCorrection,
  countedPieces,
  previewStockCorrection,
  readStockCorrections,
  stockRevision,
  stockSku,
  type CorrectionLine,
  type CorrectionOutcome,
  type StockCorrection,
} from './stock-correction-api';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { Feedback, PageHeading } from './ui';
import { formatDate, formatInstant } from './values';

type Field = 'sku' | 'revision' | 'counted' | 'reason';
type Preview =
  | { kind: 'idle' | 'checking' | 'denied' | 'refused' | 'unavailable' }
  | { kind: 'ok'; value: CorrectionOutcome; command: string; reason: string };
type History =
  | { kind: 'idle' | 'loading' | 'failed' }
  | { kind: 'ok'; sku: string; items: StockCorrection[] };

const fieldError: Record<Field, Message> = {
  sku: 'stockInvalidSku',
  revision: 'stockInvalidRevision',
  counted: 'stockInvalidCounted',
  reason: 'stockInvalidReason',
};
const cardClass =
  'min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] @container';
const headingClass = 'mt-0 mb-3 text-base font-semibold';
const fieldClass = 'm-0 grid min-w-0 content-start gap-1.5';
const text = () => new FormControl('', { nonNullable: true });

// Stock → Correct stock (erp4us-ui#408): the counted pieces of one article
// against what Inventory expects, the orders that get or give back pieces,
// then one explicit booking guarded by the expected stock.
@Component({
  selector: 'erp-stock-correction',
  host: { class: 'block' },
  imports: [
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    HlmTableImports,
    LucideFileUp,
    LucideListChecks,
    LucidePackageCheck,
    LucideRotateCcw,
    NgTemplateOutlet,
    PageHeading,
    ReactiveFormsModule,
    RecordLayout,
    RouterLink,
    TaskNavigator,
  ],
  template: `
    <erp-page-heading
      [title]="t()('stockCorrectionTitle')"
      [description]="t()('stockCorrectionIntro')"
    />
    <erp-record-layout>
      <erp-task-navigator
        aside
        id="correction-steps"
        [label]="t()('stockCorrectionSteps')"
        [tasks]="tasks()"
        [current]="step()"
        [expanded]="wide()"
      />
      @if (!canRead()) {
        <erp-feedback tone="error" [message]="t()('stockCorrectionDenied')" />
      } @else {
        <section class="${cardClass}" aria-labelledby="count-heading">
          <h2 id="count-heading" class="${headingClass}">
            {{ t()('stockCountHeading') }}
          </h2>
          <form
            class="grid gap-3"
            novalidate
            [formGroup]="form"
            (ngSubmit)="check()"
          >
            <div class="grid gap-3 @xl:grid-cols-3">
              <p class="${fieldClass}">
                <label hlmLabel for="correction-sku">{{ t()('sku') }}</label>
                <input
                  hlmInput
                  id="correction-sku"
                  formControlName="sku"
                  autocomplete="off"
                  maxlength="32"
                  required
                  class="uppercase"
                  [attr.aria-invalid]="invalid('sku') || null"
                  [attr.aria-describedby]="hint('sku')"
                />
                @if (invalid('sku')) {
                  <small id="correction-sku-error" class="text-destructive">{{
                    t()(fieldError.sku)
                  }}</small>
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="correction-revision">{{
                  t()('stockRevision')
                }}</label>
                <input
                  hlmInput
                  id="correction-revision"
                  formControlName="revision"
                  autocomplete="off"
                  maxlength="32"
                  [placeholder]="t()('stockNoRevision')"
                  [attr.aria-invalid]="invalid('revision') || null"
                  [attr.aria-describedby]="hint('revision')"
                />
                @if (invalid('revision')) {
                  <small
                    id="correction-revision-error"
                    class="text-destructive"
                    >{{ t()(fieldError.revision) }}</small
                  >
                }
              </p>
              <p class="${fieldClass}">
                <label hlmLabel for="correction-counted">{{
                  t()('stockCountedPieces')
                }}</label>
                <input
                  hlmInput
                  id="correction-counted"
                  formControlName="counted"
                  inputmode="numeric"
                  autocomplete="off"
                  maxlength="7"
                  required
                  [attr.aria-invalid]="invalid('counted') || null"
                  [attr.aria-describedby]="hint('counted')"
                />
                @if (invalid('counted')) {
                  <small
                    id="correction-counted-error"
                    class="text-destructive"
                    >{{ t()(fieldError.counted) }}</small
                  >
                }
              </p>
            </div>
            <p class="${fieldClass}">
              <label hlmLabel for="correction-reason">{{
                t()('stockReason')
              }}</label>
              <input
                hlmInput
                id="correction-reason"
                formControlName="reason"
                autocomplete="off"
                maxlength="200"
                required
                [attr.aria-invalid]="invalid('reason') || null"
                [attr.aria-describedby]="
                  invalid('reason')
                    ? 'correction-reason-error'
                    : 'correction-reason-hint'
                "
              />
              @if (invalid('reason')) {
                <small id="correction-reason-error" class="text-destructive">{{
                  t()(fieldError.reason)
                }}</small>
              } @else {
                <small
                  id="correction-reason-hint"
                  class="text-muted-foreground"
                  >{{ t()('stockReasonHint') }}</small
                >
              }
            </p>
            <div class="flex flex-wrap items-center gap-3">
              <button
                hlmBtn
                [variant]="preview().kind === 'ok' ? 'outline' : 'default'"
                type="submit"
                [disabled]="preview().kind === 'checking' || busy()"
              >
                <svg lucideListChecks aria-hidden="true"></svg
                >{{
                  t()(
                    preview().kind === 'checking'
                      ? 'stockChecking'
                      : 'stockCheck'
                  )
                }}
              </button>
              @if (canBook()) {
                <a
                  hlmBtn
                  variant="link"
                  class="px-0 no-underline"
                  [routerLink]="stockImportRoute"
                  [queryParams]="scopeQuery()"
                  ><svg lucideFileUp aria-hidden="true"></svg
                  >{{ t()('stockImportLink') }}</a
                >
              }
            </div>
          </form>
        </section>
        @let state = preview();
        @switch (state.kind) {
          @case ('denied') {
            <erp-feedback
              tone="error"
              [message]="t()('stockCorrectionDenied')"
            />
          }
          @case ('refused') {
            <erp-feedback tone="error" [message]="t()('stockRefused')" />
          }
          @case ('unavailable') {
            <erp-feedback tone="error" [message]="t()('stockPreviewFailed')" />
          }
          @case ('ok') {
            @let outcome = booked() ?? state.value;
            <section class="${cardClass}" aria-labelledby="preview-heading">
              <h2
                id="preview-heading"
                class="${headingClass} focus:outline-none"
                tabindex="-1"
                #previewHeading
              >
                {{ t()('stockPreviewHeading') }}:
                <bdi>{{ outcome.sku }}</bdi>
                @if (outcome.revision) {
                  · <bdi>{{ outcome.revision }}</bdi>
                }
              </h2>
              <dl class="m-0 grid grid-cols-2 gap-3 @xl:grid-cols-4">
                <div class="grid gap-0.5">
                  <dt class="text-sm text-muted-foreground">
                    {{ t()('stockExpected') }}
                  </dt>
                  <dd class="m-0 text-lg font-semibold tabular-nums">
                    {{ outcome.expected }} EA
                  </dd>
                </div>
                <div class="grid gap-0.5">
                  <dt class="text-sm text-muted-foreground">
                    {{ t()('stockCounted') }}
                  </dt>
                  <dd class="m-0 text-lg font-semibold tabular-nums">
                    {{ outcome.counted }} EA
                  </dd>
                </div>
                <div class="grid gap-0.5">
                  <dt class="text-sm text-muted-foreground">
                    {{ t()('stockDifference') }}
                  </dt>
                  <dd
                    class="m-0 text-lg font-semibold tabular-nums"
                    [class.text-destructive]="
                      outcome.difference.startsWith('-')
                    "
                  >
                    {{ signed(outcome.difference) }} EA
                  </dd>
                </div>
                <div class="grid gap-0.5">
                  <dt class="text-sm text-muted-foreground">
                    {{ t()('stockAvailableAfter') }}
                  </dt>
                  <dd class="m-0 text-lg font-semibold tabular-nums">
                    {{ outcome.available }} EA
                  </dd>
                </div>
              </dl>
              @if (outcome.allocations.length) {
                <h3 class="mt-4 mb-1 text-sm font-semibold">
                  {{ t()('stockAllocations') }}
                </h3>
                <ng-container
                  *ngTemplateOutlet="
                    orders;
                    context: { $implicit: outcome.allocations }
                  "
                />
              }
              @if (outcome.withdrawals.length) {
                <h3 class="mt-4 mb-1 text-sm font-semibold">
                  {{ t()('stockWithdrawals') }}
                </h3>
                <ng-container
                  *ngTemplateOutlet="
                    orders;
                    context: { $implicit: outcome.withdrawals }
                  "
                />
              }
              <div class="mt-4 grid gap-3">
                @if (booked(); as done) {
                  <erp-feedback tone="success" [message]="bookedNote(done)" />
                  <div>
                    <button
                      hlmBtn
                      variant="outline"
                      type="button"
                      (click)="another()"
                    >
                      <svg lucideRotateCcw aria-hidden="true"></svg
                      >{{ t()('stockAnother') }}
                    </button>
                  </div>
                } @else if (outcome.difference === '0') {
                  <p class="m-0 text-sm">{{ t()('stockNoChange') }}</p>
                } @else if (!canBook()) {
                  <p class="m-0 text-sm">{{ t()('stockBookDenied') }}</p>
                } @else {
                  @if (bookError(); as error) {
                    <erp-feedback tone="error" [message]="t()(error)" />
                  }
                  @if (bookError() !== 'stockChangedSince') {
                    <div>
                      <button
                        hlmBtn
                        type="button"
                        [disabled]="busy()"
                        (click)="book(state)"
                      >
                        <svg lucidePackageCheck aria-hidden="true"></svg
                        >{{ t()(busy() ? 'stockBooking' : 'stockBook') }}
                      </button>
                    </div>
                  }
                }
              </div>
            </section>
          }
        }
        @let past = history();
        @if (past.kind === 'failed') {
          <erp-feedback tone="error" [message]="t()('stockHistoryFailed')" />
        } @else if (past.kind === 'ok') {
          <section class="${cardClass}" aria-labelledby="history-heading">
            <h2 id="history-heading" class="${headingClass}">
              {{ t()('stockHistory') }}: <bdi>{{ past.sku }}</bdi>
            </h2>
            @if (!past.items.length) {
              <p class="m-0 text-sm text-muted-foreground">
                {{ t()('stockHistoryEmpty') }}
              </p>
            } @else {
              <div
                hlmTableContainer
                tabindex="0"
                aria-labelledby="history-heading"
              >
                <table hlmTable>
                  <thead hlmTHead>
                    <tr hlmTr>
                      <th hlmTh scope="col">{{ t()('stockDate') }}</th>
                      <th hlmTh scope="col">{{ t()('stockChange') }}</th>
                      <th hlmTh scope="col">{{ t()('stockReason') }}</th>
                      <th hlmTh scope="col" class="hidden @xl:table-cell">
                        {{ t()('stockOrders') }}
                      </th>
                    </tr>
                  </thead>
                  <tbody hlmTBody>
                    @for (item of past.items; track item.id) {
                      <tr hlmTr>
                        <td hlmTd>{{ instant(item.recordedAt) }}</td>
                        <td hlmTd class="tabular-nums">
                          {{ item.expected }} → {{ item.counted }} EA
                          <span
                            class="text-muted-foreground"
                            [class.text-destructive]="
                              item.difference.startsWith('-')
                            "
                            >({{ signed(item.difference) }})</span
                          >
                          @if (item.revision) {
                            <div class="text-sm text-muted-foreground">
                              {{ item.revision }}
                            </div>
                          }
                        </td>
                        <td hlmTd class="whitespace-normal">
                          {{ item.reason }}
                          <div class="@xl:hidden">
                            <ng-container
                              *ngTemplateOutlet="
                                orders;
                                context: { $implicit: lines(item) }
                              "
                            />
                          </div>
                        </td>
                        <td
                          hlmTd
                          class="hidden whitespace-normal @xl:table-cell"
                        >
                          <ng-container
                            *ngTemplateOutlet="
                              orders;
                              context: { $implicit: lines(item) }
                            "
                          />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        }
      }
    </erp-record-layout>
    <ng-template #orders let-lines>
      @if (lines.length) {
        <ul class="m-0 grid list-none gap-1 p-0 text-sm">
          @for (line of lines; track $index) {
            <li>
              @if (orderLabels().get(line.orderId); as label) {
                <a
                  [routerLink]="[salesOrdersRoute, line.orderId]"
                  [queryParams]="scopeQuery()"
                  >{{ label }}</a
                >
              } @else {
                {{ t()('stockOrderHidden') }}
              }
              · {{ line.quantity }} EA
              @if (line.deliveryDate) {
                · {{ delivery(line.deliveryDate) }}
              }
            </li>
          }
        </ul>
      }
    </ng-template>
  `,
})
export class StockCorrectionPage {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = this.preferences.t;
  protected readonly fieldError = fieldError;
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly stockImportRoute = stockImportRoute;
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  protected readonly form = new FormGroup({
    sku: text(),
    revision: text(),
    counted: text(),
    reason: text(),
  });
  protected readonly preview = signal<Preview>({ kind: 'idle' });
  protected readonly booked = signal<StockCorrection | null>(null);
  protected readonly bookError = signal<Message | null>(null);
  protected readonly busy = signal(false);
  protected readonly history = signal<History>({ kind: 'idle' });
  protected readonly orderLabels = signal<ReadonlyMap<string, string>>(
    new Map(),
  );
  private readonly errors = signal<ReadonlySet<Field>>(new Set());
  private readonly previewHeading =
    viewChild<ElementRef<HTMLElement>>('previewHeading');
  private controller = new AbortController();

  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  protected readonly canRead = computed(() =>
    this.permissions().includes(stockCorrectionGrants.read),
  );
  protected readonly canBook = computed(() =>
    this.permissions().includes(stockCorrectionGrants.write),
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );

  protected readonly step = computed(() =>
    this.preview().kind === 'ok' ? 'book' : 'count',
  );
  protected readonly tasks = computed((): WorkTask[] => {
    const t = this.t();
    const checked = this.preview().kind === 'ok';
    const booked = this.booked();
    return [
      {
        id: 'count',
        label: t('stockStepCount'),
        icon: LucideClipboardPen,
        state: checked ? 'done' : 'open',
      },
      {
        id: 'check',
        label: t('stockStepCheck'),
        icon: LucideListChecks,
        state: checked ? 'done' : 'open',
      },
      {
        id: 'book',
        label: t('stockStepBook'),
        icon: LucidePackageCheck,
        state: booked ? 'done' : 'open',
        ...(booked ? { done: { at: booked.recordedAt } } : {}),
      },
    ];
  });

  constructor() {
    const query = this.route.snapshot.queryParamMap;
    this.form.patchValue({
      sku: (query.get('sku') ?? '').toUpperCase(),
      revision: query.get('revision') ?? '',
    });
    inject(DestroyRef).onDestroy(() => this.controller.abort());
    // A changed count needs a new check; the reason does not.
    for (const name of ['sku', 'revision', 'counted'] as const)
      this.form.controls[name].valueChanges.subscribe(() => {
        if (this.preview().kind !== 'idle' && !this.booked()) this.clear();
      });
    // Another company, organization or session starts over.
    effect(() => {
      this.api.scopedContext();
      const canRead = this.canRead();
      untracked(() => {
        this.restart();
        this.orderLabels.set(new Map());
        this.history.set({ kind: 'idle' });
        const sku = this.form.controls.sku.value;
        if (canRead && stockSku.test(sku)) this.loadHistory(sku);
      });
    });
  }

  protected invalid(field: Field) {
    return this.errors().has(field);
  }

  protected hint(field: Field) {
    return this.invalid(field) ? `correction-${field}-error` : null;
  }

  protected async check() {
    const { sku: typed, revision, counted, reason } = this.form.getRawValue();
    const sku = typed.trim().toUpperCase();
    const errors = new Set<Field>();
    if (!stockSku.test(sku)) errors.add('sku');
    if (revision.trim() && !stockRevision.test(revision.trim()))
      errors.add('revision');
    if (!countedPieces.test(counted.trim())) errors.add('counted');
    if (!reason.trim() || reason.trim().length > 200) errors.add('reason');
    this.errors.set(errors);
    if (errors.size) {
      document.getElementById(`correction-${[...errors][0]}`)?.focus();
      return;
    }
    this.restart();
    const controller = this.controller;
    this.preview.set({ kind: 'checking' });
    const result = await previewStockCorrection(
      sku,
      revision.trim() || null,
      counted.trim(),
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    if (result.kind !== 'ok') {
      this.preview.set({
        kind:
          result.kind === 'refused' || result.kind === 'denied'
            ? result.kind
            : 'unavailable',
      });
      return;
    }
    this.preview.set({
      kind: 'ok',
      value: result.value,
      command: crypto.randomUUID(),
      reason: reason.trim(),
    });
    this.label([...result.value.allocations, ...result.value.withdrawals]);
    this.loadHistory(sku);
    setTimeout(() => this.previewHeading()?.nativeElement.focus());
  }

  protected async book(state: Extract<Preview, { kind: 'ok' }>) {
    if (this.busy() || !this.canBook()) return;
    const controller = this.controller;
    this.busy.set(true);
    this.bookError.set(null);
    const { value } = state;
    const result = await bookStockCorrection(
      {
        command_id: state.command,
        sku: value.sku,
        product_revision: value.revision,
        counted: value.counted,
        expected: value.expected,
        // The reason as typed now; the count stays as checked.
        reason: this.form.controls.reason.value.trim() || state.reason,
      },
      this.api.requestHeaders(),
      controller.signal,
    );
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.booked.set(result.value);
      this.label([...result.value.allocations, ...result.value.withdrawals]);
      this.loadHistory(value.sku);
      return;
    }
    this.bookError.set(
      result.kind === 'conflict' || result.kind === 'missing'
        ? 'stockChangedSince'
        : result.kind === 'invalid'
          ? 'stockNothingToBook'
          : result.kind === 'denied'
            ? 'stockBookDenied'
            : 'stockBookLost',
    );
  }

  protected another() {
    this.restart();
    this.form.reset({ sku: '', revision: '', counted: '', reason: '' });
    this.history.set({ kind: 'idle' });
    document.getElementById('correction-sku')?.focus();
  }

  protected signed(difference: string) {
    return difference.startsWith('-') || difference === '0'
      ? difference.replace('-', '−')
      : `+${difference}`;
  }

  protected instant(at: string) {
    return formatInstant(this.preferences.locale(), at);
  }

  protected delivery(date: string) {
    return this.t()('stockDelivery').replace(
      '{date}',
      formatDate(this.preferences.locale(), date),
    );
  }

  protected bookedNote(correction: StockCorrection) {
    return this.t()('stockBookedOn').replace(
      '{date}',
      this.instant(correction.recordedAt),
    );
  }

  protected lines(item: StockCorrection) {
    return [...item.allocations, ...item.withdrawals];
  }

  private clear() {
    this.controller.abort();
    this.controller = new AbortController();
    this.preview.set({ kind: 'idle' });
    this.bookError.set(null);
    this.busy.set(false);
  }

  private restart() {
    this.clear();
    this.booked.set(null);
  }

  private loadHistory(sku: string) {
    const controller = this.controller;
    const known = this.history();
    if (known.kind !== 'ok' || known.sku !== sku)
      this.history.set({ kind: 'loading' });
    void readStockCorrections(
      sku,
      this.api.requestHeaders(),
      controller.signal,
    ).then((result) => {
      if (controller.signal.aborted) return;
      if (result.kind !== 'ok') {
        this.history.set({ kind: 'failed' });
        return;
      }
      this.history.set({ kind: 'ok', sku, items: result.value });
      this.label(result.value.flatMap((item) => this.lines(item)));
    });
  }

  // Order numbers and customers for the affected Sales orders.
  private label(lines: readonly CorrectionLine[]) {
    const known = this.orderLabels();
    const wanted = lines
      .map((line) => line.orderId)
      .filter((id) => !known.has(id));
    if (!wanted.length) return;
    const controller = this.controller;
    void readOrderLabels(
      wanted,
      this.permissions(),
      this.api.requestHeaders(),
      controller.signal,
    ).then((labels) => {
      if (controller.signal.aborted) return;
      this.orderLabels.update((current) => new Map([...current, ...labels]));
    });
  }
}
