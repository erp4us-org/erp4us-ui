import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideActivity,
  LucidePackage,
  LucideStar,
  LucideTag,
  LucideTruck,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import {
  type OrderFigure,
  type Part,
  purchaseOrderRead,
  readOrders,
  readStock,
  type StockFigure,
  stockDirectoryRead,
} from './article-insights-api';
import { readArticleManagement } from './article-management-api';
import { lifecycleLabels, standardLabels } from './article-pim';
import { Preferences } from './preferences';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { recordScopeQuery } from './record-links';
import { StatusLabel } from './ui';

type ManagementFacts = {
  lifecycle: keyof typeof lifecycleLabels;
  preferred: boolean;
  standardKind: keyof typeof standardLabels;
};

// Key facts of one Article from their owners; each tile needs its own grant.
@Component({
  selector: 'erp-article-facts',
  imports: [
    RouterLink,
    StatusLabel,
    LucideActivity,
    LucidePackage,
    LucideStar,
    LucideTag,
    LucideTruck,
  ],
  template: `
    <ul class="facts" role="list" [attr.aria-label]="t()('articleFacts')">
      @if (management(); as facts) {
        <li>
          <span class="icon"
            ><svg lucideActivity aria-hidden="true"></svg
          ></span>
          <span class="label">{{ t()('pimLifecycle') }}</span>
          <span class="value">
            <erp-status-label [tone]="tone(facts.lifecycle)">{{
              t()(lifecycleLabels[facts.lifecycle])
            }}</erp-status-label>
            @if (facts.preferred) {
              <span class="badge"
                ><svg lucideStar aria-hidden="true"></svg
                >{{ t()('pimPreferred') }}</span
              >
            }
            @if (facts.standardKind !== 'regular') {
              <span class="badge">{{
                t()(standardLabels[facts.standardKind])
              }}</span>
            }
          </span>
        </li>
      }
      @if (showStock()) {
        <li>
          <span class="icon"><svg lucidePackage aria-hidden="true"></svg></span>
          <span class="label">{{ t()('insightAvailable') }}</span>
          <span class="value">
            @switch (stock().state) {
              @case ('known') {
                {{ stockText() }}
              }
              @case ('loading') {
                …
              }
              @default {
                <span class="muted">{{ t()('svcUnknown') }}</span>
              }
            }
          </span>
        </li>
      }
      @if (showOrders()) {
        @let figure = orderFigure();
        <li>
          <span class="icon"><svg lucideTruck aria-hidden="true"></svg></span>
          <span class="label">{{ t()('insightOrdered') }}</span>
          <span class="value">
            @if (figure) {
              @if (figure.orders) {
                <a [routerLink]="purchaseRoute" [queryParams]="scope()"
                  >{{ count(figure.pieces) }}{{ figure.more ? '+' : '' }} EA ·
                  {{ figure.orders }} {{ t()('insightOrders') }}</a
                >
              } @else {
                <span class="muted">0</span>
              }
            } @else {
              <span class="muted">{{
                orders().state === 'loading' ? '…' : t()('svcUnknown')
              }}</span>
            }
          </span>
        </li>
        <li>
          <span class="icon"><svg lucideTag aria-hidden="true"></svg></span>
          <span class="label">{{ t()('insightLastPrice') }}</span>
          <span class="value">
            @if (figure?.lastPrice; as price) {
              {{ money(price.amount, price.currency) }}
              @if (price.number) {
                <small class="muted">{{ price.number }}</small>
              }
            } @else {
              <span class="muted">—</span>
            }
          </span>
        </li>
      }
    </ul>
  `,
  styles: `
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
      gap: var(--space-3);
      margin: 0 0 var(--content-gap);
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: auto 1fr;
      grid-template-rows: auto auto;
      column-gap: var(--space-3);
      align-items: center;
      padding: var(--space-3) var(--space-4);
      border: var(--border-width) solid var(--edge);
      border-radius: var(--radius);
      background: var(--surface);
    }
    .icon {
      grid-row: span 2;
      display: grid;
      place-items: center;
      inline-size: 2.25rem;
      block-size: 2.25rem;
      border-radius: var(--radius-sm);
      color: var(--accent);
      background: var(--accent-soft);
    }
    .label {
      color: var(--muted);
      font-size: 0.8rem;
    }
    .value {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-2);
      font-weight: 600;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--accent);
    }
    .badge svg {
      inline-size: 0.9rem;
      block-size: 0.9rem;
    }
    .muted {
      color: var(--muted);
      font-weight: 400;
    }
  `,
})
export class ArticleFacts {
  readonly articleId = input.required<string>();
  readonly sku = input.required<string>();
  // A new Article revision (rename, lifecycle or policy change) reloads the facts.
  readonly revision = input<number>(0);
  protected readonly t = inject(Preferences).t;
  private readonly locale = inject(Preferences).locale;
  private readonly api = inject(ArticleApi);
  protected readonly lifecycleLabels = lifecycleLabels;
  protected readonly standardLabels = standardLabels;
  protected readonly purchaseRoute = purchaseDirectoryRoute;
  protected readonly scope = computed(() => recordScopeQuery(this.api.grant()));
  protected readonly showStock = computed(
    () => this.api.grant()?.permissions.includes(stockDirectoryRead) ?? false,
  );
  protected readonly showOrders = computed(
    () => this.api.grant()?.permissions.includes(purchaseOrderRead) ?? false,
  );
  protected readonly management = signal<ManagementFacts | null>(null);
  protected readonly stock = signal<Part<StockFigure>>({ state: 'loading' });
  protected readonly orders = signal<Part<OrderFigure>>({ state: 'loading' });
  protected readonly orderFigure = computed(() => {
    const part = this.orders();
    return part.state === 'known' ? part.value : null;
  });
  protected readonly stockText = computed(() => {
    const part = this.stock();
    if (part.state !== 'known') return '';
    const { available, warehouses } = part.value;
    return `${this.count(available)} EA${warehouses > 1 ? ` · ${warehouses} ${this.t()('insightWarehousesShort')}` : ''}`;
  });

