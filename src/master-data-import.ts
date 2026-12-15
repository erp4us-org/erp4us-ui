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
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideDatabase,
  LucideDownload,
  LucideListChecks,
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
  templateHref,
  type ChangeField,
  type ImportKind,
  type ImportRow,
  type MasterDataImport,
  type RowStatus,
} from './master-data-import-api';
import type { Message } from './messages';
import { Preferences } from './preferences';
import { RecordLayout } from './record-layout';
import { TaskNavigator, type WorkTask } from './task-navigator';
import { Feedback, PageHeading } from './ui';
import { formatInstant } from './values';

type Loaded =
  | { kind: 'upload' }
  | { kind: 'loading' }
  | { kind: 'denied' | 'missing' | 'unavailable' }
  | { kind: 'ok'; value: MasterDataImport };
type Filter = RowStatus | 'all';

const statusText: Record<RowStatus, Message> = {
  new: 'importStatusNew',
  changed: 'importStatusChanged',
  unchanged: 'importStatusUnchanged',
  error: 'importStatusError',
  created: 'importStatusCreated',
  updated: 'importStatusUpdated',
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
};
const templateText: Record<ImportKind, Message> = {
  partners: 'importTemplatePartners',
  articles: 'importTemplateArticles',
};
const badge: Record<RowStatus, string> = {
  new: 'border-primary/40 bg-primary/10 text-primary',
  changed: 'border-warning/50 bg-warning/10',
  unchanged: 'bg-muted text-muted-foreground',
  error: 'border-destructive/40 bg-destructive/10 text-destructive',
  created: 'border-primary/40 bg-primary/10 text-primary',
  updated: 'border-warning/50 bg-warning/10',
};
// Large files show this many rows until the person asks for all.
const shownRows = 200;
const cardClass =
  'min-w-0 rounded-lg border bg-card p-4 text-card-foreground [overflow-wrap:anywhere]';
const headingClass = 'mt-0 mb-3 text-base font-semibold';

// Master Data → Import (erp4us-ui#402): upload a spreadsheet, review the
// owner's dry run row by row, then import. The import is kept in the URL so
// a reload or a link from the assistant opens the same check.
@Component({
  selector: 'erp-master-data-import',
  host: { class: 'block @container' },
  imports: [
    DocumentDropZone,
    Feedback,
    HlmBadge,
    HlmButtonImports,
    HlmTableImports,
    LucideDatabase,
    LucideDownload,
    LucideRotateCcw,
    NgTemplateOutlet,
    PageHeading,
    RecordLayout,
    TaskNavigator,
  ],
  template: `
    <erp-page-heading
      [title]="t()('importTitle')"
      [description]="t()('importIntro')"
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
          <erp-feedback tone="error" [message]="t()('importDenied')" />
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
              hint="importDropHint"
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
              @for (kind of kinds; track kind) {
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
              {{ t()('importTemplateHint') }}
            </p>
          </section>
        }
        @case ('ok') {
          @let item = state.value;
          <section
            class="${cardClass} @container"
            aria-labelledby="import-report"
          >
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
              <div hlmTableContainer>
                <table hlmTable>
                  <thead hlmTHead>
                    <tr hlmTr>
                      <th hlmTh scope="col" class="w-16">
                        {{ t()('importRow') }}
                      </th>
                      <th hlmTh scope="col">
                        {{
                          t()(item.kind === 'articles' ? 'sku' : 'importCode')
                        }}
                      </th>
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
                        <td hlmTd class="font-medium">{{ row.key }}</td>
                        <td hlmTd class="whitespace-normal">
                          <span
                            hlmBadge
                            variant="outline"
                            [class]="badge[row.status]"
                          >
                            {{ t()(statusText[row.status]) }}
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
          @if (!item.result) {
            <section class="${cardClass}" aria-labelledby="import-apply">
              <h2 id="import-apply" class="sr-only">
                {{ t()('importStepApply') }}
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
                    <svg lucideDatabase aria-hidden="true"></svg
                    >{{ applyLabel(item) }}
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
            <li>{{ error }}</li>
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
  protected readonly statusText = statusText;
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
    this.permissions().includes(importGrants.apply),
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
        label: t('importStepApply'),
        icon: LucideDatabase,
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
    const statuses: RowStatus[] = item.result
      ? ['created', 'updated', 'unchanged', 'error']
      : ['new', 'changed', 'unchanged', 'error'];
    return [
      {
        id: 'all' as Filter,
        label: t('importAll'),
        count: statuses.reduce((sum, status) => sum + report.counts[status], 0),
      },
      ...statuses
        .filter((status) => report.counts[status] > 0)
        .map((status) => ({
          id: status as Filter,
          label: t(statusText[status]),
          count: report.counts[status],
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
    if (this.writable(item) === 0) return 'importNothing';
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
      const canCheck = this.permissions().includes(importGrants.check);
      untracked(() => {
        this.applyError.set(null);
        this.uploadError.set(null);
        this.filter.set('all');
        this.all.set(false);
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
        void readImport(id, this.api.requestHeaders(), controller.signal).then(
          (read) => {
            if (!controller.signal.aborted) this.loaded.set(read);
          },
        );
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
    );
    if (controller.signal.aborted) return;
    this.uploading.set(null);
    if (result.kind !== 'ok') {
      this.busy.set(false);
      if (result.kind === 'unreadable') this.unreadable.set(result.detail);
      this.uploadError.set(
        (
          {
            'too-large': 'importTooLarge',
            type: 'importWrongType',
            denied: 'importDenied',
            unavailable: 'importUploadFailed',
            unreadable: 'importUnreadable',
          } as const
        )[result.kind],
      );
      return;
    }
    this.loaded.set(result);
    this.fresh = result.value.id;
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { import: result.value.id },
      queryParamsHandling: 'merge',
    });
    this.busy.set(false);
    this.focusReport();
  }

  protected async apply(item: MasterDataImport) {
    const controller = this.controller;
    if (!controller || this.busy() || !this.canApply()) return;
    this.busy.set(true);
    this.applyError.set(null);
    const result = await applyImport(
      item.id,
      this.api.requestHeaders(),
      controller.signal,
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
          ? 'importBusy'
          : result.kind === 'missing'
            ? 'importMissing'
            : 'importApplyFailed',
    );
  }

  protected writable(item: MasterDataImport) {
    return item.check.counts.new + item.check.counts.changed;
  }

  protected applyLabel(item: MasterDataImport) {
    return this.t()('importApply').replace('{count}', `${this.writable(item)}`);
  }

  protected stamp(item: MasterDataImport) {
    const locale = this.preferences.locale();
    return item.result
      ? this.t()('importAppliedOn').replace(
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

  protected changes(row: ImportRow) {
    const t = this.t();
    return row.changes.map((change) => t(changeText[change])).join(', ');
  }

  private focusReport() {
    setTimeout(() => this.reportHeading()?.nativeElement.focus());
  }
}
