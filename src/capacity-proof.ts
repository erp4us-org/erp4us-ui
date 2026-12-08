import { Component, computed, effect, inject, signal } from '@angular/core';
import { LucideCalendarSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { readCapacityProof } from './capacity-fixture';
import { Preferences } from './preferences';

// Reserved browser-fixture selectors; they do not grant any owner operation.
const fixtureTenant = 'ca9a0001-0000-4000-8000-000000000107';
const fixtureOrganization = 'ca9a0002-0000-4000-8000-000000000107';
type ProofState =
  { status: 'loading' } | Awaited<ReturnType<typeof readCapacityProof>>;

@Component({
  selector: 'erp-capacity-proof',
  imports: [LucideCalendarSearch],
  templateUrl: './capacity-proof.html',
  styleUrl: './capacity-proof.css',
})
export class CapacityProof {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly prefs = inject(Preferences);
  private readonly opened = signal<{
    context: ReturnType<ArticleApi['scopedContext']>;
    state: ProofState;
  } | null>(null);
  private request?: AbortController;

  protected readonly t = this.prefs.t;
  protected readonly enabled = computed(
    () => this.identity.available()?.capacityFixture === true,
  );
  protected readonly proof = computed(() => {
    const opened = this.opened();
    if (
      !opened ||
      !this.enabled() ||
      opened.context !== this.api.scopedContext()
    )
      return null;
    return opened.state.status === 'error' || this.api.freshCredential()
      ? opened.state
      : null;
  });
  private readonly timeFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.prefs.locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
        hourCycle: 'h23',
      }),
  );

  constructor() {
    effect((onCleanup) => {
      this.api.scopedContext();
      this.api.freshCredential();
      this.enabled();
      onCleanup(() => this.close());
    });
  }

  protected utc(value: string) {
    return this.timeFormat().format(new Date(value));
  }

  protected window(interval: { start: string; end: string }) {
    return this.timeFormat().formatRange(
      new Date(interval.start),
      new Date(interval.end),
    );
  }

  protected async toggle() {
    if (this.proof()) {
      this.close();
      return;
    }
    if (!this.enabled()) return;

    const context = this.api.scopedContext();
    const grant = this.api.grant();
    if (
      grant?.tenant_id !== fixtureTenant ||
      grant.organization_id !== fixtureOrganization ||
      !this.api.credentialStillCurrent()
    ) {
      this.opened.set({
        context,
        state: { status: 'error', reason: 'capacityDenied' },
      });
      return;
    }

    const request = new AbortController();
    this.request = request;
    this.opened.set({ context, state: { status: 'loading' } });
    const state = await readCapacityProof(
      AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
    );
    if (
      this.request === request &&
      context === this.api.scopedContext() &&
      this.enabled() &&
      this.api.credentialStillCurrent()
    )
      this.opened.set({ context, state });
  }

  private close() {
    this.request?.abort();
    this.request = undefined;
    this.opened.set(null);
  }
}
