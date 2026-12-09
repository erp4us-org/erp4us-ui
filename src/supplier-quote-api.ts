import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

export const supplierQuoteRoute = '/supplier-quote-drafts';
export const supplierQuoteRead = 'procurement.supplier-quote-draft.read';
export const supplierQuoteWrite = [
  'procurement.supplier-quote-draft.write',
  'master-data.article-pack-rule.read',
  'master-data.partner.read',
] as const;
export const configuredSupplierQuoteWrite = [
  'procurement.supplier-quote-draft.write',
  'master-data.article-unit-roles.read',
  'master-data.partner.read',
] as const;
export const supplierQuoteCurrencies = [
  'EUR',
  'USD',
  'CHF',
  'GBP',
  'CNY',
] as const;

const previewPath = '/v1/procurement/supplier-quote-draft-preview';
const draftPath = '/v1/procurement/supplier-quote-drafts';
const canonicalDecimal =
  /^(?:0|[1-9][0-9]{0,17}|(?:0|[1-9][0-9]{0,17})\.[0-9]{0,5}[1-9])(?![\s\S])/;
export const supplierQuoteUnit = /^[A-Z][A-Z0-9-]{0,15}(?![\s\S])/;
const exactDecimal = /^(?:0|[1-9][0-9]*)(?:\.[0-9]*[1-9])?(?![\s\S])/;

type Currency = (typeof supplierQuoteCurrencies)[number];
interface Quantity {
  value: string;
  unit: string;
}
interface Money {
  amount: string;
  currency: Currency;
}
interface Scope {
  tenant_id: string;
  organization_id: string;
}
export interface SupplierQuoteTerms {
  article_id: string;
  supplier_id: string;
  quote_reference: string;
  quantity: Quantity;
  unit_price: Money & { per: Quantity };
}
export interface SupplierQuoteCommand {
  terms: SupplierQuoteTerms;
  rule_id: string;
  rule_revision: number;
}
export interface ConfiguredQuoteSummary extends SupplierQuoteTerms {
  draft_id: string;
  stock_quantity: Quantity;
  rounded_net: Money;
}
export interface ReviewedHalfUpSupplierQuote<
  Evidence extends SupplierQuoteEvidence =
    SupplierQuoteCalculation<HalfUpRounding>,
> {
  id: string;
  calculation: Evidence;
  reviewToken: string;
}
type ReviewedQuoteRoute = 'policy-versioned' | 'configured-units';
type LegacyRounding = {
  policy: 'supplier-quote-net-line';
  revision: 1;
  mode: 'half-even';
  scale: 2;
};
type HalfUpRounding = {
  policy: 'supplier-quote-net-line';
  revision: 2;
  mode: 'half-up';
  scale: 2;
};
export type SupplierQuoteRounding = LegacyRounding | HalfUpRounding;

interface QuoteAmounts<Rounding extends SupplierQuoteRounding> {
  terms: SupplierQuoteTerms;
  supplier: { id: string; code: string; name: string };
  stock_quantity: Quantity;
  unrounded_net: {
    numerator: string;
    denominator: string;
    decimal: string | null;
  };
  rounded_net: Money;
  rounding: Rounding;
}

export interface SupplierQuoteCalculation<
  Rounding extends SupplierQuoteRounding = LegacyRounding,
> extends QuoteAmounts<Rounding> {
  pack_rule: Scope & {
    rule_id: string;
    revision: number;
    article_id: string;
    purchase_unit: string;
    purchase_scale: number;
    stock_per_purchase: Quantity;
    stock_scale: number;
  };
}

export interface ConfiguredQuoteCalculation extends QuoteAmounts<HalfUpRounding> {
  unit_roles: Scope & {
    article_id: string;
    revision: number;
    stock: { unit: string; increment: string };
    purchase: { unit: string; increment: string; stock_per_unit: string };
    purchase_pack_rule?: { rule_id: string; revision: number };
  };
}

export type SupplierQuoteEvidence =
  SupplierQuoteCalculation<SupplierQuoteRounding> | ConfiguredQuoteCalculation;

interface Context {
  headers: Record<string, string>;
  scope: Scope;
  signal: AbortSignal;
}
export type { Context as SupplierQuoteContext };
type QuoteResult<T> =
  | ({ kind: 'ready' } & T)
  | { kind: 'denied' | 'unknown' | 'invalid' | 'conflict' | 'unavailable' };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}
