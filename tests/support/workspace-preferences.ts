import type { Page } from '@playwright/test';

export function personalSettings(page: Page) {
  return page.getByRole('banner').getByRole('button', {
    name: /^(Personal settings|Persönliche Einstellungen)( · |$)/,
  });
}

export function workspaceConversation(page: Page) {
  return page.getByRole('button', {
    name: /^(Workspace conversation|Arbeitsbereich-Konversation)$/,
  });
}

export async function openWorkspaceConversation(page: Page) {
  const toggle = workspaceConversation(page);
  await toggle.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    await toggle.click();
}

export async function openWorkspaceAccess(
  page: Page,
  { keyboard = false, hosted = false } = {},
) {
  const settings = personalSettings(page);
  const access = page.getByRole('banner').getByRole('link', {
    name: hosted
      ? /^(Workspace access|Arbeitsbereich-Zugang)$/
      : /^(Local demo access|Lokaler Demo-Zugang)$/,
  });
  if (keyboard) {
    await settings.press('Enter');
    await access.press('Enter');
  } else {
    await settings.click();
    await access.click();
  }
}

export async function setWorkspaceLanguage(page: Page, locale: 'en' | 'de') {
  const preferences = personalSettings(page);
  await preferences.click();
  await page.getByLabel(/^(Language|Sprache)$/).selectOption(locale);
  await preferences.click();
}
