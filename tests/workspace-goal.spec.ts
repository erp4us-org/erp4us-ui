import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { shortPurchaseInput } from '../src/manual-purchase-input';
import {
  missingWorkspaceField,
  parseWorkspaceGoal,
} from '../src/workspace-goal';
import { line, order, plan } from './support/supplier-confirmation-fixture';
import { capture, test } from './support/ui-audit';
import { setWorkspaceLanguage } from './support/workspace-preferences';

test('recognizes explicit English and German workspace goals', () => {
  expect(parseWorkspaceGoal('Find article NM-1000')).toEqual({
    kind: 'article',
    filter: { kind: 'sku', value: 'NM-1000' },
  });
  expect(parseWorkspaceGoal('Zeige Artikel namens "Platte A"')).toEqual({
    kind: 'article',
    filter: { kind: 'name', value: 'Platte A' },
  });
  for (const text of [
    'Bestelle 20 Eingangsbuchsen',
    'Order twenty new input sockets for the machine.',
    'Bestell mir bitte zwanzig neue Eingangsbuchsen für die Maschine.',
  ]) {
    expect(parseWorkspaceGoal(text)).toEqual({ kind: 'purchase', text });
  }
  for (const text of [
    'Record supplier confirmation',
    'Lieferantenbestätigung erfassen',
  ]) {
    expect(parseWorkspaceGoal(text)).toEqual({
      kind: 'confirmation',
      selection: null,
    });
    expect(parseWorkspaceGoal(`${text} ${plan} ${order} ${line}.`)).toEqual({
      kind: 'confirmation',
      selection: { plan, order, line },
    });
    expect(parseWorkspaceGoal(`${text} ${plan} ${order}`)).toBeNull();
    expect(parseWorkspaceGoal(`${text} ${plan} ${order} 20`)).toBeNull();
  }
  expect(parseWorkspaceGoal('Materialengpässe erklären.')).toEqual({
    kind: 'shortages',
    selection: null,
  });
  expect(shortPurchaseInput('Bestelle 20 Eingangsbuchsen')).toEqual({
    kind: 'exact_name',
    name: 'Eingangsbuchsen',
    quantity: 20,
  });
});

test('requires clarification for unsupported, ambiguous and oversized goals', () => {
  for (const text of [
    '',
    'Help',
    'NM-1000',
    'How much stock is available?',
    'Find article NM-1000 or NM-2000',
    'Find article with SKU',
    'Find article named',
    'Bestelle 20 Buchsen oder Platten',
    'Order 20 sockets and 5 plates',
    'Order 20 new input sockets',
    'Order zero sockets for the machine',
    'Record supplier confirmation for PO-1',
    'Explain material shortages NM-1000',
    'Materialengpässe erklären 242a290f-4bbc-438e-aefe-e3697a8bcd16',
    'Find article NM-1000\nRecord supplier confirmation',
    `Bestelle 20 ${'ß'.repeat(280)}`,
    `Order 20 new ${'A'.repeat(121)} for the machine`,
  ]) {
    expect(parseWorkspaceGoal(text), text).toBeNull();
  }
});

test('only offers a missing field for a whole, incomplete read-only phrase', () => {
  for (const [text, field] of [
    ['Find article with SKU?', 'article-sku'],
    ['Finde Artikel', 'article-sku'],
    ['Find article named ""', 'article-name'],
    ['Zeige Artikel namens', 'article-name'],
    ['Which items have fewer than?', 'stock-threshold'],
    ['Welche Artikel haben weniger als Stück auf Lager?', 'stock-threshold'],
  ] as const) {
    expect(parseWorkspaceGoal(text), text).toBeNull();
    expect(missingWorkspaceField(text), text).toBe(field);
  }
  for (const text of [
    'Help',
    'Find article NM-1000 or NM-2000',
    'Find article with SKU and update it',
    'Reorder which items have fewer than 10 pieces available?',
    'Welche Artikel haben weniger als Stück auf Lager und sollen nachbestellt werden?',
    'Which items have at most 10 pieces available?',
    'Find article\nwith SKU',
  ]) {
    expect(missingWorkspaceField(text), text).toBeNull();
  }
});

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1000',
  name: 'Eingangsbuchsen',
  revision: 1,
};

