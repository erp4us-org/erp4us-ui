// Synthetic platform administration: Diagnostics reads, service releases and
// update/rollback/restart previews with confirmation. Platform principal
// only; no company selectors.
import { randomUUID } from 'node:crypto';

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

export function createAdministrationScenario(mode, actor) {
  const now = Date.now();
  return {
    mode,
    deploymentId: '0b6f3c1e-5a2d-4e8f-9c71-3d2a6b8e4f10',
    releases: new Map(
      SERVICES.map(([id, , installed, available, previous]) => [
        id,
        {
          installed: image(id, installed),
          available: image(id, available ?? installed),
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

/** Answers platform administration requests; undefined when not one. */
export async function simulateAdministration(
  { method, path, json, respond, actor, tenant, organization, people },
  state,
) {
  const get = method === 'GET';
  const post = method === 'POST';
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
    });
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
