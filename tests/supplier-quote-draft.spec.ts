import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import fixture from './fixtures/supplier-quote-draft-v1.json';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  fillSupplierQuote,
  fixtureTerms,
  previewButton,
  quoteDrafts,
  quotePage,
  quotePreview,
  quoteTitle,
  retryButton,
  reviewRegion,
  saveButton,
  savedRegion,
} from './support/supplier-quote';
import { setWorkspaceLanguage } from './support/workspace-preferences';

const calculation = fixture.saved_draft.calculation;
const { tenant_id, organization_id } = calculation.pack_rule;
const foreignOrganization = '3e793fb5-75a7-45f6-8f66-45a58fcec675';
const permissions = [
  'procurement.supplier-quote-draft.write',
  'procurement.supplier-quote-draft.read',
  'master-data.article-pack-rule.read',
  'master-data.partner.read',
];

async function openQuote(
  page: Page,
  options = { enabled: true, grants: permissions },
) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [organization_id, foreignOrganization].map((id) => ({
          tenant_id,
          organization_id: id,
          permissions: options.grants,
        })),
      },
    }),
  );
  await connectStockReader(page, 'synthetic-quote-buyer', undefined, {
    supplierQuoteDrafts: options.enabled,
  });
  if (options.enabled && options.grants.length) {
    await page.getByRole('link', { name: quoteTitle }).click();
    await expect(page).toHaveURL(new RegExp(`${quotePage}$`));
  }
}

for (const language of ['en', 'de'] as const) {
  test(`fixture: ${language} reviews owner values and saves only by explicit keyboard action`, async ({
    page,
  }) => {
    const de = language === 'de';
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ colorScheme: de ? 'dark' : 'light' });
    let previews = 0;
    let saves = 0;
    await page.route(`**${quotePreview}`, (route) => {
      const request = route.request();
      expect(request.method()).toBe('POST');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant_id);
      expect(request.headers()['x-erp4us-organization']).toBe(organization_id);
      expect(request.postDataJSON()).toEqual(fixtureTerms);
      previews++;
      return route.fulfill({ json: calculation });
    });
    await page.route(`**${quoteDrafts}*`, (route) => {
      const request = route.request();
      expect(request.method()).toBe('POST');
      expect(request.postDataJSON()).toEqual(fixture.save_draft);
      saves++;
      return route.fulfill({
        status: 201,
        json: {
          ...fixture.saved_draft,
          draft_id: new URL(request.url()).pathname.split('/').pop(),
        },
      });
    });
    await openQuote(page);
    if (de) await setWorkspaceLanguage(page, 'de');
    await fillSupplierQuote(page, fixtureTerms, de);
    const preview = page.getByRole('button', {
      name: de ? 'Vorschau vom Einkauf abrufen' : previewButton,
    });
    const save = page.getByRole('button', {
      name: de ? 'Unverbindlichen Entwurf speichern' : saveButton,
    });
    await expect(save).toHaveCount(0);
    expect(previews).toBe(0);
    await preview.press('Enter');
    const reviewed = page.getByRole('region', {
      name: de ? 'Vorschau des Einkaufs zur Prüfung' : reviewRegion,
    });
    await expect(reviewed.getByText('2 CASE', { exact: true })).toBeVisible();
    await expect(reviewed.getByText(/1 CASE = 12 EA/)).toContainText(
      `${calculation.pack_rule.rule_id} · Revision 1`,
    );
    await expect(
      reviewed.getByText(de ? 'EUR 0,45 je 100 EA' : 'EUR 0.45 per 100 EA', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      reviewed.getByText(de ? 'EUR 0,108' : 'EUR 0.108', { exact: true }),
    ).toBeVisible();
    await expect(
      reviewed.getByText(de ? 'EUR 0,11' : 'EUR 0.11', { exact: true }),
    ).toBeVisible();
    await expect(
      reviewed.getByText(/supplier-quote-net-line · Revision 1/),
    ).toBeVisible();
    expect(saves).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await preview.focus();
    await page.keyboard.press('Tab');
    await expect(save).toBeFocused();
    await page.keyboard.press('Space');
    await expect(
      page.getByRole('region', {
        name: de ? 'Gespeicherter Einkaufsentwurf' : savedRegion,
      }),
    ).toBeVisible();
    expect(saves).toBe(1);
  });
}

test('fixture: an uncertain save keeps exactly one command across scope and route changes', async ({
  page,
}) => {
  const writes: { path: string; body: string | null }[] = [];
  let saved: typeof fixture.saved_draft | undefined;
  await page.route(`**${quotePreview}`, (route) =>
    route.fulfill({ json: calculation }),
  );
  await page.route(`**${quoteDrafts}*`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const selected = request.headers()['x-erp4us-organization'];
    if (request.method() === 'GET') {
      return saved && selected === organization_id
        ? route.fulfill({ json: saved })
        : route.fulfill({ status: 404 });
    }
    expect(selected).toBe(organization_id);
    writes.push({ path, body: request.postData() });
    if (!saved) {
      saved = {
        ...fixture.saved_draft,
        draft_id: path.slice(quoteDrafts.length),
      };
      return route.fulfill({ status: 503 });
    }
    return route.fulfill({ json: saved });
  });
  await openQuote(page);
  await fillSupplierQuote(page);
  await page.getByRole('button', { name: previewButton }).click();
  await page.getByRole('button', { name: saveButton }).click();
  await expect(page.getByText(/save could not be confirmed/)).toBeVisible();
  await expect(page.getByLabel('Quantity', { exact: true })).toBeDisabled();
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(page.getByText(/access scope changed/)).toBeVisible();
  await expect(page.getByRole('button', { name: retryButton })).toHaveCount(0);
  await expect(page.getByText(/Draft ID for recovery/)).toHaveCount(0);
  const draftId = writes[0].path.slice(quoteDrafts.length);
  await page.getByLabel('Saved draft ID').fill(draftId);
  await page.getByRole('button', { name: 'Read saved draft' }).click();
  await expect(page.getByText(/draft was not found/)).toBeVisible();
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  await scope.selectOption({ index: 0 });
  await page.getByRole('link', { name: quoteTitle }).click();
  await page.getByRole('button', { name: retryButton }).click();
  await expect(page.getByRole('region', { name: savedRegion })).toContainText(
    draftId,
  );
  expect(writes).toEqual([writes[0], writes[0]]);
  await page.getByLabel('Saved draft ID').fill(draftId);
  await page.getByRole('button', { name: 'Read saved draft' }).click();
  await expect(page.getByText(/original saved evidence/)).toBeVisible();
  await expect(page.getByRole('region', { name: savedRegion })).toContainText(
    '1 CASE = 12 EA',
  );
  expect(writes).toHaveLength(2);
});

