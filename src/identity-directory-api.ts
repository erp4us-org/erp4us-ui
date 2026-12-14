import { readBoundedJson } from './bounded-json';

// Workspace identity directory, Master Data (erp4us#616). Read-only.
export const identityDirectoryGrant = 'master-data.identity-directory.read';
const usersPath = '/v1/admin/identity/users';
const organizationsPath = '/v1/admin/identity/organizations';
export const directoryPageSize = 20;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const permissionPattern = /^[a-z][a-z0-9_-]*(?:\.[a-z0-9][a-z0-9_-]*)+$/;

export type AccountStatus = 'enabled' | 'disabled' | 'not_found' | 'unknown';
const statuses: readonly AccountStatus[] = [
  'enabled',
  'disabled',
  'not_found',
  'unknown',
];

export interface DirectoryUser {
  actor_id: string;
  display_name: string | null;
  account_status: AccountStatus;
  permissions: string[];
}

export interface DirectoryOrganization {
  tenant_id: string;
  organization_id: string;
  tenant_name: string | null;
  organization_name: string | null;
}

export interface DirectoryPage<T> {
  items: T[];
  next_after: string | null;
}

export type DirectoryFailure =
  'denied' | 'invalid' | 'disabled' | 'busy' | 'unavailable' | 'failed';

export type DirectoryRead<T> =
  { kind: 'ok'; page: DirectoryPage<T> } | { kind: DirectoryFailure };

export interface DirectoryQuery {
  q: string;
  after: string | null;
}

/** Plain search text the owner accepts: trimmed, 1–120 characters, no controls. */
export function directorySearch(value: string): string | null {
  const text = value.trim();
  return text &&
    [...text].length <= 120 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(text)
    ? text
    : null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && uuid.test(value);
}

function optionalName(
  value: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!(key in value)) return null;
  const name = value[key];
  return typeof name === 'string' &&
    [...name].length >= 1 &&
    [...name].length <= 120 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(name)
    ? name
    : undefined;
}

function decodeUser(value: unknown): DirectoryUser | null {
  if (!record(value)) return null;
  const { actor_id, account_status, permissions } = value;
  const display_name = optionalName(value, 'display_name');
  const status = statuses.find((known) => known === account_status);
  if (
    !isId(actor_id) ||
    display_name === undefined ||
    !status ||
    !Array.isArray(permissions) ||
    permissions.length > 256 ||
    !permissions.every(
      (permission): permission is string =>
        typeof permission === 'string' &&
        permission.length <= 120 &&
        permissionPattern.test(permission),
    ) ||
    new Set(permissions).size !== permissions.length
  )
    return null;
  return {
    actor_id,
    display_name,
    account_status: status,
    permissions: [...permissions].sort(),
  };
}

function decodeOrganization(
  value: unknown,
  tenant: string,
): DirectoryOrganization | null {
  if (!record(value)) return null;
  const { tenant_id, organization_id } = value;
  const tenant_name = optionalName(value, 'tenant_name');
  const organization_name = optionalName(value, 'organization_name');
  return tenant_id === tenant &&
    isId(organization_id) &&
    tenant_name !== undefined &&
    organization_name !== undefined
    ? { tenant_id, organization_id, tenant_name, organization_name }
    : null;
}

function decodePage<T>(
  value: unknown,
  after: string | null,
  key: (item: T) => string,
  decode: (item: unknown) => T | null,
): DirectoryPage<T> | null {
  if (!record(value)) return null;
  const { items, next_after } = value;
  if (
    !Array.isArray(items) ||
    items.length > directoryPageSize ||
    !(next_after === null || isId(next_after))
  )
    return null;
  const decoded: T[] = [];
  let previous = after;
  for (const item of items) {
    const row = decode(item);
    // Rows come in ascending UUID order after the cursor.
    if (!row || (previous !== null && key(row) <= previous)) return null;
    previous = key(row);
    decoded.push(row);
  }
  if (next_after !== null && after !== null && next_after <= after) return null;
  return { items: decoded, next_after };
}

async function readDirectory<T>(
  path: string,
  query: DirectoryQuery,
  headers: Record<string, string>,
  signal: AbortSignal,
  decode: (value: unknown) => DirectoryPage<T> | null,
): Promise<DirectoryRead<T>> {
  const params = new URLSearchParams({ limit: String(directoryPageSize) });
  if (query.after) params.set('after', query.after);
  if (query.q) params.set('q', query.q);
  try {
    const response = await fetch(`${path}?${params}`, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      cache: 'no-store',
      redirect: 'error',
    });
    switch (response.status) {
      case 200: {
        const page = decode(await readBoundedJson(response, 256 * 1024));
        return page ? { kind: 'ok', page } : { kind: 'failed' };
      }
      case 400:
        return { kind: 'invalid' };
      case 401:
      case 403:
        return { kind: 'denied' };
      case 404:
        return { kind: 'disabled' };
      case 429:
        return { kind: 'busy' };
      case 503:
        return { kind: 'unavailable' };
      default:
        return { kind: 'failed' };
    }
  } catch {
    return { kind: 'failed' };
  }
}

export function readDirectoryUsers(
  query: DirectoryQuery,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<DirectoryRead<DirectoryUser>> {
  return readDirectory(usersPath, query, headers, signal, (value) =>
    decodePage(value, query.after, (row) => row.actor_id, decodeUser),
  );
}

export function readDirectoryOrganizations(
  tenant: string,
  query: DirectoryQuery,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<DirectoryRead<DirectoryOrganization>> {
  return readDirectory(organizationsPath, query, headers, signal, (value) =>
    decodePage(
      value,
      query.after,
      (row) => row.organization_id,
      (item) => decodeOrganization(item, tenant),
    ),
  );
}
