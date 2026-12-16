import { expect, test } from '@playwright/test';
import {
  exactText,
  packQuote,
  previewQuote,
  priceForBasis,
  ratioText,
  serviceQuote,
  type QuoteEntry,
} from '../src/quote-values';

test('exact quote: case conversion and all price bases preserve sub-cent values', () => {
  const { inPriceUnit, comparable, total, rounded } = previewQuote(
    packQuote,
    '.',
  );
  expect(inPriceUnit && exactText(inPriceUnit, '.')).toBe('24');
  expect(total && ratioText(total, '.')).toBe('0.108');
  expect(
    rounded.status === 'known' && exactText(rounded.value, '.', true),
  ).toBe('0.11');
  expect(comparable && ratioText(priceForBasis(comparable, 1n), '.')).toBe(
    '0.0045',
  );
  expect(comparable && ratioText(priceForBasis(comparable, 100n), '.')).toBe(
    '0.45',
  );
  expect(comparable && ratioText(priceForBasis(comparable, 1000n), '.')).toBe(
    '4.5',
  );
});

test('exact quote: the synthetic CASE context is discrete and conversion is bounded', () => {
  const fractional = previewQuote({ ...packQuote, quantity: '0.1' }, '.');
  expect(fractional.quantity.status).toBe('invalid');
  expect(fractional.inPriceUnit).toBeNull();
  expect(fractional.total).toBeNull();
  const overflow = previewQuote(
    { ...packQuote, quantity: '999999999999999999' },
    '.',
  );
  expect(overflow.quantity.status).toBe('known');
  expect(overflow.invalidConversion).toBe(true);
  expect(overflow.inPriceUnit).toBeNull();
});

test('exact quote: fractional hours, zero price and large integer coefficients remain exact', () => {
  const hours: QuoteEntry = {
    ...packQuote,
    quantity: '1,250',
    quantityUnit: 'H',
    amount: '987654321098765432,123456',
    priceUnit: 'H',
    basis: '1',
    usePackEvidence: false,
  };
  const { total } = previewQuote(hours, ',');
  expect(total && ratioText(total, ',')).toBe('1234567901373456790,15432');
  const free = previewQuote({ ...hours, amount: '0' }, ',').rounded;
  expect(free.status === 'known' && exactText(free.value, ',', true)).toBe(
    '0,00',
  );
});

test('exact quote: missing or mismatched evidence cannot establish a line amount', () => {
  for (const entry of [
    { ...packQuote, usePackEvidence: false },
    { ...packQuote, quantityUnit: 'H' },
    { ...packQuote, quantityUnit: 'EA', priceUnit: 'CASE' },
  ] satisfies QuoteEntry[]) {
    const result = previewQuote(entry, '.');
    expect(result.inPriceUnit).toBeNull();
    expect(result.total).toBeNull();
    expect(result.rounded.status).toBe('unknown');
    expect(result.comparable).not.toBeNull();
  }
  for (const entry of [
    { ...packQuote, currency: '' },
    { ...packQuote, basis: '' },
    { ...packQuote, priceUnit: '' },
    { ...packQuote, amount: '' },
  ] satisfies QuoteEntry[]) {
    const result = previewQuote(entry, '.');
    expect(result.comparable).toBeNull();
    expect(result.total).toBeNull();
  }
});

test('exact quote: reject ambiguous input, fractional EA, and excess precision', () => {
  for (const value of [
    '1,000',
    '1e3',
    '-1',
    '+1',
    '1.',
    '1\n.5',
    '1.1234567',
    '1234567890123456789',
  ]) {
    const result = previewQuote(
      { ...packQuote, quantity: value, amount: value },
      '.',
    );
    expect(result.quantity.status).toBe('invalid');
    expect(result.amount.status).toBe('invalid');
    expect(result.total).toBeNull();
  }
  for (const value of ['0', '1.5']) {
    expect(
      previewQuote({ ...packQuote, quantityUnit: 'EA', quantity: value }, '.')
        .quantity.status,
    ).toBe('invalid');
  }
  expect(
    previewQuote({ ...packQuote, quantity: '', amount: '' }, '.').quantity
      .status,
  ).toBe('unknown');
  expect(
    previewQuote({ ...packQuote, quantity: '1.0', quantityUnit: 'EA' }, '.')
      .quantity.status,
  ).toBe('known');
});

test('exact quote: arbitrary bases respect the price unit and retain nonterminating ratios', () => {
  const third = previewQuote(
    { ...serviceQuote, quantity: '1', amount: '1', basis: '3' },
    '.',
  );
  expect(third.total && ratioText(third.total, '.')).toBe('1/3');
  expect(
    third.comparable && ratioText(priceForBasis(third.comparable, 100n), '.'),
  ).toBe('100/3');
  expect(
    third.rounded.status === 'known' &&
      exactText(third.rounded.value, '.', true),
  ).toBe('0.33');
  const measured = previewQuote(
    {
      ...serviceQuote,
      quantity: '0,125',
      quantityUnit: 'KG',
      amount: '1,234567',
      basis: '0,5',
      priceUnit: 'KG',
    },
    ',',
  );
  expect(measured.total && ratioText(measured.total, ',')).toBe('0,30864175');
  for (const [priceUnit, basis] of [
    ['EA', '0.5'],
    ['H', '0.001'],
    ['KG', '0.0001'],
    ['H', '0'],
    ['H', '-1'],
  ] as const) {
    const invalid = previewQuote({ ...serviceQuote, priceUnit, basis }, '.');
    expect(invalid.basis.status).toBe('invalid');
    expect(invalid.comparable).toBeNull();
  }
});

test('exact quote: round once per net line, ties away from zero, and reject Money overflow', () => {
  const quote = { ...serviceQuote, quantity: '1' };
  for (const [amount, expected] of [
    ['0.025', '0.03'],
    ['0.035', '0.04'],
    ['0.125', '0.13'],
    ['0.024999', '0.02'],
    ['999999999999999999.985', '999999999999999999.99'],
  ]) {
    const { rounded } = previewQuote({ ...quote, amount }, '.');
    expect(
      rounded.status === 'known' && exactText(rounded.value, '.', true),
    ).toBe(expected);
  }
  // 3 × 0.333 = 0.999 and 1.5 × 0.33 = 0.495 both post 1.00 / 0.50.
  for (const [quantity, amount, expected] of [
    ['3', '0.333', '1.00'],
    ['1.5', '0.33', '0.50'],
  ]) {
    const { rounded } = previewQuote({ ...quote, quantity, amount }, '.');
    expect(
      rounded.status === 'known' && exactText(rounded.value, '.', true),
    ).toBe(expected);
  }
  const carry = previewQuote(
    { ...quote, amount: '999999999999999999.995' },
    '.',
  );
  expect(carry.total && ratioText(carry.total, '.')).toBe(
    '999999999999999999.995',
  );
  expect(carry.rounded.status).toBe('invalid');
});
