import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceConversation,
  setWorkspaceLanguage,
  workspaceConversation,
} from './support/workspace-preferences';

const englishAction = 'Understand a supplier quote (synthetic)';
const tenant = '12100001-0000-4000-8000-000000000001';
const organizations = [
  '12100002-0000-4000-8000-000000000001',
  '12100002-0000-4000-8000-000000000002',
];

async function openWorkspace(page: Page, quantityPriceFixture: boolean) {
  const unexpected: string[] = [];
  await page.route(/\/v[0-9]+\//, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path !== '/v1/session' || request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${path}`);
      return route.abort();
    }
    return route.fulfill({
      json: {
        grants: organizations.map((organization_id) => ({
          tenant_id: tenant,
          organization_id,
          permissions: [],
        })),
      },
    });
  });
  await connectStockReader(page, 'synthetic-quote-buyer', undefined, {
    quantityPriceFixture,
  });
  await page.waitForURL(/\/$/);
  await expect(page.getByLabel('What do you want to do?')).toBeVisible();
  return unexpected;
}

test('fixture: the quote goal is off by default in a verified Workspace', async ({
  page,
}) => {
  const unexpected = await openWorkspace(page, false);
  await openWorkspaceConversation(page);
  await expect(page.getByRole('button', { name: englishAction })).toHaveCount(
    0,
  );
  expect(unexpected).toEqual([]);
});

