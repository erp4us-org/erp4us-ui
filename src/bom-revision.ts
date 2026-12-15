import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  LucideCalculator,
  LucideFileCheck,
  LucidePlus,
  LucideSave,
  LucideTrash2,
} from '@lucide/angular';
import { ArticleApi, type Article } from './article-api';
import {
  articleSearchEvidence,
  decodeArticleMatches,
} from './article-search-api';
import {
  bomRevisionCreate,
  createBomRevision,
  fetchBomEvidence,
  previewBomRevision,
  readBomRevision,
  validOutputPieces,
  validRevision,
  validSku,
  type ComponentPin,
  type CreateRevision,
  type GrossPreview,
  type OwnerRequest,
  type RevisionPin,
  type SavedRevision,
} from './bom-revision-api';
import { readBoundedJson } from './bounded-json';
import { BrowserIdentity } from './browser-identity';
import type { Message } from './messages';
import { PageSearch, type PageSearchContext } from './page-search';
import { Preferences } from './preferences';
import { Feedback, PageHeading } from './ui';
import { WorkspaceGoalNavigation } from './workspace-goal-navigation';

type DraftComponent = ComponentPin & { article: Article };
type Attempt = {
  command: CreateRevision;
  outputId: string;
  componentIds: string[];
  acknowledged: boolean;
};
type RequestContext = OwnerRequest & { current: () => boolean };

function readFailure(status: number): Message {
  if (status === 401 || status === 403) return 'bomDenied';
  if (status === 405 || status === 501) return 'bomUnsupported';
  return status === 404 ? 'bomReadMissing' : 'unavailable';
}

@Component({
  imports: [
    ReactiveFormsModule,
    LucideCalculator,
    LucideFileCheck,
    LucidePlus,
    LucideSave,
    LucideTrash2,
    Feedback,
    PageHeading,
  ],
  templateUrl: './bom-revision.html',
  styles: `
    section,
    form,
    fieldset {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }

    section + section {
      margin-block-start: var(--content-gap);
    }

    fieldset {
      border: 0;
      margin: 0;
      padding: 0;
    }

    li {
      margin-block-end: var(--space-2);
    }
  `,
})
export class BomRevision {
  private readonly api = inject(ArticleApi);
  private readonly identity = inject(BrowserIdentity);
  private readonly navigation = inject(WorkspaceGoalNavigation);
  protected readonly t = inject(Preferences).t;
  protected readonly supported = computed(
    () => this.identity.available()?.bomRevisionAuthoring === true,
  );
  protected readonly canRead = computed(() =>
    this.navigation.hasDestination('bom-revision'),
  );
  protected readonly expired = computed(
    () => this.api.hasCredential() && !this.api.freshCredential(),
  );
  protected readonly canCreate = computed(
    () =>
      this.canRead() &&
      this.api.canSearchArticles() &&
      this.api.grant()?.permissions.includes(bomRevisionCreate) === true,
  );
  protected readonly sku = new FormControl('', { nonNullable: true });
  protected readonly revision = new FormControl('', { nonNullable: true });
  protected readonly kind = new FormControl<'leaf' | 'assembly'>('leaf', {
    nonNullable: true,
  });
  protected readonly componentRevision = new FormControl('', {
    nonNullable: true,
  });
  protected readonly componentPieces = new FormControl('1', {
    nonNullable: true,
  });
  protected readonly readSku = new FormControl('', { nonNullable: true });
  protected readonly readRevision = new FormControl('', { nonNullable: true });
  protected readonly outputPieces = new FormControl('1', { nonNullable: true });
  protected readonly found = signal<Article | null>(null);
  protected readonly output = signal<Article | null>(null);
  protected readonly components = signal<DraftComponent[]>([]);
  protected readonly attempt = signal<Attempt | null>(null);
  protected readonly saved = signal<SavedRevision | null>(null);
  protected readonly preview = signal<GrossPreview | null>(null);
  protected readonly busy = signal(false);
  protected readonly searchNotice = signal<Message | null>(null);
  protected readonly notice = signal<Message | null>(null);
  protected readonly previewNotice = signal<Message | null>(null);
  private lifetime = new AbortController();

  protected readonly searched = toSignal(this.sku.valueChanges, {
    initialValue: '',
  });
  private readonly authorHeading =
    viewChild<ElementRef<HTMLElement>>('authorHeading');
  // Articles for the BOM are found through the central search by SKU.
  private readonly pageSearchContext: PageSearchContext = {
    label: 'bomFind',
    url: 'memory',
    available: computed(() => this.canCreate()),
    query: this.searched,
    search: (text) => {
      this.sku.setValue(text.trim());
      void this.findArticle();
    },
    clear: () => {
      this.sku.reset();
      this.clearSearch();
    },
  };

