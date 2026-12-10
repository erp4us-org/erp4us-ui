import { exactPlan } from './material-shortages-api';
import { receiptId } from './purchase-receipt-api';

export const productionRunRoute = '/production-runs';
export const productionRunRead = 'manufacturing.production-run.read';
export const runPins = ['NM-1100', 'NM-1200', 'NM-1000'] as const;

export interface RunRef {
  order: string;
  line: string;
  sku: (typeof runPins)[number];
  plan: string | null;
}

export function savedRunRef(segments: readonly string[]) {
  const [order, line, plan, sku, revision, runId] = segments;
  const selection = exactPlan(order, line, plan);
  const pin = runPins.find((candidate) => candidate === sku);
  return segments.length === 6 &&
    selection &&
    pin &&
    revision === 'A' &&
    receiptId(runId)
    ? { ...selection, sku: pin, runId }
    : null;
}

export function productionRunPath(ref: RunRef) {
  return `/v1/manufacturing/orders/${ref.order}/lines/${ref.line}/production-runs/${ref.sku}/A`;
}
