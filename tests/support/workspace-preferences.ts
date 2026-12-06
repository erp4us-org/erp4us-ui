import type { Page } from '@playwright/test';

export async function setWorkspaceLanguage(page: Page, locale: 'en' | 'de') {
  const preferences = page.getByRole('button', {
    name: /^(Preferences|Einstellungen)$/,
  });
  await preferences.click();
  await page.getByLabel(/^(Language|Sprache)$/).selectOption(locale);
  await preferences.click();
}
