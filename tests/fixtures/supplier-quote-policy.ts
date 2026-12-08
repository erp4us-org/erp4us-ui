import fixture from './supplier-quote-draft-v1.json';

const calculation = fixture.saved_draft.calculation;

// Synthetic calculation evidence only; these are not #370 HTTP responses.
// The tie and nonterminating net follow the proposed SDK #114 examples.
export const historicalMidpoint = {
  ...calculation,
  terms: {
    ...calculation.terms,
    unit_price: {
      amount: '0.5025',
      currency: 'EUR',
      per: { value: '1', unit: 'CASE' },
    },
  },
  unrounded_net: { numerator: '201', denominator: '200', decimal: '1.005' },
  rounded_net: { amount: '1.00', currency: 'EUR' },
};

export const halfUpMidpoint = {
  ...historicalMidpoint,
  rounded_net: { amount: '1.01', currency: 'EUR' },
  rounding: { ...calculation.rounding, revision: 2, mode: 'half-up' },
};

export const halfUpNonterminating = {
  ...halfUpMidpoint,
  terms: {
    ...calculation.terms,
    unit_price: {
      amount: '0.044999',
      currency: 'EUR',
      per: { value: '72', unit: 'EA' },
    },
  },
  unrounded_net: {
    numerator: '44999',
    denominator: '3000000',
    decimal: null,
  },
  rounded_net: { amount: '0.01', currency: 'EUR' },
};
