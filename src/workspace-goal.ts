import { parseArticleQuery, type ArticleQuery } from './article-query';
import { exactPlan, type PlanSelection } from './material-shortages-api';
import {
  boundedManualPurchaseText,
  shortPurchaseInput,
} from './manual-purchase-input';

export type WorkspaceGoal =
  | { kind: 'article'; filter: ArticleQuery }
  | { kind: 'purchase'; text: string }
  | { kind: 'confirmation' }
  | { kind: 'shortages'; selection: PlanSelection | null };

export function parseWorkspaceGoal(input: string): WorkspaceGoal | null {
  if (!boundedManualPurchaseText(input)) return null;
  const text = input.trim();
  const filter = parseArticleQuery(text, { allowBareSku: false });
  if (filter) return { kind: 'article', filter };
  const shortages =
    /^(?:explain material shortages|materialengpässe erklären)(?:[ \t]+([^ \t]+)[ \t]+([^ \t]+)[ \t]+([^ \t.]+))?\.?$/iu.exec(
      text,
    );
  if (shortages) {
    const [, order, line, plan] = shortages;
    const selection = exactPlan(order, line, plan);
    return order && !selection ? null : { kind: 'shortages', selection };
  }
  if (
    /^(?:record supplier confirmation|lieferantenbestätigung erfassen)\.?$/iu.test(
      text,
    )
  )
    return { kind: 'confirmation' };
  // Recognize the documented long forms by their envelope. Procurement still
  // parses the text and validates quantity, article and scope at preview time.
  const purchaseName =
    /^Order (?:twenty|[1-9][0-9]{0,5}) new (.+) for the machine\.?$/u.exec(
      text,
    )?.[1] ??
    /^Bestell(?:e| mir bitte) (?:zwanzig|[1-9][0-9]{0,5}) neue (.+) für die Maschine\.?$/u.exec(
      text,
    )?.[1];
  if (
    (purchaseName?.trim() && Array.from(purchaseName).length <= 120) ||
    shortPurchaseInput(text)
  )
    return { kind: 'purchase', text };
  return null;
}