async function openWorkspace(page: Page) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: [
              'master-data.article.read',
              'procurement.manual-draft.write',
              'procurement.purchase-order.read',
            ],
          },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: ['master-data.article.read'],
          },
          {
            tenant_id: tenant,
            organization_id: 'fc16349a-e728-4d85-9e45-108da6091b25',
            permissions: ['master-data.partner.read'],
          },
        ],
      },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel(/Demo[ -][Tt]oken/).fill('synthetic-workspace-buyer');
  await page
    .getByRole('button', {
      name: /Use for this session|Für diese Sitzung verwenden/,
    })
    .click();
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
}

test('fixture: the mobile global input opens the scoped Article read and clears it on scope change', async ({
  page,
}) => {
  if (!test.info().project.metadata.uiAuditSourceSha)
    await page.setViewportSize({ width: 320, height: 720 });
  const methods: string[] = [];
  const intentRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/v1/workspace/goals') {
      intentRequests.push(request.method());
    }
  });
  await page.route('**/v1/articles:find-by-sku**', async (route) => {
    const request = route.request();
    methods.push(request.method());
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (request.method() === 'HEAD') {
      await route.fulfill({ status: 204 });
      return;
    }
    expect(new URL(request.url()).searchParams.get('sku')).toBe(article.sku);
    await route.fulfill({ json: article });
  });
  await openWorkspace(page);
  const input = page.getByRole('textbox', { name: 'What do you want to do?' });
  const scope = page.getByLabel('Company and organization');
  await scope.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Preferences' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Local demo access' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Hide Workspace search' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(input).toBeFocused();
  expect(await page.locator('html').evaluate((el) => el.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
  await expect(input).toHaveAccessibleDescription(
    /Find article NM-1000.*Order 20 input sockets.*Record supplier confirmation/,
  );
  await expect(input).not.toHaveAccessibleDescription(
    /Explain material shortages/,
  );
  const scan = await new AxeBuilder({ page })
    .include('header')
    .include('.workspace-entry')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  await page.keyboard.press('Tab');
  const submit = page.getByRole('button', { name: 'Continue' });
  await expect(submit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Find article NM-1000', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Space');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('Find article NM-1000');
  await expect(
    page.getByRole('button', { name: 'Send this question for assistance' }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  expect(methods).toEqual([]);
  await page.keyboard.press('Tab');
  await expect(submit).toBeFocused();
  await capture(page, 'workspace-global-prompt');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('main')).toBeFocused();
  const result = page.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' });
  await expect(
    page.getByRole('heading', { name: 'Search results' }),
  ).toBeVisible();
  await expect(result).toBeVisible();
  await expect(
    page.getByText('Interpreted filter', { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('main dd', { hasText: /^NovaMotion$/ }),
  ).toBeVisible();
  await capture(page, 'search-from-global-prompt');
  await page.keyboard.press('Tab');
  await expect(result).toBeFocused();
  await expect(result).toBeInViewport();
  await expect(page.getByRole('textbox')).toHaveCount(1);
  await expect(
    page.getByRole('link', { name: 'Search ERP', exact: true }),
  ).toHaveCount(0);
  expect(methods).toEqual(['HEAD', 'GET']);
  await expect(input).toHaveValue('Find article NM-1000');
  await input.fill('Find article named "another name"');
  await scope.selectOption({ value: '1' });
  await expect(input).toHaveValue('');
  await expect(input).not.toHaveAccessibleDescription(/Order 20 input sockets/);
  await expect(result).toHaveCount(0);
  expect(methods).toEqual(['HEAD', 'GET']);
  expect(intentRequests).toEqual([]);
});

test('fixture: incomplete Article goals ask for missing details in the same field', async ({
  page,
}) => {
  const businessRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session')
      businessRequests.push(path);
  });
  await openWorkspace(page);
  const input = page.getByRole('textbox', { name: 'What do you want to do?' });
  const notice = page.locator('#workspace-goal-notice');
  await input.fill('Find article with SKU');
  await input.press('Enter');
  await expect(input).toHaveValue('Find article with SKU');
  await expect(input).toHaveAccessibleDescription(/Add the exact Article SKU/);
  await expect(input).toBeFocused();
  await input.fill('Find article with SKU and update it');
  await input.press('Enter');
  await expect(notice).toContainText('did not match a supported goal');

  await setWorkspaceLanguage(page, 'de');
  const germanInput = page.getByRole('textbox', {
    name: 'Was möchtest du tun?',
  });
  await germanInput.fill('Zeige Artikel namens');
  await germanInput.press('Enter');
  await expect(notice).toContainText('Ergänze die genaue Artikelbezeichnung');
  await expect(germanInput).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
  await expect(germanInput).toHaveValue('Zeige Artikel namens');

  await setWorkspaceLanguage(page, 'en');
  await page
    .getByLabel('Company and organization')
    .selectOption({ value: '2' });
  await expect(input).toHaveValue('');
  await expect(notice).toBeEmpty();
  await expect(
    page.getByRole('button', { name: 'Find article NM-1000' }),
  ).toHaveCount(0);
  await input.fill('Find article named');
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  expect(businessRequests).toEqual([]);
});

test('fixture: the compact Workspace search keeps keyboard access and remembers the preference', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await openWorkspace(page);
  await setWorkspaceLanguage(page, 'de');
  const input = page.getByRole('textbox', { name: 'Was möchtest du tun?' });
  const show = page.getByRole('button', {
    name: 'Suche im Arbeitsbereich einblenden',
  });
  const hide = page.getByRole('button', {
    name: 'Suche im Arbeitsbereich ausblenden',
  });
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await input.press('Escape');
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await expect(show).toBeFocused();
  await expect(input).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Lieferbestätigung', exact: true }),
  ).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .include('.workspace-entry')
    .analyze();
  expect(scan.violations).toEqual([]);

  await openWorkspace(page);
  await expect(show).toBeVisible();
  await page.getByRole('link', { name: 'Stammdaten', exact: true }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(show).toBeVisible();
  await show.press('Enter');
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await expect(input).toBeFocused();
  expect(await page.locator('html').evaluate((el) => el.scrollWidth)).toBe(360);
});

