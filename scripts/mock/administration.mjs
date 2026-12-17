// Synthetic platform administration: Diagnostics reads, service releases and
// update/rollback/restart previews with confirmation. Platform principal
// only; no company selectors.
import { randomUUID } from 'node:crypto';

import { modelAdmin, modelPolicyWriter } from './model-policy.mjs';
import { releaseFields } from './releases.mjs';

export const platformPermissions = [
  'platform.database.read',
  'platform.health.read',
  'platform.logs.read',
  'platform.nats.read',
  'platform.runtime.read',
  'platform.service.restart',
  'platform.service.update',
  'platform.services.read',
];

const registry = 'registry.example.test/erp4us';
const image = (service, tag) => `${registry}/${service}:${tag}`;
const SERVICES = [
  ['master-data', 'Master Data', '4f1c2a7', null, null],
  ['registry', 'Registry', '9a02be1', null, null],
  ['documents', 'Documents', '2d7e910', null, null],
  ['sales', 'Sales', '7c3d5e2', '8e41f07', '61b0c93'],
  ['procurement', 'Procurement', '3b9f0d4', null, null],
  ['inventory', 'Inventory', '5e8a1c6', '5e8a1c6', '1f4d2b8'],
  ['manufacturing', 'Manufacturing', 'c21f7a9', 'd09e3b5', null],
];

export const usersManagePermission = 'registry.users.manage';

// Users and roles (registry-access-v1): synthetic people, the release's
// permissions by business area and the predefined roles.
// The same permissions the signed-in administrator holds (novamotion.mjs),
// so Companies and Roles count the Administrator alike.
const AREAS = [
  [
    'sales',
    'Sales',
    [
      ['sales.quotation.read', 'View quotations'],
      ['sales.quotation.draft.write', 'Prepare quotations'],
      ['sales.quotation.issue', 'Issue quotations'],
      ['sales.quotation.record-decision', 'Record customer decisions'],
      ['sales.order.read', 'View sales orders'],
      ['sales.order.change', 'Change sales orders'],
      ['sales.order.cancel', 'Cancel sales orders'],
      ['sales.order.service-done', 'Confirm services as done'],
    ],
  ],
  [
    'purchasing',
    'Purchasing',
    [['procurement.purchase-order.read', 'View purchase orders']],
  ],
  [
    'warehouse',
    'Warehouse',
    [
      ['inventory.warehouse.read', 'View warehouses'],
      ['inventory.warehouse-stock.read', 'View stock'],
      ['inventory.warehouse-stock.reserve', 'Reserve stock'],
      ['inventory.warehouse-stock.settle', 'Pick and settle stock'],
      ['inventory.warehouse-stock.transfer', 'Move stock'],
      ['inventory.warehouse-stock.journal.read', 'View stock postings'],
      ['inventory.stock-threshold.read', 'Check stock below a threshold'],
      ['inventory.stock-correction.write', 'Correct stock'],
      ['inventory.reservation.read', 'View reservations'],
      ['inventory.material-plan.read', 'View material plans'],
      ['inventory.kanban.read', 'View Kanban replenishment'],
      ['inventory.kanban.setup', 'Set up Kanban points'],
      ['inventory.kanban.signal', 'Signal Kanban demand'],
      ['inventory.kanban.fulfill', 'Fulfil Kanban requests'],
    ],
  ],
  [
    'production',
    'Production',
    [
      ['manufacturing.plan.read', 'View bills of materials and needs'],
      ['manufacturing.bom-revision.draft', 'Draft bill of materials revisions'],
      [
        'manufacturing.bom-revision.release',
        'Release bill of materials revisions',
      ],
    ],
  ],
  [
    'master_data',
    'Master data',
    [
      ['master-data.article.read', 'View articles'],
      ['master-data.article.rename', 'Rename articles'],
      ['master-data.article-commercial.write', 'Edit article prices'],
      ['master-data.partner.read', 'View business partners'],
      ['master-data.partner.addresses.write', 'Edit partner addresses'],
      ['master-data.partner.roles.assign', 'Assign partner roles'],
      ['master-data.import.check', 'Check imports'],
      ['master-data.import.apply', 'Import master data'],
    ],
  ],
  [
    'documents',
    'Documents',
    [
      ['documents.document.read', 'View documents'],
      ['documents.version.read', 'View document versions'],
      ['documents.directory.read', 'Browse documents'],
      ['documents.upload', 'Upload documents'],
      ['documents.metadata.write', 'Edit document details'],
      ['documents.link.write', 'Link documents to records'],
      ['documents.audit.read', 'View document history'],
      ['documents.mail.read', 'View mail'],
      ['documents.mail.send', 'Send mail'],
    ],
  ],
  [
    'administration',
    'Administration',
    [
      [usersManagePermission, 'Manage users and roles'],
      ['master-data.identity-directory.read', 'View companies and people'],
      ['master-data.company-profile.read', 'View the company letterhead'],
      ['master-data.company-profile.write', 'Edit the company letterhead'],
      ['documents.mailbox.manage', 'Check the company mailbox connection'],
      ['documents.mail.configure', 'Set up the company mailbox'],
      [modelAdmin, 'Administer AI models'],
      [modelPolicyWriter, 'Change assistant routing'],
    ],
  ],
].map(([id, label, permissions]) => ({
  id,
  label,
  permissions: permissions.map(([pid, plabel]) => ({ id: pid, label: plabel })),
}));
const ALL = AREAS.flatMap((area) => area.permissions.map(({ id }) => id));
const byPrefix = (...prefixes) =>
  ALL.filter((id) => prefixes.some((prefix) => id.startsWith(prefix)));

