import { expect, test } from '@playwright/test';
import {
  exactText,
  packQuote,
  previewQuote,
  priceForBasis,
  type QuoteEntry,
} from '../src/quote-values';

test('exact quote: case conversion and all price bases preserve sub-cent values', () => {
  const { inPriceUnit, comparable, total } = previewQuote(packQuote, '.');
  expect(inPriceUnit && exactText(inPriceUnit, '.')).toBe('24');
  expect(total && exactText(total, '.')).toBe('0.108');
  expect(comparable && exactText(priceForBasis(comparable, '1'), '.')).toBe(
    '0.0045',
  );
  expect(comparable && exactText(priceForBasis(comparable, '100'), '.')).toBe(
    '0.45',
  );
  expect(comparable && exactText(priceForBasis(comparable, '1000'), '.')).toBe(
    '4.5',
  );
});

test('exact quote: a fractional case cannot imply fractional pieces', () => {
  const fractional = previewQuote({ ...packQuote, quantity: '0.1' }, '.');
  expect(fractional.fractionalPieces).toBe(true);
  expect(fractional.inPriceUnit).toBeNull();
  expect(fractional.total).toBeNull();
  const half = previewQuote({ ...packQuote, quantity: '0.5' }, '.');
  expect(half.inPriceUnit && exactText(half.inPriceUnit, '.')).toBe('6');
});

test('exact quote: fractional hours, zero price and large integer coefficients remain exact', () => {
  const hours: QuoteEntry = {
    ...packQuote,
    quantity: '1,250',
    quantityUnit: 'H',
    amount: '9876543210987654,12345678',
    priceUnit: 'H',
    basis: '1',
    usePackEvidence: false,
  };
  const { total } = previewQuote(hours, ',');
  expect(total && exactText(total, ',')).toBe('12345679013734567,654320975');
  const free = previewQuote({ ...hours, amount: '0' }, ',').total;
  expect(free && exactText(free, ',')).toBe('0');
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
    '1.123456789',
    '12345678901234567',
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
