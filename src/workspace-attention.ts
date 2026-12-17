import {
  Component,
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { ownerRead, type OwnerRead } from './owner-client';
import { Preferences } from './preferences';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { PurchaseOrderChanges } from './purchase-order-changes';
import { recordScopeQuery } from './record-links';

const views = ['overdue', 'unconfirmed'] as const;
type Attention = {
  view: (typeof views)[number];
  count: number;
  label: 'purchaseDirectoryOverdueTitle' | 'attentionUnconfirmed';
};

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Only known owner filters can become links. An incomplete read is not zero.
function decodeAttention(body: unknown): Attention[] | null {
  if (
    !object(body) ||
    !Array.isArray(body['items']) ||
    body['items'].length !== views.length
  )
    return null;
  const pending: Attention[] = [];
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
    if (count)
      pending.push({
        view,
        count,
        label:
          view === 'overdue'
            ? 'purchaseDirectoryOverdueTitle'
            : 'attentionUnconfirmed',
      });
  }
  return pending;
}

@Component({
  selector: 'erp-workspace-attention',
  imports: [RouterLink, ActionIcon, HlmButton, HlmCard],
  template: `
    @if (request(); as scope) {
      @let result = response();
      @if (result?.kind !== 'ok' || result?.value?.length) {
        <section aria-labelledby="today-title">
          <h2 id="today-title">{{ t()('attentionToday') }}</h2>
          @if (!result) {
            <p role="status">{{ t()('busy') }}</p>
          } @else if (result.kind === 'ok') {
            <ul hlmCard class="gap-0 border p-0 ring-0">
              @for (item of result.value; track item.view) {
                <li>
                  <a
                    [routerLink]="route"
                    [queryParams]="{ ...scope.query, view: item.view }"
                  >
                    <strong [class.late]="item.view === 'overdue'">{{
                      item.count.toLocaleString(locale())
                    }}</strong>
                    <span>{{ t()(item.label) }}</span>
                    <erp-action-icon action="next" />
                  </a>
                </li>
              }
            </ul>
          } @else if (result.kind === 'denied') {
            <p role="status">{{ t()('attentionDenied') }}</p>
          } @else {
            <p role="status">{{ t()('attentionFailed') }}</p>
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="retry.update(increment)"
            >
              <erp-action-icon action="retry" />{{
                t()('purchaseDirectoryRetry')
              }}
            </button>
          }
        </section>
      }
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }
    h2 {
      margin: 0 0 var(--space-2);
      font-size: 1.15rem;
    }
    ul {
      list-style: none;
      margin: 0;
    }
    li + li {
      border-block-start: var(--border-width) solid var(--edge);
    }
    a {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3);
      color: var(--ink);
      font-weight: 600;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    a:is(:hover, :focus-visible) {
      background: var(--accent-soft);
      color: var(--accent);
    }
    a:focus-visible {
      outline-offset: calc(-1 * var(--focus-width));
    }
    strong {
      text-align: center;
      min-inline-size: 2.25rem;
      font-size: 1.3rem;
      font-variant-numeric: tabular-nums;
      color: var(--warning);
    }
    .late {
      color: var(--error);
    }
    erp-action-icon {
      margin-inline-start: auto;
      color: var(--accent);
    }
  `,
})
export class WorkspaceAttention {
  private readonly feed = inject(WorkspaceAttentionFeed);
  private readonly preferences = inject(Preferences);
  protected readonly locale = this.preferences.locale;
  protected readonly t = this.preferences.t;
  protected readonly route = purchaseDirectoryRoute;
  protected readonly request = this.feed.request;
  protected readonly response = this.feed.response;
  protected readonly retry = this.feed.retry;
  protected readonly increment = (n: number) => n + 1;

  constructor() {
    this.feed.watch(() => true);
  }
}

/** Home and the open search share one scoped read, including refreshes. */
@Injectable({ providedIn: 'root' })
export class WorkspaceAttentionFeed {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly changes = inject(PurchaseOrderChanges);
  private readonly readers = signal(0);
  private readonly visible = computed(() => this.readers() > 0);
  readonly retry = signal(0);
  readonly request = computed(() => {
    if (!this.visible()) return null;
    const query = recordScopeQuery(this.api.grant());
    return query &&
      this.api.freshCredential() &&
      this.api.canReadPurchaseOrders() &&
      this.identity.available()?.workspaceAttention
      ? {
          context: this.api.scopedContext(),
          query,
          attempt: this.retry(),
          revision: this.changes.revision(),
        }
      : null;
  });
  readonly response = linkedSignal<
    ReturnType<WorkspaceAttentionFeed['request']>,
    OwnerRead<Attention[]> | null
  >({
    source: this.request,
    computation: () => null,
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
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      cleanup(() => controller.abort());
      void ownerRead(
        '/v1/workspace/attention-today',
        {
          headers: this.api.requestHeaders(),
          signal: controller.signal,
          credentials: 'omit',
          limit: 2048,
        },
        decodeAttention,
      ).then((result) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.response.set(result);
      });
    });
  }
}
