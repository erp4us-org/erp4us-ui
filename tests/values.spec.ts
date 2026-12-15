import { expect, test } from '@playwright/test';
import {
  formatDate,
  formatMoney,
  formatQuantity,
  formatUnitPrice,
  status,
} from '../src/values';

test('exact decimal text keeps every digit in both languages', () => {
  expect(formatMoney('en', '123456789012345678.10')).toBe(
    'EUR\u00a0123,456,789,012,345,678.10',
  );
  expect(formatMoney('de', '12599.78')).toBe('EUR\u00a012.599,78');
  expect(formatQuantity('en', '1234', 'EA')).toBe('1,234\u00a0EA');
});

test('a unit price names its basis only when it is not one piece', () => {
  expect(formatUnitPrice('en', '10.5', '100')).toBe(
    'EUR\u00a010.50 / 100\u00a0EA',
  );
  expect(formatUnitPrice('en', '0.123456')).toBe('EUR\u00a00.123456');
  expect(formatUnitPrice('de', '23.78', '1000')).toBe(
    'EUR\u00a023,78 / 1.000\u00a0EA',
  );
});

test('a calendar date stays that day and unknown states stay neutral', () => {
  expect(formatDate('en', '2027-01-12')).toBe('Jan 12, 2027');
  expect(status('purchaseOrder', 'partly_received')).toEqual({
    label: 'orderPurchasingPartlyReceived',
    tone: 'neutral',
  });
  expect(status('salesOrder', 'archived').tone).toBe('neutral');
});
