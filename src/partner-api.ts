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
const partnerCode = /^[A-Z0-9-]{1,32}(?![\s\S])/;
type ReadFailure = { kind: 'denied' } | { kind: 'failed' };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodeReference(
  value: unknown,
  headers: Record<string, string>,
): PartnerReference | null {
  if (!record(value)) return null;
  const { id, code, name, roles } = value;
  if (
    value['tenant_id'] !== headers['X-Erp4us-Tenant'] ||
    value['organization_id'] !== headers['X-Erp4us-Organization'] ||
    typeof id !== 'string' ||
    !isArticleId(id) ||
    typeof code !== 'string' ||
    !partnerCode.test(code) ||
    typeof name !== 'string' ||
    !name.trim() ||
    Array.from(name).length > 120 ||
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
