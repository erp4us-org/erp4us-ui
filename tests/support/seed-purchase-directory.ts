import { execFileSync } from 'node:child_process';

const fixtureId = (kind: number, row: number) =>
  `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(row).padStart(12, '0')}`;

export const firstPurchaseNumber = 'PO-00000001';
export const historicalPurchaseId = fixtureId(5, 11);
export const directorySku = 'NM-1000';

// Seed saved v1 snapshots in the disposable Procurement database. Historical
// rows cannot be produced through the current issuance endpoint. This fixture
// tests the real read contract, not issuance, approvals or receipt posting.
export function seedPurchaseDirectory(
  tenant: string,
  organization: string,
  supplier: { id: string; code: string; name: string },
) {
  const timestamp = { $date: '2026-03-20T09:46:40Z' };
  const currency = 'EUR';
  const total = '48.00';
  const documents = Array.from({ length: 11 }, (_, index) => {
    const row = index + 1;
    const plan = fixtureId(1, row);
    const proposal = fixtureId(2, row);
    const line = {
      sku: directorySku,
      unit: 'EA',
      pieces: '12',
      revision: 'A',
      unit_price: '4.00',
      line_total: total,
    };
    return {
      _id: { tenantId: tenant, organizationId: organization, planId: plan },
      schemaVersion: 1,
      batch: {
        batch_id: fixtureId(3, row),
        origin: {
          intent: {
            command_id: fixtureId(4, row),
            terms_revision: 1,
            policy_id: fixtureId(10, 1),
            policy_revision: 1,
          },
          actor_id: fixtureId(11, 1),
          issued_at: timestamp,
        },
        proposal_id: proposal,
        plan_id: plan,
        source_order_id: fixtureId(6, row),
        source_line_id: fixtureId(7, row),
        currency,
        total,
        orders: [
          {
            order_id: fixtureId(5, row),
            ...(row < 11
              ? { purchase_order_number: `PO-${String(row).padStart(8, '0')}` }
              : {}),
            supplier,
            total,
            lines: [{ line_id: fixtureId(8, row), ...line }],
          },
        ],
      },
      approvedTerms: {
        commandId: fixtureId(9, row),
        expectedRevision: 0,
        actorId: fixtureId(11, 2),
        savedAt: timestamp,
        schemaVersion: 1,
        terms: {
          proposal_id: proposal,
          plan_id: plan,
          status: 'draft',
          revision: 1,
          currency,
          lines: [{ ...line, supplier }],
          total,
        },
      },
      approvalDecisions: [],
    };
  });
  execFileSync(
    'docker',
    [
      'compose',
      'run',
      '--rm',
      '--no-deps',
      '-T',
      '--entrypoint',
      'mongosh',
      'procurement-db-init',
      '--nodb',
      '--quiet',
      '--file',
      '/dev/stdin',
    ],
    {
      cwd: '..',
      stdio: ['pipe', 'ignore', 'ignore'],
      input: `
      const password = encodeURIComponent(process.env.DEV_PROCUREMENT_MONGO_PASSWORD);
      const store = new Mongo('mongodb://procurement_app:' + password +
        '@mongo:27017/procurement?replicaSet=erp4us').getDB('procurement');
      const snapshots = EJSON.parse(${JSON.stringify(JSON.stringify(documents))});
      const result = store.issued_purchase_batches.bulkWrite(snapshots.map((snapshot) => ({
        replaceOne: { filter: { _id: snapshot._id }, replacement: snapshot, upsert: true }
      })));
      if (result.upsertedCount + result.matchedCount !== snapshots.length) quit(1);
    `,
      timeout: 30000,
    },
  );
}
