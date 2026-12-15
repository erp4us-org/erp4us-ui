import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  HostListener,
  type Type,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  type CanDeactivateFn,
  Router,
  RouterLink,
} from '@angular/router';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  LucideCheck,
  LucideFiles,
  LucideHistory,
  LucidePackage,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideRuler,
  LucideSettings2,
  LucideTags,
  LucideX,
} from '@lucide/angular';
import {
  ArticleApi,
  type Article,
  isArticleId,
  isLoopback,
  type Result,
} from './article-api';
import { ArticleCommercialFacts } from './article-commercial';
import { ArticleCatalog } from './article-catalog';
import { bomExplorerRoute } from './bom-explorer-api';
import { validSku } from './bom-revision-api';
import { ArticleManagement } from './article-management';
import { BusinessDocuments, documentFragment } from './business-documents';
import { ArticleFacts } from './article-facts';
import { ArticleHistory } from './article-history';
import { RecordLayout } from './record-layout';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { documentReadGrant } from './documents-api';
import { Preferences } from './preferences';
import { BrowserIdentity } from './browser-identity';
import { ArticleUnitRolesSection } from './article-unit-roles';
import { ArticleAssignmentSection } from './article-assignment';
import {
  classificationGlossary,
  MasterDataGlossary,
  Term,
} from './master-data-glossary';
import { Feedback, PageHeading, Section, type Crumb } from './ui';
import type { Message } from './messages';
import {
  recordLinkScope,
  recordReturnTarget,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';

interface RegistrationNotice {
  registered: Article;
  context: ReturnType<ArticleApi['scopedContext']>;
}

const workspaceCrumb = [
  { label: 'workspace', route: '/' },
] as const satisfies readonly Crumb[];
const productsCrumb = [
  ...workspaceCrumb,
  { label: 'products', route: '/products' },
] as const satisfies readonly Crumb[];

const productGlossary = [
  'sku',
  'articleId',
  'stockUnit',
  'purchaseUnit',
  'revision',
] as const;
const classifiedProductGlossary = [
  ...productGlossary,
  ...classificationGlossary,
];

@Component({
  selector: 'erp-product-guide',
  imports: [MasterDataGlossary],
  template: `<p>{{ t()('scopeMeaning') }}</p>
    @if (assignment()) {
      <h3>{{ t()('assignmentTitle') }}</h3>
      <p>{{ t()('classificationAssignmentHelp') }}</p>
    }
    <p>{{ t()('guideLookup') }}</p>
    <p>
      {{
        t()(
          identity.available()?.workspaceArticleSearch
            ? 'guideArticleApproximateSearch'
            : 'guideArticleSearchLimit'
        )
      }}
    </p>
    <p>{{ t()('guideRegister') }}</p>
    <erp-master-data-glossary [entries]="entries()" />
    @if (identity.available()?.articleUnitRoles) {
      <h3>{{ t()('unitRoles') }}</h3>
      <p>{{ t()('unitRolesHelp') }}</p>
      <p>{{ t()('unitRolesExamples') }}</p>
    }`,
})
export class ProductGuide {
  readonly assignment = input(false);
  protected readonly entries = computed(() =>
    this.assignment() ? classifiedProductGlossary : productGlossary,
  );
  readonly t = inject(Preferences).t;
  readonly identity = inject(BrowserIdentity);
}

@Component({
  selector: 'erp-classified-product-guide',
  imports: [ProductGuide],
  template: `<erp-product-guide [assignment]="true" />`,
})
export class ClassifiedProductGuide {}

@Component({
  imports: [PageHeading, RouterLink, ArticleCatalog, LucidePlus],
  template: `
    <erp-page-heading
      [title]="t()('products')"
      [description]="t()('productIntro')"
      [crumbs]="crumbs"
    >
      @if (api.canRegisterArticles()) {
        <a class="button primary" routerLink="/products/new"
          ><svg lucidePlus aria-hidden="true"></svg>{{ t()('register') }}</a
        >
      }
    </erp-page-heading>
    <erp-article-catalog />
  `,
})
export class Products {
  readonly api = inject(ArticleApi);
  readonly t = inject(Preferences).t;
  readonly crumbs = workspaceCrumb;
}

@Component({
  imports: [Feedback, PageHeading, ReactiveFormsModule, RouterLink, LucidePlus],
  template: `
    <erp-page-heading
      [title]="t()('register')"
      [description]="t()('registerIntro')"
      [crumbs]="crumbs"
    />
    <form
      class="card form-width"
      [formGroup]="form"
      novalidate
      (ngSubmit)="save()"
      [attr.aria-busy]="busy()"
    >
      <fieldset [disabled]="busy()">
        <legend>{{ t()('general') }}</legend>
        <label for="sku">{{ t()('sku') }}</label>
        <input
          #sku
          id="sku"
          formControlName="sku"
          maxlength="32"
          required
          spellcheck="false"
          [attr.aria-invalid]="skuInvalid()"
          [attr.aria-describedby]="
            skuInvalid() ? 'sku-hint product-feedback' : 'sku-hint'
          "
        />
        <small id="sku-hint">
          {{ t()('skuMeaning') }} {{ t()('skuExample') }} {{ t()('skuHint') }}
        </small>
        <label for="name">{{ t()('name') }}</label>
        <input
          #name
          id="name"
          formControlName="name"
          maxlength="120"
          required
          [attr.aria-invalid]="nameInvalid()"
          [attr.aria-describedby]="
            nameInvalid()
              ? 'product-name-hint product-feedback'
              : 'product-name-hint'
          "
        />
        <small id="product-name-hint">{{ t()('articleNameHint') }}</small>
        <div class="actions">
          <button type="submit" class="primary">
            <svg lucidePlus aria-hidden="true"></svg>{{ t()('save') }}
          </button>
          <a class="button" routerLink="/products">{{ t()('cancel') }}</a>
        </div>
      </fieldset>
      <erp-feedback
        id="product-feedback"
        [tone]="busy() ? 'neutral' : 'error'"
        [message]="status() ? t()(status()!) : ''"
      />
      @if (loopback && (status() === 'tokenMissing' || status() === 'denied')) {
        <a routerLink="/local-access">{{ t()('access') }}</a>
      }
    </form>
  `,
})
export class ProductRegistration {
  readonly loopback = isLoopback();
  readonly t = inject(Preferences).t;
  readonly crumbs = productsCrumb;
  readonly status = signal<Message | null>(null);
  readonly busy = signal(false);
  readonly sku = viewChild<ElementRef<HTMLInputElement>>('sku');
  readonly name = viewChild.required<ElementRef<HTMLInputElement>>('name');
  private readonly api = inject(ArticleApi);
  private readonly router = inject(Router);
  readonly form = new FormGroup({
    sku: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/^[A-Z0-9-]{1,32}$/),
      ],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
  });

  constructor() {
    effect(() => {
      this.api.scopedContext();
      if (this.form.dirty) {
        this.form.reset();
        this.status.set('articleContextChanged');
      }
    });
  }

  skuInvalid() {
    return (
      this.status() === 'duplicate' ||
      (this.status() === 'invalid' && this.form.controls.sku.invalid)
    );
  }
  nameInvalid() {
    return (
      this.status() === 'invalid' &&
      (!this.form.controls.name.value.trim() || this.form.controls.name.invalid)
    );
  }

  async save() {
    if (this.busy()) return;
    if (this.form.invalid || !this.form.controls.name.value.trim()) {
      this.status.set('invalid');
      (this.form.controls.sku.invalid
        ? this.sku()
        : this.name()
      )?.nativeElement.focus();
      return;
    }
    this.status.set('busy');
    this.busy.set(true);
    const context = this.api.scopedContext();
    const result = await this.api.register(this.form.getRawValue());
    this.busy.set(false);
    if (context !== this.api.scopedContext()) return;
    if ('error' in result) {
      this.status.set(result.error);
      if (result.error === 'duplicate') {
        // The fieldset unlocks on Angular's next render; focus it after that render.
        requestAnimationFrame(() => this.sku()?.nativeElement.focus());
      }
      return;
    }
    this.form.markAsPristine();
    await this.router.navigate(['/products', result.article.id], {
      queryParams: recordScopeQuery(this.api.grant()),
      info: {
        registered: result.article,
        context,
      } satisfies RegistrationNotice,
    });
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.form.dirty || this.busy()) event.preventDefault();
  }
}

