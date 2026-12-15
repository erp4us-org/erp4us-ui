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
import { LucideCalendarCheck, LucideRefreshCw } from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ArticleApi } from './article-api';
import {
  proposeDeliveryDate,
  readOrderDeliveryDate,
  type DeliveryLine,
  type DeliveryProposal,
  type DeliverySource,
} from './delivery-date-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { Values } from './values';

const unknownText: Record<NonNullable<DeliveryLine['unknown']>, Message> = {
  unknown_article: 'deliveryUnknownArticle',
  no_lead_time: 'deliveryNoLeadTime',
  supplier_unavailable: 'deliverySupplierUnavailable',
};

export type DeliveryQuestion =
  | { kind: 'order'; orderId: string; revision?: number }
  | {
      kind: 'lines';
      lines: {
        sku: string;
        name?: string | null;
        revision: string | null;
        quantity: string;
      }[];
    };

/** The earliest delivery date per line and for the whole order, with the
 * reasons (erp4us#714). Asking reserves and orders nothing. For an order the
 * person can take the date over with "Use this date"; the page saves it. */
@Component({
  selector: 'erp-delivery-date-proposal',
  imports: [Feedback, HlmButtonImports, LucideCalendarCheck, LucideRefreshCw],
  template: `
    <section
      class="mt-3 grid min-w-0 justify-items-start gap-3 rounded-md border p-3"
      [attr.aria-labelledby]="headingId"
    >
      <h3 [id]="headingId" class="m-0 text-base font-semibold">
        {{ t()(title()) }}
      </h3>
      <p class="m-0 text-sm text-muted-foreground">
        {{ t()('deliveryReadOnly') }}
      </p>
      @switch (state().kind) {
        @case ('loading') {
          <erp-feedback tone="neutral" [message]="t()('deliveryLoading')" />
        }
        @case ('failed') {
          <erp-feedback tone="error" [message]="t()(failure())" />
          <button hlmBtn variant="outline" type="button" (click)="load()">
            <svg lucideRefreshCw aria-hidden="true"></svg
            >{{ t()('deliveryRetry') }}
          </button>
        }
        @case ('ok') {
          @if (proposal(); as result) {
            <p class="m-0">
              {{ t()('deliveryEarliest') }}:
              @if (result.date; as date) {
                <strong>{{ format().date(date) }}</strong>
              } @else {
                <strong>{{ t()('deliveryUnknown') }}</strong>
                · {{ t()('deliveryUnknownHelp') }}
              }
            </p>
            @if (result.blocked) {
              <erp-feedback tone="neutral" [message]="t()('deliveryBlocked')" />
            }
            <ul
              class="m-0 grid w-full list-none gap-2 p-0"
              [attr.aria-label]="t()('deliveryLines')"
            >
              @for (line of result.lines; track $index) {
                <li class="rounded-md border p-2">
                  <div
                    class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
                  >
                    <span class="min-w-0"
                      >{{ lineName(line) }}
                      <span
                        class="block font-mono text-xs text-muted-foreground"
                        >{{ line.sku
                        }}{{ line.revision ? ' / ' + line.revision : '' }}</span
                      ></span
                    >
                    <span class="tabular-nums"
                      >{{ format().quantity(line.quantity, 'EA') }} ·
                      <strong>{{
                        line.date
                          ? format().date(line.date)
                          : t()('deliveryUnknown')
                      }}</strong></span
                    >
                  </div>
                  <ul
                    class="m-0 mt-1 list-none p-0 text-sm text-muted-foreground"
                  >
                    @if (line.unknown; as why) {
                      <li>{{ t()(unknownText[why]) }}</li>
                    } @else {
                      @for (source of line.sources; track $index) {
                        <li>{{ reason(source) }}</li>
                      }
                    }
                  </ul>
                </li>
              }
            </ul>
            @if (usable(); as date) {
              <button
                hlmBtn
                type="button"
                [disabled]="saving()"
                (click)="use.emit(date)"
              >
                <svg lucideCalendarCheck aria-hidden="true"></svg
                >{{ t()('deliveryUse') }}
              </button>
            }
          }
        }
      }
    </section>
  `,
})
export class DeliveryDateProposal {
  private static next = 0;
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly format = inject(Values).format;
  readonly question = input.required<DeliveryQuestion>();
  // Shown only when the person may change the order's delivery date.
  readonly canUse = input(false);
  readonly saving = input(false);
  readonly use = output<string>();
  protected readonly headingId = `delivery-date-${DeliveryDateProposal.next++}`;
  protected readonly unknownText = unknownText;
  // The article name as the line title, as in the order lines; the owner
  // may answer with the SKU only.
  private readonly askedNames = computed(() => {
    const question = this.question();
    return new Map(
      question.kind === 'lines'
        ? question.lines.flatMap((line) =>
            line.name ? [[line.sku, line.name] as const] : [],
          )
        : [],
    );
  });
  protected lineName(line: { sku: string; name: string | null }) {
    const name = line.name && line.name !== line.sku ? line.name : null;
    return name ?? this.askedNames().get(line.sku) ?? line.sku;
  }
  protected readonly state = signal<
    | { kind: 'loading' }
    | { kind: 'failed'; reason: 'denied' | 'missing' | 'unavailable' }
    | { kind: 'ok'; proposal: DeliveryProposal }
  >({ kind: 'loading' });
  protected readonly title = computed<Message>(() =>
    this.question().kind === 'order' ? 'deliveryPropose' : 'deliveryAsk',
  );
  protected readonly proposal = computed(() => {
    const state = this.state();
    return state.kind === 'ok' ? state.proposal : null;
  });
  protected readonly failure = computed<Message>(() => {
    const state = this.state();
    return state.kind === 'failed' && state.reason === 'denied'
      ? 'deliveryDenied'
      : state.kind === 'failed' && state.reason === 'missing'
        ? 'deliveryMissing'
        : 'deliveryFailed';
  });
  // Only a known date Inventory computed for this order revision.
  protected readonly usable = computed(() => {
    const question = this.question();
    const proposal = this.proposal();
    return this.canUse() &&
      question.kind === 'order' &&
      proposal?.date &&
      !proposal.blocked &&
      (proposal.revision === null || proposal.revision === question.revision)
      ? proposal.date
      : null;
  });
  private controller = new AbortController();

