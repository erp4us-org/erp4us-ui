import { expect, type Page } from '@playwright/test';

/** An Administration area in the sidebar, below its module. */
export function administrationArea(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: /^Module(s)?$/ })
    .getByRole('link', { name, exact: true });
}

export async function openAdministrationArea(page: Page, name: string) {
  const link = administrationArea(page, name);
  // Phones open the same sidebar tree from the Menu button.
  const menu = page.getByRole('button', { name: /^Men(u|ü)$/ });
  const phone = await menu.isVisible();
  if (phone && !(await link.isVisible())) await menu.click();
  await link.click();
  if (phone) {
    // Navigation removes the drawer tree. The breadcrumb stays on screen.
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(
      page.locator('erp-breadcrumb-bar [aria-current="page"]'),
    ).toHaveText(name);
  } else {
    await expect(link).toHaveAttribute('aria-current', 'page');
  }
}

/** Client-side navigation keeps the verified session in memory. */
export async function navigateInApp(page: Page, url: string) {
  await page.evaluate((target) => {
    history.pushState({}, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, url);
}
