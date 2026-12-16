import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  kanbanActions,
  reviewKanbanSetup,
  selectKanbanSnapshots,
} from './support/kanban';
import {
  openWorkspaceAccess,
  selectNovaMotion,
} from './support/workspace-preferences';

test('real API: managed Kanban retains holds and reads one posted refill after a lost reply', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_WAREHOUSE_E2E !== '1',
    'Requires the pinned Inventory and MongoDB development lane.',
  );
  test.setTimeout(150_000);
  const fixture = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
from uuid import uuid4
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
from inventory_order_admission import seed_warehouse
suffix = uuid4().hex[:8].upper()
source_code, dest_code = [f"A-KANBAN-{side}-{suffix}" for side in ("FROM", "TO")]
source_bins, source = seed_warehouse(source_code, [("BULK", 1800)])
dest_bins, dest = seed_warehouse(dest_code, [("LINE", 1)], "NM-2000")
print(json.dumps(dict(tenant=TENANT, organization=ORGANIZATION, otherOrganization=OTHER_ORGANIZATION,
    operator=token(subject="synthetic-ui-warehouse-steward"), reader=token(subject="synthetic-ui-warehouse-reader"),
    sourceCode=source_code, destCode=dest_code, source=source["warehouse_id"],
    destination=dest["warehouse_id"], sourceRevision=source["expected_warehouse_revision"],
    sourceBin=source_bins["BULK"], destinationBin=dest_bins["LINE"])))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 60_000 },
    ),
  ) as {
    tenant: string;
    organization: string;
    otherOrganization: string;
    operator: string;
    reader: string;
    sourceCode: string;
    destCode: string;
    source: string;
    destination: string;
    sourceRevision: number;
    sourceBin: string;
    destinationBin: string;
  };
  const headers = {
    Authorization: `Bearer ${fixture.operator}`,
    'X-Erp4us-Tenant': fixture.tenant,
    'X-Erp4us-Organization': fixture.organization,
  };
  const source = `/v1/inventory/warehouses/${fixture.source}`;
  const destination = `/v1/inventory/warehouses/${fixture.destination}`;
  const stock = (warehouse: string, bin: string) =>
    `${warehouse}/stock?sku=NM-1000&revision=A&location_id=${bin}`;
  const hold = await page.request.post(`${source}/stock-reservations`, {
    headers,
    data: {
      reservation_id: randomUUID(),
      location_id: fixture.sourceBin,
      expected_revision: fixture.sourceRevision,
      sku: 'NM-1000',
      revision: 'A',
      quantity: '200',
      business_reference: 'Live refill comparison hold',
    },
  });
  expect(hold.status()).toBe(201);
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(fixture.operator);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectNovaMotion(page.getByLabel('Company and organization'));
  const { main, action } = kanbanActions(page);
  await page.getByRole('link', { name: 'Warehouses', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Kanban replenishment', exact: true })
    .click();
  await reviewKanbanSetup(
    page,
    'NM-1000',
    {
      warehouse: `${fixture.sourceCode} · ${fixture.sourceCode}`,
      bin: 'BULK · BULK',
    },
    {
      warehouse: `${fixture.destCode} · ${fixture.destCode}`,
      bin: 'LINE · LINE',
    },
  );
  await action('Save reviewed point').click();
  await expect(
    main.getByRole('heading', { name: 'Replenishment point · NM-1000' }),
  ).toBeVisible();
  await action('Review empty-container signal').click();
  await action('Signal empty container').click();
  await expect(
    main.getByRole('heading', { name: 'Replenishment request · NM-1000' }),
  ).toBeVisible();
  const requestId = new URL(page.url()).pathname.split('/').at(-1);
  const exact = `/v1/inventory/kanban/requests/${requestId}`;
  expect(
    (
      await page.request.get(exact, {
        headers: {
          ...headers,
          'X-Erp4us-Organization': fixture.otherOrganization,
        },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.put(`${exact}/fulfillment`, {
        headers: { ...headers, Authorization: `Bearer ${fixture.reader}` },
        data: {
          source_snapshot: { warehouse_revision: 1, stock_revision: 0 },
          destination_snapshot: { warehouse_revision: 1, stock_revision: 0 },
        },
      })
    ).status(),
  ).toBe(403);
  expect(
    await (
      await page.request.get(stock(source, fixture.sourceBin), { headers })
    ).json(),
  ).toMatchObject({
    total: { physical: '1800', reserved: '200', available: '1600' },
  });
  await action('Review current bin snapshots').click();
  await expect(
    main.getByText('No balance is recorded', { exact: false }),
  ).toBeVisible();
  await selectKanbanSnapshots(main);
  const writes: unknown[] = [];
  await page.route(`**${exact}/fulfillment`, async (route) => {
    writes.push(route.request().postDataJSON() as unknown);
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    await route.abort();
  });
  await action('Post reviewed refill').click();
  await expect(action('Check owner readback')).toBeVisible();
  await action('Check owner readback').click();
  await expect(
    main.getByText('Inventory confirmed the reviewed decision.'),
  ).toBeVisible();
  expect(writes).toHaveLength(1);
  await expect(
    main
      .getByRole('region', { name: 'Recorded movement' })
      .getByText('1000 EA', { exact: true }),
  ).toBeVisible();
  const balances = main.getByRole('region', { name: 'Current bin stock' });
  for (const quantity of ['800 EA', '200 EA', '600 EA'])
    await expect(balances.getByText(quantity, { exact: true })).toBeVisible();
  const readback = await page.request.get(exact, { headers });
  expect(readback.status()).toBe(200);
  const saved = (await readback.json()) as {
    status: string;
    completion: { movement_id: string };
  };
  expect(saved.status).toBe('completed');
  expect(
    await (
      await page.request.get(stock(destination, fixture.destinationBin), {
        headers,
      })
    ).json(),
  ).toMatchObject({
    total: { physical: '1000', reserved: '0', available: '1000' },
  });
  for (const [warehouse, delta] of [
    [source, '-1000'],
    [destination, '1000'],
  ]) {
    const journal = await page.request.get(`${warehouse}/stock-movements`, {
      headers,
    });
    expect(journal.status()).toBe(200);
    const { rows } = (await journal.json()) as {
      rows: {
        warehouse_delta: string;
        quantity: string;
        references: { business_reference?: string; movement_id?: string };
      }[];
    };
    const matching = rows.filter(
      (row) => row.references.business_reference === `kanban:${requestId}`,
    );
    expect(matching).toHaveLength(1);
    expect(matching[0]).toMatchObject({
      quantity: '1000',
      warehouse_delta: delta,
      references: { movement_id: saved.completion.movement_id },
    });
  }
});
