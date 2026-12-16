import { expect, type Page } from '@playwright/test';

export function administrationArea(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: /^Administration$/ })
    .getByRole('link', { name, exact: true });
}

export async function openAdministrationArea(page: Page, name: string) {
  const link = administrationArea(page, name);
  const narrow = page.getByRole('combobox', { name: 'Module navigation' });
  if (await narrow.isVisible()) {
    // Narrow screens offer the module pages as a select.
    await narrow.selectOption({ label: name });
    await expect(narrow).toHaveValue(/\/administration|\/workspace/);
    return;
  }
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
}

/** Client-side navigation keeps the verified session in memory. */
export async function navigateInApp(page: Page, url: string) {
  await page.evaluate((target) => {
    history.pushState({}, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, url);
}
