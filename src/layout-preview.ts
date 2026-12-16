import { computed, effect, Injectable, signal } from '@angular/core';

export type LayoutVariant = 'a' | 'b';

const storageKey = 'erp4us.ui.layout';

function stored(): LayoutVariant {
  try {
    return localStorage.getItem(storageKey) === 'b' ? 'b' : 'a';
  } catch {
    return 'a';
  }
}

/**
 * Local preview switch for the compact layout prototype (variant B: one
 * sidebar, full breadcrumb, compact process bars). `?layout=b` turns it on in
 * this browser, `?layout=a` turns it off again; the default stays A.
 */
@Injectable({ providedIn: 'root' })
export class LayoutPreview {
  readonly variant = signal<LayoutVariant>(stored());
  readonly compact = computed(() => this.variant() === 'b');

  constructor() {
    this.read(location.search);
    effect(() => {
      const value = this.variant();
      try {
        if (value === 'b') localStorage.setItem(storageKey, value);
        else localStorage.removeItem(storageKey);
      } catch {
        /* The preview still works in memory when storage is disabled. */
      }
    });
    effect(() => {
      document.documentElement.dataset['layout'] = this.variant();
    });
  }

  /** Applies a `layout` query parameter from a URL's search part. */
  read(search: string): void {
    const value = new URLSearchParams(search).get('layout');
    if (value === 'a' || value === 'b') this.variant.set(value);
  }
}