test('fixture: write goals only open existing review forms, and ambiguous or denied goals stay put', async ({
  page,
}) => {
  const businessRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session')
      businessRequests.push(`${request.method()} ${path}`);
  });
  const previewPath = '/v1/procurement/manual-draft-preview';
  await page.route(`**${previewPath}`, async (route) => {
    expect(route.request().postDataJSON().input).toEqual({
      kind: 'exact_name',
      quantity: 20,
      name: article.name,
    });
    await route.fulfill({
      json: {
        tenant_id: tenant,
        organization_id: organization,
        actor_id: '254474cf-c105-473e-9843-38dd023d8a39',
        quantity: '20',
        unit: 'EA',
        resolution: {
          status: 'ambiguous',
          candidates: [
            article,
            {
              ...article,
              sku: 'NM-2000',
              id: '08e19151-a21b-4d15-beaf-e60cb20b723b',
            },
          ],
          has_more: false,
        },
      },
    });
  });
  await openWorkspace(page);
  const input = page.getByRole('textbox', { name: 'What do you want to do?' });
  const notice = page.locator('#workspace-goal-notice');
  await expect(notice).toHaveAttribute('aria-live', 'polite');
  await input.press('Enter');
  await expect(notice).toHaveText('Enter a goal.');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  for (const text of [
    'How much stock is available?',
    'Find article NM-1000 or NM-2000',
    'Reorder which items have fewer than 10 pieces available?',
  ]) {
    await input.fill(text);
    await expect(notice).toBeEmpty();
    await input.press('Enter');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(text);
    await expect(input).toHaveAccessibleDescription(
      /did not match a supported goal/,
    );
    await expect(notice).toContainText('did not match a supported goal');
    await expect(page).toHaveURL(/\/$/);
    expect(businessRequests).toEqual([]);
  }

  const prompt = 'Bestelle 20 Eingangsbuchsen';
  await setWorkspaceLanguage(page, 'de');
  const germanInput = page.getByRole('textbox', {
    name: 'Was möchtest du tun?',
  });
  await page.getByRole('button', { name: prompt, exact: true }).click();
  await expect(germanInput).toHaveValue(prompt);
  await expect(germanInput).toBeFocused();
  await expect(notice).toBeEmpty();
  await expect(page).toHaveURL(/\/$/);
  expect(businessRequests).toEqual([]);
  await setWorkspaceLanguage(page, 'en');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/purchase-drafts$/);
  const purchaseInput = page.getByLabel('Describe what you need to buy');
  await expect(purchaseInput).toHaveValue(prompt);
  expect(
    await page.evaluate(() => JSON.stringify(history.state)),
  ).not.toContain(prompt);
  expect(businessRequests).toEqual([]);
  await purchaseInput.press('Enter');
  await expect(
    page.getByRole('button', { name: 'NM-1000 — Eingangsbuchsen' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0);
  expect(businessRequests).toEqual([`POST ${previewPath}`]);

  await setWorkspaceLanguage(page, 'de');
  await germanInput.fill('Lieferantenbestätigung erfassen');
  await germanInput.press('Enter');
  await expect(page).toHaveURL(/\/supplier-confirmations$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Liefer');
  expect(businessRequests).toEqual([`POST ${previewPath}`]);

  await page.getByLabel('Quellauszug').fill('Earlier unsent excerpt');
  await germanInput.fill(
    `Lieferantenbestätigung erfassen ${plan} ${order} ${line}`,
  );
  await germanInput.press('Enter');
  await expect(page.getByLabel('Plan-ID')).toHaveValue(plan);
  await expect(page.getByLabel('Bestell-ID')).toHaveValue(order);
  await expect(page.getByLabel('Positions-ID')).toHaveValue(line);
  await expect(page).toHaveURL(/\/supplier-confirmations$/);
  await expect(germanInput).toHaveValue('');
  await page.getByLabel('Art der Erfassung').selectOption('paste');
  await expect(page.getByLabel('Quellauszug')).toHaveValue('');
  expect(businessRequests).toEqual([`POST ${previewPath}`]);

  await setWorkspaceLanguage(page, 'en');
  const scope = page.getByLabel('Company and organization');
  await input.fill('Find article NM-1000');
  await scope.selectOption({ value: '1' });
  await expect(input).toHaveValue('');
  await expect(input).toHaveAccessibleDescription(
    /Try a SKU like NM-1000.*Choose an example to fill the goal: Find article NM-1000/,
  );
  await input.fill(prompt);
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL(/\/supplier-confirmations$/);
  await expect(
    page.getByRole('link', { name: 'Prepare a purchase draft' }),
  ).toHaveCount(0);
  await scope.selectOption({ value: '2' });
  await expect(input).toHaveValue('');
  await expect(input).toHaveAccessibleDescription(
    /^No workspace goals are available in this access scope\./,
  );
  await input.fill('Find article NM-1000');
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await input.fill(`Record supplier confirmation ${plan} ${order} ${line}`);
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await scope.selectOption({ value: '0' });
  await expect(page.getByLabel('Plan ID')).toHaveValue('');
  await expect(page.getByLabel('How to enter the confirmation')).toHaveValue(
    'paste',
  );
  expect(businessRequests).toEqual([`POST ${previewPath}`]);
});
