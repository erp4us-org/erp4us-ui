import { isArticleId } from './article-api';
import { readBoundedJson } from './bounded-json';

export const partnersRoute = '/partners';
export const partnerRead = 'master-data.partner.read';
export type PartnerRole = 'customer' | 'supplier';
export interface PartnerReference {
  id: string;
  code: string;
  name: string;
  roles: PartnerRole[];
}

const pageSize = 25;
const searchLimit = 10;
const partnerCode = /^[A-Z0-9-]{1,32}(?![\s\S])/;
type ReadFailure = { kind: 'denied' } | { kind: 'failed' };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodeReference(
  value: unknown,
  scope?: Record<string, string>,
): PartnerReference | null {
  if (!record(value)) return null;
  const { id, code, name, roles } = value;
  if (
    (scope
      ? value['tenant_id'] !== scope['X-Erp4us-Tenant'] ||
        value['organization_id'] !== scope['X-Erp4us-Organization']
      : 'tenant_id' in value || 'organization_id' in value) ||
    typeof id !== 'string' ||
    !isArticleId(id) ||
    typeof code !== 'string' ||
    !partnerCode.test(code) ||
    !label(name) ||
    !Array.isArray(roles) ||
    roles.length === 0 ||
    roles.length > 2
  )
    return null;
  const decodedRoles: PartnerRole[] = [];
  for (const role of roles) {
    if (
      (role !== 'customer' && role !== 'supplier') ||
      decodedRoles.includes(role)
    )
      return null;
    decodedRoles.push(role);
  }
  return { id: id.toLowerCase(), code, name, roles: decodedRoles };
}

export function partnerSearchQuery(value: string): string | null {
  const query = value.trim();
  return label(query) && !/\p{Cc}/u.test(value) ? query : null;
}

export type PartnerSearchResult =
  | { kind: 'ready'; items: PartnerReference[]; truncated: boolean }
  | ReadFailure;

export async function searchPartners(
  headers: Record<string, string>,
  signal: AbortSignal,
  role: PartnerRole,
  text: string,
): Promise<PartnerSearchResult> {
  const query = partnerSearchQuery(text);
  if (!query) return { kind: 'failed' };
  try {
    const response = await fetch('/v1/partners:search', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, role, limit: searchLimit }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    if (response.status !== 200) return readFailure(response);
    const result = await readBoundedJson(response, 16 * 1024);
    if (
      !record(result) ||
      typeof result['truncated'] !== 'boolean' ||
      !Array.isArray(result['matches']) ||
      result['matches'].length > searchLimit
    )
      return { kind: 'failed' };
    const items: PartnerReference[] = [];
    for (const raw of result['matches']) {
      const partner = decodeReference(raw);
      if (
        !partner?.roles.includes(role) ||
        items.some(({ id, code }) => id === partner.id || code === partner.code)
      )
        return { kind: 'failed' };
      items.push(partner);
    }
    return { kind: 'ready', items, truncated: result['truncated'] };
  } catch {
    return { kind: 'failed' };
  }
}

function readPartnerResponse(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  return fetch(path, {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    cache: 'no-store',
    redirect: 'error',
  });
}

function readFailure(response: Response): ReadFailure {
  return response.status === 401 || response.status === 403
    ? { kind: 'denied' }
    : { kind: 'failed' };
}

export type PartnerPage =
  | { kind: 'ready'; items: PartnerReference[]; next: string | null }
  | ReadFailure;

export async function listPartners(
  headers: Record<string, string>,
  signal: AbortSignal,
  role: PartnerRole | '',
  after: string | null,
): Promise<PartnerPage> {
  const query = new URLSearchParams({ limit: String(pageSize) });
  if (role) query.set('role', role);
  if (after) query.set('after', after);
  try {
    const response = await readPartnerResponse(
      `/v1/partners?${query}`,
      headers,
      signal,
    );
    if (response.status !== 200) return readFailure(response);
    const page = await readBoundedJson(response, 128 * 1024);
    if (
      !record(page) ||
      !Array.isArray(page['items']) ||
      page['items'].length > pageSize
    )
      return { kind: 'failed' };
    const items: PartnerReference[] = [];
    for (const raw of page['items']) {
      const partner = decodeReference(raw, headers);
      if (
        !partner ||
        partner.code <= (items.at(-1)?.code ?? after ?? '') ||
        (role && !partner.roles.includes(role)) ||
        items.some((item) => item.id === partner.id)
      )
        return { kind: 'failed' };
      items.push(partner);
    }
    const next = page['next_after'];
    if (
      next !== null &&
      (typeof next !== 'string' || next !== items.at(-1)?.code)
    )
      return { kind: 'failed' };
    return { kind: 'ready', items, next };
  } catch {
    return { kind: 'failed' };
  }
}