const mail = (first, last) =>
  `${first}.${last.split(/\s+/).at(-1)}@example.com`
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z.@]/g, '');

function createAccess(actor, name) {
  const role = (id, roleName, permissions, extra = {}) => ({
    id,
    name: roleName,
    predefined: true,
    modified: false,
    permissions,
    new_permissions: [],
    ...extra,
  });
  const person = (id, first, last, roles, enabled = true, signedIn = 0) => ({
    id,
    username: mail(first, last),
    first_name: first,
    last_name: last,
    email: mail(first, last),
    enabled,
    roles,
    last_sign_in: signedIn
      ? new Date(Date.now() - signedIn * 3600_000).toISOString()
      : null,
  });
  const [first, ...rest] = name.split(' ');
  return {
    seconds: 30,
    roles: [
      role('administrator', 'Administrator', [...ALL]),
      role(
        'sales',
        'Sales',
        [
          'sales.quotation.read',
          'sales.quotation.issue',
          'sales.order.read',
          'sales.order.change',
          'master-data.article.read',
          'documents.document.read',
        ],
        { modified: true, new_permissions: ['sales.order.cancel'] },
      ),
      role('purchasing', 'Purchasing', [
        ...byPrefix('procurement.'),
        'master-data.article.read',
        'documents.document.read',
      ]),
      role('warehouse', 'Warehouse', [
        ...byPrefix('inventory.'),
        'master-data.article.read',
      ]),
      role(
        'shift-lead',
        'Shift lead',
        [
          'inventory.warehouse-stock.read',
          'manufacturing.plan.read',
          'master-data.article.read',
        ],
        { predefined: false },
      ),
    ],
    users: [
      {
        ...person(
          actor,
          first,
          rest.join(' ') || 'Admin',
          ['administrator'],
          true,
          1,
        ),
      },
      person(
        '2f9d4c6a-8b1e-4d3f-a5c7-9e0b1d2f3a4c',
        'Jonas',
        'Weber',
        ['sales'],
        true,
        20,
      ),
      person(
        '8c3e1f5b-6d2a-4b9e-8f7c-1a2b3c4d5e6f',
        'Mira',
        'Okafor',
        ['warehouse', 'shift-lead'],
        true,
        3,
      ),
      person(
        '4d6b8a2c-1e3f-4a5b-9c8d-7e6f5a4b3c2d',
        'Lena',
        'Brandt',
        ['purchasing'],
        false,
        400,
      ),
      person('9b2c7e1d-3f4a-4b5c-8d6e-0f1a2b3c4d5e', 'Tom', 'Schulz', []),
    ],
  };
}

