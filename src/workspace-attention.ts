import {
  Component,
  computed,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmItemImports } from '@spartan-ng/helm/item';
import { ActionIcon, type ActionName } from './action-icon';
import { systemRoute } from './administration-routes';
import { ApplicationHealth } from './application-health';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import {
  orderPurchasingGrants,
  readReorderProposal,
  reorderRoute,
} from './order-purchasing-api';
import { ownerRead, type OwnerRead } from './owner-client';
import { Preferences } from './preferences';
import { Feedback } from './ui';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { PurchaseOrderChanges } from './purchase-order-changes';
import { recordScopeQuery } from './record-links';
import {
  listQuotations,
  quotationExpiringSoon,
  quotationGrants,
  salesQuotationsRoute,
} from './sales-quotation-api';
import {
  countOverdueInvoices,
  invoiceGrants,
  salesInvoicesRoute,
} from './sales-invoice-api';
import { pendingUpdates, ServiceReleases } from './service-releases-api';
import type { TaskSource } from './workspace-tasks-api';
import { WorkspaceTasksFeed } from './workspace-tasks';
import { inboundMailRoute } from './mail-api';
import {
  mailWorkGrants,
  readMailWork,
  type MailCount,
  type MailPurpose,
} from './mail-work-api';
import {
  readSupplierInvoiceAttention,
  supplierInvoiceGrants,
  supplierInvoicesRoute,
} from './supplier-invoice-api';

/** The task-list source that lists a Today count's items one by one. */
function todaySource(key: string): TaskSource | null {
  if (key === 'overdue' || key === 'unconfirmed') return 'purchase-orders';
  if (key.startsWith('supplier-invoice')) return 'supplier-invoices';
  if (key === 'invoices') return 'sales-invoices';
  if (key.startsWith('mail-')) return 'mail';
  return null;
}

/** One count that needs attention, linked to the list that shows it. */
export type TodayItem = {
  key: string;
  icon: ActionName;
  count: number;
  label: Message;
  tone: 'error' | 'warning' | 'info';
  route: string;
  query: Record<string, string>;
  /** A short addition, such as how many of them have high priority. */
  note?: { label: Message; count: number };
};
type Source =
  | 'purchasing'
  | 'supplierInvoices'
  | 'reorder'
  | 'quotations'
  | 'invoices'
  | 'mail';
type Read = OwnerRead<TodayItem[]>;

const views = ['overdue', 'unconfirmed'] as const;
// Sales lists quotations by ID only: a count needs every page.
const quotationPages = 8;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Only known owner filters can become links. An incomplete read is not zero.
function decodePurchasing(body: unknown): Record<string, number> | null {
  if (
    !object(body) ||
    !Array.isArray(body['items']) ||
    body['items'].length !== views.length
  )
    return null;
  const counts: Record<string, number> = {};
  for (const [index, view] of views.entries()) {
    const item: unknown = body['items'][index];
    if (!object(item) || item['key'] !== `${view}_purchase_orders`) return null;
    const { count, filter } = item;
    if (
      typeof count !== 'number' ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !object(filter) ||
      filter[view] !== true ||
      Object.keys(filter).length !== 1
    )
      return null;
    counts[view] = count;
  }
  return counts;
}

