import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import {
  automationScope,
  openFixtureWorkspace,
  scope,
} from './walkthrough/fixture';

const article = {
  id: '0136151f-6ef9-4cd7-b7bc-2e5e14ba3d07',
  sku: 'REF-48V',
  name: '48 V reference motor',
  revision: 3,
};
const imageId = 'c3eb20ba-bda8-4737-84f3-f354367beb55';
const articlePath = `/v1/articles/${article.id}`;
const imagePath = `${articlePath}/images/${imageId}`;
const policy = {
  article_id: article.id,
  article_revision: article.revision,
  lifecycle: 'phase_out',
  lifecycle_reason: 'Owner has recorded a phase-out.',
  new_document_use: 'discouraged',
  standard_kind: 'standard_part',
  standard_references: ['DIN 933'],
  preferred: true,
};
// Original synthetic 144×96 illustration; the endpoint serves only raster images.
const motorImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAJAAAABgCAIAAAB9tmz2AAABCElEQVR42u3csQmEMBSAYZdxCqvDBQRL4RoH0Eo3sbntboGsYOECIhjz8IO/SpmvCry86p+SAlW5AmACJmDABEzAgAmYgAETMAEDJmACBuzG6n7IHDBgwIABAwYMGLAHwfJLvIETGDBgwIDdBRYUKZAfMGDAgAHLCvbdfiECFhvsM69nAgasSLBmWo4KOQcGDBgwYMCAAQMGDBgwYMCAAXs7WNuNlwMGDBgwYMCAAQMGDJh3GDBgwIABAwYMGDBgwIABAwbMbL3ZemDAgAHzoc+XWWDAgAEDZnURIWDAgAEDVuoKWUjAgAEDBgwYMGDABEzAgAmYgAETMAEDJmACBkzABAyYgOliO1x9LuOdy4YyAAAAAElFTkSuQmCC',
  'base64',
);
const read = 'master-data.article.read';
const imageRead = 'master-data.article-image.read';

for (const viewport of [
  { width: 1440, height: 900, name: 'desktop' },
  { width: 390, height: 844, name: 'mobile' },
]) {
  test(`fixture: review scoped Article product facts on ${viewport.name}`, async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({
      colorScheme: viewport.name === 'mobile' ? 'dark' : 'light',
    });
    let releasePolicy = () => {};
    const policyGate = new Promise<void>((resolve) => {
      releasePolicy = resolve;
    });
    const reads: string[] = [];
    const unexpected = await openFixtureWorkspace(
      page,
      baseURL,
      [read, imageRead],
      async (route, url) => {
        expect(route.request().method()).toBe('GET');
        reads.push(url.pathname);
        switch (url.pathname) {
          case '/v1/articles':
            return route.fulfill({
              json: { items: [article], next_after: null },
            });
          case articlePath:
            return route.fulfill({ json: article });
          case `${articlePath}/management`:
            await policyGate;
            return route.fulfill({ json: policy });
          case `${articlePath}/images`:
            return route.fulfill({
              json: {
                article_id: article.id,
                images_revision: 1,
                primary_image_id: imageId,
                storage: { configured: true },
                items: [
                  {
                    id: imageId,
                    alt_text: 'Motor housing side view',
                    size_bytes: motorImage.length,
                    content_type: 'image/png',
                    // Metadata URLs are data: the browser constructs the scoped owner route.
                    content_url:
                      'https://unused.invalid/cannot-receive-scoped-headers',
                    ...(viewport.name === 'desktop'
                      ? {
                          thumbnail: {
                            url: 'https://unused.invalid/thumbnail',
                          },
                        }
                      : {}),
                  },
                ],
              },
            });
          case `${imagePath}/thumbnail`:
          case `${imagePath}/content`:
            return route.fulfill({
              body: motorImage,
              contentType: 'image/png',
            });
          default:
            throw new Error(`Unexpected scoped fixture GET: ${url.pathname}`);
        }
      },
      [{ ...automationScope, permissions: [read] }],
    );
    await page.getByRole('link', { name: 'Open products' }).click();
    await page.getByRole('link', { name: article.sku }).press('Enter');
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { name: article.name }),
    ).toBeVisible();
    expect(reads).not.toContain(`${articlePath}/management`);
    const summary = main.getByText('Article management and image', {
      exact: true,
    });
    await summary.press('Enter');
    const policyRegion = main.getByRole('region', {
      name: 'Lifecycle and company policy',
    });
    try {
      await expect(policyRegion.getByRole('status')).toContainText(
        'Request in progress',
      );
    } finally {
      releasePolicy();
    }
    await expect(policyRegion).toContainText('Phase-out');
    await expect(policyRegion).toContainText('Preferred in this scope');
    await expect(policyRegion).toContainText('DIN 933');
    await expect(policyRegion).toContainText('Discouraged');
    const image = main.getByRole('img', { name: 'Motor housing side view' });
    await expect(image).toHaveJSProperty('naturalWidth', 144);
    expect(reads).toContain(
      `${imagePath}/${viewport.name === 'desktop' ? 'thumbnail' : 'content'}`,
    );
    await expect(summary).toBeFocused();
    await summary.scrollIntoViewIfNeeded();
    await captureDesignReference(
      page,
      testInfo,
      `article-detail-${viewport.name}`,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await expect(page.getByRole('contentinfo')).toBeInViewport({ ratio: 1 });
    await page
      .getByLabel('Company and organization')
      .selectOption({ value: '1' });
    await expect(policyRegion).toHaveCount(0);
    await expect(image).toHaveCount(0);
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
    expect(unexpected).toEqual([]);
  });
}

