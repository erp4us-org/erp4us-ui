import {
  computed,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { ArticleApi } from './article-api';
import {
  POLL_MS,
  readPreview,
  runtimeReport,
  type RuntimeReport,
} from './diagnostics-preview-api';
import type { Message } from './messages';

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
