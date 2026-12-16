import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import type { ComponentPin } from '../src/bom-revision-api';
import {
  bomApi,
  bomTitle,
  connectBomPlanner,
  draftBom,
  grossApi,
} from './support/bom-revisions';
import { openWorkspaceSearch } from './support/workspace-preferences';

const backend = process.env.ERP4US_BOM_BACKEND;

test('pinned owners: planner saves and reopens exact BOM revisions and previews gross EA', async ({
  page,
}) => {
  test.skip(!backend, 'Requires the isolated Backend #349 BOM rehearsal.');
  // Seeding and the exact readbacks use real owners in one long journey.
  test.slow();

  // Only public opt-in metadata is intercepted. Session, Articles, saved
  // definitions and quantities all come from the disposable owners.
  const { token, tenant, organization } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import OTHER_TENANT, EXTERNAL_ORGANIZATION, token
print(json.dumps({
    "token": token(subject="synthetic-bom-planner"),
    "tenant": OTHER_TENANT, "organization": EXTERNAL_ORGANIZATION,
}))
`,
      ],
      { cwd: backend, encoding: 'utf8', timeout: 30_000 },
    ),
  ) as { token: string; tenant: string; organization: string };
  await connectBomPlanner(page, token);
  const scope = page.getByLabel('Company and organization');
  await selectCompanyScope(scope, tenant, organization);
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: bomTitle }).click();
  await expect(page.getByRole('heading', { name: bomTitle })).toBeVisible();

  const save = page.getByRole('button', {
    name: 'Save new revision',
  });
  async function saveAndRead(sku: string, component: ComponentPin) {
    const write = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === bomApi &&
        response.request().method() === 'POST',
    );
    const read = page.waitForResponse(`**${bomApi}/${sku}/UI-A`);
    await save.press('Enter');
    const created = await write;
    expect(created.status()).toBe(201);
    const headers = await created.request().allHeaders();
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    const stored = await read;
    expect(stored.request().method()).toBe('GET');
    expect(stored.status()).toBe(200);
    // The UI uses only the POST status; the exact GET is the stored evidence.
    expect(await stored.json()).toMatchObject({
      sku,
      revision: 'UI-A',
      components: [component],
    });
    await expect(
      page.getByText(
        'Manufacturing confirmed the saved revision by exact readback.',
      ),
    ).toBeVisible();
  }

  await draftBom(page, 'FIELD-TRAY', 'FIELD-CLIP', '5');
  await saveAndRead('FIELD-TRAY', {
    sku: 'FIELD-CLIP',
    revision: null,
    pieces: 5,
  });
  // The editor retains the draft after saving. The kit uses the clip only through the tray.
  await page
    .getByRole('button', { name: 'Remove component: FIELD-CLIP', exact: true })
    .press('Enter');
  await draftBom(page, 'FIELD-KIT', 'FIELD-TRAY', '2', 'UI-A');
  await saveAndRead('FIELD-KIT', {
    sku: 'FIELD-TRAY',
    revision: 'UI-A',
    pieces: 2,
  });
  await expect(
    page.getByRole('region', {
      name: 'Saved Manufacturing revision: FIELD-KIT / UI-A',
    }),
  ).toContainText('2 EA · FIELD-TRAY');

  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await enterWorkspaceGoal(page, 'Define a BOM revision');
  const exact = page.getByRole('region', {
    name: 'Read an exact saved revision',
  });
  await exact.getByLabel('Article no.', { exact: true }).fill('FIELD-KIT');
  await exact
    .getByLabel('Saved BOM revision code', { exact: true })
    .fill('UI-A');
  await exact
    .getByRole('button', { name: 'Read an exact saved revision' })
    .press('Enter');
  await expect(
    page.getByRole('heading', {
      name: 'Saved Manufacturing revision: FIELD-KIT / UI-A',
    }),
  ).toBeVisible();
  await page.getByLabel('Requested output quantity (EA)').fill('3');
  const preview = page.waitForResponse(`**${grossApi}`);
  await page
    .getByRole('button', { name: 'Preview gross requirements' })
    .press('Enter');
  expect((await preview).status()).toBe(200);
  await expect(page.getByText('30 EA · FIELD-CLIP — Clip')).toBeVisible();

  await selectNovaMotion(scope);
  await expect(page.getByText('30 EA · FIELD-CLIP — Clip')).toHaveCount(0);
  await expect(exact.getByLabel('Article no.', { exact: true })).toHaveValue(
    '',
  );
  await exact.getByLabel('Article no.', { exact: true }).fill('FIELD-KIT');
  await exact
    .getByLabel('Saved BOM revision code', { exact: true })
    .fill('UI-A');
  const foreign = page.waitForResponse(`**${bomApi}/FIELD-KIT/UI-A`);
  await exact
    .getByRole('button', { name: 'Read an exact saved revision' })
    .click();
  expect((await foreign).status()).toBe(404);
  await expect(
    page.getByText(/no authored definition for that exact article no\./),
  ).toBeVisible();
});
import {
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';
import { enterWorkspaceGoal } from './support/workspace-search';
