import type { Page } from '@playwright/test';

interface CatalogArticle {
  id: string;
  sku: string;
  name: string;
  revision: number;
}

// Opens an Article from the Products catalog by its SKU link. The catalog page
// lists exactly this Article; the Article's own reads stay with the caller.
export async function openCatalogArticle(page: Page, article: CatalogArticle) {
  await page.route('**/v1/articles:catalog', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...article,
            management: { lifecycle: 'active', preferred: false },
          },
        ],
        next_after: null,
        truncated: false,
      },
    }),
  );
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: /^(Master data|Stammdaten)$/ })
    .click();
  await page
    .getByRole('link', { name: article.sku, exact: true })
    .press('Enter');
}
