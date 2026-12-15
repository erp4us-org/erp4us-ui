import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { holdWorkspaceAccessOnLoad } from './support/workspace-preferences';

for (const scenario of [
  {
    locale: 'en',
    width: 1280,
    action: 'Sign in with Keycloak',
    guidance: /Sign out before switching accounts\./,
    unavailable: 'Sign-in is unavailable. Contact your administrator.',
  },
  {
    locale: 'de',
    width: 360,
    action: 'Mit Keycloak anmelden',
    guidance: /Melde dich vor einem Kontowechsel ab\./,
    unavailable:
      'Die Anmeldung ist nicht verfügbar. Wende dich an deine Administration.',
  },
]) {
  test(`ordinary sign-in never offers a pasted credential in ${scenario.locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: scenario.width, height: 800 });
    await page.addInitScript((locale) => {
      localStorage.setItem('erp4us.ui.locale', locale);
      localStorage.removeItem('erp4us.browser-fixture-access');
    }, scenario.locale);
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({
        json: {
          issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
          clientId: 'erp4us-workspace',
        },
      }),
    );
    await holdWorkspaceAccessOnLoad(page);
    await page.goto('/local-access');

    const signIn = page.getByRole('button', { name: scenario.action });
    await expect(signIn).toHaveAccessibleDescription(scenario.guidance);
    await expect(page.getByText(scenario.guidance)).toBeVisible();
    // The page offers only the sign-in action, no detour to Products.
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
    await signIn.focus();
    await expect(signIn).toBeFocused();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.unroute('**/demo-oidc.json');
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({ status: 404 }),
    );
    await page.reload();
    await expect(page.getByText(scenario.unavailable)).toBeVisible();
    await expect(page.locator('#credential')).toHaveCount(0);
    await expect(signIn).toHaveCount(0);
    await expect(page.getByText(scenario.guidance)).toHaveCount(0);
  });
}
