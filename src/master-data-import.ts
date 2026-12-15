import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideDatabase,
  LucideDownload,
  LucideListChecks,
  LucidePackageCheck,
  LucideRotateCcw,
  LucideUpload,
} from '@lucide/angular';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { map } from 'rxjs';
import { ArticleApi } from './article-api';
import { DocumentDropZone } from './document-drop-zone';
import {
  applyImport,
  checkImport,
  importAccept,
  importGrants,
  importTemplates,
  readImport,
  stockCorrectionGrants,
  templateHref,
  type ChangeField,
  type ImportKind,
  type ImportRow,
  type ImportSource,
  type RowStatus,
  type SpreadsheetImport,
} from './master-data-import-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { recordScopeQuery } from './record-links';
import { rowError } from './import-row-errors';
import { RecordLayout } from './record-layout';
import { salesOrdersRoute } from './sales-api';
import { readOrderLabels } from './sales-order-labels';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { Feedback, PageHeading } from './ui';
import { formatInstant } from './values';

type Loaded =
  | { kind: 'upload' }
  | { kind: 'loading' }
  | { kind: 'denied' | 'missing' | 'unavailable' }
  | { kind: 'ok'; value: SpreadsheetImport };
type Filter = RowStatus | 'all';

const statusText: Record<RowStatus, Message> = {
  new: 'importStatusNew',
  changed: 'importStatusChanged',
  unchanged: 'importStatusUnchanged',
  error: 'importStatusError',
  created: 'importStatusCreated',
  updated: 'importStatusUpdated',
  booked: 'importStatusBooked',
};
const changeText: Record<ChangeField, Message> = {
  roles: 'importChangeRoles',
  address: 'importChangeAddress',
  name: 'importChangeName',
  contact: 'importChangeContact',
  payment_days: 'importChangePaymentDays',
  currency: 'importChangeCurrency',
  language: 'importChangeLanguage',
  kind: 'importChangeKind',
  sales_price: 'importChangeSalesPrice',
  purchase_price: 'importChangePurchasePrice',
  preferred_supplier: 'importChangeSupplier',
};
const kindText: Record<ImportKind, Message> = {
  partners: 'importKindPartners',
  articles: 'importKindArticles',
  stock: 'stockImportKind',
};
const templateText: Record<ImportKind, Message> = {
  partners: 'importTemplatePartners',
  articles: 'importTemplateArticles',
  stock: 'stockImportTemplate',
};
// Master Data partners and Articles, or Inventory stock: the same page with
// the owner's words, grants and template.
const sources = {
  master: {
    title: 'importTitle',
    intro: 'importIntro',
    hint: 'importTemplateHint',
    apply: 'importStepApply',
    applyLabel: 'importApply',
    applyIcon: LucideDatabase,
    appliedOn: 'importAppliedOn',
    dropHint: 'importDropHint',
    tooLarge: 'importTooLarge',
    nothing: 'importNothing',
    kinds: ['partners', 'articles'],
    grants: importGrants,
    results: ['created', 'updated', 'unchanged', 'error'],
  },
  stock: {
    title: 'stockImportTitle',
    intro: 'stockImportIntro',
    hint: 'stockImportHint',
    apply: 'stockStepBook',
    applyLabel: 'stockImportApply',
    applyIcon: LucidePackageCheck,
    appliedOn: 'stockBookedOn',
    dropHint: 'stockImportDropHint',
    tooLarge: 'stockImportTooLarge',
    nothing: 'stockImportNothing',
    kinds: ['stock'],
    grants: {
      check: stockCorrectionGrants.write,
      apply: stockCorrectionGrants.write,
    },
    results: ['booked', 'unchanged', 'error'],
  },
} as const satisfies Record<
  ImportSource,
  {
    title: Message;
    intro: Message;
    hint: Message;
    apply: Message;
    applyLabel: Message;
    applyIcon: unknown;
    appliedOn: Message;
    dropHint: Message;
    tooLarge: Message;
    nothing: Message;
    kinds: readonly ImportKind[];
    grants: { check: string; apply: string };
    results: readonly RowStatus[];
  }