@Component({
  selector: 'erp-workspace-attention',
  imports: [
    RouterLink,
    ActionIcon,
    Feedback,
    HlmButton,
    HlmCard,
    HlmItemImports,
  ],
  template: `
    @let today = shown();
    @if (
      feed.enabled() &&
      (today.items.length || today.loading || today.failed || today.quiet)
    ) {
      <section aria-labelledby="today-title">
        <h2 id="today-title" class="mb-2 text-lg font-semibold">
          {{ t()('attentionToday') }}
        </h2>
        @if (today.items.length) {
          <ul
            hlmCard
            hlmItemGroup
            class="gap-0 overflow-hidden border p-0 ring-0"
          >
            @for (item of today.items; track item.key) {
              <li class="flex flex-col">
                @if (!$first) {
                  <hlm-item-separator />
                }
                <a
                  hlmItem
                  size="sm"
                  class="rounded-none px-3 py-2 text-foreground no-underline"
                  [routerLink]="item.route"
                  [queryParams]="item.query"
                >
                  <span hlmItemMedia
                    ><erp-action-icon
                      [class]="tones[item.tone]"
                      [action]="item.icon"
                  /></span>
                  <div hlmItemContent class="flex-row items-baseline gap-3">
                    <strong
                      class="min-w-8 text-end text-lg tabular-nums"
                      [class]="tones[item.tone]"
                      >{{ item.count.toLocaleString(locale()) }}</strong
                    >
                    <span hlmItemTitle class="font-semibold">{{
                      t()(item.label)
                    }}</span>
                    @if (item.note; as note) {
                      <span
                        class="text-sm font-medium"
                        [class]="tones[item.tone]"
                        >{{
                          t()(note.label).replace(
                            '{count}',
                            note.count.toLocaleString(locale())
                          )
                        }}</span
                      >
                    }
                  </div>
                  <span hlmItemActions class="text-primary"
                    ><erp-action-icon action="next"
                  /></span>
                </a>
              </li>
            }
          </ul>
        } @else if (today.loading) {
          <erp-feedback [message]="t()('busy')" />
        } @else if (today.quiet) {
          <erp-feedback [message]="t()('attentionNothing')" />
        }
        @if (today.failed && !today.loading) {
          <erp-feedback tone="error" [message]="t()('attentionFailed')" />
          <button
            hlmBtn
            variant="outline"
            size="sm"
            type="button"
            (click)="feed.retry.update(increment)"
          >
            <erp-action-icon action="retry" />{{ t()('attentionRetry') }}
          </button>
        }
      </section>
    }
  `,
  styles: `
    a {
      --action-icon-size: 1.15rem;
      overflow-wrap: anywhere;
    }
  `,
})
export class WorkspaceAttention {
  private readonly tasks = inject(WorkspaceTasksFeed);
  /** Today without the counts "Meine Aufgaben" already lists item by item
   * (erp4us#826): one place per piece of work. A source the task list could
   * not read completely keeps its count. */
  protected readonly shown = computed(() => {
    const today = this.feed.today();
    const covered = this.tasks.covered();
    if (!covered.size) return today;
    const items = today.items.filter((item) => {
      const source = todaySource(item.key);
      return !source || !covered.has(source);
    });
    // "Nothing today" next to a task list would contradict it.
    return { ...today, items, quiet: false };
  });
  protected readonly tones = {
    error: 'text-destructive',
    warning: 'text-warning',
    info: 'text-primary',
  } as const;
  protected readonly feed = inject(WorkspaceAttentionFeed);
  private readonly preferences = inject(Preferences);
  protected readonly locale = this.preferences.locale;
  protected readonly t = this.preferences.t;
  protected readonly increment = (n: number) => n + 1;

  constructor() {
    this.feed.watch(() => true);
  }
}

/** Home and the open search share one scoped read per area, including
 * refreshes. Each area is read only with the grants its list needs. */
@Injectable({ providedIn: 'root' })
export class WorkspaceAttentionFeed {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly changes = inject(PurchaseOrderChanges);
  private readonly health = inject(ApplicationHealth);
  private readonly releases = inject(ServiceReleases);
  private readonly readers = signal(0);
  // Another reader (the open search) must not start a second read.
  private readonly visible = computed(() => this.readers() > 0);
  readonly retry = signal(0);
  private readonly has = (...names: string[]) => {
    const granted = this.api.grant()?.permissions ?? [];
    return names.every((name) => granted.includes(name));
  };
  readonly request = computed(() => {
    if (!this.visible() || !this.api.freshCredential()) return null;
    const query = recordScopeQuery(this.api.grant());
    return query
      ? {
          context: this.api.scopedContext(),
          query,
          attempt: this.retry(),
          revision: this.changes.revision(),
        }
      : null;
  });
  private readonly sources = computed(() => {
    // Sales first, then purchasing, stock and administration.
    const sources: Source[] = [];
    if (this.has(invoiceGrants.read)) sources.push('invoices');
    if (this.has(quotationGrants.read)) sources.push('quotations');
    if (
      this.api.canReadPurchaseOrders() &&
      this.identity.available()?.workspaceAttention
    )
      sources.push('purchasing');
    if (this.has(supplierInvoiceGrants.read)) sources.push('supplierInvoices');
    if (
      this.has(
        orderPurchasingGrants.read,
        orderPurchasingGrants.reservation,
        orderPurchasingGrants.article,
        orderPurchasingGrants.partner,
      )
    )
      sources.push('reorder');
    if (this.has(mailWorkGrants.process)) sources.push('mail');
    return sources;
  });
  private readonly reads = signal<{
    request: ReturnType<WorkspaceAttentionFeed['request']>;
    results: Partial<Record<Source, Read>>;
  }>({ request: null, results: {} });