test('fixture: edits remove review and a conflict requires a new owner preview', async ({
  page,
}) => {
  let revision = 1;
  const sent: { revision: number; path: string }[] = [];
  await page.route(`**${quotePreview}`, (route) =>
    route.fulfill({
      json: {
        ...calculation,
        pack_rule: { ...calculation.pack_rule, revision },
      },
    }),
  );
  await page.route(`**${quoteDrafts}*`, (route) => {
    const path = new URL(route.request().url()).pathname;
    sent.push({ revision: route.request().postDataJSON().rule_revision, path });
    if (sent.length === 1) return route.fulfill({ status: 409 });
    return route.fulfill({
      status: 201,
      json: {
        ...fixture.saved_draft,
        draft_id: path.slice(quoteDrafts.length),
        calculation: {
          ...calculation,
          pack_rule: { ...calculation.pack_rule, revision },
        },
      },
    });
  });
  await openQuote(page);
  await fillSupplierQuote(page);
  const preview = page.getByRole('button', { name: previewButton });
  const save = page.getByRole('button', { name: saveButton });
  const quantity = page.getByLabel('Quantity', { exact: true });
  await preview.click();
  await expect(save).toBeVisible();
  await quantity.fill('3');
  await expect(save).toHaveCount(0);
  await quantity.fill('2');
  await expect(save).toHaveCount(0);
  await preview.click();
  await save.click();
  await expect(page.getByText(/Preview again before saving/)).toBeVisible();
  await expect(save).toHaveCount(0);
  revision = 2;
  await preview.click();
  await expect(page.getByRole('region', { name: reviewRegion })).toContainText(
    'Revision 2',
  );
  await save.click();
  await expect(page.getByRole('region', { name: savedRegion })).toBeVisible();
  expect(sent.map((item) => item.revision)).toEqual([1, 2]);
  expect(sent[1].path).not.toBe(sent[0].path);
});

test('fixture: missing, denied, unavailable and foreign evidence never enable save', async ({
  page,
}) => {
  let status = 404;
  await page.route(`**${quotePreview}`, (route) =>
    route.fulfill({
      status,
      ...(status === 200
        ? {
            json: {
              ...calculation,
              pack_rule: {
                ...calculation.pack_rule,
                tenant_id: foreignOrganization,
              },
            },
          }
        : {}),
    }),
  );
  await openQuote(page);
  await fillSupplierQuote(page);
  for (const [code, notice] of [
    [404, /no Article pack rule/],
    [403, /Access denied/],
    [503, /evidence is unavailable/],
    [200, /evidence is unavailable/],
  ] as const) {
    status = code;
    await page.getByRole('button', { name: previewButton }).click();
    await expect(page.getByText(notice)).toBeVisible();
    await expect(page.getByRole('button', { name: saveButton })).toHaveCount(0);
  }
});

test('fixture: a scope change discards an in-flight owner preview', async ({
  page,
}) => {
  let releasePreview: () => void = () => {};
  const delayed = new Promise<void>((resolve) => {
    releasePreview = resolve;
  });
  await page.route(`**${quotePreview}`, async (route) => {
    await delayed;
    await route.fulfill({ json: calculation }).catch(() => {
      // The old request may already have been canceled by the browser.
    });
  });
  await openQuote(page);
  await fillSupplierQuote(page);
  const requested = page.waitForRequest(`**${quotePreview}`);
  await page.getByRole('button', { name: previewButton }).click();
  await requested;
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(page.getByText(/access scope changed/)).toBeVisible();
  releasePreview();
  await scope.selectOption({ index: 0 });
  await expect(page.getByLabel('Quantity', { exact: true })).toHaveValue('');
  await expect(page.getByRole('region', { name: reviewRegion })).toHaveCount(0);
  await expect(page.getByRole('button', { name: saveButton })).toHaveCount(0);
});

test('fixture: the owner quote route defaults off and a read-only scope cannot preview or save', async ({
  page,
}) => {
  await openQuote(page, { enabled: false, grants: permissions });
  await expect(page.getByRole('link', { name: quoteTitle })).toHaveCount(0);
  await page.goto(quotePage);
  await expect(
    page.getByText(/unavailable in this workspace profile/),
  ).toBeVisible();
  await openQuote(page, {
    enabled: true,
    grants: ['procurement.supplier-quote-draft.read'],
  });
  await expect(
    page.getByRole('button', { name: 'Read saved draft' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: previewButton })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: saveButton })).toHaveCount(0);
});
