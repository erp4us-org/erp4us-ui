import { searchPage } from './workspace-search';
import { expect, type Page } from '@playwright/test';
import { openWorkspaceAccess } from './workspace-preferences';

export const bomApi = '/v1/manufacturing/bom-revisions';
export const grossApi = '/v1/manufacturing/requirements:preview';
export const bomTitle = 'Define and preview a BOM revision';

export async function connectBomPlanner(
  page: Page,
  token: string,
  optIn = true,
) {
  const metadata = '**/demo-oidc.json';
  await page.route(metadata, (route) => route.fulfill({ status: 404 }));
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(token);
  const session = page.waitForResponse('**/v1/session');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  expect((await session).status()).toBe(200);
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  if (!optIn) return;

  // Reload public settings through client navigation so the verified
  // session stays in memory. An active OIDC configuration hides token entry.
  await page.unroute(metadata);
  await page.route(metadata, (route) =>
    route.fulfill({
      json: {
        issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
        clientId: 'erp4us-workspace',
        bomRevisionAuthoring: true,
      },
    }),
  );
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await openWorkspaceAccess(page);
  await expect(
    page.getByRole('button', { name: 'Sign in with Keycloak' }),
  ).toBeVisible();
}

// Articles for a BOM are found through the central search.
export async function findBomArticle(page: Page, sku: string) {
  await searchPage(page, sku);
  await expect(
    page.getByRole('button', { name: 'Use as output' }),
  ).toBeVisible();
}

export async function draftBom(
  page: Page,
  output: string,
  component: string,
  pieces: string,
  componentRevision?: string,
  revision = 'UI-A',
) {
  const author = page.getByRole('region', { name: 'Define a BOM revision' });
  // The central search only targets BOM articles once the editor is ready.
  await expect(author).toBeVisible();
  await findBomArticle(page, output);
  await page.getByRole('button', { name: 'Use as output' }).press('Enter');
  await expect(author).toContainText(`Output article: ${output} —`);
  await findBomArticle(page, component);
  if (componentRevision) {
    await page.getByLabel('Component type').selectOption('assembly');
    await author
      .getByLabel('Component BOM revision code', { exact: true })
      .fill(componentRevision);
  }
  const quantity = author.getByLabel('Whole pieces per output (EA)');
  await expect(quantity).toBeEnabled();
  await expect(quantity).toHaveValue('1');
  await quantity.fill(pieces);
  await expect(quantity).toHaveValue(pieces);
  await page.getByRole('button', { name: 'Add component' }).press('Enter');
  // Focus returns to the authoring heading for the next search.
  await expect(
    page.getByRole('heading', { name: 'Define a BOM revision' }),
  ).toBeFocused();
  await expect(
    author
      .getByRole('listitem')
      .filter({ hasText: `${pieces} EA · ${component} —` }),
  ).toBeVisible();
  await author
    .getByLabel('New BOM revision code', { exact: true })
    .fill(revision);
}