  constructor() {
    effect(() => {
      this.question();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => this.controller.abort());
  }

  protected async load() {
    this.controller.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.state.set({ kind: 'loading' });
    const question = this.question();
    const headers = this.api.requestHeaders();
    const result =
      question.kind === 'order'
        ? await readOrderDeliveryDate(
            question.orderId,
            headers,
            controller.signal,
          )
        : await proposeDeliveryDate(question.lines, headers, controller.signal);
    if (controller.signal.aborted) return;
    this.state.set(
      result.kind === 'ok'
        ? { kind: 'ok', proposal: result.value }
        : { kind: 'failed', reason: result.kind },
    );
  }

  protected reason(source: DeliverySource): string {
    const t = this.t();
    const format = this.format();
    const pieces = format.quantity(source.quantity, 'EA');
    switch (source.source) {
      case 'reserved':
        return t('deliveryFromReserved').replace('{quantity}', pieces);
      case 'stock':
        return t('deliveryFromStock').replace('{quantity}', pieces);
      case 'purchase_order':
        return t(
          source.basis === 'confirmed'
            ? 'deliveryFromPoConfirmed'
            : 'deliveryFromPoExpected',
        )
          .replace('{quantity}', pieces)
          .replace('{order}', source.number ?? t('deliveryPoDraft'))
          .replace('{date}', format.date(source.date));
      case 'new_purchase':
        return t('deliveryFromNewPurchase')
          .replace('{quantity}', pieces)
          .replace('{supplier}', source.supplier)
          .replace('{days}', String(source.leadTimeDays))
          .replace('{date}', format.date(source.date));
    }
  }
}
