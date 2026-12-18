import { computed, inject, Injectable } from '@angular/core';
import type { Message } from './messages';
import { Preferences } from './preferences';

/** Exact values as owners report them: decimal text, never a float. */
export type Tone = 'neutral' | 'success' | 'warning' | 'error';

const formats = new Map<string, Intl.NumberFormat>();
function numberFormat(locale: string, min: number, max: number) {
  const key = `${locale}|${min}|${max}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    });
    formats.set(key, format);
  }
  return format;
}

/** Decimal text in the reader's locale. Intl formats a decimal string
 * exactly (no float rounding); the ES2022 typings only name numbers. */
export function formatDecimal(
  locale: string,
  value: string,
  { min = 0, max = 20 }: { min?: number; max?: number } = {},
): string {
  return numberFormat(locale, min, max).format(value as unknown as number);
}

/** `1,234 EA` */
export function formatQuantity(locale: string, value: string, unit?: string) {
  const amount = formatDecimal(locale, value);
  // A no-break space keeps the figure and its unit on one line; hours of a
  // service read as "2.5 h".
  return unit ? `${amount}\u00a0${unit === 'H' ? 'h' : unit}` : amount;
}

/** `EUR 1,234.50`: at least two decimals, and every digit the owner sent. */
export function formatMoney(locale: string, amount: string, currency = 'EUR') {
  return `${currency}\u00a0${formatDecimal(locale, amount, { min: 2 })}`;
}

/** `EUR 10.50 / 100 EA`: a unit price with every decimal, per a basis
 * that is shown only when it is not 1. */
export function formatUnitPrice(
  locale: string,
  amount: string,
  per = '1',
  unit = 'EA',
  currency = 'EUR',
) {
  const price = formatMoney(locale, amount, currency);
  // A service is priced per hour: "EUR 95.00 / h".
  if (per === '1') return unit === 'H' ? `${price} / h` : price;
  return `${price} / ${formatQuantity(locale, per, unit)}`;
}

/** `12.5%` (`12,5 %` in German): a percentage the owner reports as text. */
export function formatPercent(locale: string, value: string) {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 4,
  }).format(Number(value) / 100);
}

/** A calendar date (`2027-01-12`) as that day, whatever the reader's zone. */
export function formatDate(locale: string, date: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Validated calendar days, independent of the browser's zone and DST. */
export function deliveryDifference(
  requested: string,
  proposed: string,
  locale: string,
  t: (key: Message) => string,
) {
  const days = (Date.parse(proposed) - Date.parse(requested)) / 86_400_000;
  if (days === 0) return t('supplierConfirmationSameDay');
  if (days === 1) return t('supplierConfirmationOneDayLater');
  if (days === -1) return t('supplierConfirmationOneDayEarlier');
  return t(
    days > 0
      ? 'supplierConfirmationDaysLater'
      : 'supplierConfirmationDaysEarlier',
  ).replace('{days}', new Intl.NumberFormat(locale).format(Math.abs(days)));
}

/** A recorded instant in the reader's zone. */
export function formatInstant(locale: string, instant: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(instant));
}

type Status = { label: Message; tone: Tone };

/** Status words and tones for Sales, Procurement and Inventory records. */
export const statuses = {
  salesOrder: {
    draft: { label: 'salesStatusDraft', tone: 'neutral' },
    confirmed: { label: 'salesStatusConfirmed', tone: 'success' },
    cancelled: { label: 'salesStatusCancelled', tone: 'warning' },
  },
  quotation: {
    draft: { label: 'quotationStatusDraft', tone: 'neutral' },
    issued: { label: 'quotationStatusIssued', tone: 'warning' },
    accepted: { label: 'quotationStatusAccepted', tone: 'success' },
    declined: { label: 'quotationStatusDeclined', tone: 'error' },
    expired: { label: 'quotationStatusExpired', tone: 'neutral' },
  },
  invoice: {
    open: { label: 'invoiceStatusOpen', tone: 'neutral' },
    partly_paid: { label: 'invoiceStatusPartlyPaid', tone: 'warning' },
    overdue: { label: 'invoiceStatusOverdue', tone: 'error' },
    paid: { label: 'invoiceStatusPaid', tone: 'success' },
  },
  supplierInvoice: {
    matched: { label: 'siStatusMatched', tone: 'neutral' },
    exception: { label: 'siStatusException', tone: 'warning' },
    approved: { label: 'siStatusApproved', tone: 'success' },
    disputed: { label: 'siStatusDisputed', tone: 'error' },
    paid: { label: 'siStatusPaid', tone: 'success' },
  },
  purchaseOrder: {
    draft: { label: 'orderPurchasingDraft', tone: 'neutral' },
    issued: { label: 'orderPurchasingIssued', tone: 'success' },
    partly_received: {
      label: 'orderPurchasingPartlyReceived',
      tone: 'neutral',
    },
    received: { label: 'orderPurchasingReceived', tone: 'success' },
    cancelled: { label: 'orderPurchasingCancelledState', tone: 'warning' },
  },
  shipping: {
    not_shipped: { label: 'orderShippingNotShipped', tone: 'neutral' },
    partly_shipped: { label: 'orderShippingPartlyShipped', tone: 'neutral' },
    shipped: { label: 'orderShippingShipped', tone: 'neutral' },
  },
} as const satisfies Record<string, Record<string, Status>>;

export type StatusKind = keyof typeof statuses;
export type StatusOf<K extends StatusKind> = keyof (typeof statuses)[K];

/** The status of a record, or a neutral fallback for a state this UI does
 * not know yet. */
export function status<K extends StatusKind>(kind: K, state: string): Status {
  return (
    (statuses[kind] as Record<string, Status>)[state] ?? {
      label: Object.values(statuses[kind])[0].label,
      tone: 'neutral',
    }
  );
}

/** The formatters above in the reader's locale, for templates. */
@Injectable({ providedIn: 'root' })
export class Values {
  private readonly preferences = inject(Preferences);
  private readonly locale = this.preferences.locale;
  readonly t = this.preferences.t;
  readonly format = computed(() => {
    const locale = this.locale();
    return {
      decimal: (value: string, max = 20) =>
        formatDecimal(locale, value, { max }),
      quantity: (value: string, unit?: string) =>
        formatQuantity(locale, value, unit),
      money: (amount: string, currency?: string) =>
        formatMoney(locale, amount, currency),
      unitPrice: (
        amount: string,
        per?: string,
        unit?: string,
        currency?: string,
      ) => formatUnitPrice(locale, amount, per, unit, currency),
      percent: (value: string) => formatPercent(locale, value),
      date: (date: string) => formatDate(locale, date),
      instant: (instant: string) => formatInstant(locale, instant),
      status: (kind: StatusKind, state: string) =>
        this.t()(status(kind, state).label),
    };
  });
}
