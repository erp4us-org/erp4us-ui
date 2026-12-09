import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('keyboard navigation, focus, fixed demo context and persistent preferences', async ({
  page,
}) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('banner')).toContainText('Fixed demo scope');
  await expect(page.getByLabel('Demo token')).toHaveCount(0);
  await page.getByRole('link', { name: 'Open products' }).press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const nav = page.getByRole('navigation', { name: 'Master data' });
  await nav.getByRole('button', { name: 'Catalog' }).click();
  await expect(nav.getByRole('link', { name: 'Products' })).toBeHidden();
  await page.getByRole('button', { name: 'Module navigation' }).click();
  await expect(nav).toBeHidden();
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const panelTitle = page.getByRole('heading', { name: 'Product guide' });
  await expect(panelTitle).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  const rail = page.getByRole('navigation', { name: 'Modules' });
  const masterData = rail.getByRole('link', { name: 'Master data' });
  await rail
    .getByRole('button', { name: 'Collapse module labels' })
    .press('Enter');
  await expect(masterData).toHaveAttribute('title', 'Master data');
  await expect(masterData).toBeVisible();
  const preferences = page.getByRole('button', {
    name: /^(Preferences|Einstellungen)$/,
  });
  await preferences.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Language', { exact: true })).toBeFocused();
  await page.getByLabel('Language', { exact: true }).selectOption('de');
  await page.getByLabel('Farbschema').selectOption('dark');
  await page.getByLabel('Anzeigedichte').selectOption('compact');
  await page.keyboard.press('Escape');
  await expect(preferences).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Produkte', exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect(
    page.getByRole('navigation', { name: 'Stammdaten' }),
  ).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Modulbeschriftungen ausklappen' }),
  ).toBeVisible();
});

test('cancelled navigation preserves unsubmitted edits', async ({ page }) => {
  await page.goto('/products/new');
  await page.getByLabel('Name', { exact: true }).fill('Unsubmitted name');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(
    'Unsubmitted name',
  );
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/products$/);
});

const designs = [
  {
    name: 'workspace-light',
    path: '/',
    color: 'light',
    width: 1280,
    height: 800,
  },
  {
    name: 'products-dark',
    path: '/products',
    color: 'dark',
    width: 1280,
    height: 800,
  },
  {
    name: 'products-mobile',
    path: '/products',
    color: 'light',
    width: 390,
    height: 844,
  },
] as const;

