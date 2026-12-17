import {
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { LucidePackagePlus } from '@lucide/angular';
import { SearchCenter, type ReferencePicker } from './search-center';
import type { Article } from './article-api';
import { readBomArticle } from './bom-authoring-api';
import type { BomOwner, BomResult } from './bom-explorer-api';
import { validSku } from './bom-revision-api';
import { BusinessReferenceChoices } from './business-reference-select';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback } from './ui';

@Component({
  selector: 'erp-bom-article-picker',
  imports: [BusinessReferenceChoices, Feedback, LucidePackagePlus],
  template: `
    <button
      type="button"
      [id]="fieldId()"
      [disabled]="disabled()"
      aria-haspopup="dialog"
      (click)="open()"
    >
      <svg lucidePackagePlus aria-hidden="true"></svg>
      {{ t()('bomChooseArticle') }}
    </button>
    <ng-template #results>
      <erp-business-reference-choices
        [options]="choices()"
        [disabled]="disabled()"
        (selected)="choose($event.article)"
      />
      @if (message(); as status) {
        <erp-feedback [message]="t()(status)" />
      }
    </ng-template>
  `,
})
export class BomArticlePicker {
  readonly fieldId = input.required<string>();
  readonly connect = input.required<(signal: AbortSignal) => BomOwner>();
  // Another owner context may read the Article with its own messages.
  readonly read =
    input<(owner: BomOwner, sku: string) => Promise<BomResult<Article>>>(
      readBomArticle,
    );
  readonly disabled = input(false);
  readonly selected = output<Article | null>();
  protected readonly t = inject(Preferences).t;
  private readonly center = inject(SearchCenter);
  private readonly results =
    viewChild.required<TemplateRef<unknown>>('results');
  private picker?: ReferencePicker;
  protected readonly message = signal<Message | null>(null);
  protected readonly choices = signal<
    { id: string; code: string; name: string; article: Article }[]
  >([]);
  private active?: AbortController;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.picker) this.center.finish(this.picker);
    });
  }

  protected open() {
    this.picker = {
      label: 'bomFindArticle',
      results: this.results(),
      search: (text) => void this.find(text),
      reset: () => this.clear(),
    };
    this.center.pick(this.picker);
  }

  private clear() {
    this.active?.abort();
    this.message.set(null);
    this.choices.set([]);
  }

  private async find(text: string) {
    if (this.disabled()) return;
    this.clear();
    const sku = text.trim();
    if (!validSku(sku)) {
      this.message.set('bomSkuInvalid');
      return;
    }
    this.active = new AbortController();
    const owner = this.connect()(this.active.signal);
    if (!owner.current()) return;
    this.message.set('busy');
    const result = await this.read()(owner, sku);
    if (!owner.current()) return;
    if ('value' in result) {
      const article = result.value;
      this.choices.set([
        { id: article.id, code: article.sku, name: article.name, article },
      ]);
      this.message.set(null);
    } else {
      this.message.set(result.message);
    }
  }

  protected choose(article: Article) {
    if (!this.picker || this.disabled()) return;
    this.center.finish(this.picker);
    this.selected.emit(article);
  }
}
