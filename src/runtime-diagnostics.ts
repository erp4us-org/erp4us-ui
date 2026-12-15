import {
  Component,
  computed,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { ADMINISTRATION_DETAILS_STYLE } from './administration-format';
import { ArticleApi } from './article-api';
import {
  POLL_MS,
  readPreview,
  runtimeReport,
  type RuntimeReport,
} from './diagnostics-preview-api';
import type { Message } from './messages';
import { Preferences } from './preferences';

const RUNTIME_STATUS: Record<RuntimeReport['state'], Message> = {
  fresh: 'runtimeCurrent',
  stale: 'runtimeStale',
  unavailable: 'runtimeUnavailable',
  denied: 'runtimeDenied',
  unknown: 'runtimeUnknown',
};

// One runtime observation per administration view, shared by its summaries.
// A scope or credential transition aborts the read and discards the report.
@Injectable()
export class RuntimeObservation {
  private readonly api = inject(ArticleApi);
  readonly allowed = this.api.canReadRuntime;
  readonly report = signal<RuntimeReport | null>(null);
  readonly notice = computed<Message>(() => {
    if (!this.allowed()) return 'runtimeRestricted';
    const report = this.report();
    return report ? RUNTIME_STATUS[report.state] : 'runtimeLoading';
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.allowed()) return;
      const lifetime = new AbortController();
      const signal = AbortSignal.any([
        this.api.diagnosticsContext(),
        lifetime.signal,
      ]);
      let poll: number | undefined;
      let expiry: number | undefined;
      const refresh = async () => {
        const reply = await readPreview(
          '/v1/admin/runtime',
          untracked(() => this.api.bearerHeaders()),
          signal,
        );
        if (signal.aborted) return;
        const now = Date.now();
        const report: RuntimeReport =
          reply.kind === 'ok'
            ? runtimeReport(reply.body, now)
            : { state: reply.kind === 'denied' ? 'denied' : 'unavailable' };
        window.clearTimeout(expiry);
        this.report.set(report);
        if (report.state === 'fresh') {
          expiry = window.setTimeout(() => {
            this.report.set({ state: 'stale', observedAt: report.observedAt });
          }, report.expiresAt - now);
        }
        if (reply.kind !== 'denied')
          poll = window.setTimeout(() => void refresh(), POLL_MS);
      };
      signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(poll);
          window.clearTimeout(expiry);
          this.report.set(null);
        },
        { once: true },
      );
      untracked(() => void refresh());
      onCleanup(() => lifetime.abort());
    });
  }
}

@Component({
  selector: 'erp-service-lifecycle',
  styles: [ADMINISTRATION_DETAILS_STYLE],
  template: `
    <section class="card" aria-labelledby="lifecycle-title">
      <h2 id="lifecycle-title">{{ t()('serviceLifecycle') }}</h2>
      <dl class="entity-details">
        <dt>{{ t()('serviceDeploymentEvidence') }}</dt>
        <dd>{{ t()('serviceDeploymentUnavailable') }}</dd>
        <dt>{{ t()('serviceRestart') }}</dt>
        <dd>
          <span role="status">{{
            t()(
              hasRestartGrant()
                ? 'serviceRestartUnavailable'
                : 'serviceRestartDenied'
            )
          }}</span>
        </dd>
        <dt>{{ t()('serviceSelectiveUpdate') }}</dt>
        <dd>{{ t()('serviceSelectiveUpdateUnavailable') }}</dd>
        <dt>{{ t()('serviceReset') }}</dt>
        <dd>{{ t()('serviceResetUnavailable') }}</dd>
      </dl>
      <div class="actions">
        <a href="https://github.com/erp4us-org/erp4us/issues/154">{{
          t()('serviceLifecycleIssue')
        }}</a>
        @if (hasRestartGrant()) {
          <a href="https://github.com/erp4us-org/erp4us/issues/324">{{
            t()('serviceRestartProofIssue')
          }}</a>
        }
        <a href="https://github.com/erp4us-org/erp4us-platform/issues/74">{{
          t()('servicePlanIssue')
        }}</a>
      </div>
    </section>
  `,
})
export class ServiceLifecycle {
  readonly t = inject(Preferences).t;
  readonly hasRestartGrant = inject(ArticleApi).hasRestartGrant;
}
