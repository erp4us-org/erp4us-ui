import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { connectBomPlanner } from './support/bom-revisions';
import {
  enterWorkspaceGoal,
  workspaceSearchDialog,
} from './support/workspace-search';

const backend = process.env.ERP4US_BOM_BACKEND;
const path = '/v1/manufacturing/boms';
const visiblePath = '/manufacturing/boms';
const locale = 'en-US';

async function capture(page: Page, info: TestInfo, name: string) {
  await page.screenshot({
    path: info.outputPath(`bom-${name}.png`),
    fullPage: true,
    animations: 'disabled',
  });
  await writeFile(
    info.outputPath(`bom-${name}.json`),
    JSON.stringify(
      {
        ui: process.env.ERP4US_BOM_UI_SHA,
        backend: process.env.ERP4US_BOM_BACKEND_SHA,
        route: new URL(page.url()).pathname + new URL(page.url()).search,
        viewport: page.viewportSize(),
        locale,
        setup:
          'Live Manufacturing and Master Data with disposable MongoDB and synthetic signed identity',
      },
      null,
      2,
    ),
  );
}

test('real API: explore a scoped design, resolve revisions and release an edited draft', async ({
  page,
  request,
}, info) => {
  test.skip(!backend, 'Requires the isolated Backend #562 BOM rehearsal.');
  test.setTimeout(120_000);
  const identity = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, EXTERNAL_ORGANIZATION, OTHER_TENANT, token
print(json.dumps({
    "author": token(subject="synthetic-bom-releaser"),
    "registrar": token(subject="synthetic-article-steward"),
    "tenant": TENANT, "organization": ORGANIZATION,
    "foreignTenant": OTHER_TENANT, "foreignOrganization": EXTERNAL_ORGANIZATION,
}))
`,
      ],
      { cwd: backend, encoding: 'utf8', timeout: 30_000 },
    ),
  ) as {
    author: string;
    registrar: string;
    tenant: string;
    organization: string;
    foreignTenant: string;
    foreignOrganization: string;
  };
  const ownerHeaders = {
    'X-Erp4us-Tenant': identity.tenant,
    'X-Erp4us-Organization': identity.organization,
    Authorization: `Bearer ${identity.author}`,
  };
  for (const [sku, name] of [
    ['MOTOR', 'Servo motor'],
    ['SCREW-M8', 'M8 screw'],
    ['DRIVE', 'Drive module'],
    ['GRIPPER', 'Gripper module'],
    ['FRAME', 'Base frame'],
    ['MACHINE-A', 'Machine A'],
    ['MACHINE-B', 'Machine B'],
    ['UI-KIT', 'Service kit'],
  ]) {
    const article = await request.post('/v1/articles:register', {
      headers: {
        ...ownerHeaders,
        Authorization: `Bearer ${identity.registrar}`,
      },
      data: { sku, name },
    });
    expect(article.status(), `register ${sku}`).toBe(201);
  }
  async function seed(
    sku: string,
    lines: { sku: string; pieces: number; revision?: string }[],
    revision = 'A',
  ) {
    const pin = { sku, revision };
    const draft = await request.post(path, {
      headers: ownerHeaders,
      data: { ...pin, lines },
    });
    expect(draft.status(), `draft ${sku}/${revision}`).toBe(201);
    const released = await request.post(`${path}/${sku}/${revision}/release`, {
      headers: ownerHeaders,
      data: { expected_version: (await draft.json()).version },
    });
    expect(released.status(), `release ${sku}/${revision}`).toBe(200);
  }
  await seed('DRIVE', [
    { sku: 'MOTOR', pieces: 1 },
    { sku: 'SCREW-M8', pieces: 8 },
  ]);
  await seed('GRIPPER', [{ sku: 'SCREW-M8', pieces: 4 }]);
  await seed('FRAME', [{ sku: 'SCREW-M8', pieces: 16 }]);
  await seed('MACHINE-A', [
    { sku: 'DRIVE', pieces: 2, revision: 'A' },
    { sku: 'GRIPPER', pieces: 1, revision: 'A' },
    { sku: 'FRAME', pieces: 1, revision: 'A' },
  ]);
  const secondMachine = [
    { sku: 'DRIVE', pieces: 1, revision: 'A' },
    { sku: 'FRAME', pieces: 1, revision: 'A' },
  ];
  await seed('MACHINE-B', secondMachine);

  await connectBomPlanner(page, identity.author, false);
  await enterWorkspaceGoal(page, 'Find BOMs machine');
  await expect(
    page.getByRole('row').filter({ hasText: 'MACHINE-A/A' }),
  ).toBeVisible();
  await capture(page, info, 'directory');
  await page.getByRole('link', { name: 'MACHINE-A/A', exact: true }).click();
  await page
    .getByRole('link', { name: 'Gross structure', exact: true })
    .press('Enter');
  const grossHeading = page.getByRole('heading', { name: /Gross material/i });
  const gross = page.locator('erp-section').filter({ has: grossHeading });
  await page.getByLabel('Pieces', { exact: true }).fill('10');
  await page
    .getByRole('button', { name: 'Calculate gross requirements' })
    .press('Enter');
  await expect(grossHeading).toContainText('MACHINE-A/A × 10');
  await expect(gross.getByText('20 EA', { exact: true })).toBeVisible();
  await expect(gross.getByText('360 EA', { exact: true })).toBeVisible();
  const tree = page.getByRole('tree');
  // Assemblies of the first level start open.
  await expect(
    tree.locator('[data-path="MACHINE-A/A>DRIVE/A"]'),
  ).toHaveAttribute('aria-expanded', 'true');
  const inspectScrew = tree.locator(
    '[data-path="MACHINE-A/A>DRIVE/A>SCREW-M8"]',
  );
  await expect(inspectScrew).toBeVisible();
  await inspectScrew.getByRole('link', { name: 'SCREW-M8' }).click();
  const panel = page.getByRole('region', { name: 'M8 screw', exact: true });
  await expect(panel).toContainText('MACHINE-A/A>DRIVE/A>SCREW-M8');
  await capture(page, info, 'gross-hierarchy');
  await page.keyboard.press('Escape');
  await expect(inspectScrew).toBeFocused();
  await inspectScrew.press('Enter');
  await panel.getByRole('link', { name: 'Where used · SCREW-M8' }).click();
  const usage = page.getByRole('region', {
    name: 'Where used · SCREW-M8',
    exact: true,
  });
  await expect(usage).toContainText('MACHINE-A/A');
  await expect(usage).toContainText('MACHINE-B/A');
  await usage.getByRole('button', { name: 'Next page' }).click();
  await expect(usage).toContainText('MACHINE-B/A');
  await expect(usage).not.toContainText('MACHINE-A/A');
  await page.getByLabel('Usage view').selectOption('direct');
  await page.getByRole('button', { name: 'Find usage' }).click();
  await expect(usage).toContainText('DRIVE/A');
  await expect(usage).not.toContainText('MACHINE-A/A');
  await page.getByLabel('Usage view').selectOption('top-level');
  await page.getByRole('button', { name: 'Find usage' }).click();
  await expect(usage).toContainText('36 EA per top-level piece');
  await expect(usage).toContainText('24 EA per top-level piece');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
  await usage.scrollIntoViewIfNeeded();
  await capture(page, info, 'where-used-mobile');
  await page.setViewportSize({ width: 1280, height: 720 });

  await enterWorkspaceGoal(page, 'Find BOMs');
  const createDraft = page
    .getByRole('main')
    .locator('summary')
    .filter({ hasText: /^\s*Create draft revision\s*$/ });
  await createDraft.press('Enter');
  const draft = createDraft.locator('..');
  await draft.getByRole('button', { name: 'Choose article' }).click();
  await page
    .getByRole('textbox', { name: 'Find exact article' })
    .fill('UI-KIT');
  await page
    .getByRole('textbox', { name: 'Find exact article' })
    .press('Enter');
  await page.getByRole('button', { name: 'UI-KIT · Service kit' }).click();
  await expect(workspaceSearchDialog(page)).not.toBeVisible();
  await draft.getByLabel('New BOM revision code').fill('A');
  await expect(draft.getByLabel('New BOM revision code')).toHaveValue('A');
  await draft.getByRole('button', { name: 'Create draft revision' }).click();
  await expect(
    page.getByRole('heading', { name: 'Service kit', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Choose article' }).click();
  await page
    .getByRole('textbox', { name: 'Find exact article' })
    .fill('SCREW-M8');
  await page
    .getByRole('textbox', { name: 'Find exact article' })
    .press('Enter');
  await page.getByRole('button', { name: 'SCREW-M8 · M8 screw' }).click();
  await expect(workspaceSearchDialog(page)).not.toBeVisible();
  await page.getByLabel('Whole pieces per output (EA)').fill('3');
  await page.getByRole('button', { name: 'Save component line' }).click();
  await expect(
    page.getByRole('button', { name: 'Edit line · SCREW-M8' }),
  ).toBeVisible();
  const concurrent = await request.patch(`${path}/UI-KIT/A`, {
    headers: ownerHeaders,
    data: { expected_version: 2, note: 'Concurrent owner edit' },
  });
  expect(concurrent.status()).toBe(200);
  await page.getByRole('button', { name: 'Edit line · SCREW-M8' }).click();
  await page.getByLabel('Whole pieces per output (EA)').fill('4');
  await page.getByRole('button', { name: 'Save component line' }).click();
  await expect(page.getByText('stale_revision', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save component line' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(
    page.getByText('Concurrent owner edit', { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Validate draft' }).click();
  await expect(page.getByText(/found no blocking issues/)).toBeVisible();
  await page.getByRole('button', { name: 'Review release' }).click();
  const release = page.getByRole('button', {
    name: 'Release revision',
    exact: true,
  });
  await release.scrollIntoViewIfNeeded();
  await capture(page, info, 'release-review');
  await release.click();
  await expect(
    page.getByText(
      'A released revision cannot be changed; create a new draft instead.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save component line' }),
  ).toHaveCount(0);

  await seed('MACHINE-B', secondMachine, 'B');
  await enterWorkspaceGoal(page, 'Find BOMs MACHINE-B/A');
  await page.getByRole('link', { name: 'MACHINE-B/A', exact: true }).click();
  await page
    .getByRole('link', { name: 'Find the revision valid on a date' })
    .click();
  await expect(
    page.getByText(/More than one released revision applies/),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'MACHINE-B/B', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'MACHINE-B/B', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: /MACHINE-B\/B × 1/ }),
  ).toBeVisible();

  const denied = await request.get(`${path}/MACHINE-A/A`, {
    headers: {
      ...ownerHeaders,
      'X-Erp4us-Tenant': identity.foreignTenant,
      'X-Erp4us-Organization': identity.foreignOrganization,
    },
  });
  expect(denied.status()).toBe(403);
  const foreignScope = new URLSearchParams({
    tenant: identity.foreignTenant,
    organization: identity.foreignOrganization,
  });
  // Client-side history navigation keeps the verified synthetic session in memory.
  await page.evaluate((target) => {
    window.history.pushState(null, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, `${visiblePath}/MACHINE-A/A?${foreignScope}`);
  await expect(
    page.getByText(/This link does not identify a company and organization/i),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Machine A', exact: true }),
  ).toHaveCount(0);
});
