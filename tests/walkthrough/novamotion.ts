import { recordScopeQuery } from '../../src/record-links';
import { automationScope } from './fixture';

// Scenario quantities follow Platform #164/#166. IDs and times are synthetic.
export const fixtureId = (suffix: number) =>
  `a0000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
export const sku = 'NM2-AUT-00002';
export const component = 'NM2-AUT-00001';
export const revision = 'A';
export const [order, line, plan] = [4, 5, 2].map(fixtureId);
export const scopeQuery = new URLSearchParams(
  recordScopeQuery(automationScope),
);
