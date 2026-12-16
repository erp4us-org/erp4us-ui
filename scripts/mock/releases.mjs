// Synthetic release data for the footer's version panel (no real installation).
export const releasePath = '/release.json';

const release = '2026.12.15.2';
export const releaseBody = { release };

const commit = (digit) => digit.repeat(40);

/** The #307 fields of GET /v1/admin/service-releases. */
export const releaseFields = {
  release,
  available_release: '2026.12.16.1',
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
    ['inventory', '5', '2026-12-14T16:05:00Z'],
  ].map(([service, digit, built_at]) => ({
    service,
    commit: commit(digit),
    built_at,
  })),
};
