import {
  computed,
  effect,
  inject,
  linkedSignal,
  type Signal,
} from '@angular/core';
import { ArticleApi, isArticleId } from './article-api';
import type { Message } from './messages';

export type PimRead<T> =
  { kind: 'ready'; value: T } | { kind: 'denied' | 'unavailable' };

export type PimChange<T> = {
  label: Message;
  details: readonly string[];
  method: 'POST' | 'PUT' | 'DELETE';
  suffix: string;
  json?: object;
  file?: File;
  matches: (value: T) => boolean;
};

export function pimRequest(
  headers: Record<string, string>,
  signal: AbortSignal,
  timeout = 10000,
): RequestInit {
  return {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    cache: 'no-store',
    redirect: 'error',
  };
}

export function pimEditor<T>(
  articleId: Signal<string>,
  readGrant: string,
  writeGrant: string | (() => boolean),
  read: (
    id: string,
    headers: Record<string, string>,
    signal: AbortSignal,
  ) => Promise<PimRead<T>>,
  evidenceRevision?: Signal<number>,
) {
  const api = inject(ArticleApi);
  const scope = computed(() => {
    const id = articleId().toLowerCase();
    const context = api.scopedContext();
    const revision = evidenceRevision?.();
    const grant = api.grant();
    return isArticleId(id) &&
      api.canSearchArticles() &&
      grant?.permissions.includes(readGrant)
      ? {
          id,
          context,
          revision,
          writable:
            typeof writeGrant === 'string'
              ? grant.permissions.includes(writeGrant)
              : writeGrant(),
        }
      : null;
  });
  const result = linkedSignal({
    source: scope,
    computation: (access): PimRead<T> | null =>
      access ? null : { kind: 'denied' },
  });
  const draft = linkedSignal({
    source: scope,
    computation: (): PimChange<T> | null => null,
  });
  const busy = linkedSignal({ source: scope, computation: () => false });
  const outcome = linkedSignal({
    source: scope,
    computation: (): Message | null => null,
  });
  let controller: AbortController | undefined;
  const value = computed(() => {
    const response = result();
    return response?.kind === 'ready' ? response.value : null;
  });
  const canWrite = computed(() => !!scope()?.writable && !!value() && !busy());

  effect((onCleanup) => {
    const access = scope();
    if (!access || !api.credentialStillCurrent()) return;
    const request = new AbortController();
    controller = request;
    onCleanup(() => request.abort());
    const headers = api.requestHeaders();
    void read(access.id, headers, request.signal).then((response) => {
      if (
        !request.signal.aborted &&
        scope() === access &&
        api.credentialStillCurrent()
      )
        result.set(response);
    });
  });

  async function refresh() {
    const access = scope();
    const signal = controller?.signal;
    if (
      !access ||
      !signal ||
      signal.aborted ||
      busy() ||
      !api.credentialStillCurrent()
    )
      return;
    draft.set(null);
    busy.set(true);
    result.set(null);
    const response = await read(access.id, api.requestHeaders(), signal);
    if (signal.aborted || scope() !== access || !api.credentialStillCurrent())
      return;
    result.set(response);
    busy.set(false);
  }

  async function save(): Promise<T | null> {
    const access = scope();
    const change = draft();
    const signal = controller?.signal;
    if (
      !access ||
      !change ||
      !signal ||
      signal.aborted ||
      !canWrite() ||
      !api.credentialStillCurrent()
    )
      return null;
    const headers = api.requestHeaders();
    busy.set(true);
    outcome.set(null);
    draft.set(null);
    let status = 0;
    try {
      const response = await fetch(
        `/v1/articles/${access.id}${change.suffix}`,
        {
          ...pimRequest(
            {
              ...headers,
              ...(change.file
                ? { 'Content-Type': change.file.type }
                : change.json
                  ? { 'Content-Type': 'application/json' }
                  : {}),
            },
            signal,
            change.file ? 30000 : 10000,
          ),
          method: change.method,
          body:
            change.file ??
            (change.json ? JSON.stringify(change.json) : undefined),
        },
      );
      status = response.status;
      void response.body?.cancel().catch(() => undefined);
    } catch {
      // The write may have reached the owner. Never retry it automatically.
    }
    const current = () =>
      !signal.aborted && scope() === access && api.credentialStillCurrent();
    if (!current()) return null;
    result.set(null);
    const readback = await read(access.id, headers, signal);
    if (!current()) return null;
    result.set(readback);
    busy.set(false);
    outcome.set(
      status === 401 || status === 403
        ? 'pimWriteDenied'
        : status === 409
          ? 'pimWriteConflict'
          : [400, 413, 415, 422].includes(status)
            ? 'pimWriteRejected'
            : status === 404 || status === 405
              ? 'pimWriteUnavailable'
              : (status === 200 || status === 201) &&
                  readback.kind === 'ready' &&
                  change.matches(readback.value)
                ? 'pimWriteSaved'
                : 'pimWriteUnconfirmed',
    );
    return readback.kind === 'ready' ? readback.value : null;
  }

  return { result, value, canWrite, busy, draft, outcome, refresh, save };
}