export const confirmLeave: CanDeactivateFn<ProductRegistration> = (page) =>
  !page.busy() && (!page.form.dirty || window.confirm(page.t()('discard')));

@Component({
  imports: [
    ArticleCommercialFacts,
    Term,
    Feedback,
    PageHeading,
    Section,
    RouterLink,
    ReactiveFormsModule,
    LucideCheck,
    LucidePencil,
    LucideRefreshCw,
    LucideX,
    ArticleUnitRolesSection,
    ArticleAssignmentSection,
    ArticleManagement,
    BusinessDocuments,
    ArticleFacts,
    ArticleHistory,
    RecordLayout,
    TaskNavigator,
  ],
  template: `
    <erp-page-heading
      [title]="resultArticle()?.name ?? t()('details')"
      [description]="resultArticle()?.sku"
      [crumbs]="crumbs"
    >
      @if (resultArticle(); as record) {
        @if (canRename() && !editing()) {
          <button type="button" (click)="startRename(record)">
            <svg lucidePencil aria-hidden="true"></svg>{{ t()('articleEdit') }}
          </button>
        }
        @if (bomScope(record.sku); as scope) {
          <a
            class="button"
            [routerLink]="bomExplorer"
            [queryParams]="{
              tenant: scope.tenant,
              organization: scope.organization,
              sku: record.sku,
            }"
            >{{ t()('bomDirectory') }}</a
          >
          <a
            class="button"
            [routerLink]="[bomExplorer, 'where-used', record.sku]"
            [queryParams]="scope"
            >{{ t()('bomWhereUsed') }}</a
          >
        }
      }
    </erp-page-heading>
    <div #statusArea id="article-status" tabindex="-1">
      <erp-feedback
        [tone]="tone()"
        [message]="status() === 'loaded' ? '' : t()(status())"
      />
      @if (status() === 'recordScopeSelect' && selectionLabel(); as label) {
        <p>{{ label }}</p>
      }
    </div>
    @if (resultArticle(); as record) {
      @if (record.id.toLowerCase() === id().toLowerCase()) {
        <erp-article-facts
          [articleId]="record.id"
          [sku]="record.sku"
          [revision]="record.revision"
        />
      }
      <erp-record-layout>
        <erp-task-navigator
          aside
          id="article-tasks"
          [label]="t()('articleSections')"
          [tasks]="tasks()"
          [current]="section()"
          [expanded]="wide()"
        />
        <div [id]="'article-' + 'overview'" [hidden]="section() !== 'overview'">
          <erp-section [title]="t()('general')" [divided]="true">
            <dl class="entity-details">
              <dt><erp-term term="sku" /></dt>
              <dd>{{ record.sku }}</dd>
              <dt><erp-term term="revision" /></dt>
              <dd>
                {{ formatRevision(record.revision) }}
              </dd>
            </dl>
            @if (canRename() && editing()) {
              <form
                class="form-width"
                (submit)="$event.preventDefault(); saveName(record)"
              >
                <label for="article-rename">{{ t()('name') }}</label>
                <input
                  id="article-rename"
                  #renameInput
                  [formControl]="name"
                  [readOnly]="renameBusy() || renameRequiresRead()"
                  required
                />
                <div class="actions">
                  @if (renameRequiresRead()) {
                    <button type="button" (click)="reloadRecord()">
                      <svg lucideRefreshCw aria-hidden="true"></svg
                      >{{ t()('retryArticle') }}
                    </button>
                  } @else {
                    <button
                      type="submit"
                      class="primary"
                      [disabled]="renameBusy()"
                    >
                      <svg lucideCheck aria-hidden="true"></svg
                      >{{ t()('save') }}
                    </button>
                    <button
                      type="button"
                      [disabled]="renameBusy()"
                      (click)="editing.set(false)"
                    >
                      <svg lucideX aria-hidden="true"></svg>{{ t()('cancel') }}
                    </button>
                  }
                </div>
                @if (renameStatus(); as message) {
                  <erp-feedback [message]="t()(message)" />
                }
              </form>
            }
          </erp-section>
          @if (record.id.toLowerCase() === id().toLowerCase()) {
            <erp-article-commercial
              [article]="record"
              (refreshedArticle)="acceptManagementReadback($event)"
            />
          }
          <details class="record-provenance">
            <summary>{{ t()('id') }}</summary>
            <p>
              <code>{{ record.id }}</code>
            </p>
            <p>{{ t()('articleIdMeaning') }}</p>
          </details>
        </div>
        @if (
          canReadManagement() && record.id.toLowerCase() === id().toLowerCase()
        ) {
          <div
            [id]="'article-' + 'management'"
            [hidden]="section() !== 'management'"
          >
            <erp-article-management
              [article]="record"
              (reloadArticle)="reloadRecord()"
              (refreshedArticle)="acceptManagementReadback($event)"
            />
          </div>
        }
        @if (
          canReadClassification() &&
          record.id.toLowerCase() === id().toLowerCase()
        ) {
          @for (article of [record]; track article.id) {
            <div
              [id]="'article-' + 'classification'"
              [hidden]="section() !== 'classification'"
            >
              <erp-article-assignment [articleId]="article.id" />
            </div>
          }
        }
        @if (identity.available()?.articleUnitRoles) {
          @for (article of [record]; track article.id) {
            <div [id]="'article-' + 'units'" [hidden]="section() !== 'units'">
              <erp-article-unit-roles [articleId]="article.id" />
            </div>
          }
        }
        @if (
          canReadManagement() &&
          section() === 'history' &&
          record.id.toLowerCase() === id().toLowerCase()
        ) {
          <erp-article-history id="history" [articleId]="record.id" />
        }
        @if (
          canReadDocuments() && record.id.toLowerCase() === id().toLowerCase()
        ) {
          @for (article of [record]; track article.id) {
            <div
              [id]="'article-' + 'documents'"
              [hidden]="section() !== 'documents'"
            >
              <erp-business-documents
                kind="article"
                [entityId]="article.id"
                [scope]="api.grant()"
              />
            </div>
          }
        }
      </erp-record-layout>
    } @else if (tone() === 'error') {
      <div class="actions">
        @if (
          status() === 'unavailable' || status() === 'articleContextChanged'
        ) {
          <button type="button" (click)="retry()">
            <svg lucideRefreshCw aria-hidden="true"></svg
            >{{ t()('retryArticle') }}
          </button>
        }
        @if (
          (loopback || identity.available()) &&
          (status() === 'tokenMissing' || (loopback && status() === 'denied'))
        ) {
          <a
            class="button"
            routerLink="/local-access"
            [queryParams]="accessQuery()"
            >{{ t()(loopback ? 'access' : 'workspaceAccess') }}</a
          >
        } @else {
          <a class="button" routerLink="/products">{{
            t()('backToProducts')
          }}</a>
        }
      </div>
    }
  `,
})
export class ProductDetail {
  protected readonly bomExplorer = bomExplorerRoute;
  readonly loopback = isLoopback();
  readonly identity = inject(BrowserIdentity);
  private readonly prefs = inject(Preferences);
  readonly t = this.prefs.t;
  readonly crumbs = productsCrumb;
  readonly status = signal<Message>('busy');
  readonly resultArticle = signal<Article | null>(null);
  readonly tone = signal<'neutral' | 'success' | 'error'>('neutral');
  readonly statusArea =
    viewChild.required<ElementRef<HTMLDivElement>>('statusArea');
  protected readonly api = inject(ArticleApi);
  protected bomScope(sku: string) {
    return validSku(sku) &&
      this.api.canPlan() &&
      this.api.freshCredential() &&
      !this.accessError()
      ? recordScopeQuery(this.api.grant())
      : undefined;
  }
  protected readonly canRename = this.api.canRenameArticles;
  protected readonly editing = signal(false);
  protected readonly name = new FormControl('', { nonNullable: true });
  protected readonly renameBusy = signal(false);
  protected readonly renameRequiresRead = signal(false);
  protected readonly renameStatus = signal<Message | null>(null);
  private readonly renameInput =
    viewChild<ElementRef<HTMLInputElement>>('renameInput');
  private destroyed = false;
  protected readonly canReadClassification = this.api.canReadClassification;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  protected readonly id = computed(() => this.params().get('id') ?? '');
  private readonly scope = computed(() => recordLinkScope(this.query()), {
    // Selecting another view within the same scoped Article is not a scope change.
    equal: (previous, next) =>
      previous === next ||
      (!!previous &&
        !!next &&
        previous !== 'invalid' &&
        next !== 'invalid' &&
        previous.tenant_id === next.tenant_id &&
        previous.organization_id === next.organization_id),
  });
  protected readonly selectionLabel = computed(() => {
    const scope = this.scope();
    return scope && scope !== 'invalid' ? this.api.scopeLabel(scope) : null;
  });
  readonly accessQuery = computed(() => ({
    returnTo: recordReturnTarget(
      this.router.lastSuccessfulNavigation()?.finalUrl?.toString(),
    ),
  }));
  private readonly accessError = computed((): Message | null => {
    if (!isArticleId(this.id())) return 'invalidId';
    if (!this.api.freshCredential()) return 'tokenMissing';
    const scope = this.scope();
    const selected = this.api.grant();
    if (scope)
      return recordScopeStatus(
        scope,
        selected,
        this.api.grants(),
        'master-data.article.read',
      );
    return this.api.canSearchArticles() ||
      (!selected && this.api.usingManualCredential())
      ? null
      : 'denied';
  });
  protected readonly canReadManagement = computed(
    () => this.api.canSearchArticles() && !this.accessError(),
  );
  protected readonly canReadDocuments = computed(
    () =>
      this.canReadManagement() &&
      !!this.api.grant()?.permissions.includes(documentReadGrant),
  );
  private readonly fragment = toSignal(this.route.fragment, {
    requireSync: true,
  });
  protected readonly sections = computed(() => {
    const t = this.t();
    const all: {
      fragment: string;
      label: string;
      icon: Type<unknown>;
      shown: boolean;
    }[] = [
      {
        fragment: 'overview',
        label: t('articleOverview'),
        icon: LucidePackage,
        shown: true,
      },
      {
        fragment: 'management',
        label: t('articleManagementTab'),
        icon: LucideSettings2,
        shown: this.canReadManagement(),
      },
      {
        fragment: 'classification',
        label: t('articleClassificationTab'),
        icon: LucideTags,
        shown: this.canReadClassification(),
      },
      {
        fragment: 'units',
        label: t('articleUnitsTab'),
        icon: LucideRuler,
        shown: this.identity.available()?.articleUnitRoles === true,
      },
      {
        fragment: 'documents',
        label: t('articleDocumentsTab'),
        icon: LucideFiles,
        shown: this.canReadDocuments(),
      },
      {
        fragment: 'history',
        label: t('articleHistory'),
        icon: LucideHistory,
        shown: this.canReadManagement(),
      },
    ];
    return all.filter((section) => section.shown);
  });
  // Sections stay bookmarkable by fragment; the vertical navigator replaces
  // the tab row (erp4us#512). It reports no completion the owners do not.
  protected readonly tasks = computed((): WorkTask[] =>
    this.sections().map((section) => ({
      id: section.fragment,
      label: section.label,
      icon: section.icon,
      fragment: section.fragment,
    })),
  );
  // The task list starts open beside the work and collapsed on phones.
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );
  protected readonly section = computed(() => {
    // Exact assignment bookmarks predate the tabs and open their section.
    // Document bookmarks (#document-<id>) open inside the documents tab.
    const fragment = documentFragment(this.fragment())
      ? 'documents'
      : (this.fragment() ??
        (this.query().has('assignment') ? 'classification' : null));
    return this.sections().some((section) => section.fragment === fragment)
      ? (fragment as string)
      : 'overview';
  });
  private active?: AbortController;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.active?.abort();
    });
    let registration = this.router.currentNavigation()?.extras.info as
      RegistrationNotice | undefined;
    let previous:
      | { id: string; context: ReturnType<ArticleApi['scopedContext']> }
      | undefined;
    effect(() => {
      const id = this.id();
      const scope = this.scope();
      const context = this.api.scopedContext();
      const error = this.accessError();
      const changed = previous?.id === id && previous.context !== context;
      previous = { id, context };
      this.active?.abort();
      this.editing.set(false);
      this.renameRequiresRead.set(false);
      this.renameStatus.set(null);
      this.name.reset();
      this.resultArticle.set(null);
      const saved = registration;
      registration = undefined;
      if (
        saved?.registered?.id === id &&
        saved.context === context &&
        this.api.freshCredential()
      )
        this.show({ article: saved.registered }, 'saved');
      else if (error || (!scope && changed))
        this.show({ error: error ?? 'articleContextChanged' }, 'loaded');
      else untracked(() => void this.fetch(id));
    });
  }

  formatRevision(value: number) {
    return new Intl.NumberFormat(this.prefs.locale()).format(value);
  }

  protected startRename(record: Article) {
    if (!this.canRename() || this.accessError() || this.renameBusy()) return;
    this.name.setValue(record.name);
    this.renameStatus.set(null);
    this.editing.set(true);
    requestAnimationFrame(() => this.renameInput()?.nativeElement.focus());
  }

  protected reloadRecord() {
    this.editing.set(false);
    this.renameRequiresRead.set(false);
    this.statusArea().nativeElement.focus();
    void this.fetch(this.id());
  }

  protected acceptManagementReadback(article: Article) {
    const current = this.resultArticle();
    if (this.accessError() || current?.id !== article.id) return;
    this.editing.set(false);
    this.renameRequiresRead.set(false);
    this.renameStatus.set(null);
    this.show({ article }, 'loaded');
  }

  protected async saveName(record: Article) {
    if (
      !this.editing() ||
      this.renameBusy() ||
      this.renameRequiresRead() ||
      !this.canRename() ||
      this.accessError() ||
      this.resultArticle() !== record
    )
      return;
    const name = this.name.value;
    if (name === record.name) {
      this.editing.set(false);
      return;
    }
    if (!name.trim() || Array.from(name).length > 120 || /\p{Cc}/u.test(name)) {
      this.renameStatus.set('articleRenameInvalid');
      this.renameInput()?.nativeElement.focus();
      return;
    }
    const context = this.api.scopedContext();
    const current = () =>
      !this.destroyed &&
      context === this.api.scopedContext() &&
      this.api.credentialStillCurrent() &&
      !this.accessError() &&
      this.resultArticle() === record;
    this.renameBusy.set(true);
    this.renameStatus.set('busy');
    try {
      const saved = await this.api.rename(record, name);
      if (!current()) return;
      if ('error' in saved && saved.error !== 'unavailable') {
        this.renameStatus.set(saved.error);
        this.renameRequiresRead.set(saved.error !== 'invalid');
        return;
      }
      const readback = await this.api.get(record.id);
      if (!current()) return;
      if (
        'article' in readback &&
        readback.article.sku === record.sku &&
        readback.article.revision === record.revision + 1 &&
        readback.article.name === name
      ) {
        this.editing.set(false);
        this.statusArea().nativeElement.focus();
        this.show(readback, 'articleRenamed');
      } else {
        this.renameStatus.set('articleRenameUnverified');
        this.renameRequiresRead.set(true);
      }
    } finally {
      this.renameBusy.set(false);
    }
  }

  retry() {
    if (
      this.status() !== 'unavailable' &&
      this.status() !== 'articleContextChanged'
    )
      return;
    this.statusArea().nativeElement.focus();
    void this.fetch(this.id());
  }

  private async fetch(id: string) {
    const error = this.accessError();
    if (error) {
      this.show({ error }, 'loaded');
      return;
    }
    const context = this.api.scopedContext();
    const controller = new AbortController();
    this.active = controller;
    this.resultArticle.set(null);
    this.tone.set('neutral');
    this.status.set('busy');
    const result = await this.api.get(id, controller.signal);
    if (
      !controller.signal.aborted &&
      this.api.scopedContext() === context &&
      this.api.credentialStillCurrent() &&
      this.id() === id &&
      !this.accessError()
    )
      this.show(result, 'loaded');
  }

  private show(result: Result, success: 'saved' | 'loaded' | 'articleRenamed') {
    if ('error' in result) {
      this.tone.set('error');
      this.status.set(result.error);
    } else {
      this.resultArticle.set(result.article);
      this.tone.set('success');
      this.status.set(success);
    }
  }
}