  constructor() {
    inject(PageSearch).register(this.pageSearchContext);
    effect((onCleanup) => {
      this.api.scopedContext();
      this.api.freshCredential();
      this.supported();
      untracked(() => this.resetContext());
      const active = this.lifetime;
      onCleanup(() => active.abort());
    });
  }

  private resetContext() {
    const hadEvidence =
      this.output() || this.found() || this.attempt() || this.saved();
    this.lifetime = new AbortController();
    for (const control of [
      this.sku,
      this.revision,
      this.kind,
      this.componentRevision,
      this.componentPieces,
      this.readSku,
      this.readRevision,
      this.outputPieces,
    ])
      control.reset();
    this.found.set(null);
    this.output.set(null);
    this.components.set([]);
    this.attempt.set(null);
    this.saved.set(null);
    this.preview.set(null);
    this.busy.set(false);
    this.searchNotice.set(null);
    this.notice.set(hadEvidence ? 'bomContextChanged' : null);
    this.previewNotice.set(null);
  }

  protected clearSearch() {
    this.found.set(null);
    this.searchNotice.set(null);
    this.kind.reset();
    this.componentRevision.reset();
    this.componentPieces.reset();
  }

  protected async findArticle() {
    if (!this.canCreate() || this.attempt() || this.busy()) return;
    this.clearSearch();
    const sku = this.sku.value.trim();
    if (!validSku(sku)) {
      this.searchNotice.set('bomSkuInvalid');
      return;
    }
    const filter = { kind: 'sku', value: sku } as const;
    this.searchNotice.set('articleSearchPending');
    await this.run(
      async (context) => {
        const response = await fetchBomEvidence(
          articleSearchEvidence(filter),
          context,
        );
        if (!context.current()) return;
        if (response.status !== 200) {
          this.searchNotice.set(
            response.status === 404
              ? 'articleSearchEmpty'
              : readFailure(response.status),
          );
          return;
        }
        const data = await readBoundedJson(response, 4096);
        if (!context.current()) return;
        const article =
          data &&
          typeof data === 'object' &&
          'tenant_id' in data &&
          data.tenant_id === context.headers['X-Erp4us-Tenant'] &&
          'organization_id' in data &&
          data.organization_id === context.headers['X-Erp4us-Organization']
            ? decodeArticleMatches(data, filter)?.matches[0]
            : null;
        this.found.set(article ?? null);
        this.searchNotice.set(
          article ? 'articleSearchFound' : 'articleSearchUnavailable',
        );
      },
      () => this.searchNotice.set('articleSearchUnavailable'),
    );
  }

  protected chooseOutput() {
    const article = this.found();
    if (!article || !this.canCreate() || this.attempt() || this.busy()) return;
    this.output.set(article);
    this.nextArticle();
  }

  protected addComponent() {
    const article = this.found();
    if (!article || !this.canCreate() || this.attempt() || this.busy()) return;
    const revision =
      this.kind.value === 'leaf' ? null : this.componentRevision.value;
    const pieces = this.componentPieces.value;
    if (
      (revision !== null && !validRevision(revision)) ||
      !/^(?:[1-9][0-9]{0,5}|1000000)(?![\s\S])/.test(pieces)
    ) {
      this.searchNotice.set('bomComponentInvalid');
      return;
    }
    if (
      this.components().length >= 32 ||
      this.output()?.sku === article.sku ||
      this.components().some((part) => part.sku === article.sku)
    ) {
      this.searchNotice.set('bomDraftInvalid');
      return;
    }
    this.components.update((parts) => [
      ...parts,
      { article, sku: article.sku, revision, pieces: Number(pieces) },
    ]);
    this.nextArticle();
  }

  private nextArticle() {
    this.sku.reset();
    this.clearSearch();
    this.searchNotice.set('bomArticleSelected');
    this.authorHeading()?.nativeElement.focus();
  }

  protected removeComponent(sku: string) {
    this.components.update((parts) => parts.filter((part) => part.sku !== sku));
  }

