import type { SupplierQuoteRounding } from './supplier-quote-api';

export function formatSupplierQuoteRounding(
  evidence: SupplierQuoteRounding,
  translate: (
    key: 'supplierQuoteRevision' | 'quoteHalfEven' | 'quoteHalfUp',
  ) => string,
): string {
  const mode = translate(
    evidence.mode === 'half-even' ? 'quoteHalfEven' : 'quoteHalfUp',
  );
  return `${evidence.policy} · ${translate('supplierQuoteRevision')} ${evidence.revision} · ${mode}`;
}