for (const design of designs) {
  test(`accessibility and visual baseline: ${design.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: design.width, height: design.height });
    await page.emulateMedia({
      colorScheme: design.color,
      reducedMotion: 'reduce',
    });
    await page.goto(design.path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('color-scheme', design.color);
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(scan.violations).toEqual([]);
    await expect(page).toHaveScreenshot(`${design.name}.png`, {
      fullPage: true,
      maxDiffPixelRatio: 0.002,
    });
    if (design.width < 400) {
      await page.setViewportSize({ width: 320, height: 720 });
      const nav = page.getByRole('navigation', { name: 'Master data' });
      const toggle = page.getByRole('button', { name: 'Module navigation' });
      await expect(nav).toBeHidden();
      await toggle.press('Enter');
      const catalog = nav.getByRole('button', { name: 'Catalog' });
      await expect(catalog).toBeFocused();
      await catalog.press('Escape');
      await expect(toggle).toBeFocused();
      expect(await page.locator('html').evaluate((el) => el.scrollWidth)).toBe(
        320,
      );
      const scroller = page.locator('.shell-scroll');
      expect(
        await scroller.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      await page.goto('/products/new');
      await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
      expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      const footer = page.getByRole('contentinfo');
      await expect(footer).toBeInViewport({ ratio: 1 });
      const details = footer.getByRole('button', { name: 'Status details' });
      const status = footer.locator('#workspace-status-details');
      await expect(status).toBeHidden();
      await details.press('Enter');
      await expect(details).toHaveAttribute('aria-expanded', 'true');
      await expect(status).toBeVisible();
      await expect(status).toContainText('Environment: unknown');
      await expect(status).toContainText('Background activity: unavailable');
      const notifications = footer.getByRole('button', {
        name: 'Notifications',
      });
      await notifications.press('Enter');
      const drawer = page.getByRole('dialog', { name: 'Notifications' });
      const close = drawer.getByRole('button', { name: 'Close', exact: true });
      await expect(close).toBeFocused();
      await expect(drawer).toContainText(
        'Notifications and the unread count are unavailable.',
      );
      await page.locator('#content').evaluate((main) => main.focus());
      await expect(close).toBeFocused();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await expect(page).toHaveScreenshot('notifications-mobile.png', {
        maxDiffPixelRatio: 0.002,
      });
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      await expect(notifications).toBeFocused();
      await notifications.press('Escape');
      await expect(status).toBeHidden();
      await expect(details).toHaveAttribute('aria-expanded', 'false');
      await expect(details).toBeFocused();
    }
  });
}

async function openScopedWorkspace(page: Page) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
            organization_id: '3e793fb5-75a7-45f6-8f66-45a58fcec674',
            permissions: ['master-data.article.read'],
          },
        ],
        platform_permissions: [],
      },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('shell-fixture');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  await page.getByRole('link', { name: 'erp4us' }).click();
}

test('the verified workspace goal is separate from header preferences', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openScopedWorkspace(page);
  const header = page.getByRole('banner');
  const goal = page.getByRole('textbox', { name: 'What do you want to do?' });
  await expect(goal).toBeInViewport();
  await expect(header.getByRole('textbox')).toHaveCount(0);
  const preferences = header.getByRole('button', { name: 'Preferences' });
  await preferences.click();
  await expect(header.getByLabel('Language')).toBeVisible();
  await expect(goal).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(page).toHaveScreenshot('workspace-scoped-settings-light.png', {
    maxDiffPixelRatio: 0.002,
  });
});

test('mobile Workspace keeps verified scope, search and content usable in EN and DE', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openScopedWorkspace(page);
  const scroller = page.locator('.shell-scroll');
  const footer = page.getByRole('contentinfo');
  const details = footer.getByRole('button', {
    name: /^(Status details|Statusdetails)$/,
  });
  const preferences = page.getByRole('button', {
    name: /^(Preferences|Einstellungen)$/,
  });
  const goal = page.getByRole('textbox', {
    name: /^(What do you want to do\?|Was möchtest du tun\?)$/,
  });
  const scope = page.getByRole('combobox', {
    name: /^(Company and organization|Mandant und Organisation)$/,
  });
  const searchToggle = page.getByRole('button', {
    name: /^(Hide Workspace search|Show Workspace search|Suche im Arbeitsbereich (aus|ein)blenden)$/,
  });
  for (const locale of ['en', 'de']) {
    await preferences.press('Enter');
    await page.getByLabel(/^(Language|Sprache)$/).selectOption(locale);
    await page.getByLabel(/^(Density|Anzeigedichte)$/).selectOption('compact');
    await page.keyboard.press('Escape');
    await expect(preferences).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await scroller.evaluate((el) => (el.scrollTop = 0));

    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(scope).toBeInViewport({ ratio: 1 });
      await expect(scope).toHaveValue('0');
      await expect(goal).toBeInViewport({ ratio: 1 });
      await expect(page.locator('html')).toHaveJSProperty('scrollWidth', width);
      expect(
        await scroller.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      await expect(footer).toBeInViewport({ ratio: 1 });
      expect(
        await footer.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeLessThanOrEqual(64);
      for (const control of [scope, goal, details]) {
        expect(
          await control.evaluate((el) => el.getBoundingClientRect().height),
        ).toBeGreaterThanOrEqual(44);
      }

      await details.press('Enter');
      await expect(details).toHaveAttribute('aria-expanded', 'true');
      const footerTop = await footer.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      expect(
        await scroller.evaluate((el) => el.getBoundingClientRect().bottom),
      ).toBeLessThanOrEqual(footerTop);
      await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
      const main = page.getByRole('main');
      // The integer scroll offset can leave a fraction of a CSS pixel.
      expect(
        await main.evaluate((el) => el.getBoundingClientRect().bottom),
      ).toBeLessThanOrEqual(footerTop + 1);
      await details.press('Escape');
      await scroller.evaluate((el) => (el.scrollTop = 0));
    }

    await goal.fill('NM-1000');
    await expect(goal).toHaveValue('NM-1000');
    await goal.press('Escape');
    await expect(searchToggle).toBeFocused();
    await expect(searchToggle).toHaveAttribute('aria-expanded', 'false');
    await searchToggle.press('Enter');
    await expect(goal).toBeFocused();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});
