import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import {
  recordStockRun,
  reviewStockPosting,
  reviewStockRun,
} from './support/stock-run';
import {
  openWorkspaceAccess,
  selectCompanyScope,
} from './support/workspace-preferences';

test('real API: record ten bars and caps, recover and post seven blanks, then stock seven shafts', async ({
  page,
  context,
}, testInfo) => {
  const backend = process.env.ERP4US_STOCK_RUN_BACKEND;
  test.skip(!backend, 'Requires the isolated Backend #605 owner lane.');
  test.setTimeout(150_000);
  const fixture = JSON.parse(
    execFileSync(
      'python3',
      [resolve('tests/support/stock-run-live.py'), 'seed'],
      {
        cwd: backend,
        encoding: 'utf8',
        timeout: 60_000,
      },
    ),
  ) as {
    tenant: string;
    organization: string;
    otherTenant: string;
    otherOrganization: string;
    supervisor: string;
    poster: string;
    warehouse: string;
    bin: string;
  };
  const scope = `tenant=${fixture.tenant}&organization=${fixture.organization}`;
  const poster = await context.newPage();
  const signIn = async (target: Page, token: string, path = '/') => {
    await target.goto(path);
    await openWorkspaceAccess(target);
    await target.getByLabel('Demo token').fill(token);
    await target.getByRole('button', { name: 'Use for this session' }).click();
    await selectCompanyScope(
      target.getByLabel('Company and organization'),
      fixture.tenant,
      fixture.organization,
    );
    if (path !== '/')
      await target
        .getByRole('link', { name: 'Return to the requested view' })
        .click();
  };
  await signIn(page, fixture.supervisor);
  const headers = {
    Authorization: `Bearer ${fixture.poster}`,
    'X-Erp4us-Tenant': fixture.tenant,
    'X-Erp4us-Organization': fixture.organization,
  };
  const warehouse = `/v1/inventory/warehouses/${fixture.warehouse}`;
  const stock = async (sku: string, revision?: string) => {
    const query = new URLSearchParams({ sku, location_id: fixture.bin });
    if (revision) query.set('revision', revision);
    const reply = await page.request.get(`${warehouse}/stock?${query}`, {
      headers,
    });
    expect(reply.status()).toBe(200);
    return ((await reply.json()) as { total: unknown }).total;
  };
  const totals = (count: string) => ({
    physical: count,
    available: count,
    reserved: '0',
  });
  const capture = (target: Page, label: string) =>
    captureDesignReference(
      target,
      testInfo,
      `stock-run-live-${label}`,
      `Source Workspace + real Manufacturing, Inventory and Master Data with disposable MongoDB and synthetic signed actors; Backend ${process.env.ERP4US_STOCK_RUN_BACKEND_SHA}`,
      process.env.GITHUB_SHA,
    );

  await page.getByRole('link', { name: 'Manufacturing', exact: true }).click();
  await page
    .getByRole('link', { name: 'Stockable production runs', exact: true })
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: 'BOM Explorer' })
    .click();
  await reviewStockRun(page, 'CUT-BLANK', ['RAW-BAR', 'Z-CAP']);
  await capture(page, 'completion-review');
  const first = await recordStockRun(page);
  const firstPost = `/v1/inventory/stock-runs/${first}/posting`;
  const firstCompletion = `/v1/manufacturing/stock-runs/${first}/completion`;
  await expect(
    page.getByText('Posting requires the Inventory', { exact: false }),
  ).toBeVisible();
  expect(await stock('RAW-BAR')).toEqual(totals('10'));
  expect(await stock('CUT-BLANK', 'A')).toBeNull();
  expect(
    (
      await page.request.post(firstPost, {
        headers: { ...headers, Authorization: `Bearer ${fixture.supervisor}` },
      })
    ).status(),
  ).toBe(403);
  for (const foreign of [
    { ...headers, 'X-Erp4us-Tenant': fixture.otherTenant },
    { ...headers, 'X-Erp4us-Organization': fixture.otherOrganization },
  ]) {
    expect(
      (await page.request.get(firstCompletion, { headers: foreign })).status(),
    ).toBe(404);
  }

  const main = poster.getByRole('main');
  const firstLink = `/manufacturing/stock-runs/${first}?${scope}`;
  await signIn(poster, fixture.poster, firstLink);
  await expect(main.getByText('Recorded by Manufacturing')).toBeVisible();
  await expect(main.getByText('Posted by Inventory')).toHaveCount(0);
  await reviewStockPosting(poster);
  let successfulPosts = 0;
  let denyReadback = true;
  await poster.route(`**${firstPost}`, async (route) => {
    if (route.request().method() === 'POST') {
      expect((await route.fetch()).status()).toBe(201);
      successfulPosts++;
      return route.abort();
    }
    return denyReadback ? route.fulfill({ status: 403 }) : route.continue();
  });
  await main.getByRole('button', { name: 'Post reviewed stock' }).click();
  await expect(
    main.getByText('The write is still unconfirmed.', { exact: false }),
  ).toBeVisible();
  const read = main.getByRole('button', { name: 'Read run evidence again' });
  await read.click();
  await expect(
    main.getByText('The owner denied this operation', { exact: false }),
  ).toBeVisible();
  await expect(
    main.getByText('The write is still unconfirmed.', { exact: false }),
  ).toBeVisible();
  denyReadback = false;
  await read.click();
  await expect(main.getByText('Posted by Inventory')).toBeVisible();
  expect(successfulPosts).toBe(1);
  expect(await stock('RAW-BAR')).toEqual(totals('0'));
  expect(await stock('Z-CAP')).toEqual(totals('0'));
  expect(await stock('CUT-BLANK', 'A')).toEqual(totals('7'));
  const journal = main.getByRole('region', {
    name: 'Warehouse journal readback',
  });
  await expect(journal.getByRole('row')).toHaveCount(4);
  await capture(poster, 'blank-posted');

  const posted = await page.request.get(firstPost, { headers });
  expect(posted.status()).toBe(200);
  const saved = (await posted.json()) as unknown;
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: 'Stockable production runs' })
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: 'BOM Explorer' })
    .click();
  await reviewStockRun(page, 'FINISHED-SHAFT', ['CUT-BLANK']);
  const second = await recordStockRun(page);
  await signIn(
    poster,
    fixture.poster,
    `/manufacturing/stock-runs/${second}?${scope}`,
  );
  await reviewStockPosting(poster);
  await main.getByRole('button', { name: 'Post reviewed stock' }).click();
  await expect(main.getByText('Posted by Inventory')).toBeVisible();
  await expect(journal.getByRole('row')).toHaveCount(3);
  expect(await stock('CUT-BLANK', 'A')).toEqual(totals('0'));
  expect(await stock('FINISHED-SHAFT', 'B')).toEqual(totals('7'));
  const replay = await poster.request.post(firstPost, { headers });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(saved);
  const movements = await page.request.get(`${warehouse}/stock-movements`, {
    headers,
  });
  expect(movements.status()).toBe(200);
  const ledger = (await movements.json()) as {
    rows: { kind: string; warehouse_delta: string }[];
  };
  expect(
    ledger.rows
      .filter((row) => row.kind === 'production-posting')
      .map((row) => row.warehouse_delta)
      .sort(),
  ).toEqual(['-10', '-10', '-7', '7', '7']);
  await poster.setViewportSize({ width: 390, height: 844 });
  await capture(poster, 'shaft-posted-mobile');
  await signIn(poster, fixture.poster, firstLink);
  await expect(journal.getByRole('row')).toHaveCount(4);
  const blank = main
    .getByRole('table', { name: 'Current bin stock' })
    .getByRole('row')
    .filter({ hasText: 'CUT-BLANK' });
  await expect(blank).toBeVisible();
  await expect(blank.getByRole('cell')).toHaveText(['A', '0', '0', '0']);
});