interface Address {
  street: string;
  postalCode: string;
  city: string;
  country: string;
}

interface Profile {
  contact: string;
  currency: string;
  language: string;
  paymentDays: number;
}

interface Addresses {
  billing: Address;
  delivery: Address;
}

interface PartnerDetail extends PartnerReference {
  revision: number;
  profile: Profile | null;
  addresses: Addresses | null;
}

function label(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() !== '' &&
    Array.from(value).length <= 120 &&
    !/\p{Cc}/u.test(value)
  );
}

function decodeAddress(value: unknown): Address | null {
  if (!record(value)) return null;
  const { street, postal_code: postalCode, city, country } = value;
  return label(street) &&
    label(postalCode) &&
    label(city) &&
    typeof country === 'string' &&
    /^[A-Z]{2}(?![\s\S])/.test(country)
    ? { street, postalCode, city, country }
    : null;
}

function decodeAddresses(
  billingValue: unknown,
  deliveryValue: unknown,
): Addresses | null {
  const billing = decodeAddress(billingValue);
  const delivery = decodeAddress(deliveryValue);
  return billing && delivery ? { billing, delivery } : null;
}

function decodeProfile(
  value: unknown,
): (Profile & { addresses: Addresses }) | null {
  if (!record(value)) return null;
  const { contact, currency, language, payment_days: paymentDays } = value;
  const addresses = decodeAddresses(
    value['address'],
    value['delivery_address'],
  );
  return label(contact) &&
    typeof currency === 'string' &&
    /^[A-Z]{3}(?![\s\S])/.test(currency) &&
    typeof language === 'string' &&
    /^[a-z]{2}(?![\s\S])/.test(language) &&
    typeof paymentDays === 'number' &&
    Number.isInteger(paymentDays) &&
    paymentDays >= 0 &&
    paymentDays <= 365 &&
    addresses
    ? { contact, currency, language, paymentDays, addresses }
    : null;
}

export type PartnerDetailResult =
  { kind: 'ready'; partner: PartnerDetail } | { kind: 'missing' } | ReadFailure;

export async function readPartner(
  headers: Record<string, string>,
  signal: AbortSignal,
  id: string,
): Promise<PartnerDetailResult> {
  if (!isArticleId(id)) return { kind: 'failed' };
  try {
    const response = await readPartnerResponse(
      `/v1/partners/${id}`,
      headers,
      signal,
    );
    if (response.status === 404) return { kind: 'missing' };
    if (response.status !== 200) return readFailure(response);
    const value = await readBoundedJson(response, 8 * 1024);
    const reference = decodeReference(value, headers);
    if (
      reference?.id !== id.toLowerCase() ||
      !record(value) ||
      value['schema_version'] !== 1 ||
      typeof value['revision'] !== 'number' ||
      !Number.isSafeInteger(value['revision']) ||
      value['revision'] < 1
    )
      return { kind: 'failed' };
    const profile = decodeProfile(value['profile']);
    if (value['profile'] !== undefined && !profile) return { kind: 'failed' };
    const rawAddresses = value['addresses'];
    const addresses = record(rawAddresses)
      ? decodeAddresses(rawAddresses['billing'], rawAddresses['delivery'])
      : null;
    if (rawAddresses !== undefined && !addresses) return { kind: 'failed' };
    return {
      kind: 'ready',
      partner: {
        ...reference,
        revision: value['revision'],
        profile,
        addresses: addresses ?? profile?.addresses ?? null,
      },
    };
  } catch {
    return { kind: 'failed' };
  }
}