export function supplierQuoteId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value === value.trim() &&
    isArticleId(value) &&
    value === value.toLowerCase()
  );
}
function integer(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}
function quantity(value: unknown): value is Quantity {
  return (
    record(value) &&
    matches(value['value'], canonicalDecimal) &&
    value['value'] !== '0' &&
    matches(value['unit'], supplierQuoteUnit)
  );
}
export function supplierQuoteCurrency(value: unknown): value is Currency {
  return supplierQuoteCurrencies.some((currency) => currency === value);
}
export function decodeSupplierQuoteTerms(
  data: unknown,
): SupplierQuoteTerms | null {
  if (!record(data)) return null;
  const {
    article_id,
    supplier_id,
    quote_reference,
    quantity: ordered,
    unit_price,
  } = data;
  if (
    !supplierQuoteId(article_id) ||
    !supplierQuoteId(supplier_id) ||
    typeof quote_reference !== 'string' ||
    !quote_reference.trim() ||
    Array.from(quote_reference).length > 240 ||
    /\p{Cc}/u.test(quote_reference) ||
    !quantity(ordered) ||
    !record(unit_price)
  )
    return null;
  const { amount, currency, per } = unit_price;
  if (
    !matches(amount, canonicalDecimal) ||
    !supplierQuoteCurrency(currency) ||
    !quantity(per)
  )
    return null;
  return {
    article_id,
    supplier_id,
    quote_reference,
    quantity: { value: ordered.value, unit: ordered.unit },
    unit_price: { amount, currency, per: { value: per.value, unit: per.unit } },
  };
}

function roundedNet(data: unknown, currency: Currency): Money | null {
  if (!record(data)) return null;
  const { amount } = data;
  return matches(amount, /^(?:0|[1-9][0-9]{0,17})\.[0-9]{2}(?![\s\S])/) &&
    data['currency'] === currency
    ? { amount, currency }
    : null;
}

export function decodeConfiguredQuoteSummary(
  data: unknown,
): ConfiguredQuoteSummary | null {
  if (!record(data)) return null;
  const terms = decodeSupplierQuoteTerms(data);
  const { draft_id, stock_quantity, rounded_net } = data;
  if (!terms || !supplierQuoteId(draft_id) || !quantity(stock_quantity))
    return null;
  const net = roundedNet(rounded_net, terms.unit_price.currency);
  return net
    ? {
        ...terms,
        draft_id,
        stock_quantity: {
          value: stock_quantity.value,
          unit: stock_quantity.unit,
        },
        rounded_net: net,
      }
    : null;
}

function knownRounding(data: unknown): SupplierQuoteRounding | null {
  if (!record(data)) return null;
  const { policy, revision, mode, scale } = data;
  if (policy !== 'supplier-quote-net-line' || scale !== 2) return null;
  if (revision === 1 && mode === 'half-even')
    return { policy, revision, mode, scale };
  if (revision === 2 && mode === 'half-up')
    return { policy, revision, mode, scale };
  return null;
}

function legacyRounding(data: unknown): LegacyRounding | null {
  const evidence = knownRounding(data);
  return evidence?.revision === 1 ? evidence : null;
}

// The transport checks the operation-specific envelope before decoding evidence.
export function decodePolicyAwareSupplierQuoteCalculation(
  data: unknown,
  scope: Scope,
  expected?: SupplierQuoteTerms,
): SupplierQuoteCalculation<SupplierQuoteRounding> | null {
  return hasExactTerms(data)
    ? calculation(data, scope, knownRounding, expected)
    : null;
}

function hasExactTerms(data: unknown): data is Record<string, unknown> {
  const terms = record(data) ? data['terms'] : null;
  return (
    record(terms) &&
    Object.keys(terms).length === 5 &&
    record(terms['quantity']) &&
    Object.keys(terms['quantity']).length === 2 &&
    record(terms['unit_price']) &&
    Object.keys(terms['unit_price']).length === 3 &&
    record(terms['unit_price']['per']) &&
    Object.keys(terms['unit_price']['per']).length === 2
  );
}

