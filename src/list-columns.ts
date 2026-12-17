import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
  untracked,
  type TemplateRef,
} from '@angular/core';
import { ArticleApi } from './article-api';
import { BrowserIdentity } from './browser-identity';
import { ListPreferences } from './list-preferences';

/** The current directory lends its column chooser to the shell's settings rail. */
@Injectable({ providedIn: 'root' })
export class DirectoryColumns {
  private readonly current = signal<readonly TemplateRef<unknown>[]>([]);
  readonly settings = this.current.asReadonly();

  show(template: TemplateRef<unknown>) {
    this.current.update((current) => [...current, template]);
    return () =>
      this.current.update((current) =>
        current.filter((item) => item !== template),
      );
  }
}

/** Stable list and column IDs, independent of translations and display order. */
export function listColumns<Id extends string>(
  definition: () => {
    list: string | null;
    available: readonly Id[];
    defaults: readonly Id[];
  },
) {
  const api = inject(ArticleApi);
  const identity = inject(BrowserIdentity);
  const config = computed(() => {
    const { list, available, defaults } = definition();
    const actor = api.actorId();
    const scope = api.grant();
    const storageKey =
      actor && scope && list
        ? `erp4us.columns.${scope.tenant_id}.${scope.organization_id}.${actor}.${list}`
        : null;
    return { storageKey, list, available, defaults };
  });
  const storage = computed(() => config().storageKey);
  const selected = linkedSignal({
    source: storage,
    computation: (storageKey): readonly string[] | null => {
      if (!storageKey) return null;
      try {
        const saved: unknown = JSON.parse(
          localStorage.getItem(storageKey) ?? 'null',
        );
        if (Array.isArray(saved) && saved.every((id) => typeof id === 'string'))
          return saved;
      } catch {
        // Preferences still work in memory.
      }
      return null;
    },
  });
  const visible = computed(() => {
    const { available, defaults } = config();
    const saved = selected();
    return saved ? available.filter((id) => saved.includes(id)) : defaults;
  });
  function cache(next: readonly string[] | null) {
    const storageKey = storage();
    selected.set(next);
    if (!storageKey) return;
    try {
      if (next === null) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Private browsing may disable storage.
    }
  }
  const remote = signal<ListPreferences | null>(null);
  effect((cleanup) => {
    const key = storage();
    const context = api.scopedContext();
    if (!key || !identity.available()?.workspacePreferences) {
      remote.set(null);
      return;
    }
    const controller = new AbortController();
    cleanup(() => controller.abort());
    untracked(() => {
      const list = config().list;
      if (!list) return;
      const preferences = new ListPreferences(api, list, (columns) => {
        if (storage() === key && api.scopedContext() === context)
          cache(columns);
      });
      remote.set(preferences);
      void preferences.load(controller.signal);
    });
  });
  function save(next: readonly Id[] | null) {
    cache(next);
    void remote()?.save(next ?? config().defaults);
  }
  return {
    visible,
    loading: computed(() => remote()?.loading() ?? false),
    notice: computed(() => remote()?.notice() ?? null),
    toggle: (id: Id, on: boolean) =>
      save(
        config().available.filter((item) =>
          item === id ? on : visible().includes(item),
        ),
      ),
    reset: () => save(null),
  };
}