>;
const badge: Record<RowStatus, string> = {
  new: 'border-primary/40 bg-primary/10 text-primary',
  changed: 'border-warning/50 bg-warning/10',
  unchanged: 'bg-muted text-muted-foreground',
  error: 'border-destructive/40 bg-destructive/10 text-destructive',
  created: 'border-primary/40 bg-primary/10 text-primary',
  updated: 'border-warning/50 bg-warning/10',
  booked: 'border-primary/40 bg-primary/10 text-primary',
};
// Large files show this many rows until the person asks for all.
const shownRows = 200;
const cardClass =
  'min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere] @container';
const headingClass = 'mt-0 mb-3 text-base font-semibold';

// Master Data → Import (erp4us-ui#402) and Stock → Import (erp4us-ui#408):
// upload a spreadsheet, review the owner's dry run row by row, then import
// or book it. The import is kept in the URL so a reload or a link from the
// assistant opens the same check.
@Component({
  selector: 'erp-master-data-import',
  host: { class: 'block' },
  imports: [
    DocumentDropZone,
    Feedback,
    HlmBadge,
    HlmButtonImports,
    HlmTableImports,
    LucideDatabase,
    LucideDownload,
    LucideRotateCcw,
    LucidePackageCheck,
    NgTemplateOutlet,
    PageHeading,
    RecordLayout,
    RouterLink,
    TaskNavigator,
  ],
  template: `
    <erp-page-heading
      [title]="t()(config.title)"
      [description]="t()(config.intro)"
    />
    @let state = loaded();
    <erp-record-layout>
      <erp-task-navigator
        aside
        id="import-steps"
        [label]="t()('importSteps')"
        [tasks]="tasks()"
        [current]="step()"
        [expanded]="wide()"
      />
      @switch (state.kind) {
        @case ('loading') {
          <erp-feedback [message]="t()('importReading')" />
        }
        @case ('denied') {
          <erp-feedback
            tone="error"
            [message]="
              t()(source === 'stock' ? 'stockImportDenied' : 'importDenied')
            "
          />
        }
        @case ('missing') {
          <erp-feedback tone="error" [message]="t()('importMissing')" />
          <div>
            <button hlmBtn variant="outline" type="button" (click)="restart()">
              <svg lucideRotateCcw aria-hidden="true"></svg
              >{{ t()('importAnother') }}
            </button>
          </div>
        }
        @case ('unavailable') {
          <erp-feedback tone="error" [message]="t()('importUnavailable')" />
          <div>
            <button hlmBtn variant="outline" type="button" (click)="reload()">
              {{ t()('importRetry') }}
            </button>
          </div>
        }
        @case ('upload') {
          <section class="${cardClass}" aria-labelledby="import-upload">
            <h2 id="import-upload" class="${headingClass}">
              {{ t()('importUploadHeading') }}
            </h2>
            <erp-document-drop-zone
              fieldId="import-file"
              [hint]="config.dropHint"
              action="importChooseFile"
              [accept]="accept"
              [multiple]="false"
              [disabled]="busy()"
              (files)="upload($event[0])"
            />
            <erp-feedback
              [tone]="uploadError() ? 'error' : 'neutral'"
              [message]="uploadNote()"
            />
          </section>
          <section class="${cardClass}" aria-labelledby="import-templates">
            <h2 id="import-templates" class="${headingClass}">
              {{ t()('importTemplates') }}
            </h2>
            <ul class="m-0 grid list-none gap-3 p-0 @2xl:grid-cols-2">
              @for (kind of config.kinds; track kind) {
                <li class="grid min-w-0 content-start gap-1">
                  <a
                    hlmBtn
                    variant="outline"
                    class="justify-self-start no-underline"
                    [href]="templates[kind]"
                    [attr.download]="kind + '.csv'"
                  >
                    <svg lucideDownload aria-hidden="true"></svg
                    >{{ t()(templateText[kind]) }}
                  </a>
                  <code class="text-xs text-muted-foreground">{{
                    columns[kind]
                  }}</code>
                </li>
              }
            </ul>
            <p class="mt-3 mb-0 text-sm text-muted-foreground">
              {{ t()(config.hint) }}
            </p>
          </section>
        }
        @case ('ok') {
          @let item = state.value;
          <section class="${cardClass}" aria-labelledby="import-report">
            <h2
              id="import-report"
              class="${headingClass} focus:outline-none"
              tabindex="-1"
              #reportHeading
            >
              {{ t()(kindText[item.kind]) }}
            </h2>
            <p class="mt-0 mb-3 text-sm text-muted-foreground">
              {{ stamp(item) }}
              @if (item.ignored_columns.length) {
                · {{ ignored(item.ignored_columns) }}
              }
            </p>
            <div
              class="mb-3 flex flex-wrap gap-2"
              role="group"
              [attr.aria-label]="t()('importFilter')"
            >
              @for (option of filters(); track option.id) {
                <button
                  hlmBtn
                  size="sm"
                  type="button"
                  [variant]="filter() === option.id ? 'default' : 'outline'"
                  [attr.aria-pressed]="filter() === option.id"
                  (click)="choose(option.id)"
                >
                  {{ option.label }}
                  <span class="tabular-nums">{{ option.count }}</span>
                </button>
              }
            </div>
            @if (rows().length) {
              <!-- Focusable so a narrow screen can scroll it by keyboard. -->
              <div
                hlmTableContainer
                tabindex="0"
                aria-labelledby="import-report"
              >
                <table hlmTable>
                  <thead hlmTHead>
                    <tr hlmTr>
                      <th hlmTh scope="col" class="w-16">
                        {{ t()('importRow') }}
                      </th>
                      <th hlmTh scope="col">
                        {{
                          t()(item.kind === 'partners' ? 'importCode' : 'sku')
                        }}
                      </th>
                      @if (item.kind === 'stock') {
                        <th hlmTh scope="col" class="hidden @xl:table-cell">
                          {{ t()('stockChange') }}
                        </th>
                      }
                      <th hlmTh scope="col">{{ t()('importStatus') }}</th>
                      <th hlmTh scope="col" class="hidden @xl:table-cell">
                        {{ t()('importDetails') }}
                      </th>
                    </tr>
                  </thead>
                  <tbody hlmTBody>
                    @for (row of shown(); track row.row) {
                      <tr hlmTr>
                        <td hlmTd class="tabular-nums">{{ row.row }}</td>
                        <td hlmTd class="font-medium">
                          {{ row.key }}
                          @if (row.revision) {
                            <div
                              class="text-sm font-normal text-muted-foreground"
                            >
                              {{ row.revision }}
                            </div>
                          }
                          @if (row.counted !== undefined) {
                            <div class="font-normal tabular-nums @xl:hidden">
                              {{ row.expected ?? 0 }} → {{ row.counted }} EA
                            </div>
                          }
                        </td>
                        @if (item.kind === 'stock') {
                          <td hlmTd class="hidden tabular-nums @xl:table-cell">
                            @if (row.counted !== undefined) {
                              {{ row.expected ?? 0 }} → {{ row.counted }} EA
                            }
                          </td>
                        }
                        <td hlmTd class="whitespace-normal">
                          <span
                            hlmBadge
                            variant="outline"
                            [class]="badge[row.status]"
                          >
                            {{ statusLabel(row.status) }}
                          </span>
                          <!-- Narrow cards show the details under the status. -->
                          <div class="mt-1 @xl:hidden">
                            <ng-container
                              *ngTemplateOutlet="
                                details;
                                context: { $implicit: row }
                              "
                            />
                          </div>
                        </td>
                        <td
                          hlmTd
                          class="hidden whitespace-normal @xl:table-cell"
                        >
                          <ng-container
                            *ngTemplateOutlet="
                              details;
                              context: { $implicit: row }
                            "
                          />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (rows().length > shown().length) {
                <button
                  hlmBtn
                  variant="ghost"
                  size="sm"
                  type="button"
                  class="mt-2"
                  (click)="all.set(true)"
                >
                  {{ more() }}
                </button>
              }
            } @else {
              <p class="m-0 text-sm text-muted-foreground">
                {{ t()('importNoRows') }}
              </p>
            }
          </section>
          @if (!item.result && item.withdrawals.length) {
            <section class="${cardClass}" aria-labelledby="import-withdrawals">
              <h2 id="import-withdrawals" class="${headingClass}">
                {{ t()('stockWithdrawals') }}
              </h2>
              <ul class="m-0 grid list-none gap-1 p-0 text-sm">
                @for (entry of item.withdrawals; track entry.orderId) {
                  <li>
                    @if (orderLabels().get(entry.orderId); as label) {
                      <a
                        [routerLink]="[salesOrdersRoute, entry.orderId]"
                        [queryParams]="scopeQuery()"
                        >{{ label }}</a
                      >
                    } @else {
                      {{ t()('stockOrderHidden') }}
                    }
                    · {{ entry.quantity }} EA
                  </li>
                }
              </ul>
            </section>
          }
          @if (!item.result) {
            <section class="${cardClass}" aria-labelledby="import-apply">
              <h2 id="import-apply" class="sr-only">
                {{ t()(config.apply) }}
              </h2>
              @if (applyNote(); as note) {
                <p class="mt-0 mb-3 text-sm">{{ t()(note) }}</p>
              }
              <erp-feedback
                [tone]="applyError() ? 'error' : 'neutral'"
                [message]="
                  applyError()
                    ? t()(applyError()!)
                    : busy()
                      ? t()('importApplying')
                      : ''
                "
              />
              <div class="flex flex-wrap gap-2">
                @if (canApply() && writable(item) > 0) {
                  <button
                    hlmBtn
                    type="button"
                    [disabled]="busy()"
                    (click)="apply(item)"
                  >
                    @if (source === 'stock') {
                      <svg lucidePackageCheck aria-hidden="true"></svg>
                    } @else {
                      <svg lucideDatabase aria-hidden="true"></svg>
                    }
                    {{ applyLabel(item) }}
                  </button>
                }
                @if (applyError() === 'importBusy') {
                  <button
                    hlmBtn
                    variant="outline"
                    type="button"
                    (click)="reload()"
                  >
                    {{ t()('importRetry') }}
                  </button>
                }
                <button
                  hlmBtn
                  variant="outline"
                  type="button"
                  [disabled]="busy()"
                  (click)="restart()"
                >
                  <svg lucideRotateCcw aria-hidden="true"></svg
                  >{{ t()('importAnother') }}
                </button>
              </div>
            </section>
          } @else {
            <div>
              <button
                hlmBtn
                variant="outline"
                type="button"
                (click)="restart()"
              >
                <svg lucideRotateCcw aria-hidden="true"></svg
                >{{ t()('importAnother') }}
              </button>
            </div>
          }
        }
      }
    </erp-record-layout>
    <ng-template #details let-row>
      @if (row.errors.length) {
        <ul class="m-0 list-none p-0 text-destructive">
          @for (error of row.errors; track $index) {
            <li>{{ errorText(error, row) }}</li>
          }
        </ul>
      } @else if (row.changes.length) {
        {{ changes(row) }}
      }
    </ng-template>
  `,
})
export class MasterDataImportPage {
  private readonly api = inject(ArticleApi);
  private readonly preferences = inject(Preferences);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = this.preferences.t;
  protected readonly source: ImportSource =
    this.route.snapshot.data['source'] === 'stock' ? 'stock' : 'master';
  protected readonly config = sources[this.source];
  protected readonly salesOrdersRoute = salesOrdersRoute;
  protected readonly accept = importAccept;
  protected readonly kinds = Object.keys(importTemplates) as ImportKind[];
  protected readonly templates = Object.fromEntries(
    this.kinds.map((kind) => [kind, templateHref(kind)]),
  ) as Record<ImportKind, string>;
  protected readonly columns = Object.fromEntries(
    this.kinds.map((kind) => [kind, importTemplates[kind].join(', ')]),
  ) as Record<ImportKind, string>;
  protected readonly templateText = templateText;
  protected readonly kindText = kindText;
  protected readonly badge = badge;
  protected readonly wide = signal(
    typeof matchMedia === 'function'
      ? matchMedia('(min-width: 64rem)').matches
      : true,
  );

