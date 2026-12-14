import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
  LucideBoxes,
  LucideCheck,
  LucideClipboardList,
  LucideLogIn,
  LucideLogOut,
  LucideStar,
  LucideTrash2,
} from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { Feedback, PageHeading } from './ui';
import { browserFixtureAccess } from './browser-fixture-profile';
import { recordReturnTarget } from './record-links';

@Component({
  imports: [
    PageHeading,
    RouterLink,
    LucideArrowUpRight,
    LucideBoxes,
    LucideClipboardList,
    LucideStar,
  ],
  template: `
    <p class="eyebrow">{{ t()('workspaceLabel') }}</p>
    <erp-page-heading
      [title]="t()('workspace')"
      [description]="t()('workspaceIntro')"
    />
    <section class="feature">
      <div class="feature-icon"><svg lucideBoxes aria-hidden="true"></svg></div>
      <div>
        <p class="eyebrow">{{ t()('masterData') }}</p>
        <h2>{{ t()('products') }}</h2>
        <p>{{ t()('productIntro') }}</p>
      </div>
      <a class="button primary" routerLink="/products">
        {{ t()('openProducts')
        }}<svg lucideArrowUpRight aria-hidden="true"></svg>
      </a>
    </section>
    <div class="widget-grid">
      <section class="card widget">
        <svg lucideClipboardList aria-hidden="true"></svg>
        <h2>{{ t()('tasks') }}</h2>
        <p>{{ t()('tasksUnavailable') }}</p>
      </section>
      <section class="card widget">
        <svg lucideStar aria-hidden="true"></svg>
        <h2>{{ t()('favorites') }}</h2>
        <p>{{ t()('favoritesUnavailable') }}</p>
      </section>
    </div>
  `,
})
export class Workspace {
  readonly t = inject(Preferences).t;
}

@Component({
  imports: [
    Feedback,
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
    <section class="card form-width">
      @if (identity.available()) {
        <p id="workspace-sign-in-hint">
          {{ t()('workspaceSignInHint') }}
        </p>
        <div class="actions">
          <button
            type="button"
            class="primary"
            aria-describedby="workspace-sign-in-hint"
            (click)="signIn()"
          >
            <svg lucideLogIn aria-hidden="true"></svg>{{ t()('signIn') }}
          </button>
          @if (api.hasCredential()) {
            <button type="button" (click)="identity.signOut()">
              <svg lucideLogOut aria-hidden="true"></svg>{{ t()('signOut') }}
            </button>
          }
        </div>
      } @else if (fixtureAccess && !loading()) {
        <form (submit)="$event.preventDefault(); connect()">
          <label for="credential">{{ t()('token') }}</label>
          <input
            id="credential"
            type="password"
            [formControl]="credential"
            required
            autocomplete="off"
            aria-describedby="credential-hint"
          />
          <small id="credential-hint">{{ t()('hint') }}</small>
          <div class="actions">
            <button type="submit" class="primary">
              <svg lucideCheck aria-hidden="true"></svg
              >{{ t()('useCredential') }}
            </button>
            <button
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
      <a routerLink="/products">{{ t()('openProducts') }}</a>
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
    void this.identity.configure().then(() => this.loading.set(false));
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
