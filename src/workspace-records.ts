import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  untracked,
} from '@angular/core';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { recordScopeQuery } from './record-links';
import type { SalesOrderKind } from './sales-api';
import { SearchHabits } from './search-habits';

interface OpenedRecord {
  area: Message;
  route: [string, string];
  label: string;
  kind?: SalesOrderKind;
}

/** Only owner reads register a record. Never replay a URL or query from
 * browser history. Business labels stay inside the current verified scope. */
@Injectable({ providedIn: 'root' })
export class WorkspaceRecords {
  private readonly api = inject(ArticleApi);
  private readonly habits = inject(SearchHabits);
  private readonly entries = linkedSignal({
    source: this.api.scopedContext,
    computation: (): (OpenedRecord & {
      key: string;
      favorite: boolean;
    })[] => [],
  });
  private readonly links = computed(() => {
    const scope = recordScopeQuery(this.api.grant());
    if (!scope || !this.api.freshCredential()) return [];
    return this.entries().map((entry) => ({
      ...entry,
      query: entry.kind ? { ...scope, kind: entry.kind } : scope,
    }));
  });
  readonly groups = computed(
    () =>
      [
        {
          label: 'favorites',
          items: this.links().filter((item) => item.favorite),
        },
        {
          label: 'recentRecords',
          items: this.links()
            .filter((item) => !item.favorite)
            .slice(0, 6),
        },
      ] as const,
  );

  // Keep the user's order within each area. A list search only borrows
  // records from that list; a global search puts the current area first.
  suggestions(path: string, pageScoped: boolean) {
    const here = ({ route: [area] }: OpenedRecord) =>
      path === area || path.startsWith(`${area}/`);
    return this.groups().map(({ label, items }) => ({
      label,
      items: items
        .filter((entry) => {
          const record = entry.route.join('/');
          return (
            (!pageScoped || here(entry)) &&
            path !== record &&
            !path.startsWith(`${record}/`)
          );
        })
        .sort((a, b) => Number(here(b)) - Number(here(a))),
    }));
  }

  watch(record: () => OpenedRecord | null) {
    // A changed label, save or owner retry on this page is not another visit.
    let previous: string | undefined;
    effect(() => {
      const item = record();
      if (!item) return;
      untracked(() => {
        if (!this.api.grant() || !this.api.credentialStillCurrent()) return;
        const key = `${item.route.join('/')}:${item.kind ?? ''}`;
        if (previous !== key) this.habits.opened(key);
        previous = key;
        this.entries.update((entries) => {
          const favorite = entries.some(
            (entry) => entry.key === key && entry.favorite,
          );
          const rest = entries.filter((entry) => entry.key !== key);
          return [
            { ...item, key, favorite },
            ...rest.filter((entry, index) => index < 9 || entry.favorite),
          ];
        });
      });
    });
  }

  toggle(key: string) {
    this.entries.update((entries) =>
      entries.map((entry) =>
        entry.key === key ? { ...entry, favorite: !entry.favorite } : entry,
      ),
    );
  }
}
