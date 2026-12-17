import { expect, test } from '@playwright/test';
import {
  closeWorkspaceSearch,
  openWorkspaceSearch,
  workspaceSearchDialog,
} from './support/workspace-search';

test('mock profile: weekly ranking only breaks ties after opt-in and off clears it', async ({
  page,
  baseURL,
}) => {
  test.skip(
    process.env.ERP4US_STOCK_RUN_MOCK_E2E !== '1',
    'Run with npm run start:mock.',
  );
  if (!baseURL) throw new Error('Expected the loopback mock');
  const writes: unknown[] = [];
  const path = '/v1/workspace/search-ranking';
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.startsWith(path) &&
      request.method() !== 'GET'
    )
      writes.push(request.postDataJSON());
  });
  await page.goto('/__mock');
  await page
    .getByRole('combobox', { name: 'Scenario', exact: true })
    .selectOption('normal');
  await page.getByRole('button', { name: 'Apply and reset' }).click();
  await page.goto('/local-access');
  const home = page.getByRole('link', { name: 'erp4us', exact: true });
  const modules = page.getByRole('navigation', { name: 'Modules' });
  const start = page.locator('.search-home-input');
  await expect(start).toBeVisible();
  for (const name of [
    'Master data',
    'Purchase orders',
    'Master data',
    'Purchase orders',
  ]) {
    await modules.getByRole('link', { name, exact: true }).click();
    await expect(start).toBeHidden();
    await home.click();
    await expect(start).toBeVisible();
  }
  const frequent = workspaceSearchDialog(page)
    .getByRole('listbox', { name: 'Frequently used' })
    .getByRole('option');
  await openWorkspaceSearch(page);
  await expect(frequent).toHaveCount(2);
  await expect(frequent.first()).toContainText('Articles');
  await closeWorkspaceSearch(page);
  const account = page.getByRole('button', { name: /Personal settings/ });
  await account.click();
  const schedule = page.getByLabel('Reorder search suggestions with AI');
  await expect(schedule).toHaveValue('off');
  await schedule.selectOption('weekly');
  expect(writes).toEqual([]);
  const save = page.getByRole('button', { name: 'Save schedule' });
  await save.click();
  await expect(page.getByText(/Local order until/)).toBeVisible();
  await page.keyboard.press('Escape');
  await openWorkspaceSearch(page);
  const recorded = page.waitForResponse((response) =>
    response.url().endsWith(`${path}/selections`),
  );
  await workspaceSearchDialog(page)
    .getByRole('option', { name: /awaiting supplier confirmation/i })
    .click();
  expect((await recorded).status()).toBe(204);
  await home.click();
  await expect(start).toBeVisible();
  expect(writes).toEqual([
    { expected_revision: 0, cadence: 'weekly' },
    { revision: 1, key: 'k04' },
  ]);
  const advance = async () => {
    const response = await page.request.post('/__mock', {
      headers: { Origin: baseURL },
      form: { advance: 'day' },
    });
    expect(response.ok()).toBeTruthy();
  };
  for (let day = 0; day < 6; day++) await advance();
  const read = () =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith(path) && response.request().method() === 'GET',
    );
  const before = read();
  await openWorkspaceSearch(page);
  expect(await (await before).json()).toMatchObject({
    state: 'pending',
    weights: [],
  });
  await expect(frequent.first()).toContainText('Articles');
  await closeWorkspaceSearch(page);
  await advance();
  await openWorkspaceSearch(page);
  await expect(frequent.first()).toContainText('Purchase orders');
  await closeWorkspaceSearch(page);
  await account.click();
  await schedule.selectOption('off');
  await save.click();
  await expect(save).toBeHidden();
  await page.keyboard.press('Escape');
  await openWorkspaceSearch(page);
  await expect(frequent.first()).toContainText('Articles');
  expect(writes.slice(2)).toEqual([{ expected_revision: 1, cadence: 'off' }]);
});

test('mock profile: daily preferences are scoped and a conflicting save or invalid response needs a new read', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_STOCK_RUN_MOCK_E2E !== '1',
    'Run with npm run start:mock.',
  );
  await page.goto('/__mock');
  await page
    .getByRole('combobox', { name: 'Scenario', exact: true })
    .selectOption('normal');
  await page.getByRole('button', { name: 'Apply and reset' }).click();
  await page.goto('/local-access');
  const account = page.getByRole('button', { name: /Personal settings/ });
  const schedule = page.getByLabel('Reorder search suggestions with AI');
  const scope = page.getByLabel('Company and organization');
  await expect(page.locator('.search-home-input')).toBeVisible();
  await account.click();
  await schedule.selectOption('daily');
  const save = page.getByRole('button', { name: 'Save schedule' });
  await save.click();
  await expect(page.getByText(/Local order until/)).toBeVisible();
  await page.keyboard.press('Escape');
  await scope.selectOption({ index: 1 });
  await account.click();
  await expect(schedule).toHaveValue('off');
  await page.keyboard.press('Escape');
  await scope.selectOption({ index: 0 });
  await account.click();
  await expect(schedule).toHaveValue('daily');
  const path = '**/v1/workspace/search-ranking';
  await page.route(path, (route) => route.fulfill({ status: 409 }), {
    times: 1,
  });
  await schedule.selectOption('weekly');
  await save.click();
  await expect(page.getByText(/schedule changed elsewhere/)).toBeVisible();
  await page.route(
    path,
    (route) =>
      route.fulfill({
        json: {
          revision: 1,
          cadence: 'weekly',
          state: 'ready',
          weights: [{ key: 'k01', weight: 104 }],
        },
      }),
    { times: 1 },
  );
  const retry = page.getByRole('button', { name: 'Reload schedule' });
  await retry.click();
  await expect(
    page.getByText(/Could not verify the search schedule/),
  ).toBeVisible();
  await page.route(path, (route) => route.fulfill({ status: 403 }), {
    times: 1,
  });
  await retry.click();
  await expect(
    page.getByText(/Check your access to search settings/),
  ).toBeVisible();
  await retry.click();
  await expect(schedule).toHaveValue('daily');
});
