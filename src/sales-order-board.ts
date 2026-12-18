import { Component, computed, effect, inject, signal } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RecordBoard, type BoardView } from './record-board';
import { readBoard, type Board } from './record-file-api';
import { recordTitle } from './record-texts';
import { recordScopeQuery } from './record-links';
import { salesOrdersRoute } from './sales-api';
import {
  salesOrderBoardPath,
  salesOrderCard,
  salesStageIcon,
} from './sales-order-flow';
import { Feedback, PageHeading } from './ui';

type Due = 'all' | 'today' | 'week' | 'month';
const dueDays: Record<Exclude<Due, 'all'>, number> = {
  today: 0,
  week: 7,
  month: 30,
};

/**
 * Order flow (Auftragsdurchlauf): every open customer order in its stage,
 * with the orders at risk or blocked and why. Read-only: a card opens the
 * order file; state changes stay actions on the order (erp4us-ui#520).
 */
@Component({
  selector: 'erp-sales-order-board',
  imports: [
    ActionIcon,
    Feedback,
    HlmButton,
    HlmLabel,
    HlmNativeSelectImports,
    PageHeading,
    RecordBoard,
  ],
  template: `
    <erp-page-heading
      [title]="t()('salesOrderBoard')"
      [crumbs]="crumbs"
      [subtitle]="subtitle()"
    />
    @let state = read();
    @if (problem(); as message) {
      <erp-feedback [message]="t()(message)" />
      @if (message === 'salesOrderBoardUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="retry()">
          <erp-action-icon action="retry" />
          {{ t()('salesOrderBoardRetry') }}
        </button>
      }
    } @else if (state === 'busy') {
      <div class="grid grid-cols-5 gap-3" aria-busy="true">
        @for (column of [1, 2, 3, 4, 5]; track column) {
          <div class="h-64 animate-pulse rounded-lg bg-muted"></div>
        }
      </div>
    } @else if (state !== 'denied' && state !== 'failed') {
      @if (state.incomplete.length || state.truncated) {
        <erp-feedback [message]="notice(state)" />
      }
      <erp-board
        [label]="t()('salesOrderBoard')"
        [columns]="columns()"
        [cards]="cards()"
        [summary]="state.summary"
        [(view)]="view"
      >
        <div filters class="flex items-center gap-2">
          <label hlmLabel for="order-board-due">{{
            t()('salesOrderBoardDue')
          }}</label>
          <hlm-native-select
            selectId="order-board-due"
            size="sm"
            class="min-w-40"
            [value]="due()"
            (valueChange)="due.set($any($event) ?? 'all')"
          >
            @for (option of dueOptions; track option.value) {
              <option hlmNativeSelectOption [value]="option.value">
                {{ t()(option.label) }}
              </option>
            }
          </hlm-native-select>
        </div>
      </erp-board>
    }
  `,
})
export class SalesOrderBoard {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly crumbs = [
    { label: 'salesOrderList' as const, route: salesOrdersRoute },
  ];
  protected readonly view = signal<BoardView>('board');
  protected readonly due = signal<Due>('all');
  protected readonly dueOptions: { value: Due; label: Message }[] = [
    { value: 'all', label: 'salesOrderBoardDueAll' },
    { value: 'today', label: 'salesOrderBoardDueToday' },
    { value: 'week', label: 'salesOrderBoardDueWeek' },
    { value: 'month', label: 'salesOrderBoardDueMonth' },
  ];
  private readonly attempt = signal(0);
  protected readonly read = signal<'busy' | 'denied' | 'failed' | Board>(
    'busy',
  );
  private readonly scope = computed(() => recordScopeQuery(this.api.grant()));

  protected readonly problem = computed((): Message | null => {
    if (!this.api.freshCredential()) return 'salesOrderSignIn';
    if (!this.api.canReadSales()) return 'salesOrderBoardDenied';
    const state = this.read();
    return state === 'denied'
      ? 'salesOrderBoardDenied'
      : state === 'failed'
        ? 'salesOrderBoardUnavailable'
        : null;
  });
  protected readonly subtitle = computed(() => {
    const state = this.read();
    return typeof state === 'object'
      ? this.t()('salesOrderBoardCount').replace(
          '{count}',
          String(state.items.length),
        )
      : undefined;
  });
  protected readonly columns = computed(() => {
    const state = this.read();
    const locale = this.preferences.locale();
    return typeof state === 'object'
      ? state.columns.map((column) => ({
          id: column.id,
          label: recordTitle(locale, { ...column, params: {} }),
          icon: salesStageIcon(column.id),
          count: column.count,
        }))
      : [];
  });
  protected readonly cards = computed(() => {
    const state = this.read();
    const locale = this.preferences.locale();
    const t = this.t();
    const scope = this.scope();
    return typeof state === 'object'
      ? state.items.map((item) => salesOrderCard(item, locale, t, scope))
      : [];
  });

  constructor() {
    effect((onCleanup) => {
      this.attempt();
      const due = this.due();
      const allowed = this.api.freshCredential() && this.api.canReadSales();
      this.api.scopedContext();
      if (!allowed) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.read.set('busy');
      const query = new URLSearchParams();
      if (due !== 'all') {
        const until = new Date();
        until.setDate(until.getDate() + dueDays[due]);
        query.set('due_to', until.toISOString().slice(0, 10));
      }
      const path = query.size
        ? `${salesOrderBoardPath}?${query}`
        : salesOrderBoardPath;
      void readBoard(path, {
        headers: this.api.requestHeaders(),
        signal: controller.signal,
      }).then((result) => {
        if (controller.signal.aborted || !this.api.credentialStillCurrent())
          return;
        this.read.set(
          result.kind === 'ok'
            ? result.value
            : result.kind === 'denied'
              ? 'denied'
              : 'failed',
        );
      });
    });
  }

  protected retry() {
    this.attempt.update((value) => value + 1);
  }
  protected notice(board: Board) {
    const t = this.t();
    return [
      board.incomplete.length
        ? t('recordIncomplete').replace('{parts}', board.incomplete.join(', '))
        : '',
      board.truncated ? t('recordBoardTruncated') : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
}
