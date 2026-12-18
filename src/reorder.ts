import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  createReorderDrafts,
  orderPurchasingGrants as grants,
  readReorderProposal,
  type OrderPurchaseOrder,
  type ReorderArticle,
  type ReorderProposal,
  type UnresolvedReason,
} from './order-purchasing-api';
import { Preferences } from './preferences';
import { PriceBreakNote } from './price-break-note';
import { RecordList, type RecordColumn } from './record-list';
import { StockPurchaseOrders } from './stock-purchase-orders';
import { Feedback, ListPanel, PageHeading } from './ui';
import { Values } from './values';

// Reorder to the minimum stock (erp4us#717/#720): the articles below their
// minimum, Procurement's proposal per preferred supplier and, on an explicit
// command, the drafts for stock. Every figure is Procurement's answer.
@Component({
  imports: [
    ActionIcon,
    HlmButtonImports,
    PriceBreakNote,
    Feedback,
    ListPanel,
    PageHeading,
    RecordList,
    StockPurchaseOrders,
  ],
  template: `
    <erp-page-heading
      [title]="t()('reorder')"
      [description]="t()('reorderIntro')"
    />
    @let notice = readMessage();
    @if (notice && notice !== 'busy') {
      <erp-feedback tone="error" [message]="t()(notice)" />
      @if (notice === 'reorderUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="load()">
          <erp-action-icon action="retry" />
          {{ t()('reorderRetry') }}
        </button>
      }
    }
    @if (notice === 'busy' || proposal()) {
      <section
        erpListPanel
        headingId="reorder-articles"
        aria-labelledby="reorder-articles"
        [title]="t()('reorderArticles')"
      >
        @if (proposal(); as current) {
          @if (!current.complete) {
            <p class="m-0">{{ t()('reorderIncomplete') }}</p>
          }
          @if (!current.articles.length) {
            <p class="m-0">{{ t()('reorderNothing') }}</p>
            <p class="m-0 text-sm text-muted-foreground">
              {{ t()('reorderSetMinimum') }}
            </p>
          }
        }
        @if (notice === 'busy' || proposal()?.articles?.length) {
          <erp-record-list
            listId="reorder"
            [caption]="t()('reorderArticles')"
            [hideCaption]="true"
            [columns]="columns()"
            [rows]="proposal()?.articles ?? null"
            [key]="articleKey"
          />
        }
      </section>
    }
    @if (proposal(); as current) {
      @if (current.purchaseOrders.length || current.unresolved.length) {
        <section
          erpListPanel
          class="mt-4"
          headingId="reorder-proposal"
          aria-labelledby="reorder-proposal"
          [title]="t()('reorderProposal')"
        >
          @for (
            order of current.purchaseOrders;
            track order.supplier.id + order.currency
          ) {
            <article
              class="rounded-sm border px-3 py-2"
              [attr.aria-label]="order.supplier.name"
            >
              <h3 class="m-0 text-sm font-semibold">
                <bdi>{{ order.supplier.name }}</bdi>
                <span class="font-mono text-muted-foreground">
                  {{ order.supplier.code }}</span
                >
              </h3>
              <p class="m-0">
                {{ t()('orderPurchasingExpected') }}:
                {{ format().date(order.expectedDate) }} ·
                {{ t()('orderPurchasingTotal') }}:
                {{ format().money(order.total, order.currency) }}
              </p>
              <ul class="my-1 ps-4">
                @for (line of order.lines; track $index) {
                  <li>
                    {{ format().quantity(line.quantity, 'EA') }} × {{ line.sku
                    }}{{ line.version ? ' · ' + line.version.label : '' }} ·
                    {{ line.name }}
                    @if (line.supplierArticleNumber; as number) {
                      ({{ t()('orderPurchasingSupplierNumber') }}
                      <bdi>{{ number }}</bdi>)
                    }
                    ·
                    {{
                      format().unitPrice(
                        line.unitPrice,
                        line.pricePer,
                        'EA',
                        order.currency
                      )
                    }}
                    · {{ t()('orderPurchasingNet') }}
                    {{ format().money(line.net, order.currency) }}
                    <erp-price-break-note
                      [from]="line.priceBreakFrom"
                      [cheaper]="line.cheaperBreak"
                      [quantity]="line.quantity"
                      [net]="line.net"
                      [currency]="order.currency"
                    />
                  </li>
                }
              </ul>
            </article>
          }
          @if (current.unresolved.length) {
            <h3 class="m-0 text-sm font-semibold">
              {{ t()('orderPurchasingUnresolved') }}
            </h3>
            <ul class="m-0 ps-4">
              @for (part of current.unresolved; track $index) {
                <li>
                  {{ part.sku }}
                  @if (part.name) {
                    · {{ part.name }}
                  }
                  · {{ format().quantity(part.missing, 'EA') }}:
                  {{ t()(reasonLabel(part.reason)) }}
                </li>
              }
            </ul>
          }
          @if (current.purchaseOrders.length && canDraft()) {
            <p id="reorder-create-help" class="m-0">
              {{ t()('reorderCreateHelp') }}
            </p>
            <div>
              <button
                hlmBtn
                type="button"
                aria-describedby="reorder-create-help"
                [disabled]="busy()"
                (click)="create()"
              >
                <erp-action-icon action="create" />
                {{ t()('reorderCreate') }}
              </button>
            </div>
          }
        </section>
      }
    }
    <erp-feedback
      [tone]="writeMessage() === 'busy' ? 'neutral' : 'error'"
      [message]="writeMessage() ? t()(writeMessage()!) : ''"
    />
    @if (created().length) {
      <section
        erpListPanel
        class="mt-4"
        headingId="reorder-created"
        aria-labelledby="reorder-created"
        [title]="t()('stockOrdersCreated')"
      >
        <erp-stock-purchase-orders [(orders)]="created" />
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class Reorder {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  protected readonly proposal = signal<ReorderProposal | null>(null);
  protected readonly readMessage = signal<Message | null>('busy');
  protected readonly writeMessage = signal<Message | null>(null);
  protected readonly busy = signal(false);
  protected readonly created = signal<OrderPurchaseOrder[]>([]);
  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  private readonly canRead = computed(() =>
    [grants.read, grants.reservation, grants.article, grants.partner].every(
      (name) => this.permissions().includes(name),
    ),
  );
  protected readonly canDraft = computed(
    () => this.canRead() && this.permissions().includes(grants.draft),
  );
  protected readonly articleKey = (article: ReorderArticle) =>
    `${article.sku}/${article.revision ?? ''}`;
  protected readonly columns = computed((): RecordColumn<ReorderArticle>[] => {
    const t = this.t();
    const { quantity } = this.format();
    const figure = (
      key: keyof ReorderArticle & string,
      label: Message,
    ): RecordColumn<ReorderArticle> => ({
      key,
      label: t(label),
      numeric: true,
      sort: (article) => Number(article[key]),
      value: (article) => quantity(article[key] as string),
    });
    return [
      {
        key: 'article',
        label: t('reorderArticle'),
        header: true,
        value: (article) =>
          `${article.sku}${article.revision ? ` / ${article.revision}` : ''} · ${article.name}`,
      },
      figure('minimum', 'reorderMinimum'),
      figure('available', 'orderPurchasingAvailable'),
      figure('onOrder', 'reorderOnOrder'),
      figure('waiting', 'reorderWaiting'),
      figure('reorder', 'reorderQuantity'),
    ];
  });
  private lifetime = new AbortController();
  // Reused only to repeat the same command after an unconfirmed answer.
  private commandId: string | null = null;

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.canRead();
      untracked(() => {
        this.created.set([]);
        this.writeMessage.set(null);
        void this.load();
      });
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected async load() {
    this.lifetime.abort();
    this.lifetime = new AbortController();
    const signal = this.lifetime.signal;
    this.proposal.set(null);
    if (!this.canRead()) {
      this.readMessage.set('reorderDenied');
      return;
    }
    this.readMessage.set('busy');
    const result = await readReorderProposal(this.api.requestHeaders(), signal);
    if (signal.aborted) return;
    if (result.kind === 'ok') {
      this.proposal.set(result.value);
      this.readMessage.set(null);
    } else
      this.readMessage.set(
        result.kind === 'denied' ? 'reorderDenied' : 'reorderUnavailable',
      );
  }

  protected async create() {
    if (this.busy()) return;
    this.commandId ??= crypto.randomUUID();
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.writeMessage.set('busy');
    const result = await createReorderDrafts(
      this.commandId,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'unknown') {
      this.writeMessage.set('orderPurchasingUnknown');
      return;
    }
    this.commandId = null;
    if (result.kind === 'ok') {
      const drafts = result.value.purchaseOrders;
      this.writeMessage.set(null);
      await this.load();
      this.created.set(drafts);
      return;
    }
    if (result.kind === 'conflict') await this.load();
    this.writeMessage.set(
      result.kind === 'conflict'
        ? 'reorderChanged'
        : result.kind === 'denied'
          ? 'orderPurchasingWriteDenied'
          : 'orderPurchasingInvalid',
    );
  }

  protected reasonLabel(reason: UnresolvedReason): Message {
    return `orderPurchasingReason_${reason}`;
  }
}
