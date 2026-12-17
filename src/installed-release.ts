import { computed, inject, Injectable, signal } from '@angular/core';
import { readBoundedJson } from './bounded-json';
import { releaseName } from './release-overview';
import { ServiceReleases } from './service-releases-api';

export async function readMetadata(
  path: string,
  limit: number,
  signal?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(5000);
  return fetch(path, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
    .then((response) =>
      response.ok &&
      response.headers.get('content-type')?.includes('application/json')
        ? readBoundedJson(response, limit)
        : null,
    )
    .catch(() => null);
}

/** The footer and help use the same release, even without administrative access. */
@Injectable({ providedIn: 'root' })
export class InstalledRelease {
  private readonly diagnostics = inject(ServiceReleases);
  private readonly served = signal<string | null>(null);
  private readonly overview = computed(() => {
    const state = this.diagnostics.state();
    return state.kind === 'observed' ? state.overview : null;
  });
  readonly name = computed(
    () => this.served() ?? this.overview()?.release ?? null,
  );
  readonly matches = computed(() => {
    const overview = this.overview();
    return (
      !overview?.differs.length &&
      (!overview?.release || overview.release === this.name())
    );
  });
  readonly ready = readMetadata('/release.json', 512).then((body) =>
    this.served.set(releaseName(body)),
  );
}
