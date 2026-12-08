// Local quote fixture values only. These are not an owner command or wire schema.
export const quoteUnits = ['EA', 'CASE', 'H'] as const;
export const priceBases = ['1', '100', '1000'] as const;
export const quoteCurrencies = ['EUR', 'USD'] as const;
export type QuoteUnit = (typeof quoteUnits)[number];
export type PriceBasis = (typeof priceBases)[number];
export type QuoteCurrency = (typeof quoteCurrencies)[number];
export type DecimalSeparator = '.' | ',';

export const packEvidence = {
  reference: 'PACK-12 / 1',
  from: 'CASE',
  to: 'EA',
  factor: 12n,
} as const;

interface Decimal {
  coefficient: bigint;
  scale: number;
}

type Value<T> =
  { status: 'known'; value: T } | { status: 'unknown' } | { status: 'invalid' };

export interface QuoteEntry {
  quantity: string;
  quantityUnit: QuoteUnit | '';
  amount: string;
  currency: QuoteCurrency | '';
  basis: PriceBasis | '';
  priceUnit: QuoteUnit | '';
  usePackEvidence: boolean;
}

function readDecimal(raw: string, separator: DecimalSeparator): Value<Decimal> {
  const text = raw.trim();
  if (!text) return { status: 'unknown' };
  const [whole, fraction = '', extra] = text.split(separator);
  if (
    extra !== undefined ||
    !/^[0-9]{1,16}$/.test(whole) ||
    (text.includes(separator) && !/^[0-9]{1,8}$/.test(fraction))
  )
    return { status: 'invalid' };
  return {
    status: 'known',
    value: { coefficient: BigInt(whole + fraction), scale: fraction.length },
  };
}

export function exactText(
  { coefficient, scale }: Decimal,
  separator: DecimalSeparator,
): string {
  const digits = coefficient.toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = digits.slice(digits.length - scale).replace(/0+$/, '');
  return fraction ? whole + separator + fraction : whole;
}

// All supported bases are powers of ten. Shifting scale preserves sub-cent
// values without deciding how an owner should round a posted line.
const basisPlaces: Record<PriceBasis, number> = { '1': 0, '100': 2, '1000': 3 };

export function previewQuote(entry: QuoteEntry, separator: DecimalSeparator) {
  const enteredQuantity = readDecimal(entry.quantity, separator);
  const quantity: Value<Decimal> =
    enteredQuantity.status === 'known' &&
    (enteredQuantity.value.coefficient === 0n ||
      (entry.quantityUnit === 'EA' &&
        enteredQuantity.value.coefficient %
          10n ** BigInt(enteredQuantity.value.scale) !==
          0n))
      ? { status: 'invalid' }
      : enteredQuantity;
  const amount = readDecimal(entry.amount, separator);
  const comparable =
    amount.status === 'known' &&
    entry.currency &&
    entry.basis &&
    entry.priceUnit
      ? {
          ...amount.value,
          scale: amount.value.scale + basisPlaces[entry.basis],
        }
      : null;

  const sameUnit =
    entry.quantityUnit !== '' && entry.quantityUnit === entry.priceUnit;
  const appliedPack =
    entry.usePackEvidence &&
    entry.quantityUnit === packEvidence.from &&
    entry.priceUnit === packEvidence.to;
  const inPriceUnit =
    quantity.status === 'known' && (sameUnit || appliedPack)
      ? {
          ...quantity.value,
          coefficient:
            quantity.value.coefficient *
            (appliedPack ? packEvidence.factor : 1n),
        }
      : null;
  const total =
    comparable && inPriceUnit
      ? {
          coefficient: comparable.coefficient * inPriceUnit.coefficient,
          scale: comparable.scale + inPriceUnit.scale,
        }
      : null;

  return {
    quantity,
    amount,
    sameUnit,
    appliedPack,
    inPriceUnit,
    comparable,
    total,
  };
}

export function priceForBasis(perOne: Decimal, basis: PriceBasis): Decimal {
  return {
    coefficient: perOne.coefficient * 10n ** BigInt(basisPlaces[basis]),
    scale: perOne.scale,
  };
}
