import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { decodeWorkspaceQuoteProposal } from '../src/workspace-quote-proposal';
import fixture from './fixtures/supplier-quote-draft-v1.json';
import policyFixture from './fixtures/supplier-quote-policy-versioned.json';
import reviewedFixture from './fixtures/supplier-quote-reviewed-save.json';
import configuredFixture from './fixtures/supplier-quote-configured-units.json';
import {
  halfUpMidpoint,
  historicalMidpoint,
} from './fixtures/supplier-quote-policy';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  fillSupplierQuote,
  fillSupplierQuoteTerms,
  fixtureTerms,
  halfUpPreviewButton,
  halfUpReviewRegion,
  halfUpSaveButton,
  policyDraftPreview,
  policyPreview,
  policyPreviewButton,
  policyRead,
  policyReadButton,
  policyReviewRegion,
  policySavedRegion,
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
import {
  openWorkspaceAccess,
  openWorkspaceConversation,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const calculation = fixture.saved_draft.calculation;
const { tenant_id, organization_id } = calculation.pack_rule;
const foreignOrganization = '3e793fb5-75a7-45f6-8f66-45a58fcec675';
const permissions = [
  'procurement.supplier-quote-draft.write',
  'procurement.supplier-quote-draft.read',
  'master-data.article-pack-rule.read',
  'master-data.partner.read',
];
const lookupPermissions = [...permissions, 'master-data.article.read'];
const reviewedSaveOptions = {
  enabled: true,
  grants: permissions,
  reviewedSave: true,
};
const halfUpTerms = reviewedFixture.save_request.terms;
const reviewedPreviewRoute = `**${policyDraftPreview('*')}`;
const reviewedDraftRoute = `**${policyRead('*')}`;

const article = {
  id: fixtureTerms.article_id,
  sku: 'NM-PACK',
  name: 'Quote pack',
  revision: 1,
};
const supplier = {
  id: fixtureTerms.supplier_id,
  code: 'NM-SUPPLIER',
  name: 'Quote supplier',
  roles: ['supplier'],
  tenant_id,
  organization_id,
};

async function selectQuoteReferences(page: Page, de: boolean) {
  const articleInput = page.getByRole('group', {
    name: de ? 'Artikel' : 'Article',
    exact: true,
  });
  const supplierInput = page.getByRole('group', {
    name: de ? 'Lieferant' : 'Supplier',
    exact: true,
  });
  const mode = de ? 'Suchen nach' : 'Find by';
  const name = de ? 'Genauer Name' : 'Exact name';
  const use = de ? 'Ausgewählten Datensatz übernehmen' : 'Use selected record';

  await articleInput.getByLabel(mode).selectOption('name');
  await articleInput.getByLabel(name).fill(article.name);
  await articleInput.getByLabel(name).press('Enter');
  await expect(articleInput.getByRole('status')).toContainText(
    de ? 'Mehrere Datensätze passen' : 'Several records match',
  );
  const articleChoice = articleInput.getByLabel(
    de ? 'Passende Artikel' : 'Matching Articles',
  );
  await articleChoice.focus();
  await page.keyboard.press('End');
  await expect(articleChoice).toHaveValue(article.id);
  await page.keyboard.press('Tab');
  await expect(articleInput.getByRole('button', { name: use })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(
    articleInput.getByText(`: ${article.sku} · ${article.name}`),
  ).toBeVisible();

  await supplierInput.getByLabel(mode).selectOption('name');
  await supplierInput.getByLabel(name).fill(supplier.name);
  await supplierInput.getByLabel(name).press('Enter');
  await expect(supplierInput.getByRole('status')).toContainText(
    de ? 'Weitere Lieferantenseiten' : 'More supplier pages',
  );
  await supplierInput
    .getByRole('button', {
      name: de
        ? 'Nächste Lieferantenseite prüfen'
        : 'Check the next supplier page',
    })
    .press('Enter');
  await expect(supplierInput.getByRole('status')).toContainText(
    de ? 'Mehrere Datensätze passen' : 'Several records match',
  );
  const supplierChoice = supplierInput.getByLabel(
    de ? 'Passende Lieferanten' : 'Matching suppliers',
  );
  await supplierChoice.focus();
  await page.keyboard.press('End');
  await expect(supplierChoice).toHaveValue(supplier.id);
  await page.keyboard.press('Tab');
  await expect(supplierInput.getByRole('button', { name: use })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(
    supplierInput.getByText(`: ${supplier.code} · ${supplier.name}`),
  ).toBeVisible();
}

async function openQuote(
  page: Page,
  options: {
    enabled: boolean;
    grants: string[];
    reviewedSave?: boolean;
    configuredUnits?: boolean;
    workspace?: boolean;
    assist?: boolean;
  } = {
    enabled: true,
    grants: permissions,
  },
  token = 'synthetic-quote-buyer',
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
  await connectStockReader(page, token, undefined, {
    supplierQuoteDrafts: options.enabled,
    supplierQuoteReviewedSave: options.reviewedSave,
    supplierQuoteConfiguredUnits: options.configuredUnits,
    supplierQuoteModelAssistance: options.assist,
    workspaceIntentGateway: options.workspace,
  });
  if (options.enabled && options.grants.length)
    await openWorkspaceConversation(page);
  if (!options.workspace && options.enabled && options.grants.length) {
    await page.getByRole('link', { name: quoteTitle }).click();
    await expect(page).toHaveURL(new RegExp(`${quotePage}$`));
  }
}

const goalPath = '/v1/workspace/goals';
const bareQuote = 'Review supplier quote: 2 cases of 12, EUR .45 per 100';
const explicitQuote = `${bareQuote} pieces`;
const assistSend = 'Suggest quote terms with model assistance';
const useProposal = 'Use suggested terms in buyer review';
const modelOptions = { ...reviewedSaveOptions, workspace: true, assist: true };
const proposedTerms = {
  ...fixtureTerms,
  quote_reference: 'Q-MODEL-REVIEW',
};

function quoteProposal(explicitBasis: boolean) {
  return {
    kind: 'supplier_quote_review',
    source: 'model',
    terms: {
      article_id: null,
      supplier_id: null,
      quote_reference: null,
      quantity: proposedTerms.quantity,
      unit_price: {
        ...proposedTerms.unit_price,
        per: { value: '100', unit: explicitBasis ? 'EA' : null },
      },
    },
    reported_pack_size: '12',
    missing: [
      'article_id',
      'supplier_id',
      'quote_reference',
      ...(explicitBasis ? [] : ['price_basis_unit']),
    ],
    preview: null,
  };
}

test('bounded quote response preserves unknown terms and rejects a substituted selection or preview', () => {
  const proposal = quoteProposal(false);
  expect(decodeWorkspaceQuoteProposal(proposal)).toEqual({
    quantity: { value: '2', unit: 'CASE' },
    amount: '0.45',
    currency: 'EUR',
    basis: '100',
    priceUnit: null,
    reportedPackSize: '12',
    missing: [
      'supplierQuoteArticle',
      'supplierQuoteSupplier',
      'supplierQuoteReference',
      'quotePriceUnit',
    ],
  });
  expect(decodeWorkspaceQuoteProposal(quoteProposal(true))?.priceUnit).toBe(
    'EA',
  );
  for (const invalid of [
    { ...proposal, missing: proposal.missing.slice(0, -1) },
    {
      ...proposal,
      terms: { ...proposal.terms, article_id: proposedTerms.article_id },
    },
    { ...proposal, reported_pack_size: '1e10' },
    { ...proposal, preview: reviewedFixture.review_response.calculation },
    { ...proposal, review_token: reviewedFixture.review_response.review_token },
  ]) {
    expect(decodeWorkspaceQuoteProposal(invalid)).toBeNull();
  }
});

async function interceptQuoteGoal(
  page: Page,
  reply: (route: Route) => Promise<void>,
) {
  await page.route(`**${goalPath}`, (route) => {
    const request = route.request();
    const headers = request.headers();
    expect(new URL(request.url()).search).toBe('');
    if (request.method() === 'HEAD') {
      expect(headers['authorization']).toBeUndefined();
      expect(headers['x-erp4us-organization']).toBeUndefined();
      expect(request.postData()).toBeNull();
      return route.fulfill({
        status: 204,
        headers: { 'X-Erp4us-Workspace-Intent-Contract': 'read-v1' },
      });
    }
    expect(request.method()).toBe('POST');
    expect(headers['x-erp4us-tenant']).toBe(tenant_id);
    expect(headers['x-erp4us-organization']).toBe(organization_id);
    return reply(route);
  });
}

for (const explicitBasis of [false, true]) {
  test(`fixture: assisted quote ${explicitBasis ? 'with an explicit unit' : 'with a missing unit'} uses bound buyer review`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    const text = explicitBasis ? explicitQuote : bareQuote;
    const writes: string[] = [];
    let proposals = 0;
    await interceptQuoteGoal(page, (route) => {
      expect(route.request().postDataJSON()).toEqual({
        text,
        allow_model: true,
      });
      proposals++;
      return route.fulfill({ json: quoteProposal(explicitBasis) });
    });
    const evidence = {
      ...calculation,
      terms: proposedTerms,
      rounding: reviewedFixture.review_response.calculation.rounding,
    };
    const token = reviewedFixture.review_response.review_token;
    let id = '';
    let returnedEvidence = evidence;
    await page.route(/\/v1\/procurement\/supplier-quote-draft/, (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      writes.push(path);
      if (path.endsWith('/preview') && path.startsWith(quoteDrafts)) {
        id = path.slice(quoteDrafts.length).split('/')[0];
        expect(id).toMatch(/^[a-f0-9-]{36}$/);
        expect(path).toBe(policyDraftPreview(id));
        expect(request.postDataJSON()).toEqual(proposedTerms);
        return route.fulfill({
          json: { calculation: returnedEvidence, review_token: token },
        });
      }
      expect(path).toBe(policyRead(id));
      expect(request.postDataJSON()).toEqual({
        terms: proposedTerms,
        review_token: token,
      });
      return route.fulfill({
        status: 201,
        json: { draft_id: id, status: 'draft', calculation: evidence },
      });
    });
    await openQuote(page, modelOptions);
    const input = page.getByLabel('What do you want to do?');
    await input.fill(text);
    await input.press('Enter');
    expect(proposals).toBe(0);
    await page.getByRole('button', { name: assistSend }).press('Enter');
    const transfer = page.getByRole('button', { name: useProposal });
    await expect(transfer).toBeVisible();
    await expect(
      page.getByText('Reported units per pack', { exact: true }),
    ).toBeVisible();
    if (!explicitBasis)
      await expect(
        page.getByRole('listitem').filter({ hasText: /^Price unit$/ }),
      ).toBeVisible();
    expect(writes).toEqual([]);
    await transfer.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${quotePage}$`));
    expect(
      await page.evaluate(() => JSON.stringify(history.state)),
    ).not.toContain('0.45');
    const priceUnit = page.getByLabel('Price unit', { exact: true });
    await expect(priceUnit).toHaveValue(explicitBasis ? 'EA' : '');
    await expect(page.getByLabel('Price amount')).toHaveValue('0.45');
    await expect(page.getByLabel('Quantity', { exact: true })).toHaveValue('2');
    const review = page.getByRole('button', { name: halfUpPreviewButton });
    const save = page.getByRole('button', {
      name: halfUpSaveButton,
      exact: true,
    });
    await expect(page.getByLabel('Article ID')).toHaveValue('');
    await expect(page.getByLabel('Supplier ID')).toHaveValue('');
    await expect(page.getByLabel('Supplier quote reference')).toHaveValue('');
    await review.press('Enter');
    await expect(page.getByText(/Check the scoped IDs/)).toBeVisible();
    expect(writes).toEqual([]);
    await page.getByLabel('Article ID').fill(proposedTerms.article_id);
    await page.getByLabel('Supplier ID').fill(proposedTerms.supplier_id);
    await page
      .getByLabel('Supplier quote reference')
      .fill(proposedTerms.quote_reference);
    if (!explicitBasis) {
      await review.press('Enter');
      await expect(page.getByText(/Check the scoped IDs/)).toBeVisible();
      expect(writes).toEqual([]);
      await priceUnit.fill('EA');
      returnedEvidence = {
        ...evidence,
        pack_rule: {
          ...evidence.pack_rule,
          organization_id: foreignOrganization,
        },
      };
      await review.press('Enter');
      await expect(
        page.getByText('Procurement evidence is unavailable.'),
      ).toBeVisible();
      await expect(save).toHaveCount(0);
      returnedEvidence = {
        ...evidence,
        pack_rule: {
          ...evidence.pack_rule,
          stock_per_purchase: { value: '10', unit: 'EA' },
        },
      };
      await review.press('Enter');
      await expect(
        page.getByText(/reported pack size does not match/),
      ).toBeVisible();
      await expect(save).toHaveCount(0);
      returnedEvidence = evidence;
    }
    await review.press('Enter');
    const result = page.getByRole('region', { name: halfUpReviewRegion });
    for (const value of ['24 EA', 'EUR 0.108', 'EUR 0.11']) {
      await expect(result.getByText(value, { exact: true })).toBeVisible();
    }
    await expect(result.getByText(id, { exact: true })).toBeVisible();
    await expect(page.getByText(token)).toHaveCount(0);
    expect(writes.every((path) => path.endsWith('/preview'))).toBe(true);
    expect(proposals).toBe(1);
    if (explicitBasis) {
      const axe = await new AxeBuilder({ page }).analyze();
      expect(axe.violations).toEqual([]);
    }
    await save.press('Enter');
    await expect(
      page.getByRole('region', { name: policySavedRegion }),
    ).toBeVisible();
    expect(writes.at(-1)).toBe(policyRead(id));
    expect(proposals).toBe(1);
  });
}

test('fixture: assisted quote failures and stale scope cannot open buyer review', async ({
  page,
}) => {
  const unexpected = [
    {
      json: { kind: 'clarification', reason: 'quote_terms' },
      banner: /could not be interpreted unambiguously/,
    },
    {
      json: { kind: 'clarification', reason: 'unsupported' },
      banner: /question needs clarification/,
    },
    {
      json: { kind: 'clarification', reason: 'model_unavailable' },
      banner: /Model assistance is unavailable/,
    },
    {
      json: {
        ...quoteProposal(true),
        preview: reviewedFixture.review_response.calculation,
      },
      banner: /invalid or mismatched evidence/,
    },
  ];
  let response: unknown;
  await interceptQuoteGoal(page, (route) => route.fulfill({ json: response }));
  await openQuote(page, modelOptions);
  const input = page.getByLabel('What do you want to do?');
  const send = page.getByRole('button', { name: assistSend });
  const transfer = page.getByRole('button', { name: useProposal });
  await input.fill(explicitQuote);
  for (const { json, banner } of unexpected) {
    response = json;
    await send.press('Enter');
    await expect(page.getByText(banner)).toBeVisible();
    await expect(transfer).toHaveCount(0);
  }
  response = quoteProposal(true);
  await send.press('Enter');
  await expect(transfer).toBeVisible();
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(transfer).toHaveCount(0);
  await openWorkspaceConversation(page);
  await page.getByRole('link', { name: quoteTitle }).press('Enter');
  await expect(page.getByLabel('Price amount')).toHaveValue('');
  await expect(page.getByRole('button', { name: previewButton })).toBeVisible();
});

test('fixture: quote model opt-in is separate from direct buyer review', async ({
  page,
}) => {
  const goalRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === goalPath)
      goalRequests.push(request.method());
  });
  await openQuote(page, { ...modelOptions, assist: false });
  const input = page.getByLabel('What do you want to do?');
  await input.fill(explicitQuote);
  await input.press('Enter');
  await expect(page.getByRole('button', { name: assistSend })).toHaveCount(0);
  await page.getByRole('link', { name: quoteTitle }).press('Enter');
  await expect(
    page.getByRole('button', { name: halfUpPreviewButton }),
  ).toBeVisible();
  expect(goalRequests).toEqual([]);
});

for (const language of ['en', 'de'] as const) {
  test(`fixture: ${language} explicitly saves the reviewed half-up draft and reopens it by keyboard`, async ({
    page,
  }) => {
    const de = language === 'de';
    await page.setViewportSize({ width: 320, height: 900 });
    let id = '';
    let writes = 0;
    await page.route(reviewedPreviewRoute, (route) => {
      const request = route.request();
      const url = new URL(request.url());
      id = url.pathname.slice(quoteDrafts.length).split('/')[0];
      expect(url.pathname).toBe(policyDraftPreview(id));
      expect(id).toMatch(/^[a-f0-9-]{36}$/);
      expect(url.search).toBe('');
      expect(request.method()).toBe('POST');
      expect(request.postDataJSON()).toEqual(halfUpTerms);
      expect(request.headers()['x-erp4us-organization']).toBe(organization_id);
      return route.fulfill({ json: reviewedFixture.review_response });
    });
    await page.route(reviewedDraftRoute, (route) => {
      const request = route.request();
      expect(new URL(request.url()).pathname).toBe(policyRead(id));
      if (request.method() === 'POST') {
        writes++;
        expect(request.postDataJSON()).toEqual(reviewedFixture.save_request);
      } else {
        expect(request.method()).toBe('GET');
      }
      return route.fulfill({
        status: request.method() === 'POST' ? 201 : 200,
        json: {
          draft_id: id,
          status: 'draft',
          calculation: reviewedFixture.review_response.calculation,
        },
      });
    });
    await openQuote(page, reviewedSaveOptions);
    if (de) await setWorkspaceLanguage(page, 'de');
    await fillSupplierQuote(page, halfUpTerms, de);
    await page
      .getByRole('button', {
        name: de ? 'Mit Rundungsregel Revision 2 prüfen' : halfUpPreviewButton,
      })
      .press('Enter');
    const review = page.getByRole('region', {
      name: de
        ? 'Prüfung des Einkaufs mit Rundungsregel Revision 2'
        : halfUpReviewRegion,
    });
    await expect(review).toContainText(de ? 'EUR 1,005' : 'EUR 1.005');
    await expect(review).toContainText(de ? 'EUR 1,01' : 'EUR 1.01');
    await expect(review).toContainText(id);
    await expect(
      page.getByText(reviewedFixture.review_response.review_token),
    ).toHaveCount(0);
    expect(writes).toBe(0);
    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(accessibility.violations).toEqual([]);
    await page
      .getByRole('button', {
        name: de
          ? 'Unverbindlichen Entwurf mit Revision 2 speichern'
          : halfUpSaveButton,
        exact: true,
      })
      .press('Space');
    const saved = page.getByRole('region', {
      name: de
        ? 'Entwurf mit gespeicherter Rundungsregel (schreibgeschützt)'
        : policySavedRegion,
    });
    await expect(saved).toContainText(id);
    await expect(
      page.getByLabel(de ? 'ID des gespeicherten Entwurfs' : 'Saved draft ID'),
    ).toHaveValue(id);
    await page
      .getByRole('button', {
        name: de
          ? 'Entwurf mit gespeicherter Rundungsregel abrufen'
          : policyReadButton,
      })
      .press('Enter');
    await expect(
      page.getByText(
        de
          ? 'Der Einkauf hat die ursprünglich gespeicherten Nachweise geliefert.'
          : 'Procurement returned the original saved evidence.',
      ),
    ).toBeVisible();
    await expect(saved).toContainText(de ? 'EUR 1,01' : 'EUR 1.01');
    expect(writes).toBe(1);
  });
}

const configuredEvidence = configuredFixture.calculation;
const configuredTerms = configuredEvidence.terms;
const configuredToken = reviewedFixture.review_response.review_token;
const configuredPermissions = permissions.map((permission) =>
  permission === 'master-data.article-pack-rule.read'
    ? 'master-data.article-unit-roles.read'
    : permission,
);
const configuredOptions = {
  enabled: true,
  configuredUnits: true,
  grants: configuredPermissions,
};
const configuredPreview = 'Review with configured Article units';
const configuredSave = 'Save non-binding draft with configured units';
const configuredRead = 'Read draft with configured units';
const configuredPath = (id: string) => `${quoteDrafts}${id}/configured-units`;

for (const language of ['en', 'de'] as const) {
  test(`fixture: ${language} reviews, saves and reopens configured unit evidence by keyboard`, async ({
    page,
  }) => {
    const de = language === 'de';
    await page.setViewportSize({ width: 320, height: 900 });
    const evidence = de
      ? {
          ...configuredEvidence,
          terms: {
            ...configuredTerms,
            quantity: { value: '0.125', unit: 'KG' },
            unit_price: {
              amount: '8.04',
              currency: 'EUR',
              per: { value: '1', unit: 'KG' },
            },
          },
          unit_roles: {
            article_id: configuredTerms.article_id,
            tenant_id,
            organization_id,
            revision: 3,
            stock: { unit: 'KG', increment: '0.125' },
            purchase: { unit: 'KG', increment: '0.125', stock_per_unit: '1' },
          },
          stock_quantity: { value: '0.125', unit: 'KG' },
          unrounded_net: {
            numerator: '201',
            denominator: '200',
            decimal: '1.005',
          },
          rounded_net: { amount: '1.01', currency: 'EUR' },
        }
      : configuredEvidence;
    let id = '';
    const operations: string[] = [];
    await page.route(/\/v1\/procurement\/supplier-quote-draft/, (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = request.headers();
      expect(url.search).toBe('');
      expect(headers['x-erp4us-tenant']).toBe(tenant_id);
      expect(headers['x-erp4us-organization']).toBe(organization_id);
      expect(headers['authorization']).toBe('Bearer synthetic-quote-buyer');
      if (url.pathname.endsWith('/preview')) {
        id = url.pathname.slice(quoteDrafts.length).split('/')[0];
        expect(id).toMatch(/^[a-f0-9-]{36}$/);
        expect(url.pathname).toBe(`${configuredPath(id)}/preview`);
        expect(request.method()).toBe('POST');
        expect(request.postDataJSON()).toEqual(evidence.terms);
        operations.push('review');
        return route.fulfill({
          json: { calculation: evidence, review_token: configuredToken },
        });
      }
      expect(url.pathname).toBe(configuredPath(id));
      const saving = request.method() === 'POST';
      expect(request.postDataJSON()).toEqual(
        saving
          ? { terms: evidence.terms, review_token: configuredToken }
          : null,
      );
      operations.push(saving ? 'save' : request.method());
      return route.fulfill({
        status: saving ? 201 : 200,
        json: { draft_id: id, status: 'draft', calculation: evidence },
      });
    });
    await openQuote(page, configuredOptions);
    if (de) await setWorkspaceLanguage(page, 'de');
    await page
      .getByText(
        de
          ? 'Hilfe zu konfigurierten Artikeleinheiten'
          : 'About configured Article units',
        {
          exact: true,
        },
      )
      .press('Enter');
    await expect(
      page.getByText(
        de
          ? /Die Angebotsmenge in der Einkaufseinheit/
          : /Enter the quoted quantity/,
      ),
    ).toBeVisible();
    await fillSupplierQuote(page, evidence.terms, de);
    const help = page.getByRole('button', {
      name: de ? 'Hilfe zum Bereich' : 'View help',
    });
    const basis = page.getByLabel(de ? 'Preisbasis (je)' : 'Price basis (per)');
    await expect(basis).toHaveAccessibleDescription(
      de ? /45 EUR je 100 Stück/ : /EUR 45 per 100 pieces/,
    );
    await help.press('Enter');
    const title = de ? 'Hilfe zum Lieferantenangebot' : 'Supplier quote guide';
    const guide = page.getByRole('complementary', { name: title });
    await expect(guide.getByRole('heading', { name: title })).toBeFocused();
    await expect(guide).toContainText(/2 CASE.*24 EA/);
    await expect(guide).toContainText(
      de ? /unverbindlichen Entwurf/ : /non-binding draft/,
    );
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(help).toBeFocused();
    await expect(basis).toHaveValue(evidence.terms.unit_price.per.value);
    expect(operations).toEqual([]);
    await page
      .getByRole('button', {
        name: de
          ? 'Mit konfigurierten Artikeleinheiten prüfen'
          : configuredPreview,
      })
      .press('Enter');
    const review = page.getByRole('region', {
      name: de
        ? 'Prüfung des Einkaufs mit konfigurierten Artikeleinheiten'
        : 'Procurement review with configured Article units',
    });
    for (const value of de
      ? [
          'EUR 1,005',
          'EUR 1,01',
          '0,125 KG',
          '1 KG = 1 KG',
          'Von der Lagereinheit übernommen (keine Verpackungsregel)',
          'EUR 8,04 je 1 KG',
        ]
      : [
          'EUR 0.108',
          'EUR 0.11',
          '24 EA',
          '1 CASE = 12 EA',
          'EUR 0.45 per 100 EA',
          `${configuredEvidence.unit_roles.purchase_pack_rule.rule_id} · Revision 1`,
        ]) {
      await expect(
        review.getByText(value, { exact: true }).first(),
      ).toBeVisible();
    }
    await expect(review.getByText(id, { exact: true })).toBeVisible();
    await expect(page.getByText(configuredToken)).toHaveCount(0);
    expect(operations).toEqual(['review']);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await review
      .getByRole('button', {
        name: de
          ? 'Unverbindlichen Entwurf mit konfigurierten Einheiten speichern'
          : configuredSave,
      })
      .press('Space');
    const saved = page.getByRole('region', {
      name: de
        ? 'Gespeicherter Entwurf mit konfigurierten Artikeleinheiten'
        : 'Saved draft with configured Article units',
    });
    await expect(saved).toContainText(id);
    const frozen = await saved.innerText();
    await page
      .getByRole('button', {
        name: de
          ? 'Entwurf mit konfigurierten Einheiten abrufen'
          : configuredRead,
      })
      .press('Enter');
    await expect(
      page.getByText(
        de ? /ursprünglich gespeicherten Nachweise/ : /original saved evidence/,
      ),
    ).toBeVisible();
    expect(await saved.innerText()).toBe(frozen);
    expect(operations).toEqual(['review', 'save', 'GET']);
  });
}

test('fixture: configured quote failures stay distinct and uncertain save reuses the same command', async ({
  page,
}) => {
  const reviewResponse = {
    calculation: configuredEvidence,
    review_token: configuredToken,
  };
  let preview: { status?: number; json?: unknown } = { status: 404 };
  const ids: string[] = [];
  const writes: { url: string; body: string | null }[] = [];
  let draftFound = false;
  await page.route(`**${configuredPath('*')}/preview`, (route) => {
    ids.push(route.request().url().split('/').at(-3) ?? '');
    return route.fulfill(preview);
  });
  await page.route(`**${configuredPath('*')}`, (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      return draftFound
        ? route.fulfill({
            json: {
              ...configuredFixture,
              draft_id: ids.at(-1),
              calculation: {
                ...configuredEvidence,
                unit_roles: { ...configuredEvidence.unit_roles, revision: 2 },
              },
            },
          })
        : route.fulfill({ status: 404 });
    }
    writes.push({ url: request.url(), body: request.postData() });
    if (writes.length === 1) return route.fulfill({ status: 409 });
    if (writes.length === 2) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: { ...configuredFixture, draft_id: ids.at(-1) },
    });
  });
  await openQuote(page, configuredOptions);
  await fillSupplierQuote(page, configuredTerms);
  const review = page.getByRole('button', { name: configuredPreview });
  const save = page.getByRole('button', { name: configuredSave });
  for (const [status, message] of [
    [404, /no configured Article unit roles/],
    [403, /Access denied/],
    [422, /exact increments and numeric limits/],
    [503, /evidence is unavailable/],
  ] as const) {
    preview = { status };
    await review.press('Enter');
    await expect(page.getByText(message)).toBeVisible();
    await expect(save).toHaveCount(0);
  }
  preview = {
    json: {
      ...reviewResponse,
      calculation: {
        ...configuredEvidence,
        unit_roles: {
          ...configuredEvidence.unit_roles,
          organization_id: foreignOrganization,
        },
      },
    },
  };
  // The preceding 503 shows the same message; wait for this review to settle.
  const foreignPreview = page.waitForResponse(
    `**${configuredPath('*')}/preview`,
  );
  await review.press('Enter');
  await foreignPreview;
  await expect(review).toBeEnabled();
  await expect(page.getByText(/evidence is unavailable/)).toBeVisible();
  await expect(save).toHaveCount(0);
  preview = { json: reviewResponse };
  await review.press('Enter');
  await expect(save).toBeVisible();
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(save).toHaveCount(0);
  await scope.selectOption({ index: 0 });
  await fillSupplierQuote(page, configuredTerms);
  await review.press('Enter');
  await save.press('Enter');
  await expect(page.getByText(/review is stale/)).toBeVisible();
  await expect(save).toHaveCount(0);
  await review.press('Enter');
  await save.press('Enter');
  await expect(page.getByText(/save could not be confirmed/)).toBeVisible();
  const checkDraft = page.getByRole('button', {
    name: 'Check this draft by ID',
  });
  await checkDraft.press('Enter');
  await expect(page.getByText(/save is still unconfirmed/)).toBeVisible();
  draftFound = true;
  await checkDraft.press('Enter');
  await expect(
    page.getByText(/read does not confirm the attempted save/),
  ).toBeVisible();
  await expect(
    page.getByRole('region', {
      name: 'Saved draft with configured Article units',
    }),
  ).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(writes[0].url).not.toBe(writes[1].url);
  await page.getByRole('button', { name: retryButton }).press('Enter');
  await expect(
    page.getByRole('region', {
      name: 'Saved draft with configured Article units',
    }),
  ).toBeVisible();
  expect(writes).toHaveLength(3);
  expect(writes[2]).toEqual(writes[1]);
});

test('fixture: configured review requires correction when the reported model pack size disagrees', async ({
  page,
}) => {
  await interceptQuoteGoal(page, (route) => {
    expect(route.request().postDataJSON()).toEqual({
      text: explicitQuote,
      allow_model: true,
    });
    return route.fulfill({
      json: { ...quoteProposal(true), reported_pack_size: '10' },
    });
  });
  const terms = {
    ...configuredTerms,
    quote_reference: proposedTerms.quote_reference,
  };
  const ids: string[] = [];
  await page.route(/\/v1\/procurement\/supplier-quote-draft/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const id = path.slice(quoteDrafts.length).split('/')[0];
    expect(path).toBe(`${configuredPath(id)}/preview`);
    expect(request.method()).toBe('POST');
    expect(request.postDataJSON()).toEqual(terms);
    ids.push(id);
    return route.fulfill({
      json: {
        calculation: { ...configuredEvidence, terms },
        review_token: configuredToken,
      },
    });
  });
  await openQuote(page, {
    ...modelOptions,
    configuredUnits: true,
    grants: [...permissions, 'master-data.article-unit-roles.read'],
  });
  await page.getByLabel('What do you want to do?').fill(explicitQuote);
  await page.getByRole('button', { name: assistSend }).press('Enter');
  await page.getByRole('button', { name: useProposal }).press('Enter');
  await expect(page).toHaveURL(new RegExp(`${quotePage}$`));
  expect(ids).toEqual([]);
  await expect(page.getByLabel('Price amount')).toHaveValue('0.45');
  await page.getByLabel('Article ID').fill(terms.article_id);
  await page.getByLabel('Supplier ID').fill(terms.supplier_id);
  await page.getByLabel('Supplier quote reference').fill(terms.quote_reference);
  const review = page.getByRole('button', { name: configuredPreview });
  const save = page.getByRole('button', { name: configuredSave });
  await review.press('Enter');
  await expect(
    page.getByText(/suggested pack size or unit differs/),
  ).toBeVisible();
  await expect(
    page.getByText('Configured purchase-to-stock ratio: 1 CASE = 12 EA'),
  ).toBeVisible();
  await expect(save).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: halfUpPreviewButton }),
  ).toHaveCount(0);
  const correction = page.getByLabel(
    'Pack size verified against the original quote',
  );
  await correction.fill('12');
  await expect(save).toHaveCount(0);
  await review.press('Enter');
  await expect(save).toBeVisible();
  expect(ids).toHaveLength(2);
  expect(ids[1]).not.toBe(ids[0]);
  await correction.fill('10');
  await expect(save).toHaveCount(0);
});

test('fixture: a stale review needs a fresh ID and uncertain acknowledgement retries the same reviewed command', async ({
  page,
}) => {
  const previews: string[] = [];
  const writes: { path: string; body: string | null }[] = [];
  await page.route(reviewedPreviewRoute, (route) => {
    previews.push(new URL(route.request().url()).pathname);
    return route.fulfill({ json: reviewedFixture.review_response });
  });
  await page.route(reviewedDraftRoute, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    writes.push({ path, body: request.postData() });
    if (writes.length === 1) return route.fulfill({ status: 409 });
    const id = path.slice(quoteDrafts.length).split('/')[0];
    return route.fulfill({
      status: writes.length === 2 ? 201 : 200,
      json: {
        draft_id: writes.length === 2 ? reviewedFixture.draft_id : id,
        status: 'draft',
        calculation: reviewedFixture.review_response.calculation,
      },
    });
  });
  await openQuote(page, reviewedSaveOptions);
  await fillSupplierQuote(page, halfUpTerms);
  const preview = page.getByRole('button', { name: halfUpPreviewButton });
  const save = page.getByRole('button', {
    name: halfUpSaveButton,
    exact: true,
  });
  await preview.press('Enter');
  await expect(save).toBeVisible();
  const quantity = page.getByLabel('Quantity', { exact: true });
  await quantity.fill('3');
  await expect(save).toHaveCount(0);
  await quantity.fill('2');
  await expect(save).toHaveCount(0);
  await preview.press('Enter');
  await save.press('Enter');
  await expect(page.getByText(/review is stale/)).toBeVisible();
  await expect(save).toHaveCount(0);
  await preview.press('Enter');
  await save.press('Enter');
  await expect(page.getByText(/save could not be confirmed/)).toBeVisible();
  await page.getByRole('button', { name: retryButton }).press('Enter');
  await expect(
    page.getByRole('region', { name: policySavedRegion }),
  ).toBeVisible();
  expect(new Set(previews).size).toBe(3);
  expect(previews.slice(1)).toEqual(
    writes.slice(0, 2).map(({ path }) => `${path}/preview`),
  );
  expect(writes).toHaveLength(3);
  expect(writes[2]).toEqual(writes[1]);
});

test('fixture: denied scope, malformed owner evidence, scope changes and expiry invalidate half-up review', async ({
  page,
}) => {
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  const claims = Buffer.from(
    JSON.stringify({ exp: start.getTime() / 1000 + 300 }),
  ).toString('base64url');
  let response: { status?: number; json?: unknown };
  await page.route(reviewedPreviewRoute, (route) => route.fulfill(response));
  await openQuote(page, reviewedSaveOptions, `synthetic.${claims}.fixture`);
  const preview = page.getByRole('button', { name: halfUpPreviewButton });
  const save = page.getByRole('button', {
    name: halfUpSaveButton,
    exact: true,
  });
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await fillSupplierQuote(page, halfUpTerms);
  response = { status: 403 };
  await preview.press('Enter');
  await expect(
    page.getByText(/Access denied for this supplier quote action/),
  ).toBeVisible();
  await expect(save).toHaveCount(0);
  await scope.selectOption({ index: 0 });
  await fillSupplierQuote(page, halfUpTerms);
  for (const json of [
    { ...reviewedFixture.review_response, review_token: 'invalid' },
    { ...reviewedFixture.review_response, draft_id: reviewedFixture.draft_id },
    { ...reviewedFixture.review_response, calculation: historicalMidpoint },
  ]) {
    response = { json };
    const requested = page.waitForResponse((result) =>
      result.url().endsWith('/policy-versioned/preview'),
    );
    await preview.press('Enter');
    await requested;
    await expect(preview).toBeEnabled();
    await expect(page.getByText(/evidence is unavailable/)).toBeVisible();
    await expect(save).toHaveCount(0);
  }
  response = { json: reviewedFixture.review_response };
  await preview.press('Enter');
  await expect(save).toBeVisible();
  await scope.selectOption({ index: 1 });
  await expect(save).toHaveCount(0);
  await scope.selectOption({ index: 0 });
  await fillSupplierQuote(page, halfUpTerms);
  await preview.press('Enter');
  await expect(save).toBeVisible();
  await page.clock.fastForward(301_000);
  await expect(save).toHaveCount(0);
  await expect(preview).toHaveCount(0);
});

for (const language of ['en', 'de'] as const) {
  test(`fixture: ${language} selects exact records, reviews owner values and saves only by explicit keyboard action`, async ({
    page,
  }) => {
    const de = language === 'de';
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ colorScheme: de ? 'dark' : 'light' });
    let previews = 0;
    let saves = 0;
    await page.route('**/v1/articles:find-by-name?*', (route) => {
      expect(new URL(route.request().url()).searchParams.get('name')).toBe(
        article.name,
      );
      expect(route.request().headers()['x-erp4us-organization']).toBe(
        organization_id,
      );
      return route.fulfill({
        json: {
          matches: [
            {
              ...article,
              id: '00000000-0000-4000-8000-000000000001',
              sku: 'A-OTHER',
            },
            article,
          ],
          hasMore: false,
        },
      });
    });
    await page.route('**/v1/articles:find-by-sku?*', (route) => {
      expect(new URL(route.request().url()).searchParams.get('sku')).toBe(
        article.sku,
      );
      return route.fulfill({
        json: { ...article, tenant_id, organization_id },
      });
    });
    await page.route('**/v1/partners?*', (route) => {
      const request = route.request();
      expect(request.method()).toBe('GET');
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant_id);
      expect(request.headers()['x-erp4us-organization']).toBe(organization_id);
      const query = new URL(request.url()).searchParams;
      expect(query.get('role')).toBe('supplier');
      expect(query.has('name')).toBe(false);
      const after = query.get('after');
      if (after) expect(after).toBe('A-SUPPLIER');
      return route.fulfill({
        json: after
          ? { items: [supplier], next_after: null }
          : {
              items: [
                {
                  ...supplier,
                  id: '00000000-0000-4000-8000-000000000002',
                  code: 'A-SUPPLIER',
                },
              ],
              next_after: 'A-SUPPLIER',
            },
      });
    });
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
    await openQuote(page, { enabled: true, grants: lookupPermissions });
    if (de) await setWorkspaceLanguage(page, 'de');
    await selectQuoteReferences(page, de);
    await fillSupplierQuoteTerms(page, fixtureTerms, de);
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
      reviewed.getByText(
        de
          ? /supplier-quote-net-line · Revision 1.*zur geraden Ziffer/
          : /supplier-quote-net-line · Revision 1.*ties go to the even digit/,
      ),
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

const historical = policyFixture.historical_half_even_draft;
const halfUp = policyFixture.half_up_reader_example;

test('fixture: a saved quote bookmark reopens only in its verified scope', async ({
  page,
}) => {
  const readGrant = permissions[1];
  await openQuote(page, { enabled: true, grants: [readGrant] });
  const target = `${quotePage}/${halfUp.draft_id}?tenant=${tenant_id}&organization=${organization_id}`;
  const ownerPath = policyRead(halfUp.draft_id);
  const calls: string[] = [];
  let status = 200;
  await page.route(/\/v1\/procurement\/supplier-quote-draft/, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(request.method());
    expect(request.method()).toBe('GET');
    expect(url.pathname + url.search).toBe(ownerPath);
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant_id);
    expect(request.headers()['x-erp4us-organization']).toBe(organization_id);
    return route.fulfill({ status, json: halfUp });
  });
  await page.getByLabel('Saved draft ID').fill(halfUp.draft_id);
  await page.getByRole('button', { name: policyReadButton }).press('Enter');
  const link = page.getByRole('link', { name: 'Open saved supplier quote' });
  await expect(link).toHaveAttribute('href', target);
  await link.press('Enter');
  const main = page.getByRole('main');
  const amount = main.getByText('EUR 1.01', { exact: true });
  await expect(page).toHaveURL(target);
  await expect(amount).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(quotePage);
  await page.goForward();
  await expect(page).toHaveURL(target);
  await expect(amount).toBeVisible();

  await page.reload();
  await expect(main).toContainText('Sign in');
  await openWorkspaceAccess(page, { keyboard: true });
  await page
    .getByRole('button', { name: 'Sign in with Keycloak' })
    .press('Enter');
  await expect(page).toHaveURL(target);
  await expect(amount).toBeVisible();
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption('1');
  await expect(amount).toHaveCount(0);
  await expect(main).toContainText(
    'Select the company and organization from the link',
  );
  expect(calls).toHaveLength(4);
  for (const [result, message] of [
    [403, /Access denied/],
    [404, /draft was not found/],
    [503, /unavailable/],
  ] as const) {
    status = result;
    await scope.selectOption('0');
    await expect(main).toContainText(message);
    await expect(amount).toHaveCount(0);
    await scope.selectOption('1');
  }
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `**${ownerPath}`,
    async (route) => {
      expect(route.request().method()).toBe('GET');
      await delayed;
      await route.fulfill({ json: halfUp });
    },
    { times: 1 },
  );
  const requested = page.waitForRequest(`**${ownerPath}`);
  await scope.selectOption('0');
  await requested;
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => new URL(request.url()).pathname === ownerPath,
  });
  await scope.selectOption('1');
  try {
    await aborted;
    await expect(amount).toHaveCount(0);
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
  } finally {
    release();
  }
  await page.goto(`${target}&tenant=${tenant_id}`);
  await expect(main).toContainText(
    'where you have permission to open this record',
  );
  expect(calls).toEqual(Array<string>(7).fill('GET'));
});

for (const language of ['en', 'de'] as const) {
  test(`fixture: ${language} keyboard actions review revision 2 and reopen both policies without a write`, async ({
    page,
  }) => {
    const de = language === 'de';
    await page.setViewportSize({ width: 320, height: 900 });
    const calls: string[] = [];
    await page.route(/\/v1\/procurement\/supplier-quote-draft/, (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      calls.push(`${request.method()} ${path}`);
      expect(request.headers()['x-erp4us-tenant']).toBe(tenant_id);
      expect(request.headers()['x-erp4us-organization']).toBe(organization_id);
      if (path === policyPreview) {
        expect(request.postDataJSON()).toEqual(halfUp.calculation.terms);
        return route.fulfill({ json: halfUp.calculation });
      }
      return route.fulfill({
        json: path === policyRead(historical.draft_id) ? historical : halfUp,
      });
    });
    await openQuote(page);
    if (de) await setWorkspaceLanguage(page, 'de');
    await fillSupplierQuote(page, halfUp.calculation.terms, de);
    const preview = page.getByRole('button', {
      name: de ? 'Vorschau mit Rundungsregel Revision 2' : policyPreviewButton,
    });
    const review = page.getByRole('region', {
      name: de
        ? 'Vorschau mit Rundungsregel Revision 2 (schreibgeschützt)'
        : policyReviewRegion,
    });
    const save = page.getByRole('button', {
      name: de ? 'Unverbindlichen Entwurf speichern' : saveButton,
    });
    await page
      .getByRole('button', {
        name: de ? 'Vorschau vom Einkauf abrufen' : previewButton,
      })
      .focus();
    await page.keyboard.press('Shift+Tab');
    await expect(preview).toBeFocused();
    expect(calls).toEqual([]);
    await page.keyboard.press('Space');
    await expect(
      review.getByText(de ? 'EUR 1,005' : 'EUR 1.005', { exact: true }),
    ).toBeVisible();
    await expect(
      review.getByText(de ? 'EUR 1,01' : 'EUR 1.01', { exact: true }),
    ).toBeVisible();
    await expect(
      review.getByText(
        de
          ? /supplier-quote-net-line · Revision 2.*von null weg/
          : /supplier-quote-net-line · Revision 2.*away from zero/,
      ),
    ).toBeVisible();
    await expect(save).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    const id = page.getByLabel(
      de ? 'ID des gespeicherten Entwurfs' : 'Saved draft ID',
    );
    const read = page.getByRole('button', {
      name: de
        ? 'Entwurf mit gespeicherter Rundungsregel abrufen'
        : policyReadButton,
    });
    const saved = page.getByRole('region', {
      name: de
        ? 'Entwurf mit gespeicherter Rundungsregel (schreibgeschützt)'
        : policySavedRegion,
    });
    for (const [draft, amount] of [
      [historical, '1.00'],
      [halfUp, '1.01'],
    ] as const) {
      await id.fill(draft.draft_id);
      await id.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(read).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(
        saved.getByText(`EUR ${de ? amount.replace('.', ',') : amount}`, {
          exact: true,
        }),
      ).toBeVisible();
      await expect(saved).toContainText(draft.draft_id);
      await expect(review).toHaveCount(0);
      await expect(save).toHaveCount(0);
    }
    const formCalls = [
      `POST ${policyPreview}`,
      `GET ${policyRead(historical.draft_id)}`,
      `GET ${policyRead(halfUp.draft_id)}`,
    ];
    expect(calls).toEqual(formCalls);
    const detailTitle = de
      ? 'Gespeichertes Lieferantenangebot öffnen'
      : 'Open saved supplier quote';
    await saved.getByRole('link', { name: detailTitle }).press('Enter');
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 1, name: detailTitle }),
    ).toBeVisible();
    await expect(
      main.getByText(de ? 'EUR 1,01' : 'EUR 1.01', { exact: true }),
    ).toBeVisible();
    const help = page.getByRole('button', {
      name: de ? 'Hilfe zum Bereich' : 'View help',
    });
    await help.press('Enter');
    await expect(
      page.getByRole('complementary').getByRole('heading', { level: 2 }),
    ).toBeFocused();
    await expect(
      page.getByLabel(de ? 'Was möchtest du tun?' : 'What do you want to do?'),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(calls).toEqual([...formCalls, `GET ${policyRead(halfUp.draft_id)}`]);
  });
}

test('fixture: policy-versioned operations reject malformed, mismatched and denied evidence', async ({
  page,
}) => {
  let response: { status?: number; json?: unknown } = {};
  await page.route(`**${policyPreview}`, (route) => route.fulfill(response));
  await page.route(`**${policyRead(historical.draft_id)}`, (route) =>
    route.fulfill(response),
  );
  await openQuote(page);
  const preview = page.getByRole('button', { name: policyPreviewButton });
  const review = page.getByRole('region', { name: policyReviewRegion });
  const read = page.getByRole('button', { name: policyReadButton });
  const saved = page.getByRole('region', { name: policySavedRegion });
  const rev2 = halfUp.calculation;
  const unavailable = page.getByText('Procurement evidence is unavailable.');
  await fillSupplierQuote(page, rev2.terms);
  for (const invalid of [
    { json: historical.calculation },
    { json: halfUp },
    { status: 201, json: rev2 },
    {
      json: {
        ...rev2,
        terms: { ...rev2.terms, quote_reference: 'Unsubmitted terms' },
      },
    },
    {
      json: {
        ...rev2,
        pack_rule: { ...rev2.pack_rule, organization_id: foreignOrganization },
      },
    },
  ]) {
    response = invalid;
    const requested = page.waitForResponse(`**${policyPreview}`);
    await preview.press('Enter');
    await requested;
    await expect(preview).toBeEnabled();
    await expect(unavailable).toBeVisible();
    await expect(review).toHaveCount(0);
    await expect(page.getByRole('button', { name: saveButton })).toHaveCount(0);
  }
  await page.getByLabel('Saved draft ID').fill(historical.draft_id);
  for (const invalid of [
    { status: 206, json: historical },
    { json: historical.calculation },
    { json: { ...historical, draft_id: halfUp.draft_id } },
    { json: { ...historical, status: 'issued' } },
    {
      json: {
        ...historical,
        calculation: { ...rev2, rounding: { ...rev2.rounding, revision: 3 } },
      },
    },
    {
      json: {
        ...historical,
        calculation: {
          ...rev2,
          rounding: { ...rev2.rounding, mode: 'half-even' },
        },
      },
    },
    {
      json: {
        ...historical,
        calculation: {
          ...rev2,
          terms: { ...rev2.terms, organization_id: foreignOrganization },
        },
      },
    },
    {
      json: {
        ...historical,
        calculation: {
          ...rev2,
          pack_rule: { ...rev2.pack_rule, tenant_id: foreignOrganization },
        },
      },
    },
  ]) {
    response = invalid;
    const requested = page.waitForResponse(
      `**${policyRead(historical.draft_id)}`,
    );
    await read.press('Enter');
    await requested;
    await expect(read).toBeEnabled();
    await expect(unavailable).toBeVisible();
    await expect(saved).toHaveCount(0);
  }
  response = { json: historical };
  await read.press('Enter');
  await expect(saved).toBeVisible();
  response = { status: 403 };
  await read.press('Enter');
  await expect(
    page.getByText(/Access denied for this supplier quote action/),
  ).toBeVisible();
  await expect(saved).toHaveCount(0);
  response = { status: 404 };
  await read.press('Enter');
  await expect(page.getByText(/draft was not found/)).toBeVisible();
});

test('fixture: switching scope aborts a pending policy preview; expiry clears recorded-policy evidence', async ({
  page,
}) => {
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  const claims = Buffer.from(
    JSON.stringify({ exp: start.getTime() / 1000 + 300 }),
  ).toString('base64url');
  await openQuote(page, undefined, `synthetic.${claims}.fixture`);
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let completed = () => {};
  const complete = new Promise<void>((resolve) => {
    completed = resolve;
  });
  await page.route(`**${policyPreview}`, async (route) => {
    await delayed;
    await route.fulfill({ json: halfUp.calculation }).catch(() => {});
    completed();
  });
  await fillSupplierQuote(page, halfUp.calculation.terms);
  const requested = page.waitForRequest(`**${policyPreview}`);
  const canceled = page.waitForEvent('requestfailed', {
    predicate: (request) => new URL(request.url()).pathname === policyPreview,
  });
  await page.getByRole('button', { name: policyPreviewButton }).press('Enter');
  await requested;
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(page.getByText(/access scope changed/)).toBeVisible();
  release();
  await canceled;
  await complete;
  await scope.selectOption({ index: 0 });
  await expect(page.getByLabel('Quantity', { exact: true })).toHaveValue('');
  await expect(
    page.getByRole('region', { name: policyReviewRegion }),
  ).toHaveCount(0);

  await page.route(`**${policyRead(historical.draft_id)}`, (route) =>
    route.fulfill({ json: historical }),
  );
  await page.getByLabel('Saved draft ID').fill(historical.draft_id);
  const read = page.getByRole('button', { name: policyReadButton });
  await read.press('Enter');
  const saved = page.getByRole('region', { name: policySavedRegion });
  await expect(saved).toContainText('EUR 1.00');
  await page.clock.fastForward(301_000);
  await expect(saved).toHaveCount(0);
  await expect(read).toHaveCount(0);
});

test('fixture: all existing v1 quote operations reject revision 2 evidence', async ({
  page,
}) => {
  let previewCalculation = halfUpMidpoint;
  let savedCalculation = halfUpMidpoint;
  await page.route(`**${quotePreview}`, (route) =>
    route.fulfill({ json: previewCalculation }),
  );
  await page.route(`**${quoteDrafts}*`, (route) => {
    const request = route.request();
    return route.fulfill({
      status: request.method() === 'POST' ? 201 : 200,
      json: {
        ...fixture.saved_draft,
        draft_id: new URL(request.url()).pathname.slice(quoteDrafts.length),
        calculation: savedCalculation,
      },
    });
  });
  await openQuote(page);
  await fillSupplierQuote(page, historicalMidpoint.terms);
  const preview = page.getByRole('button', { name: previewButton });
  const save = page.getByRole('button', { name: saveButton });
  const review = page.getByRole('region', { name: reviewRegion });
  const saved = page.getByRole('region', { name: savedRegion });

  await preview.press('Enter');
  await expect(page.getByText(/evidence is unavailable/)).toBeVisible();
  await expect(review).toHaveCount(0);
  await expect(save).toHaveCount(0);

  previewCalculation = historicalMidpoint;
  await preview.press('Enter');
  await expect(review.getByText('EUR 1.00', { exact: true })).toBeVisible();
  await save.press('Enter');
  await expect(page.getByText(/save could not be confirmed/)).toBeVisible();
  await expect(saved).toHaveCount(0);

  const draftId = page.getByLabel('Saved draft ID');
  await draftId.fill(fixture.saved_draft.draft_id);
  await draftId.press('Enter');
  await expect(page.getByText(/evidence is unavailable/)).toBeVisible();
  await expect(saved).toHaveCount(0);

  savedCalculation = historicalMidpoint;
  await draftId.press('Enter');
  await expect(page.getByText(/original saved evidence/)).toBeVisible();
  await expect(saved.getByText('EUR 1.005', { exact: true })).toBeVisible();
  await expect(saved.getByText('EUR 1.00', { exact: true })).toBeVisible();
  await expect(saved.getByText(/Revision 1.*even digit/)).toBeVisible();
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(page.getByText(/access scope changed/)).toBeVisible();
  await expect(saved).toHaveCount(0);
});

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
  await openWorkspaceConversation(page);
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

test('fixture: missing, denied, foreign and stale reference evidence cannot be selected', async ({
  page,
}) => {
  let skuStatus = 404;
  await page.route('**/v1/articles:find-by-sku?*', (route) =>
    route.fulfill({
      status: skuStatus,
      json: { ...article, tenant_id, organization_id, revision: 2 },
    }),
  );
  await page.route('**/v1/articles:find-by-name?*', (route) =>
    route.fulfill({ json: { matches: [article], hasMore: false } }),
  );
  let supplierReply: 'empty' | 'unknown' | 'organization' | 'tenant' = 'empty';
  await page.route('**/v1/partners?*', (route) =>
    route.fulfill({
      json: {
        items:
          supplierReply === 'empty'
            ? []
            : [
                {
                  ...supplier,
                  tenant_id:
                    supplierReply === 'tenant'
                      ? foreignOrganization
                      : tenant_id,
                  organization_id:
                    supplierReply === 'organization'
                      ? foreignOrganization
                      : organization_id,
                },
              ],
        next_after: null,
      },
    }),
  );
  await openQuote(page, { enabled: true, grants: lookupPermissions });
  const articleInput = page.getByRole('group', {
    name: 'Article',
    exact: true,
  });
  const supplierInput = page.getByRole('group', {
    name: 'Supplier',
    exact: true,
  });
  const sku = articleInput.getByLabel('SKU', { exact: true });
  await sku.fill(article.sku);
  await sku.press('Enter');
  await expect(
    articleInput.getByText(/Unknown: no matching reference/),
  ).toBeVisible();
  skuStatus = 403;
  await sku.press('Enter');
  await expect(articleInput.getByText(/lookup is denied/)).toBeVisible();
  skuStatus = 200;
  await articleInput.getByLabel('Find by').selectOption('name');
  const name = articleInput.getByLabel('Exact name');
  await name.fill(article.name);
  await name.press('Enter');
  await articleInput.getByLabel('Matching Articles').selectOption(article.id);
  await articleInput
    .getByRole('button', { name: 'Use selected record' })
    .click();
  await expect(
    articleInput.getByText(/selected Article changed/),
  ).toBeVisible();
  await expect(articleInput.getByLabel('Article ID')).toHaveValue('');

  const code = supplierInput.getByLabel('Supplier code');
  await code.fill('UNKNOWN');
  await code.press('Enter');
  await expect(
    supplierInput.getByText(/No suppliers on this page/),
  ).toBeVisible();
  supplierReply = 'unknown';
  await code.press('Enter');
  await expect(
    supplierInput.getByText(/Unknown: no matching reference/),
  ).toBeVisible();
  await code.fill(supplier.code);
  for (const foreign of ['organization', 'tenant'] as const) {
    supplierReply = foreign;
    await code.press('Enter');
    await expect(
      supplierInput.getByText('Reference lookup is unavailable.'),
    ).toBeVisible();
    await expect(supplierInput.getByLabel('Matching suppliers')).toHaveCount(0);
    await expect(supplierInput.getByLabel('Supplier ID')).toHaveValue('');
  }
});

test('fixture: editing the lookup or switching scope discards references and pending results', async ({
  page,
}) => {
  let releaseSuppliers: () => void = () => {};
  const delayed = new Promise<void>((resolve) => {
    releaseSuppliers = resolve;
  });
  await page.route('**/v1/partners?*', async (route) => {
    await delayed;
    await route
      .fulfill({ json: { items: [supplier], next_after: null } })
      .catch(() => {
        // The old request may already have been canceled by the browser.
      });
  });
  await page.route('**/v1/articles:find-by-sku?*', (route) =>
    route.fulfill({ json: { ...article, tenant_id, organization_id } }),
  );
  await openQuote(page, { enabled: true, grants: lookupPermissions });
  const articleInput = page.getByRole('group', {
    name: 'Article',
    exact: true,
  });
  const sku = articleInput.getByLabel('SKU', { exact: true });
  const chooseArticle = async () => {
    await sku.fill(article.sku.toLowerCase());
    await sku.press('Enter');
    await articleInput.getByLabel('Matching Articles').selectOption(article.id);
    await articleInput
      .getByRole('button', { name: 'Use selected record' })
      .click();
    await expect(
      articleInput.getByText(`Selected: ${article.sku}`, { exact: false }),
    ).toBeVisible();
  };
  await chooseArticle();
  await sku.fill('NM-DIFFERENT');
  await expect(articleInput.getByLabel('Article ID')).toHaveValue('');
  await chooseArticle();

  const code = page.getByLabel('Supplier code');
  await code.fill(supplier.code);
  const requested = page.waitForRequest('**/v1/partners?*');
  await code.press('Enter');
  await requested;
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(page.getByLabel('Article ID')).toHaveValue('');
  await expect(code).toHaveValue('');
  releaseSuppliers();
  await scope.selectOption({ index: 0 });
  await expect(page.getByLabel('Matching Articles')).toHaveCount(0);
  await expect(page.getByLabel('Matching suppliers')).toHaveCount(0);
  await expect(page.getByLabel('Supplier ID')).toHaveValue('');
});

test('fixture: session expiry removes selected references before another sign-in', async ({
  page,
}) => {
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time: start });
  const claims = Buffer.from(
    JSON.stringify({ exp: start.getTime() / 1000 + 300 }),
  ).toString('base64url');
  const options = { enabled: true, grants: lookupPermissions };
  await page.route('**/v1/partners?*', (route) =>
    route.fulfill({ json: { items: [supplier], next_after: null } }),
  );
  await openQuote(page, options, `synthetic.${claims}.fixture`);
  const supplierInput = page.getByRole('group', {
    name: 'Supplier',
    exact: true,
  });
  const code = supplierInput.getByLabel('Supplier code');
  await code.fill(supplier.code);
  await code.press('Enter');
  await supplierInput
    .getByLabel('Matching suppliers')
    .selectOption(supplier.id);
  await supplierInput
    .getByRole('button', { name: 'Use selected record' })
    .click();
  const selected = supplierInput.getByText(`Selected: ${supplier.code}`, {
    exact: false,
  });
  await expect(selected).toBeVisible();
  await page.clock.fastForward(301_000);
  await expect(supplierInput).toHaveCount(0);
  await expect(page.getByRole('button', { name: previewButton })).toHaveCount(
    0,
  );
  await openQuote(page, options);
  await expect(code).toHaveValue('');
  await expect(selected).toHaveCount(0);
  await expect(supplierInput.getByLabel('Supplier ID')).toHaveValue('');
});

test('fixture: the owner quote route defaults off and a read-only scope cannot preview or save', async ({
  page,
}) => {
  await openQuote(page, { enabled: false, grants: permissions });
  await openWorkspaceConversation(page);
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
  await expect(page.getByRole('button', { name: configuredRead })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('button', { name: configuredPreview }),
  ).toHaveCount(0);
  await openQuote(page, {
    enabled: true,
    grants: ['procurement.supplier-quote-draft.read'],
    configuredUnits: true,
  });
  await expect(
    page.getByRole('button', { name: configuredRead }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: configuredPreview }),
  ).toHaveCount(0);
});
