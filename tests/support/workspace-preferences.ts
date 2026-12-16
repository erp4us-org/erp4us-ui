import { expect, type Locator, type Page } from '@playwright/test';

export { openWorkspaceSearch } from './workspace-search';

export async function selectCompanyScope(
  picker: Locator,
  tenant: string,
  organization: string,
) {
  const option = picker.locator(
    `option[data-tenant="${tenant}"][data-organization="${organization}"]`,
  );
  await picker.selectOption(
    await option.evaluate((entry: HTMLOptionElement) => entry.value),
  );
}

export function selectNovaMotion(picker: Locator) {
  return selectCompanyScope(
    picker,
    'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
    '3e793fb5-75a7-45f6-8f66-45a58fcec674',
  );
}

export function personalSettings(page: Page) {
  return page.getByRole('banner').getByRole('button', {
    name: /^(Personal settings|Persönliche Einstellungen)( · |$)/,
  });
}

// The access page forwards a signed-out visitor straight to the provider's
// login form, unless it already did so moments ago. Tests that exercise the
// page's own sign-in button mark that recent attempt first.
const accessAttempt = 'erp4us.workspace-access-sign-in';

/** Keep the access page on screen for the next in-app visit. */
export async function holdWorkspaceAccess(page: Page) {
  await page.evaluate(
    (key) => sessionStorage.setItem(key, String(Date.now())),
    accessAttempt,
  );
}

/** Keep the access page on screen when it is loaded directly. */
export async function holdWorkspaceAccessOnLoad(page: Page) {
  await page.addInitScript((key) => {
    if (location.pathname === '/local-access')
      sessionStorage.setItem(key, String(Date.now()));
  }, accessAttempt);
}

export async function openWorkspaceAccess(
  page: Page,
  {
    keyboard = false,
    returning = false,
  }: { keyboard?: boolean; hosted?: boolean; returning?: boolean } = {},
) {
  await holdWorkspaceAccess(page);
  const settings = personalSettings(page);
  const access = page.getByRole('banner').getByRole('link', {
    name: /^(Workspace access|Arbeitsbereich-Zugang)$/,
  });
  if (keyboard) await settings.press('Enter');
  else await settings.click();
  // A bookmark rides along only once the app has routed to it.
  if (returning) await expect(access).toHaveAttribute('href', /returnTo=/);
  if (keyboard) await access.press('Enter');
  else await access.click();
}

export async function setWorkspaceLanguage(page: Page, locale: 'en' | 'de') {
  const preferences = personalSettings(page);
  await preferences.click();
  await page.getByLabel(/^(Language|Sprache)$/).selectOption(locale);
  await preferences.click();
}

/** Open Products inside the app, as the former access-page link did. */
export async function openProductsPage(page: Page) {
  await page.evaluate(() => {
    history.pushState(null, '', '/products');
    dispatchEvent(new PopStateEvent('popstate'));
  });
}
