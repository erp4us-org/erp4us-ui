import { Injectable, signal } from '@angular/core';

// Opens the central search from anywhere (start page, shortcuts) and keeps this tab's recent searches.
@Injectable({ providedIn: 'root' })
export class SearchCenter {
  private readonly requests = signal<{ text: string } | null>(null);
  readonly openRequest = this.requests.asReadonly();
  private readonly recentEntries = signal<readonly string[]>([]);
  readonly recent = this.recentEntries.asReadonly();

  open(text = '') {
    this.requests.set({ text });
  }

  remember(text: string) {
    const entry = text.trim();
    if (!entry || entry.length > 80) return;
    this.recentEntries.update((items) =>
      [entry, ...items.filter((item) => item !== entry)].slice(0, 6),
    );
  }

  forget() {
    this.recentEntries.set([]);
  }
}