  protected async save() {
    if (!this.canCreate() || this.attempt() || this.busy()) return;
    const output = this.output();
    const revision = this.revision.value;
    const parts = this.components();
    if (
      !output ||
      !validRevision(revision) ||
      !parts.length ||
      parts.some((part) => part.sku === output.sku)
    ) {
      this.notice.set('bomDraftInvalid');
      return;
    }
    const command: CreateRevision = {
      sku: output.sku,
      revision,
      components: parts.map(({ sku, revision, pieces }) => ({
        sku,
        revision,
        pieces,
      })),
    };
    this.saved.set(null);
    this.clearPreview();
    this.readSku.setValue(command.sku);
    this.readRevision.setValue(command.revision);
    const attempt: Attempt = {
      command,
      outputId: output.id,
      componentIds: parts.map((part) => part.article.id),
      acknowledged: false,
    };
    this.attempt.set(attempt);
    this.notice.set('busy');
    await this.run(
      async (context) => {
        const response = await createBomRevision(context, command);
        if (!context.current()) return;
        switch (response.status) {
          case 201: {
            const acknowledged = { ...attempt, acknowledged: true };
            this.attempt.set(acknowledged);
            await this.read(context, command, acknowledged);
            return;
          }
          case 400:
          case 413:
          case 415:
          case 422:
            this.notice.set('bomRejected');
            break;
          case 401:
          case 403:
            this.notice.set('bomDenied');
            break;
          case 404:
          case 405:
          case 501:
            this.notice.set('bomUnsupported');
            break;
          case 409:
            this.notice.set('bomDuplicate');
            break;
          default:
            this.notice.set('bomUnknown');
            return;
        }
        this.attempt.set(null);
      },
      () => this.readUnavailable(),
    );
  }

  protected async openRevision() {
    if (this.busy()) return;
    const attempt = this.attempt();
    const pin = attempt?.command ?? {
      sku: this.readSku.value.trim(),
      revision: this.readRevision.value,
    };
    if (!validSku(pin.sku) || !validRevision(pin.revision)) {
      this.notice.set('bomPinInvalid');
      return;
    }
    this.clearRead();
    this.notice.set('busy');
    await this.run(
      (context) => this.read(context, pin, attempt),
      () => this.readUnavailable(),
    );
  }

  protected clearRead() {
    this.saved.set(null);
    this.clearPreview();
    this.notice.set(null);
  }

  private readUnavailable() {
    const attempt = this.attempt();
    this.notice.set(
      attempt
        ? attempt.acknowledged
          ? 'bomReadbackPending'
          : 'bomUnknown'
        : 'unavailable',
    );
  }

  private async read(
    context: RequestContext,
    pin: RevisionPin,
    attempt: Attempt | null,
  ) {
    const result = await readBomRevision(context, pin);
    if (!context.current()) return;
    if (!result.revision) {
      if (attempt && result.status === 404) this.notice.set('bomStillMissing');
      else if (
        attempt &&
        (result.status === 200 || result.status >= 500) &&
        result.status !== 501
      )
        this.readUnavailable();
      else this.notice.set(readFailure(result.status));
      return;
    }
    this.saved.set(result.revision);
    this.attempt.set(null);
    if (!attempt) {
      this.notice.set(null);
      return;
    }
    const { command, outputId, componentIds, acknowledged } = attempt;
    const matches =
      result.revision.article_id === outputId &&
      result.revision.components.length === command.components.length &&
      result.revision.components.every((part, index) => {
        const expected = command.components[index];
        return (
          part.article_id === componentIds[index] &&
          part.sku === expected.sku &&
          part.revision === expected.revision &&
          part.pieces === expected.pieces
        );
      });
    this.notice.set(
      matches ? (acknowledged ? 'bomSaved' : 'bomRecovered') : 'bomDifferent',
    );
    if (matches) this.revision.reset();
  }

  protected clearPreview() {
    this.preview.set(null);
    this.previewNotice.set(null);
  }

  protected async showPreview() {
    const saved = this.saved();
    if (!saved || this.busy()) return;
    this.clearPreview();
    const pieces = this.outputPieces.value;
    if (!validOutputPieces(pieces)) {
      this.previewNotice.set('bomOutputInvalid');
      return;
    }
    this.previewNotice.set('busy');
    await this.run(
      async (context) => {
        const result = await previewBomRevision(context, {
          sku: saved.sku,
          revision: saved.revision,
          pieces,
        });
        if (!context.current()) return;
        this.preview.set(result.preview);
        this.previewNotice.set(
          result.preview
            ? 'planCalculated'
            : result.status === 422
              ? 'bomPreviewRejected'
              : readFailure(result.status),
        );
      },
      () => this.previewNotice.set('unavailable'),
    );
  }

  private async run(
    operation: (context: RequestContext) => Promise<void>,
    onError: () => void,
  ) {
    const signal = this.lifetime.signal;
    const scope = this.api.scopedContext();
    const current = () =>
      !signal.aborted &&
      scope === this.api.scopedContext() &&
      this.supported() &&
      this.canRead() &&
      this.api.credentialStillCurrent();
    if (!current() || this.busy()) return;
    this.busy.set(true);
    try {
      await operation({ current, signal, headers: this.api.requestHeaders() });
    } catch {
      if (current()) onError();
    } finally {
      if (current()) this.busy.set(false);
    }
  }
}
