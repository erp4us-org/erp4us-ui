import { ActionIcon } from './action-icon';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
  type ElementRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  readExplosion,
  readWhereUsed,
  validBomPieces,
  type UsageMode,
} from './bom-analysis-api';
import { bomExplorerAccess } from './bom-explorer-access';
import { bomExplorerRoute } from './bom-explorer-api';
import { BomTree, type BomNodeSelection } from './bom-tree';
import { BomProcess } from './bom-process';
import { validRevision, validSku } from './bom-revision-api';
import { Preferences } from './preferences';
import { recordLinkScope } from './record-links';
import {
  ContextPanel,
  type Crumb,
  Feedback,
  ListPanel,
  PageHeading,
  Section,
} from './ui';

type AnalysisResult =
  | { kind: 'gross'; result: Awaited<ReturnType<typeof readExplosion>> }
  | { kind: 'usage'; result: Awaited<ReturnType<typeof readWhereUsed>> };

@Component({
  imports: [
    ActionIcon,
    BomTree,
    BomProcess,
    ContextPanel,
    Feedback,
    ListPanel,
    PageHeading,
    Section,
    RouterLink,
    ReactiveFormsModule,
  ],
  templateUrl: './bom-analysis.html',
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .facts {
      display: grid;
      gap: var(--section-gap);
    }
    .structure-review {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: var(--section-gap);
      align-items: start;
    }
    .structure-review:not(:has(aside)) {
      grid-template-columns: minmax(0, 1fr);
    }
    .usage-path li {
      margin-block: var(--space-2);
    }
    @media (max-width: 48rem) {
      .structure-review {
        grid-template-columns: minmax(0, 1fr);
      }
      aside {
        grid-row: 1;
      }
    }
  `,
})
export class BomAnalysis {
  private readonly route = inject(ActivatedRoute);
  protected readonly t = inject(Preferences).t;
  protected readonly base = bomExplorerRoute;
  protected readonly usageMode =
    this.route.snapshot.data['analysis'] === 'usage';
  private readonly path = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly subject = computed(() => {
    const sku = this.path().get('sku');
    const revision = this.path().get('revision');
    return validSku(sku) && (revision === null || validRevision(revision))
      ? { sku, revision: revision ?? undefined }
      : null;
  });
  private readonly scope = computed(() => {
    const params = this.query();
    return this.subject() && params.keys.length === 2
      ? (recordLinkScope(params) ?? 'invalid')
      : 'invalid';
  });
  protected readonly access = bomExplorerAccess(this.scope);
  protected readonly crumbs = computed<readonly Crumb[]>(() => [
    {
      label: 'bomExplorer',
      route: this.base,
      queryParams: this.access.scopeQuery(),
    },
  ]);
  protected readonly date = new FormControl('', { nonNullable: true });
  protected readonly quantity = new FormControl('1', { nonNullable: true });
  protected readonly mode = new FormControl<UsageMode>('paths', {
    nonNullable: true,
  });
  private readonly queryContext = computed(() => ({
    access: this.access.context(),
    subject: this.subject(),
  }));
  private readonly applied = linkedSignal({
    source: this.queryContext,
    computation: () => ({
      quantity: '1',
      mode: 'paths' as UsageMode,
      date: '',
    }),
  });
  protected readonly cursors = linkedSignal({
    source: this.applied,
    computation: (): (string | null)[] => [null],
  });
  private readonly result = signal<AnalysisResult | null>(null);
  protected readonly gross = computed(() => {
    const data = this.result();
    return data?.kind === 'gross' && 'value' in data.result
      ? data.result.value
      : null;
  });
  protected readonly usage = computed(() => {
    const data = this.result();
    return data?.kind === 'usage' && 'value' in data.result
      ? data.result.value
      : null;
  });
  protected readonly failure = computed(() => {
    const data = this.result();
    return data && 'message' in data.result ? data.result : null;
  });
  protected readonly pending = computed(
    () => !this.access.error() && !this.result(),
  );
  protected readonly invalidQuantity = signal(false);
  protected readonly selected = signal<BomNodeSelection | null>(null);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('nodePanel');

  constructor() {
    effect(() => {
      this.queryContext();
      this.mode.reset();
      this.quantity.reset();
      this.date.reset();
      this.invalidQuantity.set(false);
    });
    effect((onCleanup) => {
      const { access, subject } = this.queryContext();
      const { quantity, mode, date } = this.applied();
      const after = this.cursors().at(-1) ?? null;
      this.result.set(null);
      this.selected.set(null);
      if (!access || !subject) return;
      const active = new AbortController();
      onCleanup(() => active.abort());
      const owner = this.access.owner(active.signal);
      if (!owner.current()) return;
      if (this.usageMode) {
        void readWhereUsed(owner, subject, mode, date, after).then((result) => {
          if (owner.current()) this.result.set({ kind: 'usage', result });
        });
      } else {
        void readExplosion(owner, subject, quantity, date).then((result) => {
          if (owner.current()) this.result.set({ kind: 'gross', result });
        });
      }
    });
  }

  protected apply() {
    const invalid = !this.usageMode && !validBomPieces(this.quantity.value);
    this.invalidQuantity.set(invalid);
    if (!invalid) {
      this.applied.set({
        quantity: this.quantity.value,
        mode: this.mode.value,
        date: this.date.value,
      });
    }
  }

  protected move(next: string | null) {
    this.cursors.update((pages) =>
      next ? [...pages, next] : pages.slice(0, -1),
    );
  }

  protected inspect(selection: BomNodeSelection) {
    this.selected.set(selection);
    requestAnimationFrame(() => this.panel()?.nativeElement.focus());
  }

  protected dismiss() {
    const previous = this.selected();
    if (!previous) return;
    this.selected.set(null);
    previous.trigger.focus();
  }
}
