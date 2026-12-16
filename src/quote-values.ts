// Local quote fixture values only. These are not an owner command or wire schema.
export const quoteUnits = ['EA', 'CASE', 'KG', 'H'] as const;
export const comparisonBases = [1n, 100n, 1000n];
export const quoteCurrencies = ['EUR', 'USD', 'CHF', 'GBP', 'CNY'] as const;
type QuoteUnit = (typeof quoteUnits)[number];
type QuoteCurrency = (typeof quoteCurrencies)[number];
export type DecimalSeparator = '.' | ',';

// Synthetic operation context, not a lookup of scoped unit or currency policy.
const unitScale: Record<QuoteUnit, number> = { EA: 0, CASE: 0, KG: 3, H: 2 };
const currencyScale: Record<QuoteCurrency, number> = {
  EUR: 2,
  USD: 2,
  CHF: 2,
  GBP: 2,
  CNY: 2,
};
// Commercial rounding (ADR 0009): what the owner uses for new calculations.
export const defaultLineRounding = { version: 'half-up-v2' } as const;
const integerLimit = 10n ** 18n;

export const packEvidence = {
  reference: 'PACK-12 / 1',
  from: 'CASE',
  to: 'EA',
  factor: 12n,
} as const;

export const packQuote: QuoteEntry = {
  quantity: '2',
  quantityUnit: 'CASE',
  amount: '0.45',
  currency: 'EUR',
  basis: '100',
  priceUnit: 'EA',
  usePackEvidence: true,
};

export const serviceQuote: QuoteEntry = {
  quantity: '1.25',
  quantityUnit: 'H',
  amount: '80',
  currency: 'EUR',
  basis: '1',
  priceUnit: 'H',
  usePackEvidence: false,
};

export interface Decimal {
  coefficient: bigint;
  scale: number;
}

export interface Ratio {
  numerator: bigint;
  denominator: bigint;
}

type Value<T> =
  { status: 'known'; value: T } | { status: 'unknown' } | { status: 'invalid' };

export interface QuoteEntry {
  quantity: string;
  quantityUnit: QuoteUnit | '';
  amount: string;
  currency: QuoteCurrency | '';
  basis: string;
  priceUnit: QuoteUnit | '';
  usePackEvidence: boolean;
}

function readDecimal(raw: string, separator: DecimalSeparator): Value<Decimal> {
  const text = raw.trim();
  if (!text) return { status: 'unknown' };
  if (text.length > 25) return { status: 'invalid' };
  const [whole, fraction = '', extra] = text.split(separator);
  if (
    extra !== undefined ||
    !/^[0-9]{1,18}(?![\s\S])/.test(whole) ||
    (text.includes(separator) && !/^[0-9]{1,6}(?![\s\S])/.test(fraction))
  )
    return { status: 'invalid' };
  return {
    status: 'known',
    value: { coefficient: BigInt(whole + fraction), scale: fraction.length },
  };
}

export function canonicalQuoteDecimal(
  raw: string,
  separator: DecimalSeparator,
): string {
  const parsed = readDecimal(raw, separator);
  return parsed.status === 'known' ? exactText(parsed.value, '.') : '';
}

export function exactText(
  { coefficient, scale }: Decimal,
  separator: DecimalSeparator,
  fixedScale = false,
): string {
  const digits = coefficient.toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const places = digits.slice(digits.length - scale);
  const fraction = fixedScale ? places : places.replace(/0+$/, '');
  return fraction ? whole + separator + fraction : whole;
}

function fitsUnitScale(value: Decimal, unit: QuoteUnit): boolean {
  const excess = Math.max(0, value.scale - unitScale[unit]);
  return value.coefficient % 10n ** BigInt(excess) === 0n;
}

