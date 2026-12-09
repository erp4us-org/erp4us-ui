import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideRotateCw,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import {
  listPartners,
  partnersRoute,
  type PartnerPage,
  type PartnerRole,
} from './partner-api';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { TableScroll } from './table-scroll';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

@Component({
  imports: [
    RouterLink,
    ReactiveFormsModule,
    LucideArrowLeft,
    LucideArrowRight,
    LucideRotateCw,
    Feedback,
    PageHeading,
    TableScroll,
  ],
  template: `
    <erp-page-heading
      [title]="t()('partners')"
      [description]="t()('partnersIntro')"
    />
    @if (!allowed()) {
      <erp-feedback
        [message]="
          t()(
            api.freshCredential()
              ? 'partnerGrantRequired'
              : 'partnerSignInRequired'
          )
        "
      />
    } @else {
      <section class="card partner-list" aria-labelledby="partner-page">
        <h2 id="partner-page">
          {{ t()('partnerCatalog') }} · {{ scopeLabel() }}
        </h2>
        <div class="partner-filters">
          <div>
            <label for="partner-role">{{ t()('partnerRole') }}</label>
            <select
              id="partner-role"
              #roleSelect
              [value]="pageRequest().role"
              aria-describedby="partner-role-hint"
              (change)="chooseRole(roleSelect.value)"
            >
              <option value="">{{ t()('allPartners') }}</option>
              <option value="customer">{{ t()('customer') }}</option>
              <option value="supplier">{{ t()('supplier') }}</option>
            </select>
            <small id="partner-role-hint">{{
              t()('partnerRoleMeaning')
            }}</small>
          </div>
          <div>
            <label for="partner-filter">{{ t()('partnerFilter') }}</label>
            <input
              id="partner-filter"
              type="search"
              [formControl]="filter"
              maxlength="120"
              aria-describedby="partner-filter-hint"
            />
            <small id="partner-filter-hint">{{
              t()('partnerFilterHint')
            }}</small>
          </div>
        </div>
        @let status = message();
        <erp-feedback [message]="status ? t()(status) : ''" />
        @if (visibleItems().length) {
          <erp-table-scroll labelledBy="partner-page">
            <table aria-labelledby="partner-page">
              <thead>
                <tr>
                  <th scope="col">{{ t()('partnerCode') }}</th>
                  <th scope="col">{{ t()('name') }}</th>
                  <th scope="col">{{ t()('partnerRole') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (partner of visibleItems(); track partner.id) {
                  <tr>
                    <th scope="row">
                      <a
                        [routerLink]="[route, partner.id]"
                        [queryParams]="scopeQuery()"
                        >{{ partner.code }}</a
                      >
                    </th>
                    <td>{{ partner.name }}</td>
                    <td>{{ roleLabels(partner.roles) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </erp-table-scroll>
        }
        <div class="actions">
          <button
            type="button"
            [attr.aria-disabled]="!pageRequest().previous.length"
            (click)="previousPage()"
          >
            <svg lucideArrowLeft aria-hidden="true"></svg
            >{{ t()('partnerPrevious') }}
          </button>
          <button
            type="button"
            [attr.aria-disabled]="!next()"
            (click)="nextPage()"
          >
            <svg lucideArrowRight aria-hidden="true"></svg>{{ t()('nextPage') }}
          </button>
          @if (result()?.kind === 'failed') {
            <button type="button" (click)="retry.update((value) => value + 1)">
              <svg lucideRotateCw aria-hidden="true"></svg
              >{{ t()('partnerRetry') }}
            </button>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .partner-filters {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    .partner-filters > div {
      min-inline-size: 0;
      flex: 1 1 15rem;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    td,
    th {
      text-align: start;
      overflow-wrap: anywhere;
      padding: var(--space-2);
      border-block-end: var(--border-width) solid var(--edge);
    }
    .actions {
      margin-block-start: var(--space-3);
    }
    button[aria-disabled='true'] {
      color: var(--muted);
      cursor: default;
    }
  `,
})
export class Partners {
  protected readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly route = partnersRoute;
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly scopeLabel = computed(() => {
    const grant = this.api.grant();
    return grant ? this.api.scopeLabel(grant) : '';
  });
  protected readonly allowed = computed(
    () => this.api.freshCredential() && this.api.canReadPartners(),
  );
  protected readonly pageRequest = linkedSignal({
    source: this.api.scopedContext,
    computation: (): {
      role: PartnerRole | '';
      after: string | null;
      previous: (string | null)[];
    } => ({ role: '', after: null, previous: [] }),
  });
  protected readonly filter = new FormControl('', { nonNullable: true });
  private readonly filterValue = toSignal(this.filter.valueChanges, {
    initialValue: '',
  });
  protected readonly retry = signal(0);
  private readonly request = computed(() =>
    this.allowed()
      ? {
          context: this.api.scopedContext(),
          page: this.pageRequest(),
          attempt: this.retry(),
        }
      : null,
  );
  private readonly loaded = signal<{
    request: ReturnType<Partners['request']>;
    page: PartnerPage;
  } | null>(null);
  protected readonly result = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.request === this.request() ? loaded.page : null;
  });
  protected readonly visibleItems = computed(() => {
    const page = this.result();
    if (page?.kind !== 'ready') return [];
    const filter = this.filterValue()
      .trim()
      .toLocaleLowerCase(this.preferences.locale());
    return filter
      ? page.items.filter(
          ({ code, name }) =>
            code.toLowerCase().includes(filter) ||
            name.toLocaleLowerCase(this.preferences.locale()).includes(filter),
        )
      : page.items;
  });
  protected readonly next = computed(() => {
    const page = this.result();
    return page?.kind === 'ready' ? page.next : null;
  });
  protected readonly message = computed<Message | ''>(() => {
    const page = this.result();
    if (!page) return 'busy';
    if (page.kind === 'denied') return 'partnerGrantRequired';
    if (page.kind === 'failed') return 'partnerUnavailable';
    if (!page.items.length) return 'noPartners';
    return this.visibleItems().length ? '' : 'partnerNoPageMatch';
  });

  constructor() {
    effect(() => {
      this.api.scopedContext();
      this.filter.reset();
    });
    effect((onCleanup) => {
      const request = this.request();
      this.loaded.set(null);
      if (!request || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const { role, after } = request.page;
      void listPartners(
        this.api.requestHeaders(),
        controller.signal,
        role,
        after,
      ).then((page) => {
        if (
          !controller.signal.aborted &&
          this.request() === request &&
          this.api.credentialStillCurrent()
        )
          this.loaded.set({ request, page });
      });
    });
    inject(WorkspaceGoalNavigation)
      .incoming.pipe(takeUntilDestroyed())
      .subscribe((goal) => {
        if (goal?.kind === 'partners') {
          this.filter.reset();
          this.chooseRole(goal.role);
        }
      });
  }

  protected chooseRole(value: string) {
    const role = value === 'customer' || value === 'supplier' ? value : '';
    this.pageRequest.set({ role, after: null, previous: [] });
  }

  protected previousPage() {
    const { role, previous } = this.pageRequest();
    if (previous.length)
      this.pageRequest.set({
        role,
        after: previous.at(-1) ?? null,
        previous: previous.slice(0, -1),
      });
  }

  protected nextPage() {
    const next = this.next();
    const { role, after, previous } = this.pageRequest();
    if (next)
      this.pageRequest.set({
        role,
        after: next,
        previous: [...previous, after],
      });
  }

  protected roleLabels(roles: PartnerRole[]) {
    return roles.map((role) => this.t()(role)).join(', ');
  }
}
