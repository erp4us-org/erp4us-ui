import {
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  type TemplateRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowRight } from '@lucide/angular';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { ActionIcon } from './action-icon';
import { ArticleApi, isArticleId, salesOrderRead } from './article-api';
import {
  documentGrants,
  readDocument,
  readDocumentVersion,
} from './documents-api';
import { documentFailure, DocumentsContext } from './documents-context';
import { mailRecordLabel } from './mail-work-links';
import type { Message } from './messages';
import { openPdfBlob, readOwnerPdf } from './owner-pdf';
import { Preferences } from './preferences';
import type { ProcessStage } from './process-strip';
import {
  readStage,
  readTimeline,
  type OneStage,
  type Timeline,
  type TimelineAttachment,
} from './record-file-api';
import {
  RecordFile,
  type FileFact,
  type FileHint,
  type FileLink,
  type FileNextStep,
  type FileTab,
} from './record-file';
import {
  recordLinkScope,
  recordScopeQuery,
  recordScopeStatus,
} from './record-links';
import { recordState, recordTitle, recordVariant } from './record-texts';
import { timelineItems } from './record-timeline';
import { readSalesOrderDetail, salesOrdersRoute } from './sales-api';
import {
  salesOrderBoardRoute,
  salesOrderFilePath,
  salesOrderStagePath,
  salesRecordRoute,
  salesStageIcon,
} from './sales-order-flow';
import { Feedback } from './ui';
import { Values } from './values';

type SavedOrder = Extract<
  Awaited<ReturnType<typeof readSalesOrderDetail>>,
  { kind: 'found' }
>['order'];
type Part<T> = 'busy' | 'denied' | 'missing' | 'conflict' | 'failed' | T;

/**
 * Order file (Auftragsakte, erp4us#821): the generic record file filled
 * from Sales' order file (the merged timeline of the order and its linked
 * records), the order's stage and the saved order for facts and lines.
 */