function readPositiveQuantity(
  raw: string,
  unit: QuoteUnit | '',
  separator: DecimalSeparator,
): Value<Decimal> {
  const parsed = readDecimal(raw, separator);
  if (
    parsed.status === 'known' &&
    (parsed.value.coefficient === 0n ||
      (unit && !fitsUnitScale(parsed.value, unit)))
  )
    return { status: 'invalid' };
  return parsed;
}

function ratio(numerator: bigint, denominator: bigint): Ratio {
  let a = numerator;
  let b = denominator;
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return { numerator: numerator / a, denominator: denominator / a };
}

export function ratioText(value: Ratio, separator: DecimalSeparator): string {
  const reduced = ratio(value.numerator, value.denominator);
  let remainder = reduced.denominator;
  for (const factor of [2n, 5n]) {
    while (remainder % factor === 0n) remainder /= factor;
  }
  if (remainder !== 1n) return `${reduced.numerator}/${reduced.denominator}`;

  let scale = 0;
  let coefficient = reduced.numerator;
  while (coefficient % reduced.denominator !== 0n) {
    coefficient *= 10n;
    scale++;
  }
  return exactText(
    { coefficient: coefficient / reduced.denominator, scale },
    separator,
  );
}

function fitsWidth(value: Decimal): boolean {
  return value.coefficient < integerLimit * 10n ** BigInt(value.scale);
}

function roundLine(value: Ratio, scale: number): Value<Decimal> {
  const scaled = value.numerator * 10n ** BigInt(scale);
  const floor = scaled / value.denominator;
  const twiceRemainder = (scaled % value.denominator) * 2n;
  // Half-up: a tie goes away from zero (all preview values are positive).
  const roundUp = twiceRemainder >= value.denominator;
  const rounded = { coefficient: floor + (roundUp ? 1n : 0n), scale };
  return fitsWidth(rounded)
    ? { status: 'known', value: rounded }
    : { status: 'invalid' };
}

export function previewQuote(entry: QuoteEntry, separator: DecimalSeparator) {
  const quantity = readPositiveQuantity(
    entry.quantity,
    entry.quantityUnit,
    separator,
  );
  const basis = readPositiveQuantity(entry.basis, entry.priceUnit, separator);
  const amount = readDecimal(entry.amount, separator);
  const comparable =
    amount.status === 'known' &&
    basis.status === 'known' &&
    entry.currency &&
    entry.priceUnit
      ? ratio(
          amount.value.coefficient * 10n ** BigInt(basis.value.scale),
          basis.value.coefficient * 10n ** BigInt(amount.value.scale),
        )
      : null;

  const sameUnit =
    entry.quantityUnit !== '' && entry.quantityUnit === entry.priceUnit;
  const appliedPack =
    entry.usePackEvidence &&
    entry.quantityUnit === packEvidence.from &&
    entry.priceUnit === packEvidence.to;
  const converted =
    quantity.status === 'known' && (sameUnit || appliedPack)
      ? {
          ...quantity.value,
          coefficient:
            quantity.value.coefficient *
            (appliedPack ? packEvidence.factor : 1n),
        }
      : null;
  const invalidConversion =
    converted !== null &&
    entry.priceUnit !== '' &&
    (!fitsWidth(converted) || !fitsUnitScale(converted, entry.priceUnit));
  const inPriceUnit = invalidConversion ? null : converted;
  const total =
    comparable && inPriceUnit
      ? ratio(
          comparable.numerator * inPriceUnit.coefficient,
          comparable.denominator * 10n ** BigInt(inPriceUnit.scale),
        )
      : null;
  const rounded: Value<Decimal> =
    total && entry.currency
      ? roundLine(total, currencyScale[entry.currency])
      : { status: 'unknown' };

  return {
    quantity,
    amount,
    basis,
    sameUnit,
    appliedPack,
    invalidConversion,
    inPriceUnit,
    comparable,
    total,
    rounded,
  };
}

export function priceForBasis(perOne: Ratio, basis: bigint): Ratio {
  return {
    numerator: perOne.numerator * basis,
    denominator: perOne.denominator,
  };
}
