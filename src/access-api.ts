import { readBoundedJson } from './bounded-json';
import { ownerRequest } from './owner-client';

// Users and roles of a company, owned by Registry (registry-access-v1).
export const usersManageGrant = 'registry.users.manage';
const lockoutProblem = 'https://erp4us.org/problems/access';

export interface AccessUser {
  readonly id: string;
  readonly username: string;
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly email: string | null;
  readonly enabled: boolean;
  readonly roles: readonly string[];
  readonly lastSignIn: string | null;
}

export interface AccessRole {
  readonly id: string;
  readonly name: string;
  readonly predefined: boolean;
  readonly modified: boolean;
  readonly permissions: readonly string[];
  readonly newPermissions: readonly string[];
}

export interface AccessArea {
  readonly id: string;
  readonly label: string;
  readonly permissions: readonly { id: string; label: string }[];
}

/** A failed call. `lockout` carries the owner's explanation why the change
 * would leave nobody who can manage users; `unknown` means the outcome of a
 * write was not confirmed. */
export type AccessFailure =
  | { kind: 'lockout'; detail: string }
  | {
      kind:
        | 'denied'
        | 'missing'
        | 'conflict'
        | 'invalid'
        | 'unavailable'
        | 'unknown';
    };
export type AccessResult<T> = { kind: 'ok'; value: T } | AccessFailure;

export interface AccessCall {
  headers: Record<string, string>;
  signal: AbortSignal;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function effect(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
    ? value
    : null;
}

export function decodeUser(value: unknown): AccessUser | null {
  if (!object(value)) return null;
  const {
    id,
    username,
    first_name,
    last_name,
    email,
    enabled,
    roles,
    last_sign_in,
  } = value;
  if (
    typeof id !== 'string' ||
    typeof username !== 'string' ||
    !nullableString(first_name) ||
    !nullableString(last_name) ||
    !nullableString(email) ||
    typeof enabled !== 'boolean' ||
    !strings(roles) ||
    !nullableString(last_sign_in)
  )
    return null;
  return {
    id,
    username,
    firstName: first_name,
    lastName: last_name,
    email,
    enabled,
    roles,
    lastSignIn: last_sign_in,
  };
}

function decodeRole(value: unknown): AccessRole | null {
  if (!object(value)) return null;
  const { id, name, predefined, modified, permissions, new_permissions } =
    value;
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    typeof predefined !== 'boolean' ||
    typeof modified !== 'boolean' ||
    !strings(permissions) ||
    !strings(new_permissions)
  )
    return null;
  return {
    id,
    name,
    predefined,
    modified,
    permissions,
    newPermissions: new_permissions,
  };
}

function decodeArea(value: unknown): AccessArea | null {
  if (!object(value)) return null;
  const { id, label, permissions } = value;
  if (
    typeof id !== 'string' ||
    typeof label !== 'string' ||
    !Array.isArray(permissions)
  )
    return null;
  const rows: { id: string; label: string }[] = [];
  for (const row of permissions) {
    if (
      !object(row) ||
      typeof row['id'] !== 'string' ||
      typeof row['label'] !== 'string'
    )
      return null;
    rows.push({ id: row['id'], label: row['label'] });
  }
  return { id, label, permissions: rows };
}

function list<T>(value: unknown, decode: (row: unknown) => T | null) {
  if (!Array.isArray(value)) return null;
  const rows: T[] = [];
  for (const row of value) {
    const decoded = decode(row);
    if (!decoded) return null;
    rows.push(decoded);
  }
  return rows;
}

async function failure(
  response: Response,
  write: boolean,
): Promise<AccessFailure> {
  const { status } = response;
  if (status === 401 || status === 403) return { kind: 'denied' };
  if (status === 404) return { kind: 'missing' };
  if (status === 400 || status === 422) return { kind: 'invalid' };
  if (status === 409) {
    const problem = await readBoundedJson(response, 4096).catch(() => null);
    if (
      object(problem) &&
      problem['type'] === lockoutProblem &&
      typeof problem['detail'] === 'string' &&
      problem['detail'].trim()
    )
      return { kind: 'lockout', detail: problem['detail'].trim() };
    return { kind: 'conflict' };
  }
  return { kind: write && status !== 503 ? 'unknown' : 'unavailable' };
}

