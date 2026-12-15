import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideCheck,
  LucideHistory,
  LucideLogIn,
  LucideLogOut,
  LucideSearch,
  LucideSparkles,
  LucideTrash2,
} from '@lucide/angular';
import { ArticleApi, purchaseOrderRead, salesOrderRead } from './article-api';
import type { Message } from './messages';
import { homeProcess } from './process-stages';
import { ProcessStrip } from './process-strip';
import { purchaseDirectoryRoute } from './purchase-directory-api';
import { recordScopeQuery } from './record-links';
import { salesOrdersRoute } from './sales-api';
import { quotationGrants, salesQuotationsRoute } from './sales-quotation-api';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';
import { BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { SearchCenter } from './search-center';
import { Feedback, PageHeading } from './ui';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { browserFixtureAccess } from './browser-fixture-profile';
import { recordReturnTarget } from './record-links';

@Component({
  imports: [
    HlmButtonImports,
    PageHeading,
    ProcessStrip,
    RouterLink,
    LucideArrowUpRight,
    LucideHistory,
    LucideSearch,
    LucideSparkles,
  ],
  template: `
    @if (api.freshCredential() && api.grant()) {
      <section class="search-home" aria-labelledby="search-home-title">
        <h1 id="search-home-title">{{ t()('searchHomeTitle') }}</h1>
        <p>{{ t()('searchHomeIntro') }}</p>
        <button
          type="button"
          class="search-home-input"
          aria-haspopup="dialog"
          (click)="search.open()"
        >
          <svg lucideSearch aria-hidden="true"></svg>
          <span>{{ t()('workspaceGoalPlaceholder') }}</span>
          <kbd>/</kbd>
        </button>
        @if (search.recent().length) {
          <ul
            class="search-home-recent"
            [attr.aria-label]="t()('searchHomeRecent')"
          >
            @for (entry of search.recent(); track entry) {
              <li>
                <button
                  hlmBtn
                  variant="outline"
                  class="rounded-full font-normal"
                  type="button"
                  (click)="search.open(entry)"
                >
                  <svg lucideHistory aria-hidden="true"></svg
                  ><bdi>{{ entry }}</bdi>
                </button>
              </li>
            }
          </ul>
        }
      </section>
    } @else {
      <erp-page-heading
        [title]="t()('workspace')"
        [description]="t()('workspaceIntro')"
      />
      <a hlmBtn routerLink="/local-access">
        {{ t()('access') }}<svg lucideArrowUpRight aria-hidden="true"></svg>
      </a>
    }
    @if (api.freshCredential() && api.grant()) {
      <section class="goal-home" aria-labelledby="goal-home-title">
        <h2 id="goal-home-title">{{ t()('homeProcessTitle') }}</h2>
        <erp-process-strip
          [label]="t()('homeProcessTitle')"
          [stages]="stages()"
          current=""
        />
        @if (examples().length) {
          <h3 id="goal-home-examples">{{ t()('homeExamples') }}</h3>
          <ul class="chips" aria-labelledby="goal-home-examples">
            @for (example of examples(); track example) {
              <li>
                <button
                  hlmBtn
                  variant="outline"
                  class="rounded-full font-normal"
                  type="button"
                  (click)="search.open(t()(example))"
                >
                  <svg lucideSparkles aria-hidden="true"></svg
                  >{{ t()(example) }}
                </button>
              </li>
            }
          </ul>
        }
        <p class="pending">{{ t()('homeTasksPending') }}</p>
      </section>
    }
  `,
  styles: `
    .search-home {
      display: grid;
      justify-items: center;
      padding-block: clamp(2rem, 10vh, 6rem) var(--space-6);
      text-align: center;
    }

    .search-home h1 {
      margin: 0 0 var(--space-2);
      font-size: clamp(1.8rem, 4vw, 2.6rem);
      letter-spacing: -0.02em;
    }

    .search-home p {
      margin: 0 0 var(--space-5);
      color: var(--muted);
    }

    .search-home-input {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      inline-size: min(52rem, 100%);
      min-block-size: 4.2rem;
      padding-inline: var(--space-5) var(--space-4);
      border: 2px solid var(--accent);
      border-radius: calc(var(--radius-lg) * 1.4);
      color: var(--muted);
      background: var(--surface);
      box-shadow: 0 10px 30px rgb(33 111 118 / 14%);
      font-size: 1.25rem;
      font-weight: 400;
      text-align: start;
      cursor: text;
    }

    .search-home-input span {
      flex: 1;
    }

    .search-home-input kbd {
      font: 0.8rem var(--font-mono);
      padding: 0 0.45em;
      border: var(--border-width) solid var(--edge);
      border-block-end-width: 2px;
      border-radius: var(--radius-sm);
    }

    .search-home-recent {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-2);
      inline-size: min(52rem, 100%);
      margin: var(--space-4) 0 0;
      padding: 0;
      list-style: none;
    }

    .goal-home {
      display: grid;
      gap: var(--space-3);
      max-inline-size: 52rem;
      margin-inline: auto;
    }
    .goal-home h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .goal-home h3 {
      margin: var(--space-3) 0 0;
      font-size: 1rem;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .pending {
      margin: var(--space-3) 0 0;
      color: var(--muted);
      font-size: 0.9rem;
    }

    @media (max-width: 760px) {
      .search-home-input kbd {
        display: none;
      }
    }
  `,
})
export class Workspace {
  readonly t = inject(Preferences).t;
  protected readonly api = inject(ArticleApi);
  protected readonly search = inject(SearchCenter);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  private readonly has = (permission: string) =>
    this.api.grant()?.permissions.includes(permission) ?? false;
  // Goal 1 (#298): the process the company runs, linked where the verified
  // grant allows the list. It reports no progress; states come from records.
  protected readonly stages = computed(() => {
    const scope = recordScopeQuery(this.api.grant());
    const link = (route: string, permission: string) => ({
      link: this.has(permission)
        ? { route: [route], queryParams: scope }
        : null,
    });
    return homeProcess(this.t(), {
      quotation: link(salesQuotationsRoute, quotationGrants.read),
      order: link(salesOrdersRoute, salesOrderRead),
      purchase: link(purchaseDirectoryRoute, purchaseOrderRead),
    });
  });
  // Typed goals along the process, offered only where they can be opened.
  protected readonly examples = computed(() =>
    (
      [
        ['sales-quotations', 'quotationWorkspaceGoal'],
        ['sales-orders', 'salesWorkspaceGoal'],
        ['shortages', 'workspaceGoalShortagesExample'],
        ['purchase', 'workspaceGoalPurchaseExample'],
        ['partners', 'partnerCustomerGoal'],
      ] as const
    )
      .filter(([kind]) => this.navigation.allowsGoal(kind))
      .map(([, message]): Message => message),
  );
}

@Component({
  imports: [
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    PageHeading,
    ReactiveFormsModule,
    RouterLink,
    LucideCheck,
    LucideLogIn,
    LucideLogOut,
    LucideTrash2,
  ],
  template: `
    <erp-page-heading [title]="t()('workspaceAccess')" />
    <section
      class="min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] max-w-2xl"
    >
      @if (identity.available()) {
        <p id="workspace-sign-in-hint">
          {{ t()('workspaceSignInHint') }}
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button
            hlmBtn
            type="button"
            aria-describedby="workspace-sign-in-hint"
            (click)="signIn()"
          >
            <svg lucideLogIn aria-hidden="true"></svg>{{ t()('signIn') }}
          </button>
          @if (api.hasCredential()) {
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="identity.signOut()"
            >
              <svg lucideLogOut aria-hidden="true"></svg>{{ t()('signOut') }}
            </button>
          }
        </div>
      } @else if (fixtureAccess && !loading()) {
        <form class="grid gap-2" (submit)="$event.preventDefault(); connect()">
          <label for="credential" class="text-sm font-medium">{{
            t()('token')
          }}</label>
          <input
            hlmInput
            id="credential"
            type="password"
            [formControl]="credential"
            required
            autocomplete="off"
            aria-describedby="credential-hint"
          />
          <small id="credential-hint" class="text-muted-foreground">{{
            t()('hint')
          }}</small>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <button hlmBtn type="submit">
              <svg lucideCheck aria-hidden="true"></svg
              >{{ t()('useCredential') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="!api.hasCredential()"
              (click)="clear()"
            >
              <svg lucideTrash2 aria-hidden="true"></svg
              >{{ t()('clearCredential') }}
            </button>
          </div>
        </form>
      } @else {
        <erp-feedback
          [message]="t()(loading() ? 'busy' : 'signInUnavailable')"
        />
      }
      <erp-feedback [message]="notice() ? t()(notice()!) : ''" />
      @if (api.freshCredential() && returnLink(); as target) {
        <p>
          <a [routerLink]="target">{{ t()('returnToRequestedView') }}</a>
        </p>
      }
    </section>
  `,
})
export class WorkspaceAccess {
  readonly fixtureAccess = browserFixtureAccess();
  readonly loading = signal(true);
  readonly t = inject(Preferences).t;
  readonly api = inject(ArticleApi);
  readonly identity = inject(BrowserIdentity);
  private readonly router = inject(Router);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  readonly returnTarget = computed(() => {
    const targets = this.params()?.getAll('returnTo');
    return targets?.length === 1 ? recordReturnTarget(targets[0]) : null;
  });
  readonly returnLink = computed(() => {
    const target = this.returnTarget();
    return target ? this.router.parseUrl(target) : null;
  });
  readonly credential = new FormControl('', { nonNullable: true });
  readonly notice = signal<
    | 'credentialReady'
    | 'credentialCleared'
    | 'tokenMissing'
    | 'signInFailed'
    | null
  >(null);

  constructor() {
    // Signed out with a configured provider: go straight to its login form.
    // The page itself remains for a cancelled or failed attempt.
    void this.identity
      .configure()
      .then(async (config) => {
        if (config && !this.api.hasCredential())
          await this.identity.startFromAccessPage(this.returnTarget());
      })
      .finally(() => this.loading.set(false));
  }

  async signIn() {
    if (!(await this.identity.start(this.returnTarget())))
      this.notice.set('signInFailed');
  }

  connect() {
    if (!this.fixtureAccess || !this.api.setCredential(this.credential.value)) {
      this.notice.set('tokenMissing');
      return;
    }
    this.credential.reset();
    this.notice.set('credentialReady');
  }

  clear() {
    this.credential.reset();
    this.api.clearCredential();
    this.notice.set('credentialCleared');
  }
}