  /** Whether this account can see any area of Today in this scope. */
  readonly enabled = computed(
    () =>
      !!this.request() &&
      (this.sources().length > 0 ||
        this.health.allowed() ||
        this.releases.allowed()),
  );

  readonly today = computed(() => {
    const request = this.request();
    if (!request)
      return { items: [], loading: false, failed: false, quiet: false };
    const reads = this.reads();
    const results = reads.request === request ? reads.results : {};
    const items: TodayItem[] = [];
    let loading = false;
    let failed = false;
    let denied = false;
    for (const source of this.sources()) {
      const read = results[source];
      if (!read) loading = true;
      else if (read.kind === 'ok') items.push(...read.value);
      // A denied area stays out of Today; its list explains access.
      else if (read.kind === 'denied') denied = true;
      else failed = true;
    }
    items.push(...this.administration());
    // "Nothing" needs every area's answer; a denied one is not zero.
    const quiet = !loading && !failed && !denied;
    return { items, loading, failed, quiet };
  });

  private readonly administration = computed((): TodayItem[] => {
    const items: TodayItem[] = [];
    const health = this.health.state();
    if (health.kind === 'observed') {
      const count = health.report.application_checks.filter(
        (check) => check.readiness !== 'ready',
      ).length;
      if (count)
        items.push({
          key: 'checks',
          icon: 'warning',
          count,
          label: 'attentionChecks',
          tone: 'error',
          route: systemRoute,
          query: {},
        });
    }
    const pending = pendingUpdates(this.releases.state());
    if (pending?.release || pending?.services)
      items.push({
        key: 'updates',
        icon: 'update',
        count: pending.release ? 1 : pending.services,
        label: pending.release ? 'attentionRelease' : 'attentionServiceUpdates',
        tone: 'info',
        route: systemRoute,
        query: {},
      });
    return items;
  });

  watch(visible: () => boolean) {
    effect((cleanup) => {
      if (!visible()) return;
      this.readers.update((n) => n + 1);
      cleanup(() => this.readers.update((n) => n - 1));
    });
  }

  constructor() {
    effect((cleanup) => {
      const request = this.request();
      const sources = this.sources();
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      const headers = untracked(() => this.api.requestHeaders());
      const reads = untracked(() => this.reads());
      // A source granted later in the same scope keeps the other answers.
      this.reads.set({
        request,
        results: reads.request === request ? reads.results : {},
      });
      for (const source of sources) {
        if (reads.request === request && reads.results[source]) continue;
        void this.read(source, request.query, headers, controller.signal).then(
          (result) => {
            if (
              controller.signal.aborted ||
              this.request() !== request ||
              !this.api.credentialStillCurrent()
            )
              return;
            this.reads.update((current) =>
              current.request === request
                ? {
                    request,
                    results: { ...current.results, [source]: result },
                  }
                : current,
            );
          },
        );
      }
    });
  }

