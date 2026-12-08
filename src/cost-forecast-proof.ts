import { Component, computed, effect, inject, signal } from '@angular/core';
import { LucideCalculator } from '@lucide/angular';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { readForecastProof } from './cost-forecast-fixture';
import { Preferences } from './preferences';

// Reserved browser-fixture selectors. These do not identify owner records or
// grant any capability. The displayed cases keep their original fixture scope.
const fixtureTenant = 'c0570001-0000-4000-8000-000000000105';
const fixtureOrganization = 'c0570002-0000-4000-8000-000000000105';

type ProofState =
  { status: 'loading' } | Awaited<ReturnType<typeof readForecastProof>>;

@Component({
  selector: 'erp-cost-forecast-proof',
  imports: [LucideCalculator],
  templateUrl: './cost-forecast-proof.html',
  styleUrl: './cost-forecast-proof.css',
})
export class CostForecastProof {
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
    () => this.identity.available()?.costForecastFixture === true,
  );
  protected readonly proof = computed(() => {
    const opened = this.opened();
    return this.enabled() && opened?.context === this.api.scopedContext()
      ? opened.state
      : null;
  });
  private readonly moneyFormat = computed(
    () =>
      new Intl.NumberFormat(this.prefs.locale(), {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
  );
  private readonly timeFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.prefs.locale(), {
        dateStyle: 'medium',
        timeStyle: 'medium',
        timeZone: 'UTC',
      }),
  );

  constructor() {
    effect((onCleanup) => {
      this.api.scopedContext();
      this.enabled();
      onCleanup(() => this.close());
    });
  }

  protected money(cents: bigint): string {
    // Intl receives whole euros as BigInt; the exact remainder never passes
    // through a floating-point major-unit amount.
    const fraction = (cents % 100n).toString().padStart(2, '0');
    return this.moneyFormat()
      .formatToParts(cents / 100n)
      .map((part) => (part.type === 'fraction' ? fraction : part.value))
      .join('');
  }

  protected utc(value: string): string {
    return this.timeFormat().format(new Date(value));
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
        state: { status: 'error', reason: 'forecastDenied' },
      });
      return;
    }

    const request = new AbortController();
    this.request = request;
    this.opened.set({ context, state: { status: 'loading' } });
    const state = await readForecastProof(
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
