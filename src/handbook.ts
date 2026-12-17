import { Component, inject, Injectable, input, resource } from '@angular/core';
import { InstalledRelease, readMetadata } from './installed-release';
import { Preferences } from './preferences';

const site = 'https://erp4us-org.github.io';
export const receiptHelp = 'inventory.goods-receipt.open';

// Only procedural questions are answered from public guidance. A request
// for quantities on a particular order must still go to the owning service.
export function receiptQuestion(question: string) {
  return /^(?:how (?:do|can) i (?:check|see|find) (?:the )?(?:open|remaining|outstanding) quantity (?:on|for|in) (?:a |the )?goods receipt|wie (?:prüfe|sehe|finde) ich (?:die )?(?:offene menge|restmenge) (?:beim|im|zum) wareneingang)\??$/iu.test(
    question,
  );
}

export type HandbookResult = {
  kind: 'handbook';
  href: string;
  passage?: { text: string; heading: string; version: string };
};

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value))
    return value as Record<string, unknown>;
  return undefined;
}

@Injectable({ providedIn: 'root' })
export class Handbook {
  private readonly installed = inject(InstalledRelease);
  private readonly locale = inject(Preferences).locale;
  async receipt(signal: AbortSignal): Promise<HandbookResult> {
    await this.installed.ready;
    const locale = this.locale();
    const directory = locale === 'de' ? '/de/docs/' : '/docs/';
    const choose: HandbookResult = { kind: 'handbook', href: site + directory };
    const version = this.installed.name();
    if (!version || !this.installed.matches() || signal.aborted) return choose;
    // Retrieve the language edition, never send a question, scope or record ID.
    const index = record(
      await readMetadata(
        `${site}/docs/help/${version}/${locale}.json`,
        65536,
        signal,
      ),
    );
    if (
      index?.['version'] !== version ||
      index['locale'] !== locale ||
      this.installed.name() !== version ||
      !this.installed.matches() ||
      locale !== this.locale()
    )
      return choose;
    const section = record(record(index['sections'])?.[receiptHelp]);
    if (section?.['audience'] !== 'user') return choose;
    const { path, heading, text } = section;
    const prefix = `${directory}${version}/`;
    if (
      typeof path !== 'string' ||
      !path.startsWith(prefix) ||
      !/^[a-z0-9-]+\/#[a-z0-9-]+$/.test(path.slice(prefix.length)) ||
      typeof heading !== 'string' ||
      !heading.trim() ||
      heading.length > 160 ||
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 800
    )
      return choose;
    return {
      kind: 'handbook',
      href: site + path,
      passage: { text, heading, version },
    };
  }
}

@Component({
  selector: 'erp-handbook-answer',
  template: `
    @if (answer().passage; as passage) {
      <p dir="auto">{{ passage.text }}</p>
      <p>
        {{ t()('assistantSources') }}:
        <a [href]="answer().href" target="_blank" rel="noopener noreferrer"
          >{{ passage.heading }} · {{ passage.version }}</a
        >
      </p>
    } @else {
      <p>{{ t()('handbookCheckRelease') }}</p>
      <a [href]="answer().href" target="_blank" rel="noopener noreferrer">{{
        t()('handbookChoose')
      }}</a>
    }
  `,
})
export class HandbookAnswer {
  protected readonly t = inject(Preferences).t;
  readonly answer = input.required<HandbookResult>();
}

@Component({
  selector: 'erp-receipt-guide',
  imports: [HandbookAnswer],
  template: `
    @if (section.value(); as answer) {
      <erp-handbook-answer [answer]="answer" />
    } @else if (section.isLoading()) {
      <p role="status">{{ prefs.t()('busy') }}</p>
    }
  `,
})
export class ReceiptGuide {
  protected readonly prefs = inject(Preferences);
  private readonly handbook = inject(Handbook);
  protected readonly section = resource({
    params: () =>
      this.prefs.panel() === 'open' ? this.prefs.locale() : undefined,
    loader: ({ abortSignal }) => this.handbook.receipt(abortSignal),
  });
}
