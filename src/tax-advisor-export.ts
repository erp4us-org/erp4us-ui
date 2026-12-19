import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { ActionIcon } from './action-icon';
import { ArticleApi } from './article-api';
import {
  canExport,
  directions,
  downloadExport,
  listExportRuns,
  type Direction,
  type ExportFile,
  type ExportRun,
} from './open-items-api';
import { Preferences } from './preferences';
import { RecordCell, RecordList, type RecordColumn } from './record-list';
import { saveBlob } from './sales-invoice-api';
import {
  exportFileLabel,
  exportPeriod,
  kindLabels,
  TaxAdvisorExportDialog,
} from './tax-advisor-export-dialog';
import { Feedback, ListPanel, PageHeading } from './ui';
import { Values } from './values';

type Log =
  | { kind: 'loading' }
  | { kind: 'ready'; runs: ExportRun[]; failed: Direction[]; denied: boolean };

// The export for the tax advisor (erp4us#805): the logged runs of Sales and
// Procurement in one list, newest first, each with its files; a new export
// is created in the dialog. Only people with an export permission see it.
@Component({
  imports: [
    ActionIcon,
    Feedback,
    HlmButtonImports,
    ListPanel,
    PageHeading,
    RecordCell,
    RecordList,
    RouterLink,
    TaxAdvisorExportDialog,
  ],
  template: `
    <erp-page-heading [title]="t()('taxExportTitle')">
      @if (sides().length) {
        <button hlmBtn type="button" (click)="dialog()?.open()">
          <erp-action-icon action="create" />
          {{ t()('taxExportCreate') }}
        </button>
      }
    </erp-page-heading>
    @if (!sides().length) {
      <erp-feedback
        [message]="
          t()(
            api.freshCredential() ? 'taxExportReadRequired' : 'taxExportSignIn'
          )
        "
      />
      <a routerLink="/local-access">{{ t()('access') }}</a>
    } @else {
      <section
        erpListPanel
        headingId="tax-export-runs"
        [title]="t()('taxExportRuns')"
      >
        @if (log(); as current) {
          @if (current.kind === 'loading') {
            <erp-feedback [message]="t()('busy')" />
          } @else {
            @if (current.denied) {
              <erp-feedback
                tone="error"
                [message]="t()('taxExportReadRequired')"
              />
            }
            @if (current.failed.length) {
              <erp-feedback
                tone="error"
                [message]="t()('taxExportUnavailable')"
              />
              <button
                hlmBtn
                variant="outline"
                type="button"
                class="justify-self-start"
                (click)="reload()"
              >
                <erp-action-icon action="retry" />
                {{ t()('openItemsRetry') }}
              </button>
            }
            @if (current.runs.length) {
              <erp-record-list
                [caption]="t()('taxExportRuns')"
                [hideCaption]="true"
                [columns]="columns()"
                [rows]="current.runs"
                [key]="runKey"
              >
                <ng-template [erpCellOf]="current.runs" erpCell="count" let-run>
                  {{ run.invoiceCount }}
                  @for (note of notes(run); track note) {
                    <small class="block text-muted-foreground">{{
                      note
                    }}</small>
                  }
                </ng-template>
                <ng-template [erpCellOf]="current.runs" erpCell="files" let-run>
                  <span class="inline-flex gap-1.5">
                    <button
                      hlmBtn
                      type="button"
                      size="sm"
                      variant="outline"
                      [disabled]="busy() === run.id + 'archive'"
                      [attr.aria-label]="fileLabel(run, 'archive')"
                      (click)="download(run, 'archive')"
                    >
                      <erp-action-icon action="download" />
                      {{ t()('taxExportZip') }}
                    </button>
                    <button
                      hlmBtn
                      type="button"
                      size="sm"
                      variant="ghost"
                      [disabled]="busy() === run.id + 'booking-batch'"
                      [attr.aria-label]="fileLabel(run, 'booking-batch')"
                      (click)="download(run, 'booking-batch')"
                    >
                      <erp-action-icon action="download" />
                      {{ t()('taxExportCsv') }}
                    </button>
                  </span>
                </ng-template>
              </erp-record-list>
            } @else if (!current.failed.length && !current.denied) {
              <erp-feedback [message]="t()('taxExportEmpty')" />
            }
          }
        }
        <erp-feedback
          tone="error"
          [message]="downloadFailed() ? t()('taxExportDownloadFailed') : ''"
        />
      </section>
      <erp-tax-advisor-export-dialog
        [sides]="sides()"
        [runs]="runs()"
        (created)="added($event)"
        (downloaded)="download($event.run, $event.file)"
      />
    }
  `,
})
export class TaxAdvisorExport {
  protected readonly api = inject(ArticleApi);
  protected readonly t = inject(Preferences).t;
  private readonly format = inject(Values).format;
  protected readonly dialog = viewChild(TaxAdvisorExportDialog);
  /** The kinds of invoices this person may export, customer invoices first. */
  protected readonly sides = computed(() => {
    const permissions = this.api.freshCredential()
      ? (this.api.grant()?.permissions ?? [])
      : [];
    return directions.filter((side) => canExport(permissions, side));
  });
  private readonly reloads = signal(0);
  protected readonly log = signal<Log>({ kind: 'loading' });
  protected readonly runs = computed(() => {
    const log = this.log();
    return log.kind === 'ready' ? log.runs : [];
  });
  protected readonly busy = signal<string | null>(null);
  protected readonly downloadFailed = signal(false);
  private readonly lifetime = new AbortController();
  protected readonly runKey = (run: ExportRun) => `${run.side}:${run.id}`;
  protected readonly columns = computed((): RecordColumn<ExportRun>[] => {
    const t = this.t();
    const format = this.format();
    return [
      {
        key: 'created',
        summary: 'reference',
        header: true,
        label: t('taxExportCreated'),
        value: (run) => format.instant(run.createdAt),
        sort: (run) => run.createdAt,
      },
      {
        key: 'kind',
        summary: 'title',
        label: t('taxExportKind'),
        value: (run) => t(kindLabels[run.side]),
        sort: (run) => t(kindLabels[run.side]),
      },
      {
        key: 'period',
        label: t('taxExportPeriod'),
        value: (run) => exportPeriod(format, run),
        sort: (run) => run.from,
      },
      {
        key: 'count',
        summary: 'figure',
        numeric: true,
        label: t('taxExportCount'),
        sort: (run) => run.invoiceCount,
      },
      {
        key: 'by',
        label: t('taxExportBy'),
        value: (run) => run.createdBy ?? '—',
        sort: (run) => run.createdBy ?? '',
      },
      {
        key: 'files',
        hiddenLabel: true,
        label: t('taxExportDownloads'),
      },
    ];
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      this.api.scopedContext();
      this.reloads();
      const sides = this.sides();
      if (!sides.length || !this.api.credentialStillCurrent()) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.log.set({ kind: 'loading' });
      const headers = this.api.requestHeaders();
      void Promise.all(
        sides.map((side) =>
          listExportRuns(side, headers, controller.signal).then(
            (result) => [side, result] as const,
          ),
        ),
      ).then((results) => {
        if (controller.signal.aborted) return;
        const runs = results.flatMap(([, result]) =>
          result.kind === 'ok' ? result.value : [],
        );
        this.log.set({
          kind: 'ready',
          runs: runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          failed: results
            .filter(
              ([, result]) =>
                result.kind === 'unavailable' || result.kind === 'missing',
            )
            .map(([side]) => side),
          denied: results.some(([, result]) => result.kind === 'denied'),
        });
      });
    });
  }

  protected reload() {
    this.reloads.update((value) => value + 1);
  }

  /** A new run joins the list at the top without reloading. */
  protected added(run: ExportRun) {
    this.log.update((log) =>
      log.kind === 'ready'
        ? {
            ...log,
            runs: [
              run,
              ...log.runs.filter(
                (entry) => entry.id !== run.id || entry.side !== run.side,
              ),
            ],
          }
        : log,
    );
  }

  protected notes(run: ExportRun) {
    const t = this.t();
    return [
      ...(run.overlap
        ? [t(run.overlap === 'repeat' ? 'taxExportRepeat' : 'taxExportSkip')]
        : []),
      ...(run.undecided
        ? [t('taxExportUndecided').replace('{count}', String(run.undecided))]
        : []),
      ...(run.notInEur.length
        ? [
            t('taxExportNotInEur').replace(
              '{count}',
              String(run.notInEur.length),
            ),
          ]
        : []),
    ];
  }

  protected fileLabel(run: ExportRun, file: ExportFile) {
    return exportFileLabel(this.t(), this.format(), run, file);
  }

  protected async download(run: ExportRun, file: ExportFile) {
    const key = run.id + file;
    if (this.busy() === key) return;
    this.busy.set(key);
    this.downloadFailed.set(false);
    const result = await downloadExport(
      run,
      file,
      this.api.requestHeaders(),
      this.lifetime.signal,
    );
    if (this.lifetime.signal.aborted) return;
    this.busy.set(null);
    if (result.kind === 'ready') saveBlob(result.file, result.name);
    else this.downloadFailed.set(true);
  }
}

@Component({
  selector: 'erp-tax-advisor-export-guide',
  template: `
    <p>{{ t()('taxExportGuideIntro') }}</p>
    <p>{{ t()('taxExportGuideLog') }}</p>
    <p>{{ t()('taxExportGuideOverlap') }}</p>
    <p>{{ t()('openItemsGuideNoLedger') }}</p>
  `,
})
export class TaxAdvisorExportGuide {
  protected readonly t = inject(Preferences).t;
}
