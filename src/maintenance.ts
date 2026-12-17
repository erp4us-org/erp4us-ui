import {
  Component,
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { LucideLock, LucideLockOpen } from '@lucide/angular';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmLabelImports } from '@spartan-ng/helm/label';
import { ArticleApi } from './article-api';
import { POLL_MS } from './diagnostics-preview-api';
import { readMetadata } from './installed-release';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { ServiceReleases } from './service-releases-api';

type Notice =
  | { on: true; reason: string; revision: string }
  | { on: false; service?: string };

function notice(value: unknown): Notice | null {
  if (!value || typeof value !== 'object' || !('on' in value)) return null;
  if (value.on === false) {
    if (!('service' in value)) return { on: false };
    return typeof value.service === 'string' &&
      /^[a-z-]{1,48}$/.test(value.service)
      ? { on: false, service: value.service }
      : null;
  }
  if (
    value.on === true &&
    'reason' in value &&
    typeof value.reason === 'string' &&
    value.reason.trim() &&
    'revision' in value &&
    typeof value.revision === 'string' &&
    value.revision
  ) {
    return { on: true, reason: value.reason, revision: value.revision };
  }
  return null;
}

/** The public notice stays readable while the application itself restarts. */
@Injectable({ providedIn: 'root' })
export class Maintenance {
  private readonly current = signal<Notice | null>(null);
  readonly state = this.current.asReadonly();
  private request = 0;

  constructor() {
    void this.refresh();
    const timer = window.setInterval(() => void this.refresh(), POLL_MS);
    inject(DestroyRef).onDestroy(() => window.clearInterval(timer));
  }

  async refresh() {
    const request = ++this.request;
    const next = notice(await readMetadata('/maintenance.json', 4096));
    if (request === this.request) this.current.set(next);
  }
}

@Component({
  selector: 'erp-maintenance',
  imports: [
    ReactiveFormsModule,
    HlmButtonImports,
    HlmInputImports,
    HlmLabelImports,
    LucideLock,
    LucideLockOpen,
  ],
  template: `
    @if (available()) {
      @if (maintenance.state(); as state) {
        <section class="card grid gap-3" aria-labelledby="maintenance-title">
          <h2 id="maintenance-title">{{ t()('maintenanceTitle') }}</h2>
          @if (state.on) {
            <p class="break-words">
              {{ t()('maintenanceActive') }} {{ state.reason }}
            </p>
            <button
              type="button"
              hlmBtn
              class="justify-self-start"
              [disabled]="busy()"
              (click)="change(state)"
            >
              <svg lucideLockOpen aria-hidden="true"></svg
              >{{ t()('maintenanceEnd') }}
            </button>
          } @else {
            <p>{{ t()('maintenanceHelp') }}</p>
            <form
              class="grid gap-2"
              [formGroup]="form"
              (ngSubmit)="change(state)"
            >
              <label hlmLabel for="maintenance-reason">{{
                t()('maintenanceReason')
              }}</label>
              <div class="flex flex-wrap gap-2">
                <input
                  hlmInput
                  class="min-w-0 flex-[1_1_16rem]"
                  id="maintenance-reason"
                  formControlName="reason"
                  maxlength="200"
                  required
                />
                <button
                  hlmBtn
                  variant="outline"
                  type="submit"
                  [disabled]="busy() || reason.invalid"
                >
                  <svg lucideLock aria-hidden="true"></svg
                  >{{ t()('maintenanceStart') }}
                </button>
              </div>
            </form>
          }
        </section>
      }
    }
    @if (result(); as key) {
      <p
        role="status"
        class="fixed bottom-12 right-4 z-50 max-w-[90vw] rounded-md border bg-background p-3 text-foreground shadow-md"
      >
        {{ t()(key) }}
      </p>
    }
  `,
})
export class MaintenanceControl {
  private readonly releases = inject(ServiceReleases);
  private readonly api = inject(ArticleApi);
  protected readonly maintenance = inject(Maintenance);
  protected readonly t = inject(Preferences).t;
  protected readonly available = computed(
    () =>
      this.releases.canUpdate() &&
      this.releases.state().kind === 'observed' &&
      !this.releases.running(),
  );
  protected readonly busy = signal(false);
  protected readonly result = signal<Message | null>(null);
  protected readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/\S/)],
  });
  protected readonly form = new FormGroup({ reason: this.reason });
  private timer?: number;

  constructor() {
    inject(DestroyRef).onDestroy(() => window.clearTimeout(this.timer));
  }

  protected async change(state: Notice) {
    if (this.busy() || !this.available() || (!state.on && this.reason.invalid))
      return;
    const context = this.api.diagnosticsContext();
    this.busy.set(true);
    const outcome = await this.releases.setMaintenance(
      state.on
        ? { on: false, revision: state.revision }
        : { on: true, reason: this.reason.value.trim() },
    );
    await this.maintenance.refresh();
    if (context.aborted) return;
    this.busy.set(false);
    if (outcome === 'confirmed') this.reason.reset();
    this.result.set(
      outcome === 'denied'
        ? 'svcOutcomeDenied'
        : outcome !== 'confirmed'
          ? 'maintenanceCheck'
          : state.on
            ? 'maintenanceEnded'
            : 'maintenanceStarted',
    );
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.result.set(null), 6000);
  }
}
