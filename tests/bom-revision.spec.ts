import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { parseWorkspaceGoal } from '../src/workspace-goal';
import {
  bomApi,
  bomTitle,
  connectBomPlanner,
  draftBom,
  grossApi,
} from './support/bom-revisions';
import {
  openWorkspaceConversation,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const other = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const kit = {
  id: '00000000-0000-4000-8000-000000000101',
  sku: 'FIELD-KIT',
  name: 'Repair Kit',
};
const clip = {
  id: '00000000-0000-4000-8000-000000000102',
  sku: 'FIELD-CLIP',
  name: 'Clip',
};
const exactPath = `**${bomApi}/FIELD-KIT/UI-A`;
const command = {
  sku: kit.sku,
  revision: 'UI-A',
  components: [{ sku: clip.sku, revision: null, pieces: 4 }],
};
const authored = {
  sku: command.sku,
  revision: command.revision,
  article_id: kit.id,
  name: kit.name,
  components: [
    { ...command.components[0], article_id: clip.id, name: clip.name },
  ],
};
const preview = {
  sku: command.sku,
  revision: command.revision,
  pieces: '3',
  tree: [],
  materials: [{ sku: clip.sku, name: clip.name, pieces: '12', unit: 'EA' }],
};

async function fixtures(page: Page) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [organization, other].map((id) => ({
          tenant_id: tenant,
          organization_id: id,
          permissions:
            id === organization
              ? [
                  'manufacturing.plan.read',
                  'manufacturing.bom-revision.create',
                  'master-data.article.read',
                ]
              : ['manufacturing.plan.read'],
        })),
      },
    }),
  );
  await page.route('**/v1/articles:find-by-sku?*', (route) => {
    const sku = new URL(route.request().url()).searchParams.get('sku');
    const article = [kit, clip].find((item) => item.sku === sku);
    if (!article) return route.fulfill({ status: 404 });
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    return route.fulfill({
      json: {
        ...article,
        tenant_id: tenant,
        organization_id: organization,
        revision: 1,
      },
    });
  });
}

test('only the exact classic DE and EN goals open the BOM workflow', () => {
  expect(parseWorkspaceGoal('Define a BOM revision')).toEqual({
    kind: 'bom-revision',
  });
  expect(parseWorkspaceGoal('Stücklistenrevision anlegen.')).toEqual({
    kind: 'bom-revision',
  });
  expect(
    parseWorkspaceGoal('Define a BOM revision and release a run'),
  ).toBeNull();
});

test('unavailable without the loopback opt-in and makes no BOM calls', async ({
  page,
}) => {
  await fixtures(page);
  let requests = 0;
  await page.route(`**${bomApi}**`, (route) => {
    requests++;
    return route.abort();
  });
  await connectBomPlanner(page, 'synthetic-bom-planner', false);
  await openWorkspaceConversation(page);
  await page.getByRole('link', { name: bomTitle }).click();
  await expect(
    page.getByText('BOM revisions are unavailable in this runtime.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save new immutable revision' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Read an exact saved revision' }),
  ).toHaveCount(0);
  expect(requests).toBe(0);
});

test('recovers a lost write result through the exact pin without repeating the write', async ({
  page,
}) => {
  await fixtures(page);
  let writes = 0;
  let reads = 0;
  await page.route(`**${bomApi}`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('POST');
    expect(request.postDataJSON()).toEqual(command);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    writes++;
    return route.fulfill({ status: 503 });
  });
  await page.route(exactPath, (route) => {
    expect(route.request().method()).toBe('GET');
    return ++reads === 1
      ? route.fulfill({ status: 404 })
      : route.fulfill({ json: authored });
  });
  await page.route(`**${grossApi}`, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      sku: kit.sku,
      revision: 'UI-A',
      pieces: '3',
    });
    return route.fulfill({ json: preview });
  });
  await connectBomPlanner(page, 'synthetic-bom-planner');
  await page
    .getByLabel('What do you want to do?')
    .fill('Define a BOM revision');
  await page
    .getByRole('button', { name: 'Continue', exact: true })
    .press('Enter');
  await draftBom(page, kit.sku, clip.sku, '4');
  await page
    .getByRole('region', { name: 'Define a BOM revision' })
    .getByLabel('New BOM revision code', { exact: true })
    .press('Enter');
  expect(writes).toBe(0);
  await page
    .getByRole('button', { name: 'Save new immutable revision' })
    .press('Enter');
  await expect(page.getByText(/The save outcome is unknown/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save new immutable revision' }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Preview gross requirements' }),
  ).toHaveCount(0);
  const check = page.getByRole('button', { name: 'Check the exact revision' });
  await check.press('Enter');
  await expect(
    page.getByText(/exact revision is not visible yet/),
  ).toBeVisible();
  await check.press('Enter');
  await expect(
    page.getByText(/exact pin contains the submitted definition/),
  ).toBeVisible();
  expect(writes).toBe(1);
  expect(reads).toBe(2);
  await page.getByLabel('Requested output quantity (EA)').fill('3');
  await page
    .getByRole('button', { name: 'Preview gross requirements' })
    .press('Enter');
  await expect(page.getByText('12 EA · FIELD-CLIP — Clip')).toBeVisible();
  await page.getByLabel('Requested output quantity (EA)').fill('4');
  await expect(page.getByText('12 EA · FIELD-CLIP — Clip')).toHaveCount(0);
});

