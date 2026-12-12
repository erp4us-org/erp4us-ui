import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

const warehouse = '49e7372b-0b8d-4363-b610-99ce38348825';
const owner = `/v1/inventory/warehouses/${warehouse}`;

async function signIn(page: Page, bearer: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await page
    .getByLabel('Company and organization')
    .selectOption({ label: 'NovaMotion' });
}

test('real API: adopt a warehouse, revise its layout, and move and reverse stock with Inventory readback', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_WAREHOUSE_E2E !== '1',
    'Requires the pinned Inventory and MongoDB development lane.',
  );
  test.setTimeout(120_000);
  const { steward, reader, tenant, organization, otherOrganization } =
    JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
print(json.dumps(dict(steward=token(subject="synthetic-ui-warehouse-steward"),
                      reader=token(subject="synthetic-ui-warehouse-reader"),
                      tenant=TENANT, organization=ORGANIZATION, otherOrganization=OTHER_ORGANIZATION)))
`,
        ],
        { cwd: '..', encoding: 'utf8', timeout: 20_000 },
      ),
    ) as {
      steward: string;
      reader: string;
      tenant: string;
      organization: string;
      otherOrganization: string;
    };
  const headers = {
    Authorization: `Bearer ${steward}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  const code = `UI-${randomUUID().slice(0, 8).toUpperCase()}`;
  const bookmark = `/warehouses/${warehouse}?tenant=${tenant}&organization=${organization}`;
  const main = page.getByRole('main');
  const locations = main
    .getByRole('region', { name: 'Layout and locations' })
    .getByRole('listitem');
  const action = (name: string) =>
    main.getByRole('button', { name, exact: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await signIn(page, steward);
  await page.getByRole('link', { name: 'Warehouses', exact: true }).click();
  async function createWarehouse(
    warehouseCode: string,
    name: string,
    adopt?: string,
  ) {
    await action('Create or adopt warehouse').click();
    await main
      .getByRole('textbox', { name: 'Code', exact: true })
      .fill(warehouseCode);
    await main.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    if (adopt)
      await main.getByLabel('Existing warehouse UUID (optional)').fill(adopt);
    await action('Save layout change').click();
    await expect(
      main.getByText(
        'Inventory saved the layout change and returned it on readback.',
      ),
    ).toBeVisible();
    await expect(
      main.getByRole('link', { name: `${name} · ${warehouseCode}` }),
    ).toBeVisible();
  }
  await createWarehouse(`${code}-EMPTY`, 'Empty service warehouse');
  await createWarehouse(code, 'NovaMotion inbound', warehouse);
  await main
    .getByRole('searchbox', { name: 'Filter this page by name or code' })
    .fill('inbound');
  await main
    .getByRole('link', { name: `NovaMotion inbound · ${code}` })
    .click();
  await expect(page).toHaveURL(bookmark);
  await expect(
    main.getByText('Linked to existing Inventory warehouse', { exact: false }),
  ).toBeVisible();
  await expect(main.getByText('General', { exact: true })).toBeVisible();
  async function createBin(binCode: string, name: string) {
    await action('Add location').click();
    await main
      .getByRole('textbox', { name: 'Code', exact: true })
      .fill(binCode);
    await main.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await main
      .getByLabel('Parent location')
      .selectOption({ label: 'GENERAL · General' });
    await action('Save layout change').click();
    await expect(
      locations.filter({ hasText: `GENERAL / ${binCode}` }),
    ).toBeVisible();
  }
  await createBin('BIN-1', 'Receiving bin');
  await createBin('BIN-2', 'Inspection bin');
  await action('Edit location: BIN-2').click();
  await main.getByLabel('Parent location').selectOption({
    label: 'GENERAL / BIN-1 · Receiving bin',
  });
  await action('Save layout change').click();
  await expect(
    locations.filter({ hasText: 'GENERAL / BIN-1 / BIN-2' }),
  ).toBeVisible();
  await action('Edit warehouse').click();
  const external = await page.request.put(owner, {
    headers,
    data: {
      expected_revision: 4,
      name: 'NovaMotion main warehouse',
      active: true,
    },
  });
  expect(external.status()).toBe(200);
  await main
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('Stale proposal');
  await action('Save layout change').click();
  await expect(main.getByText(/Inventory reported a conflict/)).toBeVisible();
  await expect(
    main.getByRole('heading', { name: 'NovaMotion main warehouse' }),
  ).toBeVisible();
  await expect(
    main.getByText('Layout revision 5', { exact: false }),
  ).toBeVisible();

  const stock = main.getByRole('region', { name: 'Recorded stock' });
  const location = stock.getByRole('combobox', {
    name: 'Location',
    exact: true,
  });
  const readStock = stock.getByRole('button', { name: 'Read stock' });
  await stock.getByLabel('Exact item SKU', { exact: true }).fill('NM-PROFILE');
  await expect(location).toBeVisible();
  await location.selectOption({ label: 'GENERAL / BIN-1 · Receiving bin' });
  await readStock.click();
  await expect(
    stock.getByText(/No balance evidence for this selection/),
  ).toBeVisible();
  await location.selectOption('');
  await readStock.click();
  const balances = stock.getByRole('table', { name: 'Recorded stock · EA' });
  const movementType = stock.getByRole('combobox', {
    name: 'Movement type',
    exact: true,
  });
  const from = stock.getByRole('combobox', { name: 'From', exact: true });
  const to = stock.getByRole('combobox', { name: 'To', exact: true });
  await expect(
    balances.getByRole('row', { name: 'Unlocated warehouse pool 20 0 20' }),
  ).toBeVisible();
  const journal = main.getByRole('region', { name: 'Movement journal' });
  await expect(
    journal.getByRole('heading', { name: 'Opening balance · 20 EA' }).first(),
  ).toBeVisible();

  // Lose only the browser's acknowledgement, after the real owner commits.
  const payloads: unknown[] = [];
  await page.route(`**${owner}/stock-placements`, async (route) => {
    payloads.push(route.request().postDataJSON() as unknown);
    const response = await route.fetch();
    expect(response.status()).toBe(payloads.length === 1 ? 201 : 200);
    if (payloads.length === 1) await route.abort();
    else await route.fulfill({ response });
  });
  await to.selectOption({ label: 'GENERAL / BIN-1 · Receiving bin' });
  await main.getByLabel('Quantity (whole EA)').fill('3');
  await action('Review movement').click();
  expect(payloads).toHaveLength(0);
  await expect(
    main.getByRole('heading', { name: /Review movement/ }),
  ).toBeFocused();
  await action('Post reviewed movement').click();
  await expect(
    main.getByText(/Inventory did not confirm the posting/),
  ).toBeVisible();
  await action('Replay exact movement').click();
  await expect(
    main.getByText(/confirmed the original posting on exact replay/),
  ).toBeVisible();
  expect(payloads).toHaveLength(2);
  expect(payloads[1]).toEqual(payloads[0]);
  await page.unroute(`**${owner}/stock-placements`);
  await expect(
    balances.getByRole('row', { name: 'Unlocated warehouse pool 17 0 17' }),
  ).toBeVisible();
  await expect(
    balances.getByRole('row', { name: 'Warehouse total 20 0 20' }),
  ).toBeVisible();

  await movementType.selectOption('transfer');
  await from.selectOption({ label: 'GENERAL / BIN-1 · Receiving bin' });
  await to.selectOption({ label: 'GENERAL / BIN-1 / BIN-2 · Inspection bin' });
  await main.getByLabel('Quantity (whole EA)').fill('2');
  await main
    .getByLabel('Business reference', { exact: true })
    .fill('RELOCATE-14');
  await action('Review movement').click();
  await action('Post reviewed movement').click();
  const transfer = journal.getByRole('listitem').filter({
    has: page.getByRole('heading', {
      name: 'Transfer between locations · 2 EA',
    }),
  });
  await expect(transfer.getByText('RELOCATE-14')).toBeVisible();
  await expect(
    balances.getByRole('row', { name: 'BIN-2 · Inspection bin 2 0 2' }),
  ).toBeVisible();
  await balances.evaluate((table) => table.scrollIntoView({ block: 'center' }));
  await page.screenshot({
    path: testInfo.outputPath('catalog-warehouse-stock-desktop.png'),
  });

  await transfer.getByRole('button', { name: 'Prepare full reversal' }).click();
  await expect(main.getByLabel('Correction reason')).toBeFocused();
  await main.getByLabel('Correction reason').fill('Wrong inspection bin');
  await action('Review movement').click();
  await action('Post reviewed movement').click();
  await expect(journal.getByText('Wrong inspection bin')).toBeVisible();
  await expect(transfer.getByText('RELOCATE-14')).toBeVisible();
  await expect(
    balances.getByRole('row', { name: 'BIN-1 · Receiving bin 3 0 3' }),
  ).toBeVisible();
  await expect(
    balances.getByRole('row', { name: 'BIN-2 · Inspection bin 0 0 0' }),
  ).toBeVisible();
  await movementType.selectOption('return_to_pool');
  await from.selectOption({ label: 'GENERAL / BIN-1 · Receiving bin' });
  await main.getByLabel('Quantity (whole EA)').fill('3');
  await action('Review movement').click();
  await action('Post reviewed movement').click();
  await expect(
    balances.getByRole('row', { name: 'Unlocated warehouse pool 20 0 20' }),
  ).toBeVisible();

  const foreign = await page.request.get(owner, {
    headers: { ...headers, 'X-Erp4us-Organization': otherOrganization },
  });
  expect(foreign.status()).toBe(404);
  const denied = await page.request.put(owner, {
    headers: { ...headers, Authorization: `Bearer ${reader}` },
    data: { expected_revision: 5, name: 'Denied', active: true },
  });
  expect(denied.status()).toBe(403);

  await page.reload();
  await signIn(page, reader);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(bookmark);
  await expect(journal.getByText('Wrong inspection bin')).toBeVisible();
  await expect(action('Edit warehouse')).toHaveCount(0);
  await expect(action('Prepare full reversal')).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  await journal
    .getByRole('heading', { name: 'Movement journal', exact: true })
    .evaluate((heading) => heading.scrollIntoView());
  await page.screenshot({
    path: testInfo.outputPath('catalog-warehouse-journal-mobile.png'),
  });
});
