import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmAlertImports } from '@spartan-ng/helm/alert';
import { systemRoute } from './administration-routes';
import { ApplicationHealth, checkLabel } from './application-health';
import { serviceLabel } from './diagnostics-preview-api';
import { Preferences } from './preferences';
import { Maintenance } from './maintenance';
import type { Message } from './messages';
import { ServiceReleases } from './service-releases-api';

/**
 * The one slim banner below the header for what affects everyone right now.
 * Only System status feeds it: a running update or restart, or services that
 * do not respond. At most one message at a time; record states, own results
 * and later events use the page, toasts and notifications instead.
 */
@Component({
  selector: 'erp-system-banner',
  imports: [HlmAlertImports, RouterLink],
  template: `
    @if (message(); as text) {
      <div
        hlmAlert
        class="rounded-none border-x-0 border-t-0 border-warning/40 bg-warning/10 px-4 py-1.5 text-foreground"
        [attr.aria-label]="t()('bannerLabel')"
      >
        <p hlmAlertDescription class="m-0 flex flex-wrap gap-x-3 text-sm">
          <span>{{ text }}</span>
          @if (admin()) {
            <a class="font-medium underline" [routerLink]="systemRoute">{{
              t()('bannerOpenSystem')
            }}</a>
          }
        </p>
      </div>
    }
  `,
})
export class SystemBanner {
  private readonly health = inject(ApplicationHealth);
  private readonly releases = inject(ServiceReleases);
  private readonly maintenance = inject(Maintenance);
  protected readonly t = inject(Preferences).t;
  protected readonly systemRoute = systemRoute;
  protected readonly admin = this.health.allowed;

  private name(id: string) {
    const areas = new Map<string, Message>([
      ['procurement', 'versionProcurement'],
      ['inventory', 'versionInventory'],
      ['sales', 'versionSales'],
      ['documents', 'versionDocuments'],
      ['ui', 'workspace'],
      ['registry', 'versionRegistry'],
    ]);
    const label = checkLabel(id) ?? serviceLabel(id) ?? areas.get(id);
    return label ? this.t()(label) : id;
  }

  protected readonly message = computed(() => {
    const t = this.t();
    const running = this.releases.running();
    const notice = this.maintenance.state();
    if (notice?.on && !running)
      return `${t('maintenanceActive')} ${notice.reason} ${t('maintenanceKeepInput')}`;
    if (notice && !notice.on && notice.service && !running)
      return t('bannerUpdateRunning').replace(
        '{service}',
        this.name(notice.service),
      );
    if (running?.operation === 'release_update')
      return t('bannerReleaseRunning').replace(
        '{release}',
        running.release ?? '',
      );
    if (running)
      return t(
        running.operation === 'restart'
          ? 'bannerRestartRunning'
          : 'bannerUpdateRunning',
      ).replace('{service}', this.name(running.serviceId));
    const state = this.health.state();
    if (state.kind !== 'observed') return null;
    const down = state.report.application_checks
      .filter((check) => check.readiness !== 'ready')
      .map((check) => this.name(check.service));
    return down.length
      ? t('bannerServicesDown').replace('{services}', down.join(', '))
      : null;
  });
}
