import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  signal,
  type Signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, type RouterStateSnapshot } from '@angular/router';

const product = 'erp4us';
const separator = ' · ';

/** What the shared page header shows: its title and the list page it
 * belongs to (the last breadcrumb below the module), both translated. */
export interface PageTitleSource {
  readonly title: Signal<string>;
  readonly parent: Signal<string | undefined>;
}

/**
 * The browser tab title: `<page> · erp4us`, or `<record> · <page> · erp4us`
 * on a record page. The shared page header registers the visible page title,
 * record pages register their record's label, and the router's title strategy
 * supplies the route title as a fallback for pages without a header.
 */
@Injectable({ providedIn: 'root' })
export class DocumentTitle {
  private readonly pages = signal<readonly PageTitleSource[]>([]);
  private readonly records = signal<
    readonly Signal<string | null | undefined>[]
  >([]);
  /** The label of the record the current page shows, once it is known. */
  readonly recordLabel = computed(
    () => this.records().at(-1)?.()?.trim() || undefined,
  );
  /** The route's own `title`, set by the router after each navigation. */
  readonly routeTitle = signal<string | undefined>(undefined);

  readonly text = computed(() => {
    const page = this.pages().at(-1);
    const record = this.records().at(-1);
    // On a record page the header shows the record, so the tab names the
    // list it belongs to; until the record loads only that page shows.
    const name = record ? (page?.parent() ?? page?.title()) : page?.title();
    const parts = [record?.()?.trim(), name?.trim() || this.routeTitle()]
      .filter((part): part is string => Boolean(part))
      .filter((part, index, all) => part !== all[index - 1]);
    return [...parts, product].join(separator);
  });

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(this.text()));
  }

  /** Registers the visible page header until `destroyRef` ends. */
  page(source: PageTitleSource, destroyRef = inject(DestroyRef)): void {
    this.pages.update((pages) => [...pages, source]);
    destroyRef.onDestroy(() =>
      this.pages.update((pages) => pages.filter((item) => item !== source)),
    );
  }

  /** Names the record the current page shows, e.g. its number. Call from a
   * record page's injection context; the label leaves with the page. */
  record(
    label: () => string | null | undefined,
    destroyRef = inject(DestroyRef),
  ): void {
    const source = computed(label);
    this.records.update((records) => [...records, source]);
    destroyRef.onDestroy(() =>
      this.records.update((records) =>
        records.filter((item) => item !== source),
      ),
    );
  }
}

/** Router hook: keeps the tab title current on every navigation. */
@Injectable({ providedIn: 'root' })
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(DocumentTitle);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.routeTitle.set(this.buildTitle(snapshot));
  }
}