@Component({
  selector: 'erp-sales-order-file',
  imports: [
    ActionIcon,
    Feedback,
    HlmButton,
    HlmTableImports,
    LucideArrowRight,
    RecordFile,
    RouterLink,
  ],
  template: `
    @let file = timeline();
    @if (problem(); as message) {
      <erp-feedback [message]="t()(message)" />
      @if (message === 'salesOrderFileUnavailable') {
        <button hlmBtn variant="outline" type="button" (click)="retry()">
          <erp-action-icon action="retry" />
          {{ t()('salesOrderFileRetry') }}
        </button>
      }
    } @else if (file === 'busy') {
      <div class="grid gap-3" aria-busy="true">
        <div class="h-10 w-80 animate-pulse rounded-md bg-muted"></div>
        <div class="h-12 animate-pulse rounded-md bg-muted"></div>
        <div class="h-96 animate-pulse rounded-lg bg-muted"></div>
      </div>
    } @else if (typeof file === 'object') {
      <erp-record-file
        [title]="title()"
        [subtitle]="subtitle()"
        [crumbs]="crumbs"
        [status]="status()"
        [processLabel]="t()('salesNavigation')"
        [stages]="stages()"
        [current]="current()"
        [items]="items()"
        [incomplete]="file.incomplete"
        [links]="links()"
        [facts]="facts()"
        [factsTitle]="t()('salesOrderFileFacts')"
        [hints]="hints()"
        [next]="next()"
        [tabs]="tabs()"
        (attachment)="open($event)"
      >
        <a
          actions
          hlmBtn
          class="no-underline"
          [routerLink]="[orders, file.record.id]"
          [queryParams]="scopeQuery()"
        >
          <svg lucideArrowRight aria-hidden="true"></svg>
          {{ t()('salesOrderFileOrder') }}
        </a>
        @if (pdfProblem(); as message) {
          <erp-feedback notice tone="error" [message]="t()(message)" />
        }
        @if (stageNotice(); as message) {
          <erp-feedback notice [message]="t()(message)" />
        }
      </erp-record-file>
    }
    <ng-template #lines>
      @let saved = order();
      @if (saved && typeof saved === 'object') {
        <div hlmTableContainer>
          <table hlmTable>
            <caption class="sr-only">
              {{
                t()('salesOrderFileLines')
              }}
            </caption>
            <thead hlmTHead>
              <tr hlmTr>
                <th hlmTh scope="col">{{ t()('sku') }}</th>
                <th hlmTh scope="col">{{ t()('name') }}</th>
                <th hlmTh scope="col" class="text-end">
                  {{ t()('salesOrderFileQuantity') }}
                </th>
                <th hlmTh scope="col" class="text-end">
                  {{ t()('quotationLineNet') }}
                </th>
              </tr>
            </thead>
            <tbody hlmTBody>
              @for (line of saved.lines; track $index) {
                <tr hlmTr>
                  <th hlmTd scope="row" class="font-mono font-normal">
                    {{ line.sku }}
                  </th>
                  <td hlmTd>{{ line.name ?? '–' }}</td>
                  <td hlmTd class="text-end tabular-nums">
                    {{ format().quantity(line.pieces, line.unit) }}
                  </td>
                  <td hlmTd class="text-end tabular-nums">
                    {{
                      line.net ? format().money(line.net, saved.currency) : '–'
                    }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </ng-template>
  `,
})
export class SalesOrderFile {
  private readonly api = inject(ArticleApi);
  private readonly documents = inject(DocumentsContext);
  private readonly preferences = inject(Preferences);
  protected readonly t = this.preferences.t;
  protected readonly format = inject(Values).format;
  protected readonly orders = salesOrdersRoute;
  protected readonly crumbs = [
    { label: 'salesOrderList' as const, route: salesOrdersRoute },
    { label: 'salesOrderBoard' as const, route: salesOrderBoardRoute },
  ];
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, {
    requireSync: true,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly linesTemplate = viewChild<TemplateRef<unknown>>('lines');

  private readonly access = computed(
    (): { error: Message } | { id: string; context: unknown } => {
      const id = this.params().get('orderId');
      const scope = recordLinkScope(this.query());
      if (!id || !isArticleId(id) || scope === 'invalid')
        return { error: 'recordScopeDenied' };
      if (!this.api.freshCredential()) return { error: 'salesOrderSignIn' };
      const error = recordScopeStatus(
        scope,
        this.api.grant(),
        this.api.grants(),
        salesOrderRead,
      );
      if (error) return { error };
      if (!this.api.canReadSales()) return { error: 'salesOrderFileDenied' };
      return { id: id.toLowerCase(), context: this.api.scopedContext() };
    },
  );
  protected readonly scopeQuery = computed(() =>
    recordScopeQuery(this.api.grant()),
  );
  private readonly attempt = signal(0);
  protected readonly timeline = signal<Part<Timeline>>('busy');
  protected readonly stage = signal<Part<OneStage>>('busy');
  protected readonly order = signal<Part<SavedOrder>>('busy');
  protected readonly pdfProblem = signal<Message | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.attempt();
      const access = this.access();
      if (!('id' in access)) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const call = {
        headers: this.api.requestHeaders(),
        signal: controller.signal,
      };
      const current = () =>
        !controller.signal.aborted && this.api.credentialStillCurrent();
      const failure = (kind: string) =>
        kind === 'denied'
          ? 'denied'
          : kind === 'missing'
            ? 'missing'
            : 'failed';
      this.timeline.set('busy');
      this.stage.set('busy');
      this.order.set('busy');
      this.pdfProblem.set(null);
      // The three reads are independent; each part shows when it arrives.
      void readTimeline(salesOrderFilePath(access.id), call).then((result) => {
        if (current())
          this.timeline.set(
            result.kind === 'ok' ? result.value : failure(result.kind),
          );
      });
      void readStage(salesOrderStagePath(access.id), call).then((result) => {
        if (current())
          this.stage.set(
            result.kind === 'ok'
              ? result.value
              : result.kind === 'unavailable' && result.problem
                ? 'conflict'
                : failure(result.kind),
          );
      });
      void readSalesOrderDetail(
        access.id,
        call.headers,
        controller.signal,
      ).then((result) => {
        if (current())
          this.order.set(
            result.kind === 'found' ? result.order : failure(result.kind),
          );
      });
    });
  }

  protected readonly problem = computed((): Message | null => {
    const access = this.access();
    if ('error' in access) return access.error;
    const file = this.timeline();
    return file === 'denied'
      ? 'salesOrderFileDenied'
      : file === 'missing'
        ? 'salesOrderFileMissing'
        : file === 'failed' || file === 'conflict'
          ? 'salesOrderFileUnavailable'
          : null;
  });
  /** The stage read alone failing leaves the file readable. */
  protected readonly stageNotice = computed((): Message | null => {
    const stage = this.stage();
    return stage === 'conflict'
      ? 'salesOrderFileCancelled'
      : stage === 'failed' || stage === 'denied' || stage === 'missing'
        ? 'salesOrderFileUnavailable'
        : null;
  });

  private readonly saved = computed(() => {
    const order = this.order();
    return typeof order === 'object' ? order : null;
  });
  private readonly item = computed(() => {
    const stage = this.stage();
    return typeof stage === 'object' ? stage.item : null;
  });
  private readonly locale = this.preferences.locale;

  protected readonly title = computed(() => {
    const file = this.timeline();
    const number =
      (typeof file === 'object' ? file.record.number : undefined) ??
      this.item()?.record.number ??
      this.t()('salesOrderFileDraft');
    return this.t()('salesOrderFileTitle').replace('{number}', number);
  });
  protected readonly subtitle = computed(() => {
    const order = this.saved();
    const item = this.item();
    const customer = order?.customer.name ?? item?.title;
    const article = order?.lines[0]?.name;
    return [customer, article].filter(Boolean).join(' · ') || undefined;
  });
  protected readonly status = computed(() => {
    const item = this.item();
    if (!item) return undefined;
    const t = this.t();
    return {
      severity: item.severity,
      label: t(
        item.severity === 'blocked'
          ? 'recordStateBlocked'
          : item.severity === 'at_risk'
            ? 'recordStateAtRisk'
            : 'recordStateOk',
      ),
    };
  });
  protected readonly current = computed(() => this.item()?.stage ?? '');
  protected readonly stages = computed((): ProcessStage[] => {
    const stage = this.stage();
    if (typeof stage !== 'object') return [];
    const locale = this.locale();
    const at = stage.stages.findIndex(({ id }) => id === stage.item.stage);
    return stage.stages.map((step, index) => ({
      id: step.id,
      label: recordTitle(locale, { ...step, params: {} }),
      icon: salesStageIcon(step.id),
      ...(index < at
        ? { state: 'done' as const }
        : index === at
          ? {
              state:
                stage.item.severity === 'blocked'
                  ? ('blocked' as const)
                  : ('current' as const),
            }
          : {}),
    }));
  });
  protected readonly items = computed(() => {
    const file = this.timeline();
    return typeof file === 'object'
      ? timelineItems(file, this.locale(), salesRecordRoute(this.scopeQuery()))
      : [];
  });
  protected readonly links = computed((): FileLink[] => {
    const file = this.timeline();
    if (typeof file !== 'object') return [];
    const t = this.t();
    const locale = this.locale();
    const route = salesRecordRoute(this.scopeQuery());
    return file.links.map((link) => ({
      key: `${link.record.kind}:${link.record.id}`,
      label:
        link.record.number ??
        mailRecordLabel(t, { kind: link.record.kind, number: null }),
      detail: [
        link.record.number
          ? mailRecordLabel(t, { kind: link.record.kind, number: null })
          : null,
        link.state ? recordState(locale, link.state) : null,
      ]
        .filter(Boolean)
        .join(' · '),
      ...(route(link.record) ?? {}),
    }));
  });
  protected readonly facts = computed((): FileFact[] => {
    const t = this.t();
    const format = this.format();
    const order = this.saved();
    const item = this.item();
    const due = order?.deliveryDate ?? item?.due;
    const pieces = order?.lines.every((line) => line.unit === 'EA')
      ? order.lines.reduce((sum, line) => sum + Number(line.pieces), 0)
      : null;
    return [
      ...(due
        ? [{ label: t('salesOrderFileDelivery'), value: format.date(due) }]
        : []),
      ...(pieces !== null
        ? [
            {
              label: t('salesOrderFileQuantity'),
              value: format.quantity(String(pieces), 'EA'),
            },
          ]
        : []),
      ...(order
        ? [
            {
              label: t('salesOrderFileValue'),
              value: format.money(order.total, order.currency),
            },
          ]
        : []),
      ...(item?.assignee?.name
        ? [
            {
              label: t('recordAssignee'),
              value: item.assignee.name,
              person: true,
            },
          ]
        : []),
    ];
  });
  protected readonly hints = computed((): FileHint[] => {
    const item = this.item();
    const locale = this.locale();
    return (item?.reasons ?? [])
      .filter((reason) => reason.severity !== 'ok')
      .map((reason) => {
        const next = recordVariant(locale, reason, 'next');
        return {
          severity: reason.severity as FileHint['severity'],
          text: recordTitle(locale, reason),
          ...(next ? { next } : {}),
        };
      });
  });
  /** Sales' next step; without it the hint card keeps the reasons' steps. */
  protected readonly next = computed((): FileNextStep | undefined => {
    const step = this.item()?.nextStep;
    if (!step) return undefined;
    const about = step.record;
    const link = about ? salesRecordRoute(this.scopeQuery())(about) : null;
    return {
      text: recordTitle(this.locale(), step),
      ...(about && link
        ? {
            label: mailRecordLabel(this.t(), {
              kind: about.kind,
              number: about.number ?? null,
            }),
            ...link,
          }
        : {}),
    };
  });
  protected readonly tabs = computed((): FileTab[] => {
    const template = this.linesTemplate();
    const order = this.saved();
    return template && order
      ? [
          {
            id: 'lines',
            label: this.t()('salesOrderFileLines'),
            count: order.lines.length,
            template,
          },
        ]
      : [];
  });

  protected retry() {
    this.attempt.update((value) => value + 1);
  }

  /**
   * Files open through their owner with the reader's own token; a linked
   * document is saved from its current version through a download grant.
   */
  protected open(file: TimelineAttachment) {
    this.pdfProblem.set(null);
    if (file.documentId) {
      void this.download(file.documentId);
      return;
    }
    if (!file.href) return;
    void readOwnerPdf(
      file.href,
      this.api.requestHeaders(),
      new AbortController().signal,
    ).then((result) => {
      if (result.kind === 'ready') openPdfBlob(result.pdf);
      else this.pdfProblem.set('recordAttachmentFailed');
    });
  }

  private async download(documentId: string) {
    if (!this.documents.can(documentGrants.read, documentGrants.download)) {
      this.pdfProblem.set('documentsDenied');
      return;
    }
    const signal = AbortSignal.timeout(60000);
    const headers = this.documents.headers();
    const document = await readDocument(documentId, headers, signal);
    const version = document.ok
      ? await readDocumentVersion(
          documentId,
          document.value.current.version,
          headers,
          signal,
        )
      : document;
    const failure = version.ok
      ? await this.documents.save(version.value, signal)
      : documentFailure(version.status);
    if (failure) this.pdfProblem.set(failure);
  }
}
