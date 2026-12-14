import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArticleApi, purchaseOrderRead, salesOrderRead } from './article-api';
import type { Message } from './messages';
import type { PartnerRecord } from './partner-api';
import { Preferences } from './preferences';
import {
  purchaseDirectoryRoute,
  readPurchaseDirectory,
} from './purchase-directory-api';
import { recordScopeQuery } from './record-links';
import { salesOrdersRoute } from './sales-api';
import { readSalesDirectory } from './sales-directory-api';
import { Feedback, StatusLabel } from './ui';

const limit = 5;

type Row = {
  id: string;
  label: string;
  detail: string;
  route: string[];
  status?: string;
};
type Group =
  | { kind: 'ready'; rows: Row[]; more: boolean }
  | { kind: 'loading' | 'denied' | 'unavailable' };

/**
 * The partner's latest orders from their owners: Sales orders for a customer
 * and purchase orders for a supplier, each filtered by the owner and shown
 * only with that owner's read grant.
 */
@Component({
  selector: 'erp-partner-related',
  imports: [Feedback, RouterLink, StatusLabel],
  template: `
    <section class="card" [attr.aria-labelledby]="headingId">
      <h2 [id]="headingId">{{ t()('partnerRelated') }}</h2>
      @if (!groups().length) {
        <p>{{ t()('partnerRelatedNone') }}</p>
      }
      @for (group of groups(); track group.id) {
        <h3>{{ t()(group.title) }}</h3>
        @let state = group.state();
        @switch (state.kind) {
          @case ('loading') {
            <erp-feedback [message]="t()('busy')" />
          }
          @case ('denied') {
            <erp-feedback [message]="t()(group.denied)" />
          }
          @case ('unavailable') {
            <erp-feedback
              tone="error"
              [message]="t()('partnerRelatedUnavailable')"
            />
          }
          @case ('ready') {
            @if (state.kind === 'ready' && state.rows.length) {
              <ul role="list">
                @for (row of state.rows; track row.id) {
                  <li>
                    <a [routerLink]="row.route" [queryParams]="scope()">
                      <bdi class="reference">{{ row.label }}</bdi>
                    </a>
                    <span>{{ row.detail }}</span>
                    @if (row.status) {
                      <erp-status-label>{{ row.status }}</erp-status-label>
                    }
                  </li>
                }
              </ul>
              @if (state.more) {
                <p>
                  {{ t()('partnerRelatedMore') }}
                  <a [routerLink]="group.list" [queryParams]="scope()">{{
                    t()(group.title)
                  }}</a>
                </p>
              }
            } @else {
              <p>{{ t()(group.empty) }}</p>
            }
          }
        }
      }
    </section>
  `,
  styles: `
    h3 {
      margin: var(--space-3) 0 var(--space-1);
      font-size: 1rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      padding-block: var(--space-2);
      border-block-end: var(--border-width) solid var(--edge);
    }
    .reference {
      white-space: nowrap;
    }
  `,
})
export class PartnerRelated {
  readonly partner = input.required<PartnerRecord>();
  protected readonly headingId = 'partner-related-heading';
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly scope = computed(() => recordScopeQuery(this.api.grant()));
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  private readonly sales = signal<Group>({ kind: 'loading' });
  private readonly purchases = signal<Group>({ kind: 'loading' });
  private readonly money = computed(
    () =>
      new Intl.NumberFormat(this.preferences.locale(), {
        style: 'currency',
        currency: 'EUR',
      }),
  );
  protected readonly groups = computed(() => {
    const roles = this.partner().roles;
    const groups: {
      id: string;
      title: Message;
      empty: Message;
      denied: Message;
      list: string;
      state: () => Group;
    }[] = [];
    if (roles.includes('customer') && this.has(salesOrderRead))
      groups.push({
        id: 'sales',
        title: 'salesOrders',
        empty: 'partnerRelatedNoSales',
        denied: 'salesReadRequired',
        list: salesOrdersRoute,
        state: this.sales,
      });
    if (roles.includes('supplier') && this.has(purchaseOrderRead))
      groups.push({
        id: 'purchases',
        title: 'purchaseDirectory',
        empty: 'partnerRelatedNoPurchases',
        denied: 'partnerRelatedDenied',
        list: purchaseDirectoryRoute,
        state: this.purchases,
      });
    return groups;
  });

  constructor() {
    effect((onCleanup) => {
      const partner = this.partner();
      this.api.scopedContext();
      if (!this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { signal: abort } = controller;
      const headers = this.api.requestHeaders();
      // Labels follow the language at load time; a language switch needs no reload.
      const t = untracked(this.t);
      if (partner.roles.includes('customer') && this.has(salesOrderRead)) {
        this.sales.set({ kind: 'loading' });
        void readSalesDirectory(headers, abort, {
          field: 'customer_id',
          value: partner.id,
        }).then((result) => {
          if (abort.aborted) return;
          if (result.kind !== 'ready') {
            this.sales.set({
              kind: result.kind === 'denied' ? 'denied' : 'unavailable',
            });
            return;
          }
          const rows = result.page.items.slice(0, limit).map((row): Row => {
            const order = row.order;
            const number = order.orderNumber ?? t('salesUnnumberedDraft');
            const total = row.kind === 'partial-delivery' ? row.total : null;
            return {
              id: `${row.kind}:${order.id}`,
              label: number,
              detail: total ? this.money().format(+total) : '',
              route: [salesOrdersRoute, order.id],
              status: t(
                order.status === 'confirmed'
                  ? 'salesStatusConfirmed'
                  : 'salesStatusDraft',
              ),
            };
          });
          this.sales.set({
            kind: 'ready',
            rows,
            more: result.page.items.length > limit || !!result.page.next,
          });
        });
      }
      if (partner.roles.includes('supplier') && this.has(purchaseOrderRead)) {
        this.purchases.set({ kind: 'loading' });
        void readPurchaseDirectory(
          headers,
          abort,
          { supplier_id: partner.id },
          null,
          limit,
        ).then((result) => {
          if (abort.aborted) return;
          if (result.kind !== 'ready') {
            this.purchases.set({
              kind: result.kind === 'denied' ? 'denied' : 'unavailable',
            });
            return;
          }
          this.purchases.set({
            kind: 'ready',
            more: !!result.nextCursor,
            rows: result.items.map((item) => ({
              id: item.order.purchase_order_id,
              label: item.number ?? t('purchaseDirectoryUnnumbered'),
              detail: this.money().format(+item.order.total),
              route: [
                purchaseDirectoryRoute,
                item.number ?? item.order.purchase_order_id,
              ],
              status: t('purchaseDirectoryIssued'),
            })),
          });
        });
      }
    });
  }
}
