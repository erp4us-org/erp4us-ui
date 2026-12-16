import { expect, type Page } from '@playwright/test';
import fixture from '../fixtures/supplier-quote-draft-v1.json';

export const quotePreview = '/v1/procurement/supplier-quote-draft-preview';
export const quoteDrafts = '/v1/procurement/supplier-quote-drafts/';
export const policyPreview = `${quotePreview}/policy-versioned`;
export const policyDraft = (id: string) =>
  `${quoteDrafts}${id}/policy-versioned`;
export const policyDraftPreview = (id: string) => `${policyDraft(id)}/preview`;
export const policyRead = policyDraft;
export const halfUpPreviewButton = 'Review with rounding revision 2';
export const halfUpReviewRegion = 'Procurement review with rounding revision 2';
export const halfUpSaveButton = 'Save non-binding draft with revision 2';
export const policyPreviewButton = 'Preview with policy revision 2';
export const policyReadButton = 'Read with recorded policy';
export const policyReviewRegion = 'Policy revision 2 preview (read-only)';
export const policySavedRegion = 'Saved draft with recorded policy (read-only)';
export const quotePage = '/supplier-quote-drafts';
export const quoteTitle = 'Review a supplier quote';
export const previewButton = 'Preview with Procurement';
export const saveButton = 'Save non-binding draft';
export const retryButton = 'Retry the same draft save';
export const reviewRegion = 'Procurement preview for review';
export const savedRegion = 'Saved Procurement draft';
export const fixtureTerms = fixture.save_draft.terms;

export async function fillSupplierQuote(
  page: Page,
  terms = fixtureTerms,
  german = false,
) {
  await fillTechnicalId(
    page,
    german ? 'Artikel-ID' : 'Article ID',
    terms.article_id,
  );
  await fillTechnicalId(
    page,
    german ? 'Lieferanten-ID' : 'Supplier ID',
    terms.supplier_id,
  );
  await fillSupplierQuoteTerms(page, terms, german);
}

// Technical IDs sit in a closed disclosure until a value is entered. The
// form can render again while its scope loads, so open it until the fill
// lands.
async function fillTechnicalId(page: Page, label: string, value: string) {
  const field = page.getByLabel(label, { exact: true });
  const entry = page.locator('details').filter({ has: field });
  await expect(async () => {
    if (
      (await entry.count()) &&
      !(await entry.evaluate((node) => (node as HTMLDetailsElement).open))
    )
      await entry.locator('summary').click();
    await field.fill(value, { timeout: 1_000 });
  }).toPass();
}

export async function fillSupplierQuoteTerms(
  page: Page,
  terms = fixtureTerms,
  german = false,
) {
  const decimal = (value: string) => (german ? value.replace('.', ',') : value);
  await page
    .getByLabel(
      german ? 'Lieferanten-Angebotsreferenz' : 'Supplier quote reference',
    )
    .fill(terms.quote_reference);
  await page
    .getByLabel(german ? 'Menge' : 'Quantity', { exact: true })
    .fill(decimal(terms.quantity.value));
  await page
    .getByLabel(german ? 'Mengeneinheit' : 'Quantity unit')
    .fill(terms.quantity.unit);
  await page
    .getByLabel(german ? 'Preisbetrag' : 'Price amount')
    .fill(decimal(terms.unit_price.amount));
  await page
    .getByLabel(german ? 'Währung' : 'Currency')
    .selectOption(terms.unit_price.currency);
  await page
    .getByLabel(german ? 'Preisbasis (je)' : 'Price basis (per)')
    .fill(decimal(terms.unit_price.per.value));
  await page
    .getByLabel(german ? 'Preiseinheit' : 'Price unit')
    .fill(terms.unit_price.per.unit);
}
