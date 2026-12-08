import type {
  SupplierQuoteCalculation,
  SupplierQuoteRounding,
} from './supplier-quote-api';
import type { DecimalSeparator } from './quote-values';

export function formatSupplierQuoteNet(
  calculation: SupplierQuoteCalculation<SupplierQuoteRounding>,
  separator: DecimalSeparator,
  translate: (
    key: 'supplierQuoteRevision' | 'quoteHalfEven' | 'quoteHalfUp',
  ) => string,
): { exact: string; rounded: string; rounding: string } {
  const { unrounded_net: exact, rounded_net: rounded, rounding } = calculation;
  const exactAmount =
    exact.decimal?.replace('.', separator) ??
    `${exact.numerator}/${exact.denominator}`;
  const mode = translate(
    rounding.mode === 'half-even' ? 'quoteHalfEven' : 'quoteHalfUp',
  );
  return {
    exact: `${rounded.currency} ${exactAmount}`,
    rounded: `${rounded.currency} ${rounded.amount.replace('.', separator)}`,
    rounding: `${rounding.policy} · ${translate('supplierQuoteRevision')} ${rounding.revision} · ${mode}`,
  };
}