test('keeps duplicate, invalid structure, denied and unsupported owner outcomes distinct', async ({
  page,
}) => {
  await fixtures(page);
  const statuses = [409, 422, 403, 405];
  await page.route(`**${bomApi}`, (route) =>
    route.fulfill({ status: statuses.shift() ?? 500 }),
  );
  await connectBomPlanner(page, 'synthetic-bom-planner');
  await openWorkspaceConversation(page);
  await page.getByRole('link', { name: bomTitle }).click();
  await draftBom(page, kit.sku, clip.sku, '4', 'CLIP-A');
  const save = page.getByRole('button', {
    name: 'Save new immutable revision',
  });
  for (const message of [
    /already in use/,
    /circular references/,
    /access was denied or your session expired/,
    /BOM revisions are unavailable/,
  ]) {
    await save.click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Preview gross requirements' }),
    ).toHaveCount(0);
  }
});

test('read-only scope ignores a delayed write response from the previous scope', async ({
  page,
}) => {
  await fixtures(page);
  let releaseWrite: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    releaseWrite = resolve;
  });
  await page.route(`**${bomApi}`, async (route) => {
    await held;
    await route.fulfill({ status: 201, json: authored }).catch(() => undefined);
  });
  let reads = 0;
  await page.route(exactPath, (route) => {
    reads++;
    return route.fulfill({ json: authored });
  });
  await connectBomPlanner(page, 'synthetic-bom-planner');
  await openWorkspaceConversation(page);
  await page.getByRole('link', { name: bomTitle }).click();
  await draftBom(page, kit.sku, clip.sku, '4');
  const sent = page.waitForRequest(`**${bomApi}`);
  await page
    .getByRole('button', { name: 'Save new immutable revision' })
    .click();
  await sent;
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  releaseWrite?.();
  await expect(page.getByText(/The access context changed/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save new immutable revision' }),
  ).toHaveCount(0);
  await expect(page.getByLabel('SKU', { exact: true })).toHaveValue('');
  await expect(
    page.getByRole('button', { name: 'Preview gross requirements' }),
  ).toHaveCount(0);
  expect(reads).toBe(0);
});

test('expired session discards the draft and prevents submission', async ({
  page,
}) => {
  await page.clock.install();
  const expiration =
    Math.floor((await page.evaluate(() => Date.now())) / 1000) + 60;
  const token = `synthetic.${Buffer.from(JSON.stringify({ exp: expiration })).toString('base64url')}.fixture`;
  await fixtures(page);
  await connectBomPlanner(page, token);
  await openWorkspaceConversation(page);
  await page.getByRole('link', { name: bomTitle }).click();
  await draftBom(page, kit.sku, clip.sku, '4');
  await page.clock.fastForward(61_000);
  await expect(
    page.getByRole('button', { name: 'Save new immutable revision' }),
  ).toHaveCount(0);
  await expect(page.getByText(/Your session expired/)).toBeVisible();
});

test('German keyboard entry reflows on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await fixtures(page);
  await connectBomPlanner(page, 'synthetic-bom-planner');
  await setWorkspaceLanguage(page, 'de');
  const goal = page.getByLabel(/Was möchtest du/);
  await goal.fill('Stücklistenrevision anlegen');
  await goal.press('Enter');
  await expect(
    page.getByRole('heading', {
      name: 'Stücklistenrevision anlegen und prüfen',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Neue unveränderliche Revision speichern',
    }),
  ).toBeVisible();
  const article = page.getByLabel('Artikel anhand der Artikelnummer finden');
  await article.fill(clip.sku);
  await article.press('Enter');
  await page.getByLabel('Komponententyp').selectOption('assembly');
  for (const name of [
    'Revisionscode der Komponente',
    'Neuer Stücklistenrevisionscode',
    'Gespeicherter Stücklistenrevisionscode',
  ]) {
    await expect(
      page.getByRole('textbox', { name, exact: true }),
    ).toBeVisible();
  }
  expect(
    await page
      .locator('main')
      .evaluate((main) => main.scrollWidth <= main.clientWidth),
  ).toBe(true);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});
