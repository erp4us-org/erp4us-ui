import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  openWorkspaceAccess,
  selectNovaMotion,
} from './support/workspace-preferences';
import { searchPage } from './support/workspace-search';

const warehouse = '49e7372b-0b8d-4363-b610-99ce38348825';
const owner = `/v1/inventory/warehouses/${warehouse}`;

async function signIn(page: Page, bearer: string) {
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectNovaMotion(page.getByLabel('Company and organization'));
}

test('real API: move, reserve, release and consume bin stock with Inventory readback', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_WAREHOUSE_E2E !== '1',
    'Requires the pinned Inventory and MongoDB development lane.',
  );
  test.setTimeout(150_000);
  const {
    steward,
    reader,
    catalogWriter,
    tenant,
    organization,
    otherOrganization,
  } = JSON.parse(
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
                      catalogWriter=token(),
                      tenant=TENANT, organization=ORGANIZATION, otherOrganization=OTHER_ORGANIZATION)))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    steward: string;
    reader: string;
    catalogWriter: string;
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
  const sku = 'NM-PROFILE';
  const registered = await page.request.post('/v1/articles:register', {
    headers: { ...headers, Authorization: `Bearer ${catalogWriter}` },
    data: { sku, name: 'Assembly profile for NovaMotion' },
  });
  expect([201, 409]).toContain(registered.status());
  const lookup = await page.request.post('/v1/articles:search-page', {
    headers,
    data: { query: sku, sort: 'relevance', limit: 20, after: null },
  });
  expect(lookup.status()).toBe(200);
  const { items } = (await lookup.json()) as {
    items: { sku: string; name: string }[];
  };
  const product = items.find((item) => item.sku === sku);
  if (!product)
    throw new Error('Article for the seeded Inventory SKU is missing');
  const articleName = product.name;
  const partialName = articleName.split(/\s+/)[0];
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
    if (adopt) {
      await main
        .getByText('Link an existing Inventory warehouse', { exact: true })
        .click();
      await main.getByLabel('Existing warehouse UUID (optional)').fill(adopt);
    }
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
  await searchPage(page, 'inbound');
  await main
    .getByRole('link', { name: `NovaMotion inbound · ${code}` })
    .click();
  await expect(page).toHaveURL(bookmark);
  const recordDetails = main.getByText('Warehouse record details', {
    exact: true,
  });
  await recordDetails.click();
  await expect(
    main.getByText('Linked to existing Inventory warehouse', { exact: false }),
  ).toBeVisible();
  await recordDetails.click();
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
  await recordDetails.click();
  await expect(
    recordDetails.locator('..').getByText('5', { exact: true }),
  ).toBeVisible();
  await recordDetails.click();

  const stock = main.getByRole('region', { name: 'Recorded stock' });
  const location = stock.getByRole('combobox', {
    name: 'Location',
    exact: true,
  });
  const readStock = stock.getByRole('button', { name: 'Read stock' });
  const located = main.getByRole('region', { name: 'Reserve stock in a bin' });
  async function chooseArticle(query: string) {
    await located.getByRole('searchbox').fill(query);
    await located.getByRole('button', { name: 'Find Articles' }).click();
    await located
      .getByRole('button', { name: `${articleName} · ${sku}`, exact: true })
      .click();
  }
  await chooseArticle(partialName);
  await located
    .getByRole('button', { name: 'Open stock and movements for this Article' })
    .click();
  await expect(
    stock.getByRole('heading', { name: 'Recorded stock' }),
  ).toBeFocused();
  await expect(stock.getByLabel('Exact item SKU', { exact: true })).toHaveValue(
    sku,
  );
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
  await expect(movementType).toBeHidden();
  await action('Prepare a stock movement').press('Enter');
  await expect(movementType).toBeVisible();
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

  // Return-to-pool and reversal above keep their own journal and command contract.
  await movementType.selectOption('put_away');
  await to.selectOption({ label: 'GENERAL / BIN-1 · Receiving bin' });
  await stock.getByLabel('Quantity (whole EA)').fill('3');
  await action('Review movement').click();
  await action('Post reviewed movement').click();
  await expect(
    balances.getByRole('row', { name: 'BIN-1 · Receiving bin 3 0 3' }),
  ).toBeVisible();

  const collection = `${owner}/stock-reservations`;
  async function reviewReservation(
    query: string,
    quantity: string,
    reference: string,
  ) {
    await chooseArticle(query);
    await located
      .getByRole('combobox', { name: 'Stock bin' })
      .selectOption({ label: 'BIN-1 · Receiving bin' });
    await located.getByRole('button', { name: 'Read bin stock' }).click();
    await located.getByLabel('Requested quantity (whole EA)').fill(quantity);
    await located.getByLabel('Business reference').fill(reference);
    await located
      .getByRole('button', { name: 'Review reservation' })
      .press('Enter');
    await expect(
      located.getByRole('heading', { name: 'Review reservation' }),
    ).toBeFocused();
  }

  const reservations: { reservation_id: string; location_id: string }[] = [];
  await page.route(`**${collection}`, async (route) => {
    reservations.push(route.request().postDataJSON());
    const response = await route.fetch();
    expect(response.status()).toBe(reservations.length === 1 ? 201 : 200);
    if (reservations.length === 1) await route.abort();
    else await route.fulfill({ response });
  });
  await reviewReservation(partialName, '5', 'PICK-14');
  expect(reservations).toHaveLength(0);
  await located
    .getByRole('button', { name: 'Submit reviewed reservation' })
    .click();
  await expect(
    located.getByText(
      'The result of the original decision is still unconfirmed.',
    ),
  ).toBeVisible();
  await located.getByRole('button', { name: 'Replay exact decision' }).click();
  await expect(
    located.getByText(/confirmed the original decision on exact replay/),
  ).toBeVisible();
  expect(reservations).toHaveLength(2);
  expect(reservations[1]).toEqual(reservations[0]);
  await page.unroute(`**${collection}`);
  const allocation = located.getByRole('region', {
    name: 'Recorded allocation',
  });
  await expect(allocation.getByText('Held at readback: 3 EA')).toBeVisible();
  await expect(allocation.getByText('2 EA', { exact: true })).toBeVisible();
  await allocation.getByRole('heading').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-warehouse-reservation-desktop.png'),
  });
  const savedLink = allocation.getByRole('link', {
    name: 'Open scoped commitment',
  });
  const reservationBookmark = await savedLink.getAttribute('href');
  const { reservation_id, location_id } = reservations[0];
  const commitment = `${collection}/${reservation_id}`;
  expect(reservationBookmark).toBe(
    `/warehouses/${warehouse}/reservations/${reservation_id}?tenant=${tenant}&organization=${organization}`,
  );
  await savedLink.click();

  const detail = main.getByRole('region', { name: 'Located stock commitment' });
  await expect(detail.getByText('PICK-14')).toBeVisible();
  const foreignCommitment = await page.request.get(commitment, {
    headers: { ...headers, 'X-Erp4us-Organization': otherOrganization },
  });
  expect(foreignCommitment.status()).toBe(404);
  const deniedRelease = await page.request.put(`${commitment}/settlement`, {
    headers: { ...headers, Authorization: `Bearer ${reader}` },
    data: { action: 'release', reason: 'Missing settlement grant' },
  });
  expect(deniedRelease.status()).toBe(403);
  await detail.getByLabel('Settlement reason').fill('Pick cancelled');
  await detail.getByRole('button', { name: 'Review release' }).click();
  await expect(
    detail.getByRole('heading', { name: 'Review release' }),
  ).toBeFocused();
  await detail
    .getByRole('button', { name: 'Submit reviewed settlement' })
    .click();
  await expect(detail.getByText('Released · 3 EA')).toBeVisible();
  const replayedRelease = await page.request.put(`${commitment}/settlement`, {
    headers,
    data: { action: 'release', reason: 'Pick cancelled' },
  });
  expect(replayedRelease.status()).toBe(200);
  expect(await replayedRelease.json()).toMatchObject({
    action: 'release',
    quantity: '3',
    physical_delta: '0',
  });
  const conflictingConsumption = await page.request.put(
    `${commitment}/settlement`,
    {
      headers,
      data: { action: 'consume', reason: 'Competing decision' },
    },
  );
  expect(conflictingConsumption.status()).toBe(409);
  await expect(
    detail.getByRole('button', { name: 'Review consumption' }),
  ).toHaveCount(0);
  const binStock = `${owner}/stock?sku=${sku}&location_id=${location_id}`;
  async function expectBin(
    physical: string,
    reserved: string,
    available: string,
  ) {
    const response = await page.request.get(binStock, { headers });
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      total: { physical, reserved, available },
    });
  }
  await expectBin('3', '0', '3');
  await main.getByRole('link', { name: 'Back to warehouse' }).click();
  await reviewReservation(sku, '2', 'PICK-15');
  await located
    .getByRole('button', { name: 'Submit reviewed reservation' })
    .click();
  await expect(allocation.getByText('Held at readback: 2 EA')).toBeVisible();
  await expect(allocation.getByText('0 EA', { exact: true })).toBeVisible();
  await expectBin('3', '2', '1');
  await allocation
    .getByLabel('Settlement reason')
    .fill('Issued to service bench');
  await allocation.getByRole('button', { name: 'Review consumption' }).click();
  await located
    .getByRole('button', { name: 'Submit reviewed settlement' })
    .click();
  await expect(allocation.getByText('Consumed · 2 EA')).toBeVisible();
  await expectBin('1', '0', '1');
  await allocation
    .getByRole('link', { name: 'Open scoped commitment' })
    .click();
  await expect(detail.getByText('Consumed · 2 EA')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await detail
    .getByRole('heading', { name: 'Recorded allocation' })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-warehouse-commitment-mobile.png'),
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await main.getByRole('link', { name: 'Back to warehouse' }).click();

  const foreign = await page.request.get(owner, {
    headers: { ...headers, 'X-Erp4us-Organization': otherOrganization },
  });
  expect(foreign.status()).toBe(404);
  const denied = await page.request.put(owner, {
    headers: { ...headers, Authorization: `Bearer ${reader}` },
    data: { expected_revision: 5, name: 'Denied', active: true },
  });
  expect(denied.status()).toBe(403);

  const sections = main.getByRole('navigation', { name: 'Warehouses' });
  const stockLink = sections.getByRole('link', { name: 'Recorded stock' });
  const journalLink = sections.getByRole('link', { name: 'Movement journal' });
  await stockLink.press('Enter');
  await expect(page).toHaveURL(`${bookmark}#warehouse-stock`);
  await journalLink.press('Enter');
  const journalBookmark = `${bookmark}#warehouse-journal`;
  await expect(page).toHaveURL(journalBookmark);
  await page.goBack();
  await expect(stockLink).toHaveAttribute('aria-current', 'location');
  await page.goForward();
  await expect(journalLink).toHaveAttribute('aria-current', 'location');

  await page.reload();
  await signIn(page, reader);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(journalBookmark);
  await expect(journalLink).toHaveAttribute('aria-current', 'location');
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