  private readonly id = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('import'))),
    { initialValue: null },
  );
  protected readonly loaded = signal<Loaded>({ kind: 'upload' });
  protected readonly busy = signal(false);
  private readonly uploading = signal<string | null>(null);
  protected readonly uploadError = signal<Message | null>(null);
  private readonly unreadable = signal('');
  protected readonly applyError = signal<Message | null>(null);
  protected readonly filter = signal<Filter>('all');
  protected readonly all = signal(false);
  private readonly reloads = signal(0);
  private readonly reportHeading =
    viewChild<ElementRef<HTMLElement>>('reportHeading');
  private controller?: AbortController;
  private fresh: string | null = null;

  private readonly permissions = computed(
    () => this.api.grant()?.permissions ?? [],
  );
  protected readonly canApply = computed(() =>
    this.permissions().includes(this.config.grants.apply),
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  protected readonly orderLabels = signal<ReadonlyMap<string, string>>(
    new Map(),
  );
  private readonly current = computed(() => {
    const state = this.loaded();
    return state.kind === 'ok' ? state.value : null;
  });

  protected readonly step = computed(() => {
    const item = this.current();
    // After the check, importing is what is left to do.
    return item ? 'apply' : 'upload';
  });
  protected readonly tasks = computed((): WorkTask[] => {
    const t = this.t();
    const item = this.current();
    return [
      {
        id: 'upload',
        label: t('importStepUpload'),
        icon: LucideUpload,
        state: item ? 'done' : 'open',
      },
      {
        id: 'check',
        label: t('importStepCheck'),
        icon: LucideListChecks,
        state: item ? 'done' : 'open',
        ...(item ? { done: { at: item.created_at } } : {}),
      },
      {
        id: 'apply',
        label: t(this.config.apply),
        icon: this.config.applyIcon,
        state: item?.result ? 'done' : 'open',
        ...(item?.result ? { done: { at: item.result.applied_at } } : {}),
      },
    ];
  });

  protected readonly filters = computed(() => {
    const item = this.current();
    if (!item) return [];
    const t = this.t();
    const report = item.result ?? item.check;
    const statuses: readonly RowStatus[] = item.result
      ? this.config.results
      : ['new', 'changed', 'unchanged', 'error'];
    const count = (status: RowStatus) => report.counts[status] ?? 0;
    return [
      {
        id: 'all' as Filter,
        label: t('importAll'),
        count: statuses.reduce((sum, status) => sum + count(status), 0),
      },
      ...statuses
        .filter((status) => count(status) > 0)
        .map((status) => ({
          id: status as Filter,
          label: this.statusLabel(status),
          count: count(status),
        })),
    ];
  });
  protected readonly rows = computed((): ImportRow[] => {
    const item = this.current();
    if (!item) return [];
    const rows = (item.result ?? item.check).rows;
    const filter = this.filter();
    return filter === 'all'
      ? rows
      : rows.filter((row) => row.status === filter);
  });
  protected readonly shown = computed(() =>
    this.all() ? this.rows() : this.rows().slice(0, shownRows),
  );
  protected readonly more = computed(() =>
    this.t()('importMore').replace('{count}', `${this.rows().length}`),
  );
  protected readonly uploadNote = computed(() => {
    const t = this.t();
    const error = this.uploadError();
    if (error === 'importUnreadable')
      return t(error).replace('{detail}', this.unreadable());
    if (error) return t(error);
    const name = this.uploading();
    return name ? t('importChecking').replace('{name}', name) : '';
  });
  protected readonly applyNote = computed((): Message | null => {
    const item = this.current();
    if (!item) return null;
    if (this.writable(item) === 0) return this.config.nothing;
    if (!this.canApply()) return 'importNoApply';
    return item.check.counts.error ? 'importErrorsSkipped' : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.controller?.abort());
    // The body aborts what it replaces; a skipped run keeps the upload's call.
    effect(() => {
      this.api.scopedContext();
      this.reloads();
      const id = this.id();
      const canCheck = this.permissions().includes(this.config.grants.check);
      untracked(() => {
        this.applyError.set(null);
        this.uploadError.set(null);
        this.filter.set('all');
        this.all.set(false);
        this.orderLabels.set(new Map());
        if (!canCheck || !this.api.credentialStillCurrent()) {
          this.controller?.abort();
          this.loaded.set({ kind: 'denied' });
          return;
        }
        if (!id) {
          this.controller?.abort();
          this.controller = new AbortController();
          this.loaded.set({ kind: 'upload' });
          return;
        }
        // Just uploaded: the owner's answer is already shown.
        if (id === this.fresh) {
          this.fresh = null;
          return;
        }
        this.controller?.abort();
        const controller = new AbortController();
        this.controller = controller;
        this.loaded.set({ kind: 'loading' });
        void readImport(
          id,
          this.api.requestHeaders(),
          controller.signal,
          this.source,
        ).then((read) => {
          if (controller.signal.aborted) return;
          this.loaded.set(read);
          if (read.kind === 'ok') this.label(read.value, controller);
        });
      });
    });
  }

  protected reload() {
    this.reloads.update((value) => value + 1);
  }

  protected restart() {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { import: null },
      queryParamsHandling: 'merge',
    });
    if (!this.id()) this.reload();
  }

  protected choose(filter: Filter) {
    this.filter.set(filter);
    this.all.set(false);
  }

  protected async upload(file: File | undefined) {
    const controller = this.controller;
    if (!file || !controller || this.busy()) return;
    this.busy.set(true);
    this.uploadError.set(null);
    this.uploading.set(file.name);
    const result = await checkImport(
      file,
      this.api.requestHeaders(),
      controller.signal,
      this.source,
    );
    if (controller.signal.aborted) return;
    this.uploading.set(null);
    if (result.kind !== 'ok') {
      this.busy.set(false);
      if (result.kind === 'unreadable') this.unreadable.set(result.detail);
      this.uploadError.set(
        (
          {
            'too-large': this.config.tooLarge,
            type: 'importWrongType',
            denied:
              this.source === 'stock' ? 'stockImportDenied' : 'importDenied',
            unavailable: 'importUploadFailed',
            unreadable: 'importUnreadable',
            conflict: 'stockNoWarehouse',
          } as const
        )[result.kind],
      );
      return;
    }
    this.loaded.set(result);
    this.label(result.value, controller);
    this.fresh = result.value.id;
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { import: result.value.id },
      queryParamsHandling: 'merge',
    });
    this.busy.set(false);
    this.focusReport();
  }

  protected async apply(item: SpreadsheetImport) {
    const controller = this.controller;
    if (!controller || this.busy() || !this.canApply()) return;
    this.busy.set(true);
    this.applyError.set(null);
    const result = await applyImport(
      item.id,
      this.api.requestHeaders(),
      controller.signal,
      this.source,
    );
    if (controller.signal.aborted) return;
    this.busy.set(false);
    if (result.kind === 'ok') {
      this.filter.set('all');
      this.all.set(false);
      this.loaded.set(result);
      this.focusReport();
      return;
    }
    this.applyError.set(
      result.kind === 'denied'
        ? 'importNoApply'
        : result.kind === 'conflict'
          ? this.source === 'stock'
            ? 'stockNoWarehouse'
            : 'importBusy'
          : result.kind === 'missing'
            ? 'importMissing'
            : 'importApplyFailed',
    );
  }

  protected writable(item: SpreadsheetImport) {
    return (item.check.counts.new ?? 0) + (item.check.counts.changed ?? 0);
  }

  protected applyLabel(item: SpreadsheetImport) {
    return this.t()(this.config.applyLabel).replace(
      '{count}',
      `${this.writable(item)}`,
    );
  }

  // New stock rows set the opening stock.
  protected statusLabel(status: RowStatus) {
    return this.t()(
      this.source === 'stock' && status === 'new'
        ? 'stockStatusOpening'
        : statusText[status],
    );
  }

  // Order numbers and customers for the orders that give pieces back.
  private label(item: SpreadsheetImport, controller: AbortController) {
    if (!item.withdrawals.length) return;
    void readOrderLabels(
      item.withdrawals.map((entry) => entry.orderId),
      this.permissions(),
      this.api.requestHeaders(),
      controller.signal,
    ).then((labels) => {
      if (!controller.signal.aborted) this.orderLabels.set(labels);
    });
  }

  protected stamp(item: SpreadsheetImport) {
    const locale = this.preferences.locale();
    return item.result
      ? this.t()(this.config.appliedOn).replace(
          '{date}',
          formatInstant(locale, item.result.applied_at),
        )
      : this.t()('importCheckedOn').replace(
          '{date}',
          formatInstant(locale, item.created_at),
        );
  }

  protected ignored(columns: string[]) {
    return this.t()('importIgnored').replace('{columns}', columns.join(', '));
  }

  protected errorText(error: string, row: ImportRow) {
    return rowError(
      error,
      row.key,
      this.current()?.kind ?? this.config.kinds[0],
      this.t(),
    );
  }

  protected changes(row: ImportRow) {
    const t = this.t();
    return row.changes.map((change) => t(changeText[change])).join(', ');
  }

  private focusReport() {
    setTimeout(() => this.reportHeading()?.nativeElement.focus());
  }
}
