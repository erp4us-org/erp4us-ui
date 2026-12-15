import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { LucidePackagePlus, LucideRefreshCw } from '@lucide/angular';
import { observedTime } from './administration-format';
import { ArticleApi } from './article-api';
import type { MeasuredCompletion } from './measured-definition-api';
import {
  postingReadGrant,
  postingWriteGrant,
  postMeasuredRun,
  readExactBalance,
  readPosting,
  type BalanceResult,
  type MeasuredPosting,
  type PostingResult,
} from './measured-posting-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { TableScroll } from './table-scroll';
import { Feedback } from './ui';

const failures = {
  'not-posted': 'measuredPostingNone',
  conflict: 'measuredPostingConflict',
  denied: 'measuredPostingDenied',
  invalid: 'measuredPostingUnverified',
  unverified: 'measuredPostingUnverified',
  unknown: 'measuredPostingUnknown',
} as const satisfies Record<Exclude<PostingResult['kind'], 'ok'>, Message>;

// Posts a recorded measured run to Inventory on explicit request and shows
// the committed posting and the exact KG balances it affects.
@Component({
  selector: 'erp-measured-posting',
  imports: [Feedback, LucidePackagePlus, LucideRefreshCw, TableScroll],
  template: `
    @if (canRead()) {
      <section class="posting" aria-labelledby="measured-posting-title">
        <h3 id="measured-posting-title">{{ t()('measuredPosting') }}</h3>
        @if (posting(); as posted) {
          <p role="status">
            {{ t()('measuredPostingDone') }}
            <time [attr.datetime]="posted.postedAt">{{
              time(posted.postedAt)
            }}</time>
          </p>
          <erp-table-scroll labelledBy="measured-posting-movements">
            <table class="workspace-table posting-table">
              <caption id="measured-posting-movements">
                {{
                  t()('measuredPostingMovements')
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ t()('measuredMaterial') }}</th>
                  <th scope="col">{{ t()('measuredDirection') }}</th>
                  <th scope="col" class="number">
                    {{ t()('measuredRunQuantity') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (movement of posted.movements; track movement.movementId) {
                  <tr>
                    <th scope="row" class="technical">{{ movement.sku }}</th>
                    <td>
                      {{
                        t()(
                          debits().has(movement.sku)
                            ? 'measuredDebit'
                            : 'measuredCredit'
                        )
                      }}
                    </td>
                    <td class="number">{{ movement.quantity }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        } @else if (canPost() && message() === 'measuredPostingNone') {
          <p id="measured-posting-meaning">
            {{ t()('measuredPostingMeaning') }}
          </p>
          <button
            type="button"
            class="primary"
            aria-describedby="measured-posting-meaning"
            [disabled]="busy()"
            (click)="post()"
          >
            <svg lucidePackagePlus aria-hidden="true"></svg
            >{{ t()('measuredPostingPost') }}
          </button>
        }
        <erp-feedback
          [tone]="tone()"
          [message]="message() ? t()(message()!) : ''"
        />
        @if (!posting() && message() === 'measuredPostingUnknown') {
          <button type="button" [disabled]="busy()" (click)="refresh()">
            <svg lucideRefreshCw aria-hidden="true"></svg
            >{{ t()('measuredPostingRefresh') }}
          </button>
        }
        @if (balances().length) {
          <erp-table-scroll labelledBy="measured-balances">
            <table class="workspace-table posting-table">
              <caption id="measured-balances">
                {{
                  t()('measuredBalances')
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ t()('measuredMaterial') }}</th>
                  <th scope="col" class="number">
                    {{ t()('measuredOnHand') }}
                  </th>
                  <th scope="col" class="number">
                    {{ t()('measuredAvailable') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (row of balances(); track row.sku) {
                  <tr>
                    <th scope="row" class="technical">{{ row.sku }}</th>
                    @if (row.result.kind === 'ok') {
                      <td class="number">{{ row.result.value.onHand }} kg</td>
                      <td class="number">
                        {{ row.result.value.available }} kg
                      </td>
                    } @else {
                      <td colspan="2">
                        {{
                          t()(
                            row.result.kind === 'absent'
                              ? 'measuredBalanceAbsent'
                              : 'measuredBalanceUnavailable'
                          )
                        }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
      </section>
    }
  `,
  styles: `
    .posting {
      display: grid;
      gap: var(--space-2);
      justify-items: start;
      margin-block-start: var(--space-3);
    }
    .posting-table {
      overflow-wrap: normal;
    }
    .posting-table :is(th, td) {
      white-space: nowrap;
    }
  `,
})
export class MeasuredPostingPanel {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  readonly completion = input.required<MeasuredCompletion>();
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  protected readonly canRead = computed(() =>
    this.permissions().includes(postingReadGrant),
  );
  protected readonly canPost = computed(
    () => this.canRead() && this.permissions().includes(postingWriteGrant),
  );
  protected readonly posting = signal<MeasuredPosting | null>(null);
  protected readonly message = signal<Message | null>(null);
  protected readonly balances = signal<
    { sku: string; result: BalanceResult }[]
  >([]);
  protected readonly busy = computed(
    () =>
      this.message() === 'measuredPostingLoading' ||
      this.message() === 'measuredPostingPosting',
  );
  protected readonly debits = computed(
    () =>
      new Set(
        this.completion()
          .materials.filter(({ pin }) => pin.role === 'input')
          .map(({ pin }) => pin.sku),
      ),
  );
  protected readonly tone = computed(() => {
    const message = this.message();
    return !message ||
      message === 'measuredPostingNone' ||
      message === 'measuredPostingLoading' ||
      message === 'measuredPostingPosting'
      ? ('neutral' as const)
      : ('error' as const);
  });
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      this.completion();
      this.api.scopedContext();
      const allowed = this.canRead();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.posting.set(null);
        this.balances.set([]);
        this.message.set(null);
        if (allowed) void this.refresh();
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected time(value: string) {
    return observedTime(this.preferences.locale(), Date.parse(value)).label;
  }

  protected async refresh() {
    const signal = this.lifetime.signal;
    this.message.set('measuredPostingLoading');
    const result = await readPosting(
      this.completion(),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.apply(result);
    await this.readBalances(signal);
  }

  protected async post() {
    if (this.busy() || !this.canPost()) return;
    const signal = this.lifetime.signal;
    this.message.set('measuredPostingPosting');
    const result = await postMeasuredRun(
      this.completion(),
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.apply(result);
    if (result.kind === 'ok') await this.readBalances(signal);
  }

  private apply(result: PostingResult) {
    if (result.kind === 'ok') {
      this.posting.set(result.value);
      this.message.set(null);
    } else {
      this.posting.set(null);
      this.message.set(failures[result.kind]);
    }
  }

  private async readBalances(signal: AbortSignal) {
    const completion = this.completion();
    const headers = this.api.requestHeaders();
    const rows = await Promise.all(
      completion.materials.map(async ({ pin }) => ({
        sku: pin.sku,
        result: await readExactBalance(
          completion.warehouseId,
          pin,
          headers,
          signal,
        ),
      })),
    );
    if (!signal.aborted) this.balances.set(rows);
  }
}
