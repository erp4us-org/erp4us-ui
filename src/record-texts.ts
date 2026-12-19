import type { OwnerText } from './record-file-api';

// Translations of the owners' timeline, stage and reason keys
// (record-timeline-v1, record-stage-v1). `{name}` takes the entry's
// parameter. Variants: `#detail` is the line under an entry's title,
// `#short` a reason's badge on a card, `#next` the suggested next step.
// An unknown key shows the owner's English text; a missing parameter
// drops the variant (or falls back to the owner's text for a title).
// Adding an area means adding its keys here, not new components.
const en: Record<string, string> = {
  // Customer orders (Sales)
  'sales-order.created': 'Order drafted',
  'sales-order.converted': 'Order created from quotation {quotation}',
  'sales-order.confirmed': 'Order {number} confirmed',
  'sales-order.changed': 'Order changed',
  'sales-order.changed#detail': 'Revision {revision}',
  'sales-order.remainder-cancelled': 'Open rest cancelled',
  'sales-order.remainder-cancelled#detail': '{reason}',
  'sales-order.cancelled': 'Order cancelled',
  'sales-order.cancelled#detail': '{reason}',
  'sales-order.shipped': 'Shipped with delivery note {delivery_note}',
  'sales-order.shipped#detail': 'Serial numbers {serials}',
  'sales-order.service-done': 'Service done: {line}',
  'sales-quotation.created': 'Quotation drafted for {customer}',
  'sales-quotation.issued': 'Quotation {number} issued',
  'sales-quotation.issued#detail': 'Valid until {valid_until}',
  'sales-quotation.accepted': 'Customer accepted the quotation',
  'sales-quotation.declined': 'Customer declined the quotation',
  'sales-quotation.converted': 'Quotation turned into an order',
  'sales-invoice.issued': 'Invoice {number} issued',
  'sales-invoice.issued#detail': '{total} · due {due_date}',
  'sales-invoice.payment-recorded': 'Payment of {amount} recorded',
  'sales-invoice.payment-recorded#detail': 'Remaining {remaining}',
  // Purchase orders (Procurement)
  'order-purchase-order.drafted': 'Purchase order drafted for {supplier}',
  'order-purchase-order.issued': 'Purchase order {number} sent',
  'order-purchase-order.issued#detail': '{supplier} · expected {expected_date}',
  'order-purchase-order.confirmed': 'Delivery date confirmed',
  'order-purchase-order.confirmed#detail':
    '{supplier} · {expected_date} → {delivery_date}',
  'order-purchase-order.cancelled': 'Purchase order cancelled',
  'order-purchase-order.cancelled#detail': '{reason}',
  // Mail (Documents)
  'mail.received': 'Mail received: {subject}',
  'mail.received#detail': 'From {from}',
  'mail.sent': 'Mail sent: {subject}',
  'mail.sent#detail': 'To {to}',
  'mail.failed': 'Mail not delivered: {subject}',
  'mail.failed#detail': 'To {to}',
  // Customer order stages and reasons
  'sales-order.stage.received': 'Order received',
  'sales-order.stage.procurement': 'Procurement',
  'sales-order.stage.production': 'Production',
  'sales-order.stage.inspection': 'Inspection',
  'sales-order.stage.shipment': 'Shipment',
  'sales-order.stage.invoicing': 'Invoicing',
  'sales-order.stage.payment': 'Payment',
  'sales-order.stage.done': 'Done',
  'sales-order.reason.missing-parts':
    'Parts neither in stock nor ordered: {parts}.',
  'sales-order.reason.missing-parts#short': 'Parts missing',
  'sales-order.reason.missing-parts#next':
    'Order the missing parts from the order, or reserve stock.',
  'sales-order.reason.supply-after-due':
    'Purchase order {purchase_order} arrives on {supply_date} – after the delivery date {due_date}',
  'sales-order.reason.supply-after-due#short': 'Supply delay',
  'sales-order.reason.supply-after-due#next':
    'Ask the supplier for an earlier delivery or agree a new date with the customer.',
  'sales-order.reason.purchase-overdue':
    'Purchase order {purchase_order} is overdue since {supply_date}',
  'sales-order.reason.purchase-overdue#short': 'Purchase overdue',
  'sales-order.reason.purchase-overdue#next':
    'Ask the supplier when the goods will arrive.',
  'sales-order.reason.late': 'The delivery date {due_date} has passed',
  'sales-order.reason.late#short': 'Overdue',
  'sales-order.reason.late#next':
    'Agree a new delivery date with the customer.',
  'sales-order.reason.invoice-overdue':
    'Invoice {invoice} was due on {due_date}',
  'sales-order.reason.invoice-overdue#short': 'Invoice overdue',
  'sales-order.reason.invoice-overdue#next': 'Send a payment reminder.',
  // Open steps of the task list (work-item-v1, Registry workspace tasks)
  'task.mail-new': 'New mail: {subject}',
  'task.quotation-issue': 'Finish and send the quotation for {customer}',
  'task.quotation-convert':
    'Quotation {quotation} was accepted: create the order',
  'task.sales-order-confirm': 'Confirm the order of {customer}',
  'task.sales-order-blocked': 'Order {order} for {customer} is blocked',
  'task.sales-order-at-risk': 'Order {order} for {customer} is at risk',
  'task.purchase-order-unconfirmed':
    'Purchase order {purchase_order} is not confirmed by {supplier}',
  'task.purchase-order-overdue':
    'Purchase order {purchase_order} from {supplier} is overdue',
  'task.goods-receipt-expected':
    'Goods expected for purchase order {purchase_order} from {supplier}',
  'task.supplier-invoice-check': 'Check invoice {invoice} from {supplier}',
  'task.supplier-invoice-overdue':
    'Invoice {invoice} from {supplier} is due for payment',
  'task.sales-invoice-overdue': 'Invoice {invoice} to {customer} is overdue',
  // Owner state words on linked records
  'state.draft': 'Draft',
  'state.issued': 'Sent',
  'state.confirmed': 'Confirmed',
  'state.accepted': 'Accepted',
  'state.declined': 'Declined',
  'state.cancelled': 'Cancelled',
  'state.received': 'Received',
  'state.open': 'Open',
  'state.paid': 'Paid',
  'state.shipped': 'Shipped',
};

