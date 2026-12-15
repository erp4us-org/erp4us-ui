// Synthetic release data for the footer's version panel (no real installation).
export const releasePath = '/release.json';
export const releasesPath = '/v1/admin/service-releases';
export const releasesPermission = 'platform.services.read';

const release = '2026.12.15.2';
const commit = (digit) => digit.repeat(40);
const services = ['master-data', 'registry', 'documents', 'ui', 'sales'];

export function serviceReleases() {
  return {
    deployment_id: '5c3f1b9e-7d42-4a8e-9b61-0f2d6c8a4e17',
    release,
    available_release: '2026.12.16.1',
    services: services.map((service_id) => ({
      service_id,
      installed: `ghcr.io/example/${service_id}:${commit('a')}@sha256:${commit('b')}${commit('b').slice(0, 24)}`,
      available: null,
      previous: null,
      update_available: false,
      differs_from_release: service_id === 'sales',
    })),
    history: [],
    whats_new: [
      {
        release: '2026.12.16.1',
        changes: [
          {
            group: 'sales',
            text: 'Orders can cancel the open rest after a partial delivery.',
          },
          { group: 'ui', text: 'Lists remember their sort order.' },
        ],
      },
      { release, changes: [] },
    ],
    components: [
      { id: 'keycloak', version: '26.8.2' },
      { id: 'mongodb', version: '8.0.38' },
      { id: 'nats', version: '2.12.15' },
    ],
    builds: [
      ['diagnostics', '3', '2026-12-15T08:12:00Z'],
      ['master-data', '3', '2026-12-15T08:12:00Z'],
      ['registry', '3', '2026-12-15T08:12:00Z'],
      ['documents', '3', '2026-12-15T08:12:00Z'],
      ['sales', '7', '2026-12-16T10:40:00Z'],
    ].map(([service, digit, built_at]) => ({
      service,
      commit: commit(digit),
      built_at,
    })),
  };
}

export const releaseBody = { release };
