import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  readPositionFacts,
  readUsedIn,
  type PositionFacts,
  type UsedIn,
} from './article-bom-api';
import { ArticleApi } from './article-api';
import { readExplosion, validBomPieces } from './bom-analysis-api';
import { bomExplorerAccess } from './bom-explorer-access';
import { bomExplorerRoute } from './bom-explorer-api';
import { BomTree, type BomTreeLink } from './bom-tree';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { Feedback, Section } from './ui';

type Structure =
  | { kind: 'loading' }
  | { kind: 'error'; message: Message }
  | { kind: 'none' }
  | {
      kind: 'tree';
      value: Extract<
        Awaited<ReturnType<typeof readExplosion>>,
        { value: unknown }
      >['value'];
    };

// The bill of materials of an assembly and where an article is used, on the
// article page. Changes stay in the BOM editor; this view only reads.
@Component({
  selector: 'erp-article-bom',
  imports: [
    ActionIcon,
    BomTree,
    Feedback,
    ReactiveFormsModule,
    RouterLink,
    Section,
  ],
  template: `
    @let shown = structure();
    @if (shown.kind !== 'none') {
      <erp-section [title]="t()('articleBom')">
        @switch (shown.kind) {
          @case ('loading') {
            <erp-feedback [message]="t()('articleBomLoading')" />
          }
          @case ('error') {
            <erp-feedback tone="error" [message]="t()(shown.message)" />
          }
          @case ('tree') {
            <div class="summary">
              <span>{{
                t()('articleBomRevision').replace(
                  '{revision}',
                  shown.value.root.revision
                )
              }}</span>
              <!-- The revision page lists all revisions and starts a draft. -->
              <a
                [routerLink]="[base, sku(), shown.value.root.revision]"
                [queryParams]="access.scopeQuery()"
                >{{
                  t()(
                    access.canDraft() ? 'articleBomEdit' : 'articleBomHistory'
                  )
                }}</a
              >
            </div>
            <form
              class="pieces"
              novalidate
              (submit)="$event.preventDefault(); calculate()"
            >
              <label for="article-bom-pieces">{{
                t()('articleBomPieces')
              }}</label>
              <input
                id="article-bom-pieces"
                inputmode="numeric"
                [formControl]="piecesInput"
                [attr.aria-invalid]="invalid()"
                [attr.aria-describedby]="
                  invalid() ? 'article-bom-pieces-error' : null
                "
              />
              <button type="submit">
                <erp-action-icon action="calculate" />{{
                  t()('articleBomCalculate')
                }}
              </button>
            </form>
            @if (invalid()) {
              <erp-feedback
                id="article-bom-pieces-error"
                tone="error"
                [message]="t()('articleBomPiecesInvalid')"
              />
            }
            <erp-bom-tree
              [nodes]="shown.value.tree"
              [label]="t()('articleBom') + ' · ' + sku()"
              [pieces]="pieces()"
              [facts]="facts()"
              [link]="link"
            />
            @if (hasStatus()) {
              <p class="note">{{ t()('bomTreeStockNote') }}</p>
            }
          }
        }
      </erp-section>
    }
    @if (usedIn(); as usage) {
      <erp-section [title]="usageText(usage)">
        @if (usage.parents.length) {
          <ul class="used-in">
            @for (parent of usage.parents; track parent.identifier) {
              <li>
                <a
                  [routerLink]="[base, 'article', parent.sku]"
                  [queryParams]="access.scopeQuery()"
                  >{{ parent.sku }}</a
                >
                {{ parent.name }} ·
                {{
                  t()('articleUsedInPieces').replace(
                    '{pieces}',
                    '' + (usage.pieces.get(parent.sku) ?? '')
                  )
                }}
              </li>
            }
          </ul>
        }
      </erp-section>
    } @else if (shown.kind === 'none') {
      <erp-section [title]="t()('articleBom')">
        <p>{{ t()('articleBomNone') }}</p>
      </erp-section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--section-gap);
      min-inline-size: 0;
    }
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      align-items: baseline;
      margin-block-end: var(--space-3);
    }
    .pieces {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-block-end: var(--space-3);
    }
    .pieces input {
      inline-size: 8rem;
    }
    .note {
      color: var(--muted);
      font-size: 0.8125rem;
    }
    .used-in {
      padding-inline-start: var(--space-4);
    }
  `,
})
export class ArticleBom {
  readonly sku = input.required<string>();
  protected readonly t = inject(Preferences).t;
  private readonly api = inject(ArticleApi);
  protected readonly base = bomExplorerRoute;
  protected readonly access = bomExplorerAccess(signal(null));
  protected readonly piecesInput = new FormControl('1', { nonNullable: true });
  protected readonly pieces = signal('1');
  protected readonly invalid = signal(false);
  protected readonly structure = signal<Structure>({ kind: 'loading' });
  protected readonly facts = signal<ReadonlyMap<string, PositionFacts>>(
    new Map(),
  );
  protected readonly usedIn = signal<UsedIn | null>(null);
  protected readonly hasStatus = computed(() =>
    [...this.facts().values()].some((fact) => fact.status),
  );
  protected readonly link = (
    sku: string,
    facts?: PositionFacts,
    section?: string,
  ): BomTreeLink =>
    facts?.articleId
      ? {
          route: ['/products', facts.articleId],
          queryParams: this.access.scopeQuery(),
          fragment: section,
        }
      : {
          route: [this.base, 'article', sku],
          queryParams: this.access.scopeQuery(),
        };

  constructor() {
    // Where-used does not depend on the number of pieces.
    effect((onCleanup) => {
      const sku = this.sku();
      this.usedIn.set(null);
      if (!this.access.context()) return;
      const active = new AbortController();
      onCleanup(() => active.abort());
      const owner = untracked(() => this.access.owner(active.signal));
      void readUsedIn(owner, sku).then((usage) => {
        if (owner.current() && usage?.parents.length) this.usedIn.set(usage);
      });
    });
    effect((onCleanup) => {
      const sku = this.sku();
      const pieces = this.pieces();
      this.structure.set({ kind: 'loading' });
      this.facts.set(new Map());
      if (this.access.error()) {
        this.structure.set({ kind: 'error', message: 'bomDenied' });
        return;
      }
      if (!this.access.context()) return;
      const active = new AbortController();
      onCleanup(() => active.abort());
      const owner = untracked(() => this.access.owner(active.signal));
      void readExplosion(owner, { sku }, pieces, '').then((result) => {
        if (!owner.current()) return;
        if (!('value' in result)) {
          this.structure.set(
            result.message === 'bomMissingRevision'
              ? { kind: 'none' }
              : { kind: 'error', message: result.message },
          );
          return;
        }
        this.structure.set({ kind: 'tree', value: result.value });
        const permissions = untracked(
          () => this.api.grant()?.permissions ?? [],
        );
        void readPositionFacts(
          { owner, permissions },
          result.value.tree,
          (position, fact) => {
            if (!owner.current()) return;
            this.facts.update((facts) => {
              const next = new Map(facts);
              next.set(position, { ...next.get(position), ...fact });
              return next;
            });
          },
        );
      });
    });
  }

  protected calculate() {
    const value = this.piecesInput.value.trim();
    const valid = validBomPieces(value);
    this.invalid.set(!valid);
    if (valid) this.pieces.set(value);
  }

  protected usageText(usage: UsedIn) {
    const t = this.t();
    const count = usage.parents.length;
    if (!usage.complete)
      return t('articleUsedInMore').replace('{count}', String(count));
    return count === 1
      ? t('articleUsedInOne')
      : t('articleUsedInMany').replace('{count}', String(count));
  }
}