function quoteAmounts<Rounding extends SupplierQuoteRounding>(
  data: Record<string, unknown>,
  decodeRounding: (data: unknown) => Rounding | null,
  expected?: SupplierQuoteTerms,
): QuoteAmounts<Rounding> | null {
  const { supplier, stock_quantity, unrounded_net, rounded_net, rounding } =
    data;
  const original = decodeSupplierQuoteTerms(data['terms']);
  if (
    !original ||
    (expected && JSON.stringify(original) !== JSON.stringify(expected))
  )
    return null;
  if (
    !record(supplier) ||
    supplier['id'] !== original.supplier_id ||
    typeof supplier['code'] !== 'string' ||
    typeof supplier['name'] !== 'string' ||
    !quantity(stock_quantity) ||
    !record(unrounded_net)
  )
    return null;
  const { numerator, denominator, decimal } = unrounded_net;
  const net = roundedNet(rounded_net, original.unit_price.currency);
  const roundingEvidence = decodeRounding(rounding);
  if (
    !matches(numerator, /^(?:0|[1-9][0-9]*)(?![\s\S])/) ||
    !matches(denominator, /^[1-9][0-9]*(?![\s\S])/) ||
    (decimal !== null && !matches(decimal, exactDecimal)) ||
    !net ||
    !roundingEvidence
  )
    return null;
  return {
    terms: original,
    supplier: {
      id: original.supplier_id,
      code: supplier['code'],
      name: supplier['name'],
    },
    stock_quantity: { value: stock_quantity.value, unit: stock_quantity.unit },
    unrounded_net: { numerator, denominator, decimal },
    rounded_net: net,
    rounding: roundingEvidence,
  };
}

function calculation<Rounding extends SupplierQuoteRounding>(
  data: unknown,
  scope: Scope,
  decodeRounding: (data: unknown) => Rounding | null,
  expected?: SupplierQuoteTerms,
): SupplierQuoteCalculation<Rounding> | null {
  if (!record(data) || !record(data['pack_rule'])) return null;
  const amounts = quoteAmounts(data, decodeRounding, expected);
  if (!amounts) return null;
  const { terms, stock_quantity } = amounts;
  const {
    rule_id,
    revision,
    article_id,
    tenant_id,
    organization_id,
    purchase_unit,
    purchase_scale,
    stock_per_purchase,
    stock_scale,
  } = data['pack_rule'];
  if (
    !supplierQuoteId(rule_id) ||
    !integer(revision, 1, 2_147_483_647) ||
    article_id !== terms.article_id ||
    tenant_id !== scope.tenant_id ||
    organization_id !== scope.organization_id ||
    purchase_unit !== terms.quantity.unit ||
    !integer(purchase_scale, 0, 6) ||
    !integer(stock_scale, 0, 6) ||
    !quantity(stock_per_purchase) ||
    stock_quantity.unit !== stock_per_purchase.unit ||
    ![purchase_unit, stock_quantity.unit].includes(terms.unit_price.per.unit)
  )
    return null;
  return {
    ...amounts,
    pack_rule: {
      rule_id,
      revision,
      article_id,
      tenant_id,
      organization_id,
      purchase_unit,
      purchase_scale,
      stock_per_purchase: {
        value: stock_per_purchase.value,
        unit: stock_per_purchase.unit,
      },
      stock_scale,
    },
  };
}

function positiveDecimal(value: unknown): value is string {
  return matches(value, canonicalDecimal) && value !== '0';
}

function packReference(value: unknown) {
  if (
    !record(value) ||
    !supplierQuoteId(value['rule_id']) ||
    !integer(value['revision'], 1, 2_147_483_647)
  )
    return null;
  return { rule_id: value['rule_id'], revision: value['revision'] };
}

