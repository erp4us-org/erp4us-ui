import type { Type } from '@angular/core';
import {
  LucideCircleCheck,
  LucideClipboardList,
  LucideFactory,
  LucideInbox,
  LucideReceipt,
  LucideShoppingCart,
  LucideTruck,
  LucideWallet,
  LucideWorkflow,
} from '@lucide/angular';
import { mailRecordLink } from './mail-work-links';
import type { Message } from './messages';
import type { RecordStage } from './record-file-api';
import type { RecordRoute } from './record-timeline';
import { recordTitle, recordVariant, type RecordLocale } from './record-texts';
import type { BoardCardView } from './record-board';
import { salesOrdersRoute } from './sales-api';

// The customer order adapter of the generic board and file (erp4us#821,
// erp4us-ui#520): where Sales serves them, how a stage looks and where a
// linked record opens. Stages and their order come from Sales.
export const salesOrderBoardRoute = '/sales/order-board';
export const salesOrderFileSegment = 'file';
export const salesOrderBoardPath = '/v1/sales/board/sales-order';
export const salesOrderStagePath = (id: string) =>
  `/v1/sales/stage/sales-order/${encodeURIComponent(id)}`;
export const salesOrderFilePath = (id: string) =>
  `/v1/sales/orders/${encodeURIComponent(id)}/file`;

const stageIcons: Record<string, Type<unknown>> = {
  received: LucideInbox,
  procurement: LucideShoppingCart,
  production: LucideFactory,
  inspection: LucideClipboardList,
  shipment: LucideTruck,
  invoicing: LucideReceipt,
  payment: LucideWallet,
  done: LucideCircleCheck,
};
/** A stage Sales reports later without its own icon here still shows. */
export const salesStageIcon = (id: string) => stageIcons[id] ?? LucideWorkflow;

/** Linked records open on their own pages, in the verified scope. */
export const salesRecordRoute =
  (scope: Record<string, string> | undefined): RecordRoute =>
  (record) =>
    mailRecordLink({ ...record, number: record.number ?? null }, scope);

const progressLabels: Record<string, Message> = {
  procurement: 'salesOrderProgressParts',
  shipment: 'salesOrderProgressShipped',
};

/** A Sales board item as a card that opens the order file. */
export function salesOrderCard(
  item: RecordStage,
  locale: RecordLocale,
  t: (key: Message) => string,
  scope: Record<string, string> | undefined,
): BoardCardView {
  const reasons = item.reasons.map((reason) => recordTitle(locale, reason));
  const first = item.reasons[0];
  const label = progressLabels[item.stage];
  return {
    id: item.record.id,
    number: item.record.number ?? t('salesOrderFileDraft'),
    title: item.title,
    ...(item.subtitle ? { subtitle: item.subtitle } : {}),
    stage: item.stage,
    severity: item.severity,
    ...(first
      ? { badge: recordVariant(locale, first, 'short') ?? reasons[0] }
      : {}),
    reasons,
    ...(item.progress
      ? {
          progress: {
            ...item.progress,
            ...(label ? { label: t(label) } : {}),
          },
        }
      : {}),
    ...(item.due ? { due: item.due } : {}),
    ...(item.assignee?.name ? { assignee: item.assignee.name } : {}),
    route: [salesOrdersRoute, item.record.id, salesOrderFileSegment],
    ...(scope ? { queryParams: scope } : {}),
    timeline: item.file,
  };
}