const de: Record<string, string> = {
  'sales-order.created': 'Auftrag angelegt',
  'sales-order.converted': 'Auftrag aus Angebot {quotation} angelegt',
  'sales-order.confirmed': 'Auftrag {number} bestätigt',
  'sales-order.changed': 'Auftrag geändert',
  'sales-order.changed#detail': 'Revision {revision}',
  'sales-order.remainder-cancelled': 'Offener Rest storniert',
  'sales-order.remainder-cancelled#detail': '{reason}',
  'sales-order.cancelled': 'Auftrag storniert',
  'sales-order.cancelled#detail': '{reason}',
  'sales-order.shipped': 'Versendet mit Lieferschein {delivery_note}',
  'sales-order.shipped#detail': 'Seriennummern {serials}',
  'sales-order.service-done': 'Service erledigt: {line}',
  'sales-quotation.created': 'Angebot für {customer} angelegt',
  'sales-quotation.issued': 'Angebot {number} versendet',
  'sales-quotation.issued#detail': 'Gültig bis {valid_until}',
  'sales-quotation.accepted': 'Kunde hat das Angebot angenommen',
  'sales-quotation.declined': 'Kunde hat das Angebot abgelehnt',
  'sales-quotation.converted': 'Angebot in Auftrag übernommen',
  'sales-invoice.issued': 'Rechnung {number} gestellt',
  'sales-invoice.issued#detail': '{total} · fällig {due_date}',
  'sales-invoice.payment-recorded': 'Zahlung über {amount} erfasst',
  'sales-invoice.payment-recorded#detail': 'Offen {remaining}',
  'order-purchase-order.drafted': 'Bestellung für {supplier} angelegt',
  'order-purchase-order.issued': 'Bestellung {number} gesendet',
  'order-purchase-order.issued#detail': '{supplier} · erwartet {expected_date}',
  'order-purchase-order.confirmed': 'Liefertermin bestätigt',
  'order-purchase-order.confirmed#detail':
    '{supplier} · {expected_date} → {delivery_date}',
  'order-purchase-order.cancelled': 'Bestellung storniert',
  'order-purchase-order.cancelled#detail': '{reason}',
  'mail.received': 'Mail erhalten: {subject}',
  'mail.received#detail': 'Von {from}',
  'mail.sent': 'Mail gesendet: {subject}',
  'mail.sent#detail': 'An {to}',
  'mail.failed': 'Mail nicht zugestellt: {subject}',
  'mail.failed#detail': 'An {to}',
  'sales-order.stage.received': 'Auftragseingang',
  'sales-order.stage.procurement': 'Beschaffung',
  'sales-order.stage.production': 'Fertigung',
  'sales-order.stage.inspection': 'Prüfung',
  'sales-order.stage.shipment': 'Versand',
  'sales-order.stage.invoicing': 'Fakturierung',
  'sales-order.stage.payment': 'Zahlung',
  'sales-order.stage.done': 'Abgeschlossen',
  'sales-order.reason.missing-parts':
    'Teile weder am Lager noch bestellt: {parts}.',
  'sales-order.reason.missing-parts#short': 'Teile fehlen',
  'sales-order.reason.missing-parts#next':
    'Fehlende Teile aus dem Auftrag bestellen oder Bestand reservieren.',
  'sales-order.reason.supply-after-due':
    'Bestellung {purchase_order} kommt am {supply_date} – nach dem Liefertermin {due_date}',
  'sales-order.reason.supply-after-due#short': 'Lieferverzug',
  'sales-order.reason.supply-after-due#next':
    'Frühere Lieferung mit dem Lieferanten klären oder neuen Termin mit dem Kunden abstimmen.',
  'sales-order.reason.purchase-overdue':
    'Bestellung {purchase_order} ist seit {supply_date} überfällig',
  'sales-order.reason.purchase-overdue#short': 'Bestellung überfällig',
  'sales-order.reason.purchase-overdue#next':
    'Beim Lieferanten nachfragen, wann die Ware kommt.',
  'sales-order.reason.late': 'Der Liefertermin {due_date} ist überschritten',
  'sales-order.reason.late#short': 'Termin überschritten',
  'sales-order.reason.late#next':
    'Neuen Liefertermin mit dem Kunden abstimmen.',
  'sales-order.reason.invoice-overdue':
    'Rechnung {invoice} war am {due_date} fällig',
  'sales-order.reason.invoice-overdue#short': 'Rechnung überfällig',
  'sales-order.reason.invoice-overdue#next': 'Zahlungserinnerung senden.',
  'task.mail-new': 'Neue Mail: {subject}',
  'task.quotation-issue': 'Angebot für {customer} fertigstellen und senden',
  'task.quotation-convert':
    'Angebot {quotation} wurde angenommen: Auftrag anlegen',
  'task.sales-order-confirm': 'Auftrag von {customer} bestätigen',
  'task.sales-order-blocked': 'Auftrag {order} für {customer} ist blockiert',
  'task.sales-order-at-risk': 'Auftrag {order} für {customer} ist gefährdet',
  'task.purchase-order-unconfirmed':
    'Bestellung {purchase_order} ist von {supplier} nicht bestätigt',
  'task.purchase-order-overdue':
    'Bestellung {purchase_order} bei {supplier} ist überfällig',
  'task.goods-receipt-expected':
    'Ware erwartet: Bestellung {purchase_order} von {supplier}',
  'task.supplier-invoice-check': 'Rechnung {invoice} von {supplier} prüfen',
  'task.supplier-invoice-overdue':
    'Rechnung {invoice} von {supplier} ist zur Zahlung fällig',
  'task.sales-invoice-overdue':
    'Rechnung {invoice} an {customer} ist überfällig',
  'state.draft': 'Entwurf',
  'state.issued': 'Versendet',
  'state.confirmed': 'Bestätigt',
  'state.accepted': 'Angenommen',
  'state.declined': 'Abgelehnt',
  'state.cancelled': 'Storniert',
  'state.received': 'Eingegangen',
  'state.open': 'Offen',
  'state.paid': 'Bezahlt',
  'state.shipped': 'Versendet',
};

