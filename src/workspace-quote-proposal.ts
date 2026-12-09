import type { Message } from './messages';
import {
  supplierQuoteCurrency,
  supplierQuoteUnit,
  type SupplierQuoteTerms,
} from './supplier-quote-api';
import { canonicalQuoteDecimal } from './quote-values';

const missingLabels = {
  article_id: 'supplierQuoteArticle',
  supplier_id: 'supplierQuoteSupplier',
  quote_reference: 'supplierQuoteReference',
  quantity: 'quoteQuantity',
  price_amount: 'quoteAmount',
  currency: 'quoteCurrency',
  price_basis_value: 'quoteBasis',
  price_basis_unit: 'quotePriceUnit',
} as const satisfies Record<string, Message>;

export interface WorkspaceQuoteProposal {
  quantity: SupplierQuoteTerms['quantity'] | null;
  amount: string | null;
  currency: SupplierQuoteTerms['unit_price']['currency'] | null;
  basis: string | null;
  priceUnit: string | null;
  reportedPackSize: string | null;
  missing: readonly Message[];
}

function fields(
  value: unknown,
  names: readonly string[],
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === names.length &&
    names.every((name) => Object.hasOwn(value, name))
  );
}

function decimal(value: unknown, positive = true): value is string {
  return (
    typeof value === 'string' &&
    value !== '' &&
    canonicalQuoteDecimal(value, '.') === value &&
    (!positive || value !== '0')
  );
}

function unit(value: unknown): value is string {
  return typeof value === 'string' && supplierQuoteUnit.test(value);
}

function validQuantity(
  value: unknown,
): value is SupplierQuoteTerms['quantity'] {
  return (
    fields(value, ['value', 'unit']) &&
    decimal(value['value']) &&
    unit(value['unit'])
  );
}

export function decodeWorkspaceQuoteProposal(
  value: unknown,
): WorkspaceQuoteProposal | null {
  if (
    !fields(value, [
      'kind',
      'source',
      'terms',
      'reported_pack_size',
      'missing',
      'preview',
    ])
  )
    return null;
  const {
    kind,
    source,
    terms,
    reported_pack_size: reportedPackSize,
    missing,
    preview,
  } = value;
  // This request never supplies buyer-selected IDs or a reference. Registry
  // cannot return an owner preview for it, even when all commercial terms exist.
  if (
    kind !== 'supplier_quote_review' ||
    source !== 'model' ||
    preview !== null ||
    !fields(terms, [
      'article_id',
      'supplier_id',
      'quote_reference',
      'quantity',
      'unit_price',
    ]) ||
    terms['article_id'] !== null ||
    terms['supplier_id'] !== null ||
    terms['quote_reference'] !== null
  )
    return null;
  const { quantity, unit_price: price } = terms;
  if (
    (quantity !== null && !validQuantity(quantity)) ||
    (reportedPackSize !== null && (!quantity || !decimal(reportedPackSize))) ||
    !fields(price, ['amount', 'currency', 'per'])
  )
    return null;
  const { amount, currency, per } = price;
  if (!fields(per, ['value', 'unit'])) return null;
  const { value: basis, unit: priceUnit } = per;
  if (
    (amount !== null && !decimal(amount, false)) ||
    (currency !== null && !supplierQuoteCurrency(currency)) ||
    (basis !== null && !decimal(basis)) ||
    (priceUnit !== null && (!basis || !unit(priceUnit)))
  )
    return null;
  const expected = (
    [
      ['article_id', null],
      ['supplier_id', null],
      ['quote_reference', null],
      ['quantity', quantity],
      ['price_amount', amount],
      ['currency', currency],
      ['price_basis_value', basis],
      ['price_basis_unit', priceUnit],
    ] as const
  )
    .filter(([, field]) => field === null)
    .map(([name]) => name);
  if (
    !Array.isArray(missing) ||
    missing.length !== expected.length ||
    !expected.every((name) => missing.includes(name))
  )
    return null;
  return {
    quantity,
    amount,
    currency,
    basis,
    priceUnit,
    reportedPackSize,
    missing: expected.map((name) => missingLabels[name]),
  };
}
