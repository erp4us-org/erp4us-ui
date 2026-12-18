import {
  computed,
  inject,
  Injectable,
  linkedSignal,
  signal,
  type TemplateRef,
} from '@angular/core';
import { ArticleApi } from './article-api';
import type { Message } from './messages';

export interface ReferencePicker {
  label: Message;
  results: TemplateRef<unknown>;
  search: (text: string) => void;
  reset: () => void;
}

// Opens the central search from anywhere (start page, shortcuts) and keeps this tab's recent searches.
@Injectable({ providedIn: 'root' })
export class SearchCenter {
  private readonly api = inject(ArticleApi);
  // A new session or another company starts over; expired access that is
  // renewed for the same session resumes the open search.
  private readonly context = computed(
    () => [this.api.credentialGeneration(), this.api.selectedIndex()] as const,
  );
  private readonly requests = linkedSignal({
    source: this.context,
    computation: (): { text: string; ask?: true; label?: string } | null =>
      null,
  });
  readonly openRequest = this.requests.asReadonly();
  private readonly recentEntries = linkedSignal({
    source: this.context,
    computation: (): readonly string[] => [],
  });
  readonly recent = this.recentEntries.asReadonly();
  private readonly selection = signal<ReferencePicker | null>(null);
  readonly picker = this.selection.asReadonly();

  pick(picker: ReferencePicker) {
    this.selection.set(picker);
  }

  finish(picker: ReferencePicker) {
    if (this.selection() !== picker) return;
    picker.reset();
    this.selection.set(null);
  }

  open(text = '') {
    this.requests.set({ text });
  }

  /** Opens the central search and sends the question to the assistant;
   * the conversation shows `label` in its place. */
  ask(text: string, label?: string) {
    this.requests.set({ text, ask: true, label });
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
