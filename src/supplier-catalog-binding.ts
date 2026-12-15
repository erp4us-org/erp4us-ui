import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideLink, LucideSearch } from '@lucide/angular';
import { ArticleApi } from './article-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import {
  findArticleBySku,
  importSupplierBindings,
  maxBindings,
  type ArticleLookup,
  type BindingImport,
} from './supplier-catalog-api';
import { TableScroll } from './table-scroll';
import { Feedback } from './ui';

const lookupMessages = {
  missing: 'supplierBindingNoArticle',
  denied: 'supplierBindingArticleDenied',
  invalid: 'supplierBindingSkuInvalid',
  unavailable: 'supplierBindingArticleUnavailable',
} as const satisfies Record<Exclude<ArticleLookup['kind'], 'found'>, Message>;

const importMessages = {
  recorded: 'supplierBindingRecorded',
  conflict: 'supplierBindingConflict',
  rejected: 'supplierBindingRejected',
  'not-found': 'supplierBindingNotFound',
  denied: 'supplierBindingDenied',
  unavailable: 'supplierBindingUnavailable',
} as const satisfies Record<BindingImport['kind'], Message>;

@Component({
  selector: 'erp-supplier-catalog-binding',
  imports: [
    Feedback,
    LucideLink,
    LucideSearch,
    ReactiveFormsModule,
    TableScroll,
  ],
  template: `
    <section class="card" aria-labelledby="supplier-binding-title">
      <h2 id="supplier-binding-title">{{ t()('supplierBinding') }}</h2>
      <p id="supplier-binding-permanent">
        {{ t()('supplierBindingIntro') }}
      </p>
      @if (items().length > limit) {
        <p>{{ t()('supplierBindingLimit') }}</p>
      }
      <form (submit)="$event.preventDefault(); check()">
        <erp-table-scroll labelledBy="supplier-binding-title">
          <table class="workspace-table bindings">
            <caption>
              {{
                t()('supplierBindingCaption')
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ t()('supplierBindingItem') }}</th>
                <th scope="col">{{ t()('supplierBindingSku') }}</th>
                <th scope="col">{{ t()('supplierBindingArticle') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of shown(); track item; let i = $index) {
                <tr>
                  <th scope="row">
                    <bdi class="technical">{{ item }}</bdi>
                  </th>
                  <td>
                    <input
                      class="technical"
                      [formControl]="skus.at(i)"
                      [attr.aria-label]="t()('supplierBindingSku') + ' ' + item"
                      maxlength="32"
                      autocomplete="off"
                      spellcheck="false"
                    />
                  </td>
                  <td>
                    @if (lookups()[i]; as lookup) {
                      @if (lookup.kind === 'found') {
                        {{ lookup.article.name }}
                      } @else {
                        {{ t()(lookupMessages[lookup.kind]) }}
                      }
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </erp-table-scroll>
        <div class="actions">
          <button type="submit" [disabled]="busy()">
            <svg lucideSearch aria-hidden="true"></svg
            >{{ t()('supplierBindingCheck') }}
          </button>
          @if (ready().length) {
            <button
              type="button"
              class="primary"
              aria-describedby="supplier-binding-permanent"
              [disabled]="busy()"
              (click)="record()"
            >
              <svg lucideLink aria-hidden="true"></svg
              >{{ t()('supplierBindingRecord') }} ({{ ready().length }})
            </button>
          }
        </div>
      </form>
      <erp-feedback [tone]="feedback().tone" [message]="feedback().message" />
    </section>
  `,
  styles: `
    .bindings {
      overflow-wrap: normal;
    }
    .bindings :is(th, td) {
      white-space: nowrap;
    }
    .bindings input {
      inline-size: 14ch;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-2);
    }
  `,
})
export class SupplierCatalogBinding {
  private readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  protected readonly lookupMessages = lookupMessages;
  protected readonly limit = maxBindings;
  readonly supplierId = input.required<string>();
  /** Supplier item IDs without a binding in the current preview. */
  readonly items = input.required<string[]>();
  readonly recorded = output<void>();
  protected readonly shown = computed(() => this.items().slice(0, maxBindings));
  protected readonly skus = new FormArray<FormControl<string>>([]);
  protected readonly lookups = signal<(ArticleLookup | null)[]>([]);
  protected readonly busy = signal(false);
  protected readonly message = signal<Message | null>(null);
  protected readonly ready = computed(() =>
    this.lookups().flatMap((lookup, index) =>
      lookup?.kind === 'found'
        ? [
            {
              supplierId: this.supplierId(),
              value: this.shown()[index] ?? '',
              articleId: lookup.article.id,
            },
          ]
        : [],
    ),
  );
  protected readonly feedback = computed(() => {
    const message = this.message();
    return {
      tone:
        message === 'supplierBindingRecorded' || message === 'busy'
          ? ('neutral' as const)
          : ('error' as const),
      message: message ? this.t()(message) : '',
    };
  });
  private lifetime = new AbortController();

  constructor() {
    effect(() => {
      const items = this.shown();
      this.supplierId();
      this.api.scopedContext();
      untracked(() => {
        this.lifetime.abort();
        this.lifetime = new AbortController();
        this.busy.set(false);
        this.message.set(null);
        this.skus.clear({ emitEvent: false });
        items.forEach(() =>
          this.skus.push(new FormControl('', { nonNullable: true }), {
            emitEvent: false,
          }),
        );
        this.lookups.set(items.map(() => null));
      });
    });
    // A changed SKU needs a new check before anything is recorded.
    this.skus.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.lookups.set(this.shown().map(() => null));
      if (this.message() !== 'busy') this.message.set(null);
    });
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  protected async check() {
    if (this.busy()) return;
    const values = this.skus.getRawValue().map((sku) => sku.trim());
    if (values.every((sku) => !sku)) {
      this.message.set('supplierBindingNoSku');
      return;
    }
    const signal = this.lifetime.signal;
    const headers = this.api.requestHeaders();
    this.busy.set(true);
    this.message.set('busy');
    const lookups = await Promise.all(
      values.map((sku) =>
        sku ? findArticleBySku(sku, headers, signal) : Promise.resolve(null),
      ),
    );
    if (signal.aborted) return;
    this.busy.set(false);
    this.message.set(null);
    this.lookups.set(lookups);
  }

  protected async record() {
    const bindings = this.ready();
    if (this.busy() || !bindings.length) return;
    const signal = this.lifetime.signal;
    this.busy.set(true);
    this.message.set('busy');
    const result = await importSupplierBindings(
      bindings,
      this.api.requestHeaders(),
      signal,
    );
    if (signal.aborted) return;
    this.busy.set(false);
    this.message.set(importMessages[result.kind]);
    // The owner's preview shows the bindings it now resolves.
    if (result.kind === 'recorded') this.recorded.emit();
  }
}
