import type { Params } from '@angular/router';
import {
  LucideClipboardCheck,
  LucideClipboardList,
  LucideFileText,
  LucideListChecks,
  LucidePackageCheck,
  LucidePackageOpen,
  LucideReceiptText,
  LucideShoppingCart,
  LucideTruck,
} from '@lucide/angular';
import type { Message } from './messages';
import type { ProcessStage, StageState } from './process-strip';

// The two processes every process page shows (#380). Pages only say which
// records exist and what their owners reported; ids, labels and icons live
// here, so every page shows the same bar.
export type StageLink = {
  readonly route: readonly string[];
  readonly queryParams?: Params;
};
export type StageFacts = {
  // The existing record of this step; absent when there is none to open.
  readonly link?: StageLink | null;
  readonly state?: StageState;
  // A short qualifier under the label, e.g. "Reduced".
  readonly note?: string;
};

export const salesSteps = [
  'quotation',
  'order',
  'reservation',
  'shipment',
  'invoice',
] as const;
export type SalesStep = (typeof salesSteps)[number];
export const purchaseSteps = [
  'need',
  'purchase-order',
  'confirmation',
  'receipt',
] as const;
export type PurchaseStep = (typeof purchaseSteps)[number];
export const homeSteps = [
  'quotation',
  'order',
  'purchase',
  'receipt',
  'shipment',
] as const;
export type HomeStep = (typeof homeSteps)[number];

type Translate = (key: Message) => string;
type Definition = {
  readonly label: Message;
  readonly icon: ProcessStage['icon'];
};

export const salesDefinitions: Record<SalesStep, Definition> = {
  quotation: { label: 'stageQuotation', icon: LucideFileText },
  order: { label: 'stageOrder', icon: LucideClipboardList },
  reservation: { label: 'stageReservation', icon: LucidePackageCheck },
  shipment: { label: 'stageShipment', icon: LucideTruck },
  invoice: { label: 'stageInvoice', icon: LucideReceiptText },
};
export const purchaseDefinitions: Record<PurchaseStep, Definition> = {
  need: { label: 'stageNeed', icon: LucideListChecks },
  'purchase-order': { label: 'stagePurchaseOrder', icon: LucideShoppingCart },
  confirmation: { label: 'stageConfirmation', icon: LucideClipboardCheck },
  receipt: { label: 'stageGoodsReceipt', icon: LucidePackageOpen },
};

const homeDefinitions: Record<HomeStep, Definition> = {
  quotation: salesDefinitions.quotation,
  order: salesDefinitions.order,
  purchase: { label: 'stagePurchase', icon: LucideShoppingCart },
  receipt: { label: 'stageReceipt', icon: LucidePackageOpen },
  shipment: salesDefinitions.shipment,
};

function build<Step extends string>(
  t: Translate,
  steps: readonly Step[],
  definitions: Record<Step, Definition>,
  facts: Partial<Record<Step, StageFacts>>,
): ProcessStage[] {
  return steps.map((id) => {
    const { label, icon } = definitions[id];
    const { link, state, note } = facts[id] ?? {};
    return {
      id,
      label: t(label),
      icon,
      ...(link ? { route: link.route, queryParams: link.queryParams } : {}),
      ...(state ? { state } : {}),
      ...(note ? { note } : {}),
    };
  });
}

/** Quotation → Order → Reservation → Shipment → Invoice. */
export function salesProcess(
  t: Translate,
  facts: Partial<Record<SalesStep, StageFacts>> = {},
): ProcessStage[] {
  return build(t, salesSteps, salesDefinitions, facts);
}

/** Need → Purchase order → Confirmation → Goods receipt. */
export function purchaseProcess(
  t: Translate,
  facts: Partial<Record<PurchaseStep, StageFacts>> = {},
): ProcessStage[] {
  return build(t, purchaseSteps, purchaseDefinitions, facts);
}

/** The whole Goal 1 process on the start page: Quotation → Order →
 * Purchase → Receipt → Shipment. */
export function homeProcess(
  t: Translate,
  facts: Partial<Record<HomeStep, StageFacts>> = {},
): ProcessStage[] {
  return build(t, homeSteps, homeDefinitions, facts);
}
