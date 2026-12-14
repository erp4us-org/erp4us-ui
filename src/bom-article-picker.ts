import {
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideSearch } from '@lucide/angular';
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
  imports: [
    BusinessReferenceChoices,
    Feedback,
    LucideSearch,
    ReactiveFormsModule,
  ],
  template: `
    <form class="filter-bar" (submit)="$event.preventDefault(); find()">
      <label [for]="fieldId()">{{ t()('bomFindArticle') }}</label>
      <input
        [id]="fieldId()"
        [formControl]="sku"
        maxlength="32"
        (input)="clear()"
        required
      />
      <button type="submit" [disabled]="disabled()">
        <svg lucideSearch aria-hidden="true"></svg>{{ t()('bomFindArticle') }}
      </button>
    </form>
    <erp-business-reference-choices
      [options]="choices()"
      [disabled]="disabled()"
      (selected)="choose($event.article)"
    />
    @if (message(); as status) {
      <erp-feedback [message]="t()(status)" />
    }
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
  protected readonly sku = new FormControl('', { nonNullable: true });
  protected readonly message = signal<Message | null>(null);
  protected readonly choices = signal<
    { id: string; code: string; name: string; article: Article }[]
  >([]);
  private active?: AbortController;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.active?.abort());
  }

  protected clear() {
    this.active?.abort();
    this.message.set(null);
    this.choices.set([]);
    this.selected.emit(null);
  }

  protected async find() {
    if (this.disabled()) return;
    this.clear();
    const sku = this.sku.value.trim();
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
    this.selected.emit(article);
  }
}