export function decodeConfiguredQuoteCalculation(
  data: unknown,
  scope: Scope,
  expected?: SupplierQuoteTerms,
): ConfiguredQuoteCalculation | null {
  if (
    !hasExactTerms(data) ||
    !record(data['unit_roles']) ||
    Object.keys(data).length !== 7
  )
    return null;
  const amounts = quoteAmounts(
    data,
    (value) => {
      const rounding = knownRounding(value);
      return rounding?.revision === 2 ? rounding : null;
    },
    expected,
  );
  if (!amounts) return null;
  const { terms, stock_quantity } = amounts;
  const { article_id, tenant_id, organization_id, revision, stock, purchase } =
    data['unit_roles'];
  const rawPin = data['unit_roles']['purchase_pack_rule'];
  const pin = packReference(rawPin);
  if (
    article_id !== terms.article_id ||
    tenant_id !== scope.tenant_id ||
    organization_id !== scope.organization_id ||
    !integer(revision, 1, 2_147_483_647) ||
    !record(stock) ||
    stock['unit'] !== stock_quantity.unit ||
    !positiveDecimal(stock['increment']) ||
    !record(purchase) ||
    purchase['unit'] !== terms.quantity.unit ||
    !positiveDecimal(purchase['increment']) ||
    !positiveDecimal(purchase['stock_per_unit']) ||
    ![stock['unit'], purchase['unit']].includes(terms.unit_price.per.unit)
  )
    return null;
  const inherited = stock['unit'] === purchase['unit'];
  if (
    inherited
      ? rawPin !== undefined ||
        purchase['stock_per_unit'] !== '1' ||
        stock['increment'] !== purchase['increment']
      : !pin
  )
    return null;
  return {
    ...amounts,
    unit_roles: {
      article_id,
      tenant_id,
      organization_id,
      revision,
      stock: { unit: stock['unit'], increment: stock['increment'] },
      purchase: {
        unit: purchase['unit'],
        increment: purchase['increment'],
        stock_per_unit: purchase['stock_per_unit'],
      },
      ...(pin ? { purchase_pack_rule: pin } : {}),
    },
  };
}

async function request<T extends object>(
  context: Context,
  path: string,
  decode: (data: unknown) => T | null,
  body: object | undefined,
  draftId?: string,
  acceptsCreated = false,
): Promise<QuoteResult<T>> {
  if (draftId !== undefined && !supplierQuoteId(draftId))
    return { kind: 'invalid' };
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...context.headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      mode: 'same-origin',
    });
    const { status } = response;
    if (status === 401 || status === 403) return { kind: 'denied' };
    if (status === 404) return { kind: 'unknown' };
    if (status === 400 || status === 422) return { kind: 'invalid' };
    if (status === 409) return { kind: 'conflict' };
    if (status !== 200 && !(status === 201 && acceptsCreated))
      return { kind: 'unavailable' };
    const result = decode(await readBoundedJson(response, 16_384));
    return result ? { kind: 'ready', ...result } : { kind: 'unavailable' };
  } catch {
    return { kind: 'unavailable' };
  }
}

function draftCalculation(data: unknown, draftId: string): unknown {
  return record(data) &&
    data['draft_id'] === draftId &&
    data['status'] === 'draft'
    ? data['calculation']
    : null;
}

function requestCalculation<Rounding extends SupplierQuoteRounding>(
  context: Context,
  path: string,
  decode: (
    data: unknown,
    scope: Scope,
    expected?: SupplierQuoteTerms,
  ) => SupplierQuoteCalculation<Rounding> | null,
  body?: SupplierQuoteTerms | SupplierQuoteCommand,
  draftId?: string,
) {
  const command = body && 'terms' in body ? body : undefined;
  return request(
    context,
    path,
    (data) => {
      const result = decode(
        draftId ? draftCalculation(data, draftId) : data,
        context.scope,
        command?.terms ?? (body && 'article_id' in body ? body : undefined),
      );
      if (
        !result ||
        (command &&
          (result.pack_rule.rule_id !== command.rule_id ||
            result.pack_rule.revision !== command.rule_revision))
      )
        return null;
      return { calculation: result };
    },
    body,
    draftId,
    !!command,
  );
}

function decodeLegacyCalculation(
  data: unknown,
  scope: Scope,
  expected?: SupplierQuoteTerms,
) {
  return calculation(data, scope, legacyRounding, expected);
}

export function previewSupplierQuote(
  context: Context,
  terms: SupplierQuoteTerms,
) {
  return requestCalculation(
    context,
    previewPath,
    decodeLegacyCalculation,
    terms,
  );
}
export function saveSupplierQuote(
  context: Context,
  id: string,
  command: SupplierQuoteCommand,
) {
  return requestCalculation(
    context,
    `${draftPath}/${encodeURIComponent(id)}`,
    decodeLegacyCalculation,
    command,
    id,
  );
}
export function readSupplierQuote(context: Context, id: string) {
  return requestCalculation(
    context,
    `${draftPath}/${encodeURIComponent(id)}`,
    decodeLegacyCalculation,
    undefined,
    id,
  );
}

