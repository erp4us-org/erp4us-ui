import {
  DestroyRef,
  inject,
  Injectable,
  signal,
  type Signal,
  type TemplateRef,
} from '@angular/core';
import type { Message } from './messages';

// A list page lends the central Workspace search its own query and variables.
export interface PageSearchContext {
  label: Message;
  // The central search's placeholder in plain words ("Search users");
  // without one it shows the generic placeholder.
  placeholder?: Message;
  query: Signal<string>;
  search(text: string): void;
  filters?: Signal<TemplateRef<unknown> | undefined>;
  clear?(): void;
  // Who keeps the search in the link: the shared search as `q` ('shared'),
  // the page with its own parameters ('page'), or nobody ('memory', for
  // pages whose links accept only their own keys).
  url: 'shared' | 'page' | 'memory';
  // False while the page cannot show its list, e.g. without the read grant;
  // the header then offers no page search.
  available?: Signal<boolean>;
}

@Injectable({ providedIn: 'root' })
export class PageSearch {
  private readonly active = signal<PageSearchContext | null>(null);
  readonly context = this.active.asReadonly();

  register(context: PageSearchContext, destroyRef = inject(DestroyRef)) {
    this.active.set(context);
    destroyRef.onDestroy(() => this.release(context));
  }

  release(context: PageSearchContext) {
    if (this.active() === context) this.active.set(null);
  }

  // For views that show a list only in some states (e.g. catalog vs. detail).
  claim(context: PageSearchContext) {
    this.active.set(context);
  }
}
