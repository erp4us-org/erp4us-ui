import { writeFile } from 'node:fs/promises';
import { expect, test as base, type Page } from '@playwright/test';

export const test = base.extend({
  page: async ({ page, baseURL }, use, info) => {
    if (info.project.metadata.uiAuditSourceSha) {
      await page.context().route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== baseURL || request.method() !== 'GET')
          return route.abort();
        if (url.pathname === '/demo-oidc.json')
          return route.fulfill({ status: 404 });
        if (
          url.pathname.startsWith('/v1/') ||
          url.pathname.startsWith('/v2/procurement/')
        )
          return route.fulfill({ status: 503 });
        return route.continue();
      });
    }
    await use(page);
  },
});

export async function capture(page: Page, name: string) {
  const info = test.info();
  const sourceSha: unknown = info.project.metadata.uiAuditSourceSha;
  if (typeof sourceSha !== 'string') return;

  expect(
    await page
      .locator('input#credential')
      .evaluateAll((fields) =>
        fields.some(
          (field) =>
            field instanceof HTMLInputElement && field.value.length > 0,
        ),
      ),
  ).toBe(false);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const image = `${name}.png`;
  const dimensions = await page.evaluate(() => ({
    locale: document.documentElement.lang,
    browserLocale: navigator.language,
    theme: getComputedStyle(document.documentElement).colorScheme,
    density: document.documentElement.dataset['density'] ?? 'comfortable',
    documentWidth: document.documentElement.scrollWidth,
    tables: Array.from(document.querySelectorAll('main table'), (table) => ({
      width: table.getBoundingClientRect().width,
      containerWidth: table.parentElement?.clientWidth,
      containerScrollWidth: table.parentElement?.scrollWidth,
    })),
  }));
  await page.screenshot({
    path: info.outputPath(image),
    fullPage: true,
    animations: 'disabled',
  });
  await writeFile(
    info.outputPath(`${name}.json`),
    `${JSON.stringify(
      {
        image,
        sourceSha,
        route: new URL(page.url()).pathname,
        viewport: page.viewportSize(),
        fullPage: true,
        project: info.project.name,
        browser: page.context().browser()?.version(),
        setup:
          'Angular dev server on loopback; synthetic Playwright browser fixtures only',
        scenario: `${info.title} (${info.file.split('/').pop()})`,
        ...dimensions,
      },
      null,
      2,
    )}\n`,
  );
}