  private async read(
    source: Source,
    query: Record<string, string>,
    headers: Record<string, string>,
    signal: AbortSignal,
  ): Promise<Read> {
    if (source === 'purchasing') {
      const read = await ownerRead(
        '/v1/workspace/attention-today',
        { headers, signal, credentials: 'omit', limit: 2048 },
        decodePurchasing,
      );
      if (read.kind !== 'ok') return read;
      const items: TodayItem[] = [];
      if (read.value['overdue'])
        items.push({
          key: 'overdue',
          icon: 'late',
          count: read.value['overdue'],
          label: 'purchaseDirectoryOverdueTitle',
          tone: 'error',
          route: purchaseDirectoryRoute,
          query: { ...query, view: 'overdue' },
        });
      if (read.value['unconfirmed'])
        items.push({
          key: 'unconfirmed',
          icon: 'waiting',
          count: read.value['unconfirmed'],
          label: 'attentionUnconfirmed',
          tone: 'warning',
          route: purchaseDirectoryRoute,
          query: { ...query, view: 'unconfirmed' },
        });
      return { kind: 'ok', value: items };
    }
    if (source === 'supplierInvoices') {
      const read = await readSupplierInvoiceAttention(headers, signal);
      if (read.kind !== 'ok') return read;
      const { toCheck, exceptions, overdue } = read.value;
      const items: TodayItem[] = [];
      if (toCheck)
        items.push({
          key: 'supplier-invoices-to-check',
          icon: 'invoice',
          count: toCheck,
          label: 'attentionSupplierInvoicesToCheck',
          tone: 'info',
          route: supplierInvoicesRoute,
          query: { ...query, view: 'to-check' },
        });
      if (exceptions)
        items.push({
          key: 'supplier-invoice-exceptions',
          icon: 'warning',
          count: exceptions,
          label: 'attentionSupplierInvoiceExceptions',
          tone: 'warning',
          route: supplierInvoicesRoute,
          query: { ...query, view: 'exception' },
        });
      if (overdue)
        items.push({
          key: 'supplier-invoices-overdue',
          icon: 'late',
          count: overdue,
          label: 'attentionSupplierInvoicesOverdue',
          tone: 'error',
          route: supplierInvoicesRoute,
          query: { ...query, view: 'overdue' },
        });
      return { kind: 'ok', value: items };
    }
    if (source === 'invoices') {
      const read = await countOverdueInvoices(headers, signal);
      if (read.kind !== 'ok') return read;
      // More overdue invoices than one read covers: no honest count.
      const count = read.value;
      return {
        kind: 'ok',
        value: count
          ? [
              {
                key: 'invoices',
                icon: 'invoice',
                count,
                label: 'attentionOverdueInvoices',
                tone: 'error',
                route: salesInvoicesRoute,
                query: { ...query, view: 'overdue' },
              },
            ]
          : [],
      };
    }
    if (source === 'mail') return this.readMail(query, headers, signal);
    if (source === 'reorder') {
      const read = await readReorderProposal(headers, signal);
      if (read.kind !== 'ok') return read;
      const count = read.value.articles.length;
      // More articles than Procurement checks: no honest count.
      return {
        kind: 'ok',
        value:
          read.value.complete && count
            ? [
                {
                  key: 'reorder',
                  icon: 'reorder',
                  count,
                  label: 'attentionReorder',
                  tone: 'warning',
                  route: reorderRoute,
                  query,
                },
              ]
            : [],
      };
    }
    let count = 0;
    let after: string | undefined;
    for (let page = 0; page < quotationPages; page++) {
      const read = await listQuotations(headers, signal, after);
      if (read.kind !== 'ready')
        return { kind: read.kind === 'denied' ? 'denied' : 'unavailable' };
      const now = Date.now();
      count += read.items.filter((item) =>
        quotationExpiringSoon(item, now),
      ).length;
      if (!read.next)
        return {
          kind: 'ok',
          value: count
            ? [
                {
                  key: 'quotations',
                  icon: 'file',
                  count,
                  label: 'attentionQuotations',
                  tone: 'warning',
                  route: salesQuotationsRoute,
                  query: { ...query, view: 'expiring' },
                },
              ]
            : [],
        };
      after = read.next;
    }
    return { kind: 'ok', value: [] };
  }

  // New received mail per role (erp4us#820), linked into the step that
  // shows it; high priority mail colours the line and is named.
  private async readMail(
    query: Record<string, string>,
    headers: Record<string, string>,
    signal: AbortSignal,
  ): Promise<Read> {
    const read = await readMailWork(
      { state: 'new', limit: 1 },
      headers,
      signal,
    );
    if (read.kind !== 'ok') return read;
    // Per role the step that most needs a look: high priority first,
    // then the most new mail.
    const roles = new Map<
      string,
      { fresh: number; high: number; lead: MailCount | null }
    >();
    for (const count of read.value.counts) {
      const role = roles.get(count.role) ?? { fresh: 0, high: 0, lead: null };
      role.fresh += count.fresh;
      role.high += count.high;
      if (
        count.fresh &&
        (!role.lead ||
          count.high > role.lead.high ||
          (count.high === role.lead.high && count.fresh > role.lead.fresh))
      )
        role.lead = count;
      roles.set(count.role, role);
    }
    const steps: Partial<Record<MailPurpose, string>> = {
      sales: salesQuotationsRoute,
      purchasing: purchaseDirectoryRoute,
      invoices_in: supplierInvoicesRoute,
      invoices_out: salesInvoicesRoute,
    };
    const items: TodayItem[] = [];
    for (const role of ['sales', 'purchasing', 'administrator'] as const) {
      const count = roles.get(role);
      if (!count?.fresh) continue;
      items.push({
        key: `mail-${role}`,
        icon: 'mail',
        count: count.fresh,
        label: `attentionMail_${role}`,
        tone: count.high ? 'error' : 'info',
        route: (count.lead && steps[count.lead.purpose]) || inboundMailRoute,
        query:
          count.lead && steps[count.lead.purpose]
            ? query
            : { ...query, view: 'unassigned' },
        note: count.high
          ? { label: 'attentionMailHigh', count: count.high }
          : undefined,
      });
    }
    return { kind: 'ok', value: items };
  }
}