const firstPassword = () => `Nm-${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const problem = (status, title, extra = {}) => ({ status, title, ...extra });
const lockout = {
  type: 'https://erp4us.org/problems/access',
  detail:
    'This change would leave nobody who can manage users and roles. Give another enabled person the Administrator role first.',
};

function managers(access, users = access.users) {
  const managing = new Set(
    access.roles
      .filter((role) => role.permissions.includes(usersManagePermission))
      .map((role) => role.id),
  );
  return users.filter(
    (user) => user.enabled && user.roles.some((role) => managing.has(role)),
  ).length;
}

export function simulateAccess({ method, path, json, respond }, access) {
  const fail = (status, title, extra) =>
    respond(status, problem(status, title, extra));
  if (method === 'GET' && path === '/v1/admin/permissions')
    return respond(200, {
      areas: AREAS,
      takes_effect_within_seconds: access.seconds,
    });
  if (method === 'GET' && path === '/v1/admin/roles')
    return respond(200, { roles: access.roles });
  if (method === 'GET' && path === '/v1/admin/users')
    return respond(200, {
      users: access.users,
      takes_effect_within_seconds: access.seconds,
    });
  const roleNameTaken = (name, except) =>
    access.roles.some(
      (role) =>
        role.id !== except && role.name.toLowerCase() === name.toLowerCase(),
    );
  const validRole = (body) =>
    typeof body?.name === 'string' &&
    body.name.trim().length > 0 &&
    body.name.trim().length <= 60 &&
    Array.isArray(body.permissions) &&
    body.permissions.every((id) => ALL.includes(id));
  return (async () => {
    if (method === 'POST' && path === '/v1/admin/roles') {
      const body = await json();
      if (!validRole(body)) return fail(422, 'Invalid role');
      if (roleNameTaken(body.name.trim())) return fail(409, 'Role exists');
      const role = {
        id: `role-${randomUUID().slice(0, 8)}`,
        name: body.name.trim(),
        predefined: false,
        modified: false,
        permissions: [...new Set(body.permissions)],
        new_permissions: [],
      };
      access.roles.push(role);
      return respond(201, role);
    }
    const roleMatch = /^\/v1\/admin\/roles\/([^/]+)$/.exec(path);
    if (roleMatch) {
      const index = access.roles.findIndex(
        (role) => role.id === decodeURIComponent(roleMatch[1]),
      );
      if (index < 0) return fail(404, 'No such role');
      const role = access.roles[index];
      if (method === 'DELETE') {
        if (role.predefined) return fail(409, 'Predefined role');
        if (access.users.some((user) => user.roles.includes(role.id)))
          return fail(409, 'Role in use');
        access.roles.splice(index, 1);
        return respond(204);
      }
      if (method === 'PUT') {
        const body = await json();
        if (!validRole(body)) return fail(422, 'Invalid role');
        if (roleNameTaken(body.name.trim(), role.id))
          return fail(409, 'Role exists');
        const next = {
          ...role,
          name: body.name.trim(),
          permissions: [...new Set(body.permissions)],
          modified: role.predefined,
          new_permissions: [],
        };
        const roles = access.roles.map((row, i) => (i === index ? next : row));
        if (managers({ ...access, roles }) === 0)
          return fail(409, 'Lockout', lockout);
        access.roles = roles;
        return respond(200, next);
      }
    }
    if (method === 'POST' && path === '/v1/admin/users') {
      const body = await json();
      const email = typeof body?.email === 'string' ? body.email.trim() : '';
      if (
        !body?.first_name?.trim?.() ||
        !body?.last_name?.trim?.() ||
        !/^[^@\s]+@[^@\s]+$/.test(email)
      )
        return fail(422, 'Invalid user');
      if (access.users.some((user) => user.email === email.toLowerCase()))
        return fail(409, 'Duplicate e-mail');
      const roles = Array.isArray(body.roles) ? body.roles : [];
      if (roles.some((id) => !access.roles.some((role) => role.id === id)))
        return fail(422, 'Unknown role');
      const user = {
        id: randomUUID(),
        username: email.toLowerCase(),
        first_name: body.first_name.trim(),
        last_name: body.last_name.trim(),
        email: email.toLowerCase(),
        enabled: true,
        roles,
        last_sign_in: null,
      };
      access.users.push(user);
      return respond(201, {
        user,
        first_password: firstPassword(),
        takes_effect_within_seconds: access.seconds,
      });
    }
    const userMatch =
      /^\/v1\/admin\/users\/([0-9a-f-]{36})(?:\/(roles|disable|enable|password-reset))?$/.exec(
        path,
      );
    if (!userMatch) return undefined;
    const index = access.users.findIndex((user) => user.id === userMatch[1]);
    if (index < 0) return fail(404, 'No such user');
    const user = access.users[index];
    const action = userMatch[2];
    const withUser = (next) =>
      access.users.map((row, i) => (i === index ? next : row));
    if (method === 'PUT' && action === 'roles') {
      const body = await json();
      const roles = Array.isArray(body?.roles) ? body.roles : null;
      if (!roles || roles.some((id) => !access.roles.some((r) => r.id === id)))
        return fail(422, 'Unknown role');
      const next = { ...user, roles };
      if (managers(access, withUser(next)) === 0)
        return fail(409, 'Lockout', lockout);
      access.users = withUser(next);
      return respond(200, next);
    }
    if (method === 'POST' && (action === 'disable' || action === 'enable')) {
      const next = { ...user, enabled: action === 'enable' };
      if (managers(access, withUser(next)) === 0)
        return fail(409, 'Lockout', lockout);
      access.users = withUser(next);
      return respond(204);
    }
    if (method === 'POST' && action === 'password-reset')
      return respond(200, { first_password: firstPassword() });
    if (method === 'DELETE' && !action) {
      const users = access.users.filter((_, i) => i !== index);
      if (managers(access, users) === 0) return fail(409, 'Lockout', lockout);
      access.users = users;
      return respond(204);
    }
    return undefined;
  })();
}

export function createAdministrationScenario(mode, actor, name = 'Admin') {
  const now = Date.now();
  return {
    mode,
    access: createAccess(actor, name),
    deploymentId: '0b6f3c1e-5a2d-4e8f-9c71-3d2a6b8e4f10',
    releases: new Map(
      SERVICES.map(([id, , installed, available, previous]) => [
        id,
        {
          installed: image(id, installed),
          available: image(
            id,
            mode === 'fresh-install' ? installed : (available ?? installed),
          ),
          previous: previous ? image(id, previous) : null,
        },
      ]),
    ),
    previews: new Map(),
    history: [
      {
        at_unix_ms: now - 26 * 3600_000,
        actor_id: actor,
        service_id: 'inventory',
        operation: 'update',
        change: {
          from: image('inventory', '1f4d2b8'),
          to: image('inventory', '5e8a1c6'),
        },
        outcome: 'updated',
      },
      {
        at_unix_ms: now - 50 * 3600_000,
        actor_id: '2f9d4c6a-8b1e-4d3f-a5c7-9e0b1d2f3a4c',
        service_id: 'sales',
        operation: 'restart',
        outcome: 'restarted',
      },
    ],
  };
}

function observed(body) {
  const now = Date.now();
  return {
    observed_at_unix_ms: now,
    expires_at_unix_ms: now + 15_000,
    ...body,
  };
}

function readiness(state, id) {
  return state.mode === 'unavailable' && id === 'manufacturing'
    ? 'unready'
    : 'ready';
}

// Keep the same observation window while paging through the synthetic log.
function diagnosticPage(query, service, respond) {
  const now = Date.now();
  const cursor = query.get('cursor');
  const match = /^(earlier|latest|end)_(\d{13})$/.exec(cursor ?? '');
  if (cursor && !match) return respond(410);
  const through = match ? Number(match[2]) : now;
  const earlier = match?.[1] === 'earlier';
  const end = match?.[1] === 'end';
  const events = service
    ? [
        ['info', 'service_ready'],
        ['debug', 'worker_started'],
        ['info', 'job_started'],
        ['warning', 'delivery_delayed'],
        ['error', 'job_failed'],
        ['info', 'retry_started'],
        ['info', 'job_completed'],
        ['warning', 'queue_backlog'],
      ]
    : [
        ['info', 'manufacturing_listening', 'manufacturing'],
        ['warning', 'relay_delivery_delayed', 'article-relay'],
        ['info', 'relay_connected', 'article-relay'],
        ['error', 'plan_read_unavailable', 'manufacturing'],
      ];
  const records = (end ? [] : earlier ? events.slice(0, 2) : events).map(
    ([severity, code, source], index) => ({
      observed_at_unix_ms: through - ((earlier ? 16 : 8) - index) * 10000,
      severity,
      code,
      ...(service
        ? {
            replica: 1,
            correlation_id:
              index >= 2 && index <= 6
                ? 'bfe38956-629a-4a81-b18b-e6b36e3e208d'
                : null,
          }
        : { service: source }),
    }),
  );
  const page = {
    records,
    before_cursor: earlier ? null : `${end ? 'latest' : 'earlier'}_${through}`,
    after_cursor: `${earlier ? 'latest' : 'end'}_${through}`,
    gap_before: earlier && !!service,
  };
  return respond(200, {
    state: 'available',
    page,
    ...(service && {
      id: service,
      gap: null,
      expires_at_unix_ms: now + 120000,
      started_at_unix_ms: through - 160000,
      through_unix_ms: through,
    }),
  });
}

/** Answers platform administration requests; undefined when not one. */
export async function simulateAdministration(
  { method, path, query, json, respond, actor, tenant, organization, people },
  state,
) {
  const get = method === 'GET';
  const post = method === 'POST';
  if (get && path === '/v2/admin/diagnostic-logs') {
    const id = query.get('service');
    if (!SERVICES.some(([service]) => service === id)) return respond(404);
    return diagnosticPage(query, id, respond);
  }
  if (get && path === '/v1/admin/diagnostic-logs')
    return diagnosticPage(query, null, respond);
  if (/^\/v1\/admin\/(?:users|roles|permissions)(?:\/|$)/.test(path)) {
    if (!tenant || !organization) return respond(400, problem(400, 'Scope'));
    return simulateAccess({ method, path, json, respond }, state.access);
  }
  if (get && path === '/v1/admin/runtime') {
    const now = Date.now();
    return respond(200, {
      state: 'fresh',
      observed_at_unix_ms: now,
      expires_at_unix_ms: now + 15_000,
      services: {
        'master-data': 'present_running',
        manufacturing: 'present_running',
        'article-relay': 'present_running',
      },
    });
  }
  if (get && path === '/v1/admin/identity/users')
    return respond(200, {
      items: [...people]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([actor_id, display_name, status, permissions]) => ({
          actor_id,
          display_name,
          account_status: status,
          permissions,
        })),
      next_after: null,
    });
  if (get && path === '/v1/admin/identity/organizations')
    return respond(200, {
      items: [
        {
          tenant_id: tenant,
          organization_id: organization,
          tenant_name: 'NovaMotion International Drives GmbH',
          organization_name: 'Assembly and Distribution',
        },
      ],
      next_after: null,
    });
  if (get && path === '/v1/admin/application-health')
    return respond(
      200,
      observed({
        application_checks: [
          ...['master-data', 'manufacturing'].map((service) => ({
            service,
            readiness: readiness(state, service),
          })),
          { service: 'jetstream', readiness: 'ready' },
        ],
        jetstream: {
          stream: { messages: 18342, bytes: 24117760 },
          consumer: { pending: 0, ack_pending: 0, redelivered: 0 },
          pipeline_consumers: {
            inventory_sales: { pending: 0, ack_pending: 0, redelivered: 0 },
            procurement_material_plans: {
              pending: 2,
              ack_pending: 0,
              redelivered: 0,
            },
          },
        },
        article_relay_heartbeat: {
          state: 'fresh',
          interval_seconds: 15,
          instance_id: 'relay-1',
          age_seconds: 4,
        },
      }),
    );
  if (get && path === '/v1/admin/services')
    return respond(
      200,
      observed({
        services: SERVICES.map(([id, name]) => ({
          id,
          display_name: name,
          readiness: readiness(state, id),
          version: '0.9.0',
        })),
      }),
    );
  if (get && path === '/v1/admin/databases')
    return respond(
      200,
      observed({
        server: { readiness: 'ready', version: '8.0.4' },
        databases: [
          {
            name: 'erp4us_master_data',
            owner_service: 'master-data',
            storage_bytes: 41_943_040,
            collections: [
              ['articles', 1284, 9_830_400],
              ['partners', 212, 819_200],
              ['outbox', 18, 65_536],
            ].map(([name, documents, bytes]) => ({
              name,
              state: 'observed',
              stats: {
                documents,
                data_bytes: bytes,
                storage_bytes: bytes,
                index_bytes: Math.round(bytes / 4),
              },
              indexes: [{}, {}],
            })),
          },
        ],
      }),
    );
  if (get && path === '/v1/admin/nats')
    return respond(
      200,
      observed({
        server: { state: 'reachable', observer_connection: 'connected' },
        jetstream: {
          readiness: 'ready',
          account_storage: { memory_bytes: 0, file_bytes: 24_117_760 },
          stream: {
            name: 'ERP4US_EVENTS',
            metrics: {
              messages: 18342,
              bytes: 24_117_760,
              max_bytes: 1_073_741_824,
            },
          },
          consumers: ['inventory-sales', 'procurement-material-plans'].map(
            (name) => ({
              name,
              metrics: { pending: 0, ack_pending: 0, redelivered: 0 },
            }),
          ),
        },
      }),
    );
  if (post && path === '/v1/admin/maintenance') {
    const body = await json();
    if (body?.deployment_id !== state.deploymentId || tenant || organization)
      return respond(403, { reason: 'target_denied' });
    if (body.on === true && body.reason?.trim() && !state.maintenance)
      state.maintenance = {
        on: true,
        reason: body.reason,
        revision: randomUUID(),
      };
    else if (
      body.on === false &&
      state.maintenance?.revision === body.revision &&
      body.revision
    )
      delete state.maintenance;
    else return respond(409, { reason: 'state_changed' });
    return respond(200, { on: body.on });
  }
  if (get && path === '/v1/admin/service-releases') {
    if (state.mode === 'host-agent-missing')
      return respond(503, {
        state: 'not_started',
        reason: 'host_unavailable',
      });
    return respond(200, {
      deployment_id: state.deploymentId,
      services: [...state.releases].map(([service_id, release]) => ({
        service_id,
        installed: release.installed,
        available: release.available,
        previous: release.previous,
        update_available: release.available !== release.installed,
        differs_from_release: release.previous !== null,
      })),
      history: state.history,
      ...releaseFields,
      ...(state.release
        ? { release: state.release, available_release: null }
        : {}),
    });
  }
  // The whole installation to the newer release (erp4us#736).
  if (post && path === '/v1/admin/release-updates:preview') {
    if (state.mode === 'host-agent-missing')
      return respond(503, { state: 'not_started', reason: 'host_unavailable' });
    const body = await json();
    if (
      body?.deployment_id !== state.deploymentId ||
      state.release ||
      body?.release !== releaseFields.available_release
    )
      return respond(409, { state: 'not_started', reason: 'no_change' });
    const id = randomUUID();
    state.previews.set(id, { release: body.release });
    return respond(200, {
      preview_id: id,
      deployment_id: state.deploymentId,
      release: body.release,
      expires_at_unix_ms: Date.now() + 60_000,
      plan: {
        from: releaseFields.release,
        to: body.release,
        images: ['sales', 'ui'],
        configuration_changed: false,
        erpctl_changed: true,
      },
    });
  }
  if (post && path === '/v1/admin/release-updates:execute') {
    const body = await json();
    const pending = state.previews.get(body?.preview_id);
    if (!pending?.release || body?.confirm_update !== true)
      return respond(410, { state: 'not_started', reason: 'preview_gone' });
    await new Promise((resolve) => setTimeout(resolve, 3000));
    state.release = pending.release;
    state.previews.delete(body.preview_id);
    state.history.unshift({
      at_unix_ms: Date.now(),
      actor_id: actor,
      service_id: 'stack',
      operation: 'release_update',
      outcome: 'updated',
    });
    return respond(200, { state: 'updated', reason: 'update_verified' });
  }
  const preview = /^\/v1\/admin\/service-(updates|restarts):preview$/.exec(
    path,
  );
  if (post && preview) {
    if (state.mode === 'host-agent-missing')
      return respond(503, { state: 'not_started', reason: 'host_unavailable' });
    const body = await json();
    const restart = preview[1] === 'restarts';
    const release = state.releases.get(body?.service_id);
    if (body?.deployment_id !== state.deploymentId || !release)
      return respond(403, { state: 'not_started', reason: 'target_denied' });
    const operation = restart ? undefined : body.operation;
    const to =
      operation === 'update'
        ? release.available
        : operation === 'rollback'
          ? release.previous
          : null;
    if (!restart && (!to || to === release.installed))
      return respond(409, { state: 'not_started', reason: 'no_change' });
    const id = randomUUID();
    const target = {
      deployment_id: state.deploymentId,
      service_id: body.service_id,
      ...(operation ? { operation } : {}),
    };
    state.previews.set(id, { target, to, from: release.installed });
    return respond(200, {
      preview_id: id,
      target,
      snapshot: {
        revision: randomUUID(),
        state: 'running',
        ...(to ? { change: { from: release.installed, to } } : {}),
      },
      expires_at_unix_ms: Date.now() + 60_000,
    });
  }
  const execute = /^\/v1\/admin\/service-(updates|restarts):execute$/.exec(
    path,
  );
  if (post && execute) {
    const body = await json();
    const pending = state.previews.get(body?.preview_id);
    if (!pending)
      return respond(410, { state: 'not_started', reason: 'preview_gone' });
    if (pending.outcome) return respond(pending.status, pending.outcome);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const release = state.releases.get(pending.target.service_id);
    const operation = pending.target.operation ?? 'restart';
    let status = 200;
    let outcome;
    if (operation === 'restart')
      outcome = { state: 'restarted', reason: 'restart_verified' };
    else if (pending.target.service_id === 'manufacturing') {
      // The synthetic manufacturing image does not start: rolled back.
      status = 503;
      outcome = { state: 'rolled_back', reason: 'rolled_back' };
    } else {
      release.previous = release.installed;
      release.installed = pending.to;
      outcome = { state: 'updated', reason: 'update_verified' };
    }
    pending.status = status;
    pending.outcome = outcome;
    state.history.unshift({
      at_unix_ms: Date.now(),
      actor_id: actor,
      service_id: pending.target.service_id,
      operation,
      ...(pending.to ? { change: { from: pending.from, to: pending.to } } : {}),
      outcome: outcome.state,
    });
    return respond(status, outcome);
  }
  return undefined;
}
