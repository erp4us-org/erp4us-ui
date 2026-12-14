import { Injectable, signal } from '@angular/core';

// Personal column choice for Article lists; stored only in this browser.
export const catalogColumns = [
  'traits',
  'situation',
  'stock',
  'ordered',
  'price',
] as const;
export type CatalogColumn = (typeof catalogColumns)[number];

const KEY = 'erp4us.article-catalog-columns';
const DEFAULT: readonly CatalogColumn[] = ['traits', 'situation'];

function load(): readonly CatalogColumn[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(value))
      return catalogColumns.filter((column) => value.includes(column));
  } catch {
    // Unreadable settings fall back to the default view.
  }
  return DEFAULT;
}

@Injectable({ providedIn: 'root' })
export class CatalogColumns {
  private readonly selected = signal(load());
  readonly visible = this.selected.asReadonly();

  shows(column: CatalogColumn) {
    return this.selected().includes(column);
  }

  toggle(column: CatalogColumn, on: boolean) {
    const next = catalogColumns.filter((candidate) =>
      candidate === column ? on : this.selected().includes(candidate),
    );
    this.selected.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private mode: keep the choice for this session only.
    }
  }

  reset() {
    this.selected.set(DEFAULT);
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing stored.
    }
  }
}