export async function previewPolicyVersionedSupplierQuote(
  context: Context,
  terms: SupplierQuoteTerms,
) {
  const result = await requestCalculation(
    context,
    `${previewPath}/policy-versioned`,
    decodePolicyAwareSupplierQuoteCalculation,
    terms,
  );
  return result.kind === 'ready' && result.calculation.rounding.revision !== 2
    ? ({ kind: 'unavailable' } as const)
    : result;
}

export function readPolicyVersionedSupplierQuote(context: Context, id: string) {
  return requestCalculation(
    context,
    `${draftPath}/${encodeURIComponent(id)}/policy-versioned`,
    decodePolicyAwareSupplierQuoteCalculation,
    undefined,
    id,
  );
}

function reviewQuote<Evidence extends SupplierQuoteEvidence>(
  context: Context,
  id: string,
  terms: SupplierQuoteTerms,
  route: ReviewedQuoteRoute,
  decode: (
    data: unknown,
    scope: Scope,
    terms?: SupplierQuoteTerms,
  ) => Evidence | null,
) {
  return request(
    context,
    `${draftPath}/${id}/${route}/preview`,
    (data): ReviewedHalfUpSupplierQuote<Evidence> | null => {
      if (!record(data) || Object.keys(data).length !== 2) return null;
      const token = data['review_token'];
      if (!matches(token, /^[0-9a-f]{64}(?![\s\S])/)) return null;
      const evidence = decode(data['calculation'], context.scope, terms);
      if (evidence?.rounding.revision !== 2) return null;
      return {
        id,
        calculation: evidence,
        reviewToken: token,
      };
    },
    terms,
    id,
  );
}

function halfUpCalculation(
  data: unknown,
  scope: Scope,
  terms?: SupplierQuoteTerms,
) {
  const evidence = decodePolicyAwareSupplierQuoteCalculation(
    data,
    scope,
    terms,
  );
  return evidence?.rounding.revision === 2
    ? { ...evidence, rounding: evidence.rounding }
    : null;
}

export function reviewHalfUpSupplierQuote(
  context: Context,
  id: string,
  terms: SupplierQuoteTerms,
) {
  return reviewQuote(context, id, terms, 'policy-versioned', halfUpCalculation);
}

export function reviewConfiguredSupplierQuote(
  context: Context,
  id: string,
  terms: SupplierQuoteTerms,
) {
  return reviewQuote(
    context,
    id,
    terms,
    'configured-units',
    decodeConfiguredQuoteCalculation,
  );
}

export function readConfiguredSupplierQuote(context: Context, id: string) {
  return request(
    context,
    `${draftPath}/${encodeURIComponent(id)}/configured-units`,
    (data) => {
      const evidence = decodeConfiguredQuoteCalculation(
        draftCalculation(data, id),
        context.scope,
      );
      return evidence ? { calculation: evidence } : null;
    },
    undefined,
    id,
  );
}

export function sameQuoteEvidence(
  reviewed: ReviewedHalfUpSupplierQuote<SupplierQuoteEvidence>,
  saved: SupplierQuoteEvidence,
) {
  return JSON.stringify(reviewed.calculation) === JSON.stringify(saved);
}

function saveReviewedQuote<Evidence extends SupplierQuoteEvidence>(
  context: Context,
  review: ReviewedHalfUpSupplierQuote<Evidence>,
  route: ReviewedQuoteRoute,
  decode: (
    data: unknown,
    scope: Scope,
    terms?: SupplierQuoteTerms,
  ) => Evidence | null,
) {
  return request(
    context,
    `${draftPath}/${review.id}/${route}`,
    (data) => {
      const evidence = decode(
        draftCalculation(data, review.id),
        context.scope,
        review.calculation.terms,
      );
      return evidence && sameQuoteEvidence(review, evidence)
        ? { calculation: evidence }
        : null;
    },
    { terms: review.calculation.terms, review_token: review.reviewToken },
    review.id,
    true,
  );
}

export function saveReviewedSupplierQuote(
  context: Context,
  review: ReviewedHalfUpSupplierQuote,
) {
  return saveReviewedQuote(
    context,
    review,
    'policy-versioned',
    halfUpCalculation,
  );
}

export function saveConfiguredSupplierQuote(
  context: Context,
  review: ReviewedHalfUpSupplierQuote<ConfiguredQuoteCalculation>,
) {
  return saveReviewedQuote(
    context,
    review,
    'configured-units',
    decodeConfiguredQuoteCalculation,
  );
}