  constructor() {
    effect((onCleanup) => {
      const id = this.articleId();
      const sku = this.sku();
      this.revision();
      const stockAllowed = this.showStock();
      const ordersAllowed = this.showOrders();
      const context = this.api.scopedContext();
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const current = () =>
        !controller.signal.aborted &&
        context === this.api.scopedContext() &&
        this.api.credentialStillCurrent();
      const headers = this.api.requestHeaders();
      this.management.set(null);
      this.stock.set({ state: 'loading' });
      this.orders.set({ state: 'loading' });
      if (this.api.canSearchArticles())
        void readArticleManagement(id, headers, controller.signal).then(
          (read) => {
            if (current() && read.kind === 'ready')
              this.management.set({
                lifecycle: read.value.lifecycle,
                preferred: read.value.preferred,
                standardKind: read.value.standardKind,
              });
          },
        );
      if (stockAllowed)
        void readStock([sku], headers, controller.signal).then((map) => {
          if (current())
            this.stock.set(map.get(sku) ?? { state: 'unavailable' });
        });
      if (ordersAllowed)
        void readOrders(sku, headers, controller.signal)
          .catch(() => ({ state: 'unavailable' }) as const)
          .then((part) => {
            if (current()) this.orders.set(part);
          });
    });
  }

  protected tone(lifecycle: ManagementFacts['lifecycle']) {
    return lifecycle === 'active'
      ? ('success' as const)
      : lifecycle === 'blocked' || lifecycle === 'obsolete'
        ? ('error' as const)
        : lifecycle === 'phase_out'
          ? ('warning' as const)
          : ('neutral' as const);
  }

  protected count(value: number) {
    return new Intl.NumberFormat(this.locale()).format(value);
  }

  protected money(amount: string, currency: string) {
    const value = Number(amount);
    return Number.isFinite(value)
      ? new Intl.NumberFormat(this.locale(), {
          style: 'currency',
          currency,
        }).format(value)
      : `${currency} ${amount}`;
  }
}
