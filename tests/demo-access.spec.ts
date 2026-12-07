import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const scenario of [
  {
    locale: 'en',
    width: 1280,
    action: 'Sign in with Keycloak',
    guidance: /Sign out before trying another account\./,
  },
  {
    locale: 'de',
    width: 360,
    action: 'Mit Keycloak anmelden',
    guidance: /Melde dich ab, bevor du ein anderes Konto verwendest\./,
  },
]) {
  test(`preview sign-in guidance describes the action in ${scenario.locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: scenario.width, height: 800 });
    await page.addInitScript(
      (locale) => localStorage.setItem('erp4us.ui.locale', locale),
      scenario.locale,
    );
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({
        json: {
          issuer: 'https://127.0.0.1:9443/realms/erp4us-preview',
          clientId: 'erp4us-workspace',
        },
      }),
    );
    await page.goto('/local-access');

    const signIn = page.getByRole('button', { name: scenario.action });
    await expect(signIn).toHaveAccessibleDescription(scenario.guidance);
    await expect(page.getByText(scenario.guidance)).toBeVisible();
    await signIn.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('main').getByRole('link')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(signIn).toBeFocused();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.unroute('**/demo-oidc.json');
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({ status: 404 }),
    );
    await page.reload();
    await expect(page.locator('#credential')).toBeVisible();
    await expect(signIn).toHaveCount(0);
    await expect(page.getByText(scenario.guidance)).toHaveCount(0);
  });
}
