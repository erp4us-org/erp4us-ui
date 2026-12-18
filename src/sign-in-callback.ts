import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { isLoopback } from './article-api';
import { authCallbackPath, BrowserIdentity } from './browser-identity';
import { Preferences } from './preferences';
import { Feedback, PageHeading } from './ui';

@Component({
  imports: [Feedback, PageHeading, RouterLink],
  template: `
    <erp-page-heading [title]="t()('signIn')" />
    <erp-feedback [message]="failed() ? t()('signInFailed') : t()('busy')" />
    @if (failed()) {
      <a routerLink="/local-access">{{
        t()(loopback ? 'access' : 'workspaceAccess')
      }}</a>
    }
  `,
})
export class SignInCallback {
  readonly loopback = isLoopback();
  readonly t = inject(Preferences).t;
  private readonly identity = inject(BrowserIdentity);
  private readonly router = inject(Router);
  readonly failed = signal(false);

  constructor() {
    const params = new URLSearchParams(location.search);
    // Remove the authorization code from the visible URL before networking.
    history.replaceState(history.state, '', authCallbackPath);
    void this.identity.complete(params).then((target) => {
      if (target) void this.router.navigateByUrl(target, { replaceUrl: true });
      // false: the browser is on its way to the provider's login form.
      else if (target === null) this.failed.set(true);
    });
  }
}
