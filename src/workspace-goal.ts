import {
  missingArticleQueryField,
  parseArticleQuery,
  type ArticleQuery,
} from './article-query';
import { exactPlan, type PlanSelection } from './material-shortages-api';
import {
  boundedManualPurchaseText,
  shortPurchaseInput,
} from './manual-purchase-input';
import { receiptId } from './purchase-receipt-api';
import { partnerSearchQuery, type PartnerRole } from './partner-api';
import { isPurchaseOrderNumber } from './purchase-directory-api';
import { runLookupRef } from './production-run-ref';
import { dispatchLookupRef } from './record-links';
import { validSalesFilter } from './sales-api';
import { isQuotationNumber } from './sales-quotation-api';
import { stockThresholdValue } from './stock-threshold-api';
import { warehouseCode } from './warehouse-api';
import type { WorkspaceQuoteProposal } from './workspace-quote-proposal';

export type WorkspaceGoal =
  | { kind: 'article'; filter: ArticleQuery }
  | { kind: 'article-classes' }
  | { kind: 'classified-articles' }
  | { kind: 'assign-classification' }
  | { kind: 'compose-class' }
  | { kind: 'partners'; role: PartnerRole | ''; query?: never }
  | { kind: 'partners'; role: PartnerRole; query: string }
  | { kind: 'sales-orders'; number?: string }
  | { kind: 'purchase-orders'; number?: string }
  | { kind: 'sales-quotations'; number?: string }
  | { kind: 'purchase'; text: string }
  | { kind: 'supplier-quote'; proposal: WorkspaceQuoteProposal }
  | { kind: 'stock'; threshold: string }
  | { kind: 'kanban' }
  | { kind: 'warehouses'; prefix?: string }
  | { kind: 'supplier-prices' }
  | { kind: 'saved-offers'; text: string }
  | {
      kind: 'saved-shipment';
      ref: NonNullable<ReturnType<typeof dispatchLookupRef>>;
    }
  | { kind: 'saved-run'; ref: NonNullable<ReturnType<typeof runLookupRef>> }
  | { kind: 'bom-revision' }
  | { kind: 'bom-explorer'; query?: string }
  | { kind: 'documents'; query?: string }
  | {
      kind: 'confirmation';
      selection: { plan: string; order: string; line: string } | null;
    }
  | { kind: 'shortages'; selection: PlanSelection | null };

export type MissingWorkspaceField =
  | 'article-sku'
  | 'article-name'
  | 'partner-query'
  | 'stock-threshold'
  | 'shipment-selectors'
  | 'run-selectors';

const customerLookup = /^(?:Find customer|Finde Kunde)(?: +(.+))?$/iu;
const supplierLookup = /^(?:Find supplier|Finde Lieferant)(?: +(.+))?$/iu;
const shipmentLookup =
  /^(?:Show saved shipment|Zeige gespeicherten Versand)(?=\s|[?.!:,]|$)/iu;
const runLookup =
  /^(?:Show saved production run|Zeige gespeicherten Fertigungslauf)(?=\s|[?.!:,]|$)/iu;

// Guidance only: recognize whole incomplete phrases after the exact parser
// declines them. Never extract a read goal from part of a longer request.
export function missingWorkspaceField(
  input: string,
): MissingWorkspaceField | null {
  const text = input.trim();
  // Keep incomplete execution requests out of Article and model routing.
  if (shipmentLookup.test(text)) return 'shipment-selectors';
  if (runLookup.test(text)) return 'run-selectors';
  if (!boundedManualPurchaseText(input)) return null;
  const articleField = missingArticleQueryField(input);
  if (articleField) return `article-${articleField}`;
  if (customerLookup.test(text) || supplierLookup.test(text))
    return 'partner-query';
  if (
    /^Which (?:items|articles) have fewer than(?: pieces (?:available|in stock))?\??$/iu.test(
      text,
    ) ||
    /^Welche Artikel haben weniger als(?: Stück auf Lager)?\??$/iu.test(text)
  )
    return 'stock-threshold';
  return null;
}