for (const scenario of [
  {
    status: 404,
    imageGrant: false,
    policy: 'Article management facts are unavailable',
    image: 'Access to article images is denied',
  },
  {
    status: 403,
    imageGrant: true,
    policy: 'Access to article management facts was denied',
    image: 'No primary image is recorded',
  },
  {
    status: 200,
    imageGrant: true,
    policy: 'The management facts are for a different article revision',
    image: 'Article image storage is unavailable',
  },
]) {
  test(`fixture: optional PIM facts remain explicit when policy returns ${scenario.status}`, async ({
    page,
    baseURL,
  }) => {
    let imageReads = 0;
    await openFixtureWorkspace(
      page,
      baseURL,
      scenario.imageGrant ? [read, imageRead] : [read],
      (route, url) => {
        switch (url.pathname) {
          case '/v1/articles':
            return route.fulfill({
              json: { items: [article], next_after: null },
            });
          case articlePath:
            return route.fulfill({ json: article });
          case `${articlePath}/management`:
            return route.fulfill({
              status: scenario.status,
              json: { ...policy, article_revision: article.revision + 1 },
            });
          case `${articlePath}/images`:
            imageReads++;
            return route.fulfill({
              json: {
                article_id: article.id,
                primary_image_id: null,
                items: [],
                storage: { configured: scenario.status !== 200 },
              },
            });
          default:
            return undefined;
        }
      },
    );
    await page.getByRole('link', { name: 'Open products' }).click();
    await page.getByRole('link', { name: article.sku }).click();
    const main = page.getByRole('main');
    await main
      .getByText('Article management and image', { exact: true })
      .press('Enter');
    await expect(
      main.getByRole('region', { name: 'Lifecycle and company policy' }),
    ).toContainText(scenario.policy);
    await expect(
      main.getByRole('region', { name: 'Primary image' }),
    ).toContainText(scenario.image);
    await expect(main.getByText('Preferred in this scope')).toHaveCount(0);
    await expect(
      main.getByRole('heading', { name: article.name }),
    ).toBeVisible();
    expect(imageReads).toBe(scenario.imageGrant ? 1 : 0);
    expect(page.url()).toContain(`tenant=${scope.tenant_id}`);
  });
}
