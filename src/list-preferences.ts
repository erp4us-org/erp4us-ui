import { signal } from '@angular/core';
import type { ArticleApi } from './article-api';
import { readBoundedJson } from './bounded-json';
import type { Message } from './messages';

interface Layout {
  revision: number;
  columns: string[];
}

function isLayout(raw: unknown): raw is Layout {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('revision' in raw) ||
    !('columns' in raw)
  )
    return false;
  const { revision, columns } = raw;
  return (
    typeof revision === 'number' &&
    Number.isSafeInteger(revision) &&
    revision > 0 &&
    Array.isArray(columns) &&
    columns.length <= 64 &&
    columns.every(
      (id) => typeof id === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(id),
    ) &&
    new Set(columns).size === columns.length
  );
}

/** One list in one verified session. Serialize edits against the last read revision. */
export class ListPreferences {
  readonly notice = signal<Message | null>(null);
  readonly loading = signal(true);
  private readonly context: ReturnType<ArticleApi['scopedContext']>;
  private revision = 0;
  private writing = false;
  private pending?: readonly string[];

  constructor(
    private readonly api: ArticleApi,
    private readonly key: string,
    private readonly apply: (columns: readonly string[]) => void,
  ) {
    this.context = api.scopedContext();
  }

  private async request(columns?: readonly string[], signal?: AbortSignal) {
    const timeout = AbortSignal.timeout(5000);
    const headers = this.api.requestHeaders();
    const response = await fetch(
      `/v1/workspace/preferences/${encodeURIComponent(this.key)}`,
      {
        method: columns ? 'PUT' : 'GET',
        headers: columns
          ? { ...headers, 'Content-Type': 'application/json' }
          : headers,
        body: columns
          ? JSON.stringify({ expected_revision: this.revision, columns })
          : undefined,
        cache: 'no-store',
        redirect: 'error',
        mode: 'same-origin',
        credentials: 'omit',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    );
    if (!columns && response.status === 404) return null;
    if (columns && response.status === 409) return 'conflict';
    if (response.status !== 200) throw new Error('Layout unavailable');
    const layout = await readBoundedJson(response, 8192);
    if (!isLayout(layout)) throw new Error('Invalid layout');
    return layout;
  }

  async load(signal?: AbortSignal) {
    this.loading.set(true);
    try {
      const layout = await this.request(undefined, signal);
      if (
        signal?.aborted ||
        this.context !== this.api.scopedContext() ||
        layout === 'conflict'
      )
        return;
      this.revision = layout?.revision ?? 0;
      if (layout) this.apply(layout.columns);
    } catch {
      this.notice.set('columnsLocal');
    } finally {
      this.loading.set(false);
    }
  }

  async save(columns: readonly string[]) {
    this.pending = columns;
    if (this.writing || this.loading()) return;
    this.writing = true;
    try {
      while (
        this.pending &&
        this.api.scopedContext() === this.context &&
        this.api.credentialStillCurrent()
      ) {
        const next = this.pending;
        this.pending = undefined;
        const saved = await this.request(next);
        if (this.api.scopedContext() !== this.context) return;
        if (saved === 'conflict') {
          this.pending = undefined;
          this.notice.set('columnsConflict');
          await this.load();
          return;
        }
        if (!saved || saved.revision !== this.revision + 1)
          throw new Error('Invalid revision');
        this.revision = saved.revision;
        this.notice.set(null);
      }
    } catch {
      this.notice.set('columnsLocal');
    } finally {
      this.writing = false;
    }
  }
}
