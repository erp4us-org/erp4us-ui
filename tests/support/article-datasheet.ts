import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';

export function motorDatasheet(revision: string) {
  const body = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Title (Synthetic motor datasheet ${revision}) >>\nendobj\n`;
  return {
    name: `motor-${revision}.pdf`,
    mimeType: 'application/pdf',
    buffer: Buffer.from(
      `${body}xref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 1 >>\nstartxref\n${body.length}\n%%EOF\n`,
    ),
  };
}

// Opens an Article from the Products catalog and selects its Documents tab.
// The catalog page shows exactly this Article with an active policy; its other
// reads stay with the calling fixture.
export async function openArticleDocuments(
  page: Page,
  article: { id: string; sku: string; name: string; revision: number },
) {
  await page.route(`**/v1/articles/${article.id}/management`, (route) =>
    route.fulfill({
      json: {
        article_id: article.id,
        article_revision: article.revision,
        lifecycle: 'active',
        lifecycle_reason: null,
        new_document_use: 'allowed',
        standard_kind: null,
        standard_references: [],
        preferred: false,
      },
    }),
  );
  await page.route('**/v1/articles:catalog', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...article,
            management: { lifecycle: 'active', preferred: false },
          },
        ],
        next_after: null,
        truncated: false,
      },
    }),
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Master data' })
    .click();
  await page
    .getByRole('link', { name: article.sku, exact: true })
    .press('Enter');
  await page
    .getByRole('navigation', { name: 'Article sections' })
    .getByRole('link', { name: 'Documents', exact: true })
    .click();
}

// New documents use the record's drop zone; a version uses the detail action.
export async function uploadDatasheet(
  page: Page,
  revision: string,
  title?: string,
) {
  const file = motorDatasheet(revision);
  if (title) {
    await page.locator('#record-document-files').setInputFiles(file);
    const field = page.getByLabel('Title', { exact: true });
    await expect(field).toHaveValue(`motor-${revision}`);
    await field.fill(title);
    await page
      .getByRole('button', { name: 'Upload and publish', exact: true })
      .press('Enter');
  } else {
    await page.getByRole('button', { name: 'Add new version' }).press('Enter');
    await page.locator('#document-upload-files').setInputFiles(file);
    await page
      .getByRole('button', { name: 'Upload and publish version' })
      .press('Enter');
  }
}

export async function expectDatasheetDownload(
  page: Page,
  version: number,
  revision: string,
) {
  const expected = motorDatasheet(revision);
  const download = page.waitForEvent('download');
  await page
    .getByRole('button', {
      name: `Download · Version ${version} · ${expected.name}`,
    })
    .press('Enter');
  const file = await download;
  expect(file.suggestedFilename()).toBe(expected.name);
  expect(await readFile(await file.path())).toEqual(expected.buffer);
}
