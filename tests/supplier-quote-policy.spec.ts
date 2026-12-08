import { expect, test } from '@playwright/test';
import { quoteDe, quoteEn } from '../src/quote-messages';
import {
  decodePolicyAwareSupplierQuoteCalculation as decode,
  decodeSupplierQuoteTerms,
} from '../src/supplier-quote-api';
import { formatSupplierQuoteNet } from '../src/supplier-quote-format';
import fixture from './fixtures/supplier-quote-draft-v1.json';
import {
  halfUpMidpoint,
  halfUpNonterminating,
  historicalMidpoint,
} from './fixtures/supplier-quote-policy';

const historical = fixture.saved_draft.calculation;
const { tenant_id, organization_id } = historical.pack_rule;
const scope = { tenant_id, organization_id };

test('policy reader preserves pinned v1 historical evidence and distinguishes midpoint policies in both languages', () => {
  expect(decode(historical, scope)).toEqual(historical);

  const even = decode(historicalMidpoint, scope);
  const up = decode(halfUpMidpoint, scope);
  expect(even).toEqual(historicalMidpoint);
  expect(up).toEqual(halfUpMidpoint);
  if (!even || !up) throw new Error('Expected both supported policies');

  expect(formatSupplierQuoteNet(even, '.', (key) => quoteEn[key])).toEqual({
    exact: 'EUR 1.005',
    rounded: 'EUR 1.00',
    rounding:
      'supplier-quote-net-line · Revision 1 · Round once to currency precision; ties go to the even digit',
  });
  expect(
    formatSupplierQuoteNet(even, ',', (key) => quoteDe[key]),
  ).toMatchObject({
    exact: 'EUR 1,005',
    rounded: 'EUR 1,00',
    rounding: expect.stringMatching(/Revision 1.*zur geraden Ziffer/),
  });
  expect(formatSupplierQuoteNet(up, '.', (key) => quoteEn[key])).toEqual({
    exact: 'EUR 1.005',
    rounded: 'EUR 1.01',
    rounding:
      'supplier-quote-net-line · Revision 2 · Round once to currency precision; ties go away from zero',
  });
  expect(formatSupplierQuoteNet(up, ',', (key) => quoteDe[key])).toEqual({
    exact: 'EUR 1,005',
    rounded: 'EUR 1,01',
    rounding:
      'supplier-quote-net-line · Revision 2 · Einmal auf die Währungsgenauigkeit runden; bei Gleichstand von null weg',
  });
});

test('policy reader preserves a nonterminating exact ratio and the rounded amount supplied with it', () => {
  const result = decode(halfUpNonterminating, scope);
  expect(result).toEqual(halfUpNonterminating);
  if (!result) throw new Error('Expected nonterminating evidence');
  expect(
    formatSupplierQuoteNet(result, ',', (key) => quoteDe[key]),
  ).toMatchObject({
    exact: 'EUR 44999/3000000',
    rounded: 'EUR 0,01',
  });
});

test('policy reader rejects unknown and contradictory rounding evidence', () => {
  const { rounding } = halfUpMidpoint;
  for (const candidate of [
    { ...rounding, policy: 'other' },
    { ...rounding, revision: 3 },
    { ...rounding, revision: '2' },
    { ...rounding, mode: 'half-down' },
    { ...rounding, scale: 3 },
    { ...rounding, revision: 1 },
    { ...rounding, mode: 'half-even' },
    null,
  ]) {
    expect(
      decode({ ...halfUpMidpoint, rounding: candidate }, scope),
      JSON.stringify(candidate),
    ).toBeNull();
  }
});

test('policy reader rejects mismatched terms, money and verified scope', () => {
  const terms = decodeSupplierQuoteTerms(halfUpMidpoint.terms);
  if (!terms) throw new Error('Expected valid terms');
  expect(decode(halfUpMidpoint, scope, terms)).toEqual(halfUpMidpoint);
  expect(
    decode(halfUpMidpoint, scope, { ...terms, quote_reference: 'Q-NEW' }),
  ).toBeNull();

  for (const rounded_net of [
    { amount: '1.01', currency: 'USD' },
    { amount: '1.010', currency: 'EUR' },
  ]) {
    expect(decode({ ...halfUpMidpoint, rounded_net }, scope)).toBeNull();
  }

  // The same reply must fail once either verified scope ID has changed.
  const changedId = '00000000-0000-4000-8000-000000000001';
  expect(decode(halfUpMidpoint, { ...scope, tenant_id: changedId })).toBeNull();
  expect(
    decode(halfUpMidpoint, { ...scope, organization_id: changedId }),
  ).toBeNull();
});