export function parseWorkspaceGoal(
  input: string,
  { allowBareSku = false } = {},
): WorkspaceGoal | null {
  if (!boundedManualPurchaseText(input)) return null;
  const text = input.trim();
  if (/^(?:Open Kanban replenishment|Kanban-Nachschub öffnen)$/iu.test(text))
    return { kind: 'kanban' };
  const warehouse = /^(?:Find warehouses|Lager finden)(?: +(\S+))?$/iu.exec(
    text,
  );
  if (warehouse) {
    const prefix = warehouse[1]?.toUpperCase();
    return !prefix || warehouseCode.test(prefix)
      ? { kind: 'warehouses', prefix }
      : null;
  }
  const bom =
    /^(?:Find BOMs|Stücklisten finden)(?: +([^\p{Cc}]{1,64}))?$/iu.exec(text);
  if (bom) return { kind: 'bom-explorer', query: bom[1] };
  const documents =
    /^(?:Find documents|Dokumente finden)(?: +([^\p{Cc}]{1,200}))?$/iu.exec(
      text,
    );
  if (documents) {
    const query = documents[1]?.trim();
    return !query || /[\p{L}\p{N}]/u.test(query)
      ? { kind: 'documents', query }
      : null;
  }
  if (validSalesFilter({ field: 'order_number', value: text }))
    return { kind: 'sales-orders', number: text };
  const sales =
    /^(?:Find sales orders|Kundenaufträge finden)(?: +(\S+))?$/iu.exec(text);
  if (sales) {
    const number = sales[1];
    return !number || validSalesFilter({ field: 'order_number', value: number })
      ? { kind: 'sales-orders', number }
      : null;
  }
  if (isQuotationNumber(text))
    return { kind: 'sales-quotations', number: text };
  const quotations =
    /^(?:Find (?:sales )?quotations|Angebote finden)(?: +(\S+))?$/iu.exec(text);
  if (quotations) {
    const number = quotations[1]?.toUpperCase();
    return !number || isQuotationNumber(number)
      ? { kind: 'sales-quotations', number }
      : null;
  }
  if (isPurchaseOrderNumber(text))
    return { kind: 'purchase-orders', number: text };
  const purchases =
    /^(?:Find purchase orders|Bestellungen finden)(?: +(\S+))?$/iu.exec(text);
  if (purchases) {
    const number = purchases[1]?.toUpperCase();
    return !number || isPurchaseOrderNumber(number)
      ? { kind: 'purchase-orders', number }
      : null;
  }
  const shipment = shipmentLookup.exec(text);
  if (shipment) {
    const ref = dispatchLookupRef(
      text.slice(shipment[0].length).trim().split(/ +/u),
    );
    return ref ? { kind: 'saved-shipment', ref } : null;
  }
  const run = runLookup.exec(text);
  if (run) {
    const [order, line, pin, ...extra] = text
      .slice(run[0].length)
      .trim()
      .split(/ +/u);
    const ref =
      !extra.length && runLookupRef([order, line, ...(pin?.split('/') ?? [])]);
    return ref ? { kind: 'saved-run', ref } : null;
  }
  if (
    /^(?:find articles by classification|artikel nach klassifikation finden)\.?$/iu.test(
      text,
    )
  )
    return { kind: 'classified-articles' };
  if (
    /^(?:assign article classification|artikelklassifikation zuordnen)\.?$/iu.test(
      text,
    )
  )
    return { kind: 'assign-classification' };
  if (
    /^(?:compose an article class|artikelklasse zusammenstellen)\.?$/iu.test(
      text,
    )
  )
    return { kind: 'compose-class' };
  const filter = parseArticleQuery(text, { allowBareSku });
  if (filter) return { kind: 'article', filter };
  if (/^(?:browse article classes|artikelklassen durchsuchen)\.?$/iu.test(text))
    return { kind: 'article-classes' };
  if (
    /^(?:browse business partners|geschäftspartner durchsuchen)\.?$/iu.test(
      text,
    )
  )
    return { kind: 'partners', role: '' };
  if (/^(?:browse customers|kunden durchsuchen)\.?$/iu.test(text))
    return { kind: 'partners', role: 'customer' };
  if (/^(?:browse suppliers|lieferanten durchsuchen)\.?$/iu.test(text))
    return { kind: 'partners', role: 'supplier' };
  const customer = customerLookup.exec(text);
  const supplier = supplierLookup.exec(text);
  if (customer || supplier) {
    const query = partnerSearchQuery(customer?.[1] ?? supplier?.[1] ?? '');
    return query
      ? { kind: 'partners', role: customer ? 'customer' : 'supplier', query }
      : null;
  }
  const threshold =
    /^Which (?:items|articles) have fewer than ([0-9]{1,7}) pieces (?:available|in stock)\??$/iu.exec(
      text,
    )?.[1] ??
    /^Welche Artikel haben weniger als ([0-9]{1,7}) Stück auf Lager\??$/iu.exec(
      text,
    )?.[1];
  if (stockThresholdValue(threshold)) return { kind: 'stock', threshold };
  if (
    /^(?:Show saved supplier quotes for this planned purchase line|Zeige gespeicherte Lieferantenangebote für diese geplante Einkaufsposition)\??$/iu.test(
      text,
    )
  )
    return { kind: 'saved-offers', text };
  if (/^(?:preview supplier prices|lieferantenpreise prüfen)\.?$/iu.test(text))
    return { kind: 'supplier-prices' };
  if (/^(?:define a bom revision|stücklistenrevision anlegen)\.?$/iu.test(text))
    return { kind: 'bom-revision' };
  const shortages =
    /^(?:explain material shortages|materialengpässe erklären)(?:[ \t]+([^ \t]+)[ \t]+([^ \t]+)[ \t]+([^ \t.]+))?\.?$/iu.exec(
      text,
    );
  if (shortages) {
    const [, order, line, plan] = shortages;
    const selection = exactPlan(order, line, plan);
    return order && !selection ? null : { kind: 'shortages', selection };
  }
  const confirmation =
    /^(?:record supplier confirmation|lieferantenbestätigung erfassen)(?:[ \t]+([^ \t]+)[ \t]+([^ \t]+)[ \t]+([^ \t.]+))?\.?$/iu.exec(
      text,
    );
  if (confirmation) {
    const [, plan, order, line] = confirmation;
    if (!plan) return { kind: 'confirmation', selection: null };
    if (receiptId(plan) && receiptId(order) && receiptId(line))
      return { kind: 'confirmation', selection: { plan, order, line } };
    return null;
  }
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