for (const locale of ['en', 'de'] as const) {
  test(`fixture: ${locale} compares a case-pack quote with the keyboard at 320px`, async ({
    page,
  }) => {
    const de = locale === 'de';
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ colorScheme: de ? 'dark' : 'light' });
    const unexpected = await openWorkspace(page, true);
    if (de) await setWorkspaceLanguage(page, 'de');

    const conversation = page.getByRole('region', {
      name: de ? 'Arbeitsbereich-Konversation' : 'Workspace conversation',
    });
    const goal = conversation.getByRole('button', {
      name: de
        ? 'Ein Lieferantenangebot verstehen (synthetisch)'
        : englishAction,
    });
    await page
      .getByRole('button', {
        name: de ? 'Weiter' : 'Continue',
        exact: true,
      })
      .focus();
    await page.keyboard.press('Tab');
    const toggle = workspaceConversation(page);
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const close = conversation.getByRole('button', {
      name: de ? 'Schließen' : 'Close',
      exact: true,
    });
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(conversation).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(goal).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(goal).toBeFocused();
    await page.keyboard.press('Enter');
    const example = page.getByRole('button', {
      name: de ? 'Kartonbeispiel laden' : 'Load case-pack example',
    });
    await expect(example).toBeVisible();
    await expect(goal).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(example).toBeFocused();
    await page.keyboard.press('Space');
    const entry = page.locator('#workspace-quote');
    await expect(
      entry.getByLabel(de ? 'Preisbetrag' : 'Price amount'),
    ).toHaveValue(de ? '0,45' : '0.45');
    const result = entry.getByRole('region', {
      name: de ? 'Synthetische Vorschau' : 'Synthetic preview',
    });
    await expect(result).toHaveCount(0);
    await entry
      .getByLabel(de ? 'Menge' : 'Quantity', { exact: true })
      .press('Enter');
    await expect(result.getByText('24 EA', { exact: true })).toBeVisible();
    await expect(
      result.getByText(de ? 'EUR 0,108' : 'EUR 0.108', { exact: true }),
    ).toBeVisible();
    await expect(
      result.getByText(de ? 'EUR 0,11' : 'EUR 0.11', { exact: true }),
    ).toBeVisible();
    await expect(result.getByText(/half-even-v1/)).toBeVisible();
    await expect(
      result.getByText(de ? 'EUR 0,0045 je 1 EA' : 'EUR 0.0045 per 1 EA', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      result.getByText(/PACK-12 \/ 1.*1 CASE = 12 EA/),
    ).toBeVisible();
    await expect(result.getByText('2 CASE', { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(unexpected).toEqual([]);
  });
}

test('fixture: manual entry, unknown evidence, invalid input and scope reset', async ({
  page,
}) => {
  const unexpected = await openWorkspace(page, true);
  await openWorkspaceConversation(page);
  const goal = page.getByRole('button', { name: englishAction });
  await goal.click();
  const entry = page.locator('#workspace-quote');
  const result = entry.getByRole('region', { name: 'Synthetic preview' });
  const calculate = entry.getByRole('button', { name: 'Preview exact values' });
  const quantity = entry.getByLabel('Quantity', { exact: true });
  const basis = entry.getByLabel('Price basis (per)');

  await quantity.fill('2');
  await entry.getByLabel('Quantity unit').selectOption('CASE');
  await entry.getByLabel('Price amount').fill('0.45');
  await entry.getByLabel('Currency').selectOption('EUR');
  await basis.fill('100');
  await entry.getByLabel('Price unit').selectOption('EA');
  await calculate.click();
  await expect(result.getByText('EUR 0.0045 per 1 EA')).toBeVisible();
  await expect(result.getByText('Unknown', { exact: true })).toHaveCount(5);
  await expect(result.getByText('24 EA')).toHaveCount(0);
  await entry.getByRole('checkbox', { name: /PACK-12/ }).check();
  await expect(result).toHaveCount(0);
  await calculate.click();
  await expect(result.getByText('24 EA', { exact: true })).toBeVisible();

  await basis.fill('0.5');
  await calculate.click();
  await expect(basis).toBeFocused();
  await expect(basis).toHaveAttribute('aria-invalid', 'true');

  await entry
    .getByRole('button', { name: 'Load service-hours example' })
    .click();
  await calculate.click();
  await expect(result.getByText('1.25 H', { exact: true })).toHaveCount(2);
  await expect(result.getByText('EUR 100', { exact: true })).toBeVisible();
  await expect(
    result.getByText('No conversion required; the units match.'),
  ).toBeVisible();
  await setWorkspaceLanguage(page, 'de');
  await expect(
    entry.getByRole('region', { name: 'Synthetische Vorschau' }),
  ).toHaveCount(0);
  await setWorkspaceLanguage(page, 'en');
  await expect(result).toHaveCount(0);
  await expect(quantity).toHaveValue('1.25');
  await quantity.fill('1,25');
  await expect(result).toHaveCount(0);
  await calculate.click();
  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');
  await expect(result.getByText('EUR 100', { exact: true })).toHaveCount(0);
  const tooPrecise = '1234567890123456.123456789';
  await quantity.fill(tooPrecise);
  await calculate.click();
  await expect(quantity).toHaveValue(tooPrecise);
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Company and organization').selectOption('1');
  await expect(workspaceConversation(page)).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await openWorkspaceConversation(page);
  await expect(goal).toHaveAttribute('aria-expanded', 'false');
  await goal.click();
  await expect(quantity).toHaveValue('');
  await expect(result).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('fixture: a manual fractional basis and operational currency produce an exact ratio', async ({
  page,
}) => {
  const unexpected = await openWorkspace(page, true);
  await setWorkspaceLanguage(page, 'de');
  await openWorkspaceConversation(page);
  await page
    .getByRole('button', {
      name: 'Ein Lieferantenangebot verstehen (synthetisch)',
    })
    .click();
  const entry = page.locator('#workspace-quote');
  await entry.getByLabel('Menge', { exact: true }).fill('1');
  await entry.getByLabel('Mengeneinheit').selectOption('KG');
  await entry.getByLabel('Preisbetrag').fill('1');
  const currency = entry.getByLabel('Währung');
  await expect(currency.locator('option')).toHaveText([
    'Unbekannt',
    'EUR',
    'USD',
    'CHF',
    'GBP',
    'CNY',
  ]);
  await currency.selectOption('CNY');
  await entry.getByLabel('Preisbasis (je)').fill('0,3');
  await entry.getByLabel('Preiseinheit').selectOption('KG');
  await entry.getByRole('button', { name: 'Exakte Werte anzeigen' }).click();
  const result = entry.getByRole('region', { name: 'Synthetische Vorschau' });
  await expect(
    result.getByText('CNY 1 je 0,3 KG', { exact: true }),
  ).toBeVisible();
  await expect(result.getByText('CNY 10/3', { exact: true })).toBeVisible();
  await expect(result.getByText('CNY 3,33', { exact: true })).toBeVisible();
  await expect(result.getByText('Unbekannt', { exact: true })).toHaveCount(1);
  expect(unexpected).toEqual([]);
});
