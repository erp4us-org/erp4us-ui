import { expect, type Page } from '@playwright/test';

export function administrationArea(page: Page, name: string) {
  return page
    .getByRole('navigation', {
      name: /^(Administration areas|Administrationsbereiche)$/,
    })
    .getByRole('link', { name, exact: true });
}

export async function openAdministrationArea(page: Page, name: string) {
  const link = administrationArea(page, name);
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'location');
}