async function call<T>(
  path: string,
  { headers, signal }: AccessCall,
  decode: (body: unknown) => T | null,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown,
): Promise<AccessResult<T>> {
  const write = method !== 'GET';
  try {
    const response = await ownerRequest(
      path,
      { headers, signal, method, credentials: 'omit' },
      body,
    );
    if (!response.ok) return await failure(response, write);
    const value = decode(
      response.status === 204 ? null : await readBoundedJson(response, 262144),
    );
    if (value !== null) return { kind: 'ok', value };
  } catch {
    // A lost answer to a write leaves its outcome unknown.
  }
  return { kind: write ? 'unknown' : 'unavailable' };
}

const done = () => true;
const user = (id: string) => `/v1/admin/users/${encodeURIComponent(id)}`;
const role = (id: string) => `/v1/admin/roles/${encodeURIComponent(id)}`;

export function readAccessUsers(request: AccessCall) {
  return call('/v1/admin/users', request, (body) => {
    if (!object(body)) return null;
    const users = list(body['users'], decodeUser);
    const seconds = effect(body['takes_effect_within_seconds']);
    return users && seconds ? { users, seconds } : null;
  });
}

export function readAccessRoles(request: AccessCall) {
  return call('/v1/admin/roles', request, (body) =>
    object(body) ? list(body['roles'], decodeRole) : null,
  );
}

export function readAccessPermissions(request: AccessCall) {
  return call('/v1/admin/permissions', request, (body) => {
    if (!object(body)) return null;
    const areas = list(body['areas'], decodeArea);
    const seconds = effect(body['takes_effect_within_seconds']);
    return areas && seconds ? { areas, seconds } : null;
  });
}

export interface NewUser {
  first_name: string;
  last_name: string;
  email: string;
  roles: string[];
}

export function addAccessUser(person: NewUser, request: AccessCall) {
  return call(
    '/v1/admin/users',
    request,
    (body) => {
      if (!object(body)) return null;
      const created = decodeUser(body['user']);
      const password = body['first_password'];
      const seconds = effect(body['takes_effect_within_seconds']);
      return created && typeof password === 'string' && password && seconds
        ? { user: created, password, seconds }
        : null;
    },
    'POST',
    person,
  );
}

export function setAccessUserRoles(
  id: string,
  roles: readonly string[],
  request: AccessCall,
) {
  return call(`${user(id)}/roles`, request, decodeUser, 'PUT', { roles });
}

export function changeAccessUser(
  id: string,
  action: 'disable' | 'enable',
  request: AccessCall,
) {
  return call(`${user(id)}/${action}`, request, done, 'POST');
}

export function resetAccessPassword(id: string, request: AccessCall) {
  return call(
    `${user(id)}/password-reset`,
    request,
    (body) =>
      object(body) &&
      typeof body['first_password'] === 'string' &&
      body['first_password']
        ? body['first_password']
        : null,
    'POST',
  );
}

export function removeAccessUser(id: string, request: AccessCall) {
  return call(user(id), request, done, 'DELETE');
}

export interface RoleChange {
  name: string;
  permissions: string[];
}

export function createAccessRole(change: RoleChange, request: AccessCall) {
  return call('/v1/admin/roles', request, decodeRole, 'POST', change);
}

export function changeAccessRole(
  id: string,
  change: RoleChange,
  request: AccessCall,
) {
  return call(role(id), request, decodeRole, 'PUT', change);
}

export function deleteAccessRole(id: string, request: AccessCall) {
  return call(role(id), request, done, 'DELETE');
}
