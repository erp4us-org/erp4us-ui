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

export async function uploadDatasheet(
  page: Page,
  revision: string,
  title?: string,
) {
  await page
    .getByRole('button', {
      name: title ? 'Add PDF datasheet' : 'Add PDF version',
    })
    .press('Enter');
  if (title) {
    await expect(page.getByLabel('Document title')).toBeFocused();
    await page.getByLabel('Document title').fill(title);
  } else {
    await expect(page.getByLabel('PDF file', { exact: true })).toBeFocused();
  }
  await page
    .getByLabel('PDF file', { exact: true })
    .setInputFiles(motorDatasheet(revision));
  await page
    .getByRole('button', { name: 'Upload PDF', exact: true })
    .press('Enter');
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