export const recordTexts = { en, de } as const;
export type RecordLocale = keyof typeof recordTexts;

const day = /^\d{4}-\d{2}-\d{2}$/;
const amount = /^-?\d{1,15}(?:\.\d{1,6})?$/;
const amountParams = new Set(['total', 'amount', 'remaining']);

function param(locale: RecordLocale, name: string, value: string) {
  if (day.test(value))
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      ...(locale === 'en' ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00Z`));
  if (amountParams.has(name) && amount.test(value))
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value));
  return value;
}

function fill(
  template: string,
  locale: RecordLocale,
  params: Readonly<Record<string, string>>,
) {
  let complete = true;
  const result = template.replace(/\{([a-z_]+)\}/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) {
      complete = false;
      return '';
    }
    return param(locale, name, value);
  });
  return complete ? result : null;
}

/** The owner's text in the reader's language, or the owner's English. */
export function recordTitle(locale: RecordLocale, text: OwnerText) {
  const template = recordTexts[locale][text.key];
  return (template && fill(template, locale, text.params)) || text.text;
}

/** A variant of an owner text, or null when it has none here. */
export function recordVariant(
  locale: RecordLocale,
  text: Pick<OwnerText, 'key' | 'params'>,
  variant: 'detail' | 'short' | 'next',
) {
  const template = recordTexts[locale][`${text.key}#${variant}`];
  return template ? fill(template, locale, text.params) : null;
}

/** An owner's state word on a linked record, or the word itself. */
export function recordState(locale: RecordLocale, state: string) {
  return recordTexts[locale][`state.${state}`] ?? state;
}
