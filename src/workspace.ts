import { ActionIcon } from './action-icon';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ArticleApi } from './article-api';
import { WorkspaceAttention } from './workspace-attention';
import { WorkspaceTasks } from './workspace-tasks';
import { WorkspaceRecords } from './workspace-records';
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
    ActionIcon,
    HlmButtonImports,
    PageHeading,
    WorkspaceAttention,
    WorkspaceTasks,
    RouterLink,
  ],
  template: `
    @if (api.freshCredential() && api.grant()) {
      <section class="search-home" aria-labelledby="search-home-title">
        <h1 id="search-home-title">
          @if (api.firstName(); as name) {
            {{ t()(greeting) }}, <bdi>{{ name }}</bdi>
          } @else {
            {{ t()('searchHomeTitle') }}
          }
        </h1>
        <button
          hlmBtn
          variant="outline"
          type="button"
          class="search-home-input h-auto min-w-0 whitespace-normal"
          aria-haspopup="dialog"
          (click)="search.open()"
        >
          <erp-action-icon action="search" />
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
                  <bdi>{{ entry }}</bdi>
                </button>
              </li>
            }
          </ul>
        }
      </section>
    } @else {
      <erp-page-heading [title]="t()('workspace')" />
      <a hlmBtn routerLink="/local-access"
        ><erp-action-icon action="login" />
        {{ t()('access') }}
      </a>
    }
    @if (api.freshCredential() && api.grant()) {
      <div class="goal-home">
        <erp-workspace-tasks />
        <erp-workspace-attention />
        @for (group of records.groups(); track group.label) {
          @if (group.items.length) {
            <section [attr.aria-labelledby]="group.label">
              <h2 [id]="group.label">{{ t()(group.label) }}</h2>
              <ul class="records">
                @for (entry of group.items; track entry.key) {
                  <li>
                    <a [routerLink]="entry.route" [queryParams]="entry.query">
                      <bdi>{{ entry.label }}</bdi><small>{{
                        t()(entry.area)
                      }}</small>
                    </a>
                    @let action =
                      t()(entry.favorite ? 'unpinRecord' : 'pinRecord');
                    <button
                      hlmBtn
                      variant="ghost"
                      size="icon-sm"
                      class="icon-button"
                      type="button"
                      [class.pinned]="entry.favorite"
                      [title]="action"
                      [attr.aria-label]="action + ' · ' + entry.label"
                      (click)="records.toggle(entry.key)"
                    >
                      <erp-action-icon action="star" />
                    </button>
                  </li>
                }
              </ul>
            </section>
          }
        }
      </div>
    }
  `,
  styles: `
    .search-home {
      display: grid;
      justify-items: center;
      padding-block: clamp(1rem, 5vh, 4rem) var(--space-6);
      text-align: center;
    }

    .search-home h1 {
      margin: 0 0 var(--space-2);
      font-size: clamp(1.8rem, 4vw, 2.6rem);
      letter-spacing: -0.02em;
      overflow-wrap: anywhere;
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
      gap: var(--space-5);
      max-inline-size: 52rem;
      margin-inline: auto;
    }
    .goal-home h2 {
      margin: 0;
      font-size: 1.1rem;
    }
    .records {
      padding: 0;
      margin: var(--space-2) 0 0;
      list-style: none;
    }
    .records li {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      border-block-start: var(--border-width) solid var(--edge);
    }
    .records a {
      display: flex;
      flex: 1;
      align-items: center;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-1) var(--space-3);
      min-block-size: 44px;
      padding-block: var(--space-2);
      overflow-wrap: anywhere;
    }
    .records small {
      color: var(--muted);
    }
    .pinned {
      color: var(--accent);
      background: var(--accent-soft);
    }
    .pinned ::ng-deep svg {
      fill: currentColor;
    }

    @media (max-width: 760px) {
      .search-home {
        padding-block: var(--space-3) var(--space-4);
      }
      .search-home-input {
        min-block-size: 3.25rem;
        font-size: 1rem;
      }
      .records button {
        min-inline-size: 44px;
        min-block-size: 44px;
      }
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
  protected readonly records = inject(WorkspaceRecords);
  // Chosen when the page opens; the greeting does not need to tick.
  private readonly hour = new Date().getHours();
  protected readonly greeting =
    this.hour < 12
      ? 'greetingMorning'
      : this.hour < 18
        ? 'greetingAfternoon'
        : 'greetingEvening';
}

@Component({
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    HlmInputImports,
    PageHeading,
    ReactiveFormsModule,
    RouterLink,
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
            <erp-action-icon action="login" />
            {{ t()('signIn') }}
          </button>
          @if (api.hasCredential()) {
            <button
              hlmBtn
              variant="outline"
              type="button"
              (click)="identity.signOut()"
            >
              <erp-action-icon action="logout" />
              {{ t()('signOut') }}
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
              <erp-action-icon action="login" />
              {{ t()('useCredential') }}
            </button>
            <button
              hlmBtn
              variant="outline"
              type="button"
              [disabled]="!api.hasCredential()"
              (click)="clear()"
            >
              <erp-action-icon action="logout" />
              {{ t()('clearCredential') }}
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
