import { expect, type Page } from '@playwright/test';

export const bomApi = '/v1/manufacturing/bom-revisions';
export const grossApi = '/v1/manufacturing/requirements:preview';
export const bomTitle = 'Define and preview a BOM revision';

export async function connectBomPlanner(
  page: Page,
  token: string,
  optIn = true,
) {
  await page.route('**/demo-oidc.json', (route) =>
    optIn
      ? route.fulfill({
          json: {
            issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
            clientId: 'erp4us-workspace',
            bomRevisionAuthoring: true,
          },
        })
      : route.fulfill({ status: 404 }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(token);
  const session = page.waitForResponse('**/v1/session');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  expect((await session).status()).toBe(200);
  await expect(page.getByLabel('Company and organization')).toBeVisible();
}

export async function findBomArticle(page: Page, sku: string) {
  const input = page.getByLabel('Find an Article by SKU');
  await input.fill(sku);
  await input.press('Enter');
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
  await findBomArticle(page, output);
  await page.getByRole('button', { name: 'Use as output' }).press('Enter');
  await findBomArticle(page, component);
  if (componentRevision) {
    await page.getByLabel('Component type').selectOption('assembly');
    await page
      .getByLabel('BOM revision code', { exact: true })
      .first()
      .fill(componentRevision);
  }
  await page.getByLabel('Whole pieces per output (EA)').fill(pieces);
  await page.getByRole('button', { name: 'Add component' }).press('Enter');
  await expect(page.getByLabel('Find an Article by SKU')).toBeFocused();
  await author.getByLabel('BOM revision code', { exact: true }).fill(revision);
}
