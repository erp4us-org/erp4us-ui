import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { motorImage } from './support/article-image';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('real API: combine Article filters and revise policy, images and replacement in the same scope', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires pinned Master Data with the disposable PIM steward and reader.',
  );
  test.setTimeout(90_000);
  const {
    steward,
    reader,
    noMediaReader,
    tenant,
    organization,
    otherTenant,
    otherOrganization,
  } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_TENANT, OTHER_ORGANIZATION, token
print(json.dumps({
    "steward": token(subject="synthetic-ui-pim-steward"),
    "reader": token(subject="synthetic-ui-pim-reader"),
    "noMediaReader": token(subject="synthetic-ui-classification-steward"),
    "tenant": TENANT, "organization": ORGANIZATION, "otherTenant": OTHER_TENANT,
    "otherOrganization": OTHER_ORGANIZATION,
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as Record<
    | 'steward'
    | 'reader'
    | 'noMediaReader'
    | 'tenant'
    | 'organization'
    | 'otherTenant'
    | 'otherOrganization',
    string
  >;
  const headers = {
    Authorization: `Bearer ${steward}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const register = async (label: string) => {
    const sku = `UI-${suffix}-${label}`;
    const name = `Motor ${suffix} ${label}`;
    const response = await page.request.post('/v1/articles:register', {
      headers,
      data: { sku, name },
    });
    expect(response.status()).toBe(201);
    const { id } = (await response.json()) as { id: string };
    return { id, sku, name };
  };
  const source = await register('A');
  const target = await register('B');
  const articlePath = `/v1/articles/${source.id}`;
  const scopeQuery = new URLSearchParams({ tenant, organization });
  const setPolicy = (expected_revision: number, preferred: boolean) => ({
    expected_revision,
    standard_kind: 'standard_part',
    standard_references: ['DIN 933'],
    preferred,
  });
  const signIn = async (token: string) => {
    await page.goto('/');
    await openWorkspaceAccess(page);
    await page.getByLabel('Demo token').fill(token);
    await page
      .getByRole('button', { name: 'Use for this session' })
      .press('Enter');
    await selectNovaMotion(page.getByLabel('Company and organization'));
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(steward);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Motor ${suffix}`);
  await goal.press('Enter');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Articles', exact: true }).click();
  await main.getByText('Additional filters', { exact: true }).press('Enter');
  const lifecycle = main.getByLabel('Lifecycle', { exact: true });
  const preference = main.getByLabel('Preferred part', { exact: true });
  await lifecycle.selectOption('active');
  await preference.selectOption('no');
  await main
    .getByRole('button', { name: 'Apply filters', exact: true })
    .press('Enter');
  const table = main.getByRole('table', { name: 'Articles', exact: true });
  await expect(table.getByRole('link')).toHaveText([source.sku, target.sku]);
  await page.screenshot({
    path: testInfo.outputPath('catalog-pim-desktop.png'),
  });
  await table.getByRole('link', { name: source.sku }).press('Enter');
  const detail = `/products/${source.id}?${scopeQuery}`;
  await expect(page).toHaveURL(detail);
  const openManagement = async () => {
    await openArticleTab(page, 'Management and images');
    await main
      .locator('summary')
      .getByText('Article management and image', { exact: true })
      .press('Enter');
  };
  await openManagement();
  const policy = main.getByRole('region', {
    name: 'Lifecycle and company policy',
  });
  const editPolicy = policy.getByRole('button', {
    name: 'Edit company policy',
  });
  const addPolicy = async () => {
    await editPolicy.press('Enter');
    await policy.getByLabel('Part standard').selectOption('standard_part');
    await policy
      .getByLabel('Standard references (one per line)')
      .fill('DIN 933');
    await policy.getByLabel('Preferred part', { exact: true }).check();
    await policy.getByRole('button', { name: 'Review change' }).press('Enter');
    // Both the editor and review have a Cancel button. Wait for the review to take focus.
    await expect(
      policy.getByRole('heading', { name: 'Edit company policy' }),
    ).toBeFocused();
  };
  const confirmPolicy = policy.getByRole('button', { name: 'Confirm change' });
  await addPolicy();
  await policy.getByRole('button', { name: 'Cancel' }).press('Enter');
  const unchangedPolicy = await page.request.get(`${articlePath}/management`, {
    headers,
  });
  expect(unchangedPolicy.status()).toBe(200);
  expect(await unchangedPolicy.json()).toMatchObject({
    article_revision: 1,
    preferred: false,
  });
  await expect(editPolicy).toBeVisible();
  await addPolicy();
  expect(
    (
      await page.request.post(`${articlePath}/set-policy`, {
        headers,
        data: setPolicy(1, false),
      })
    ).status(),
  ).toBe(200);
  await confirmPolicy.press('Enter');
  await expect(policy).toContainText('Master Data reported a conflict.');
  await expect(policy).toContainText('DIN 933');
  await addPolicy();
  await confirmPolicy.press('Enter');
  await expect(policy).toContainText(
    'Change saved and confirmed by Master Data.',
  );
  await expect(policy).toContainText('Preferred in this scope');
  await policy.getByRole('button', { name: 'Change lifecycle' }).press('Enter');
  await policy
    .getByLabel('Lifecycle', { exact: true })
    .selectOption('phase_out');
  await policy.getByLabel('Reason').fill('Replacing this synthetic test motor');
  await policy.getByRole('button', { name: 'Review change' }).press('Enter');
  await confirmPolicy.press('Enter');
  await expect(policy).toContainText('Phase-out');
  await expect(policy).toContainText('Not preferred in this scope');

  const gallery = main.getByRole('region', { name: 'Article images' });
  const confirmImage = async () => {
    await gallery
      .getByRole('button', { name: 'Confirm change' })
      .press('Enter');
    await expect(gallery).toContainText(
      'Change saved and confirmed by Master Data.',
    );
  };
  await expect(gallery).toContainText('No primary image is recorded');
  for (const alt of ['Motor front', 'Motor side']) {
    await gallery.getByRole('button', { name: 'Upload image' }).press('Enter');
    await gallery.getByLabel('Image file').setInputFiles({
      name: 'motor.png',
      mimeType: 'image/png',
      buffer: motorImage,
    });
    await gallery.getByLabel('Alternative text').fill(alt);
    await gallery.getByRole('button', { name: 'Review change' }).press('Enter');
    await confirmImage();
  }
  const selectImage = gallery.getByLabel('Gallery image');
  await selectImage.selectOption({ label: '2. Motor side' });
  await gallery.getByRole('button', { name: 'Make primary' }).press('Enter');
  await confirmImage();
  await expect(
    gallery.getByText('Primary image', { exact: true }),
  ).toBeVisible();
  await gallery
    .getByRole('button', { name: 'Edit image description' })
    .press('Enter');
  await gallery.getByLabel('Alternative text').fill('Motor housing side');
  await gallery.getByRole('button', { name: 'Review change' }).press('Enter');
  await confirmImage();
  await gallery
    .getByRole('button', { name: 'Move image later' })
    .press('Enter');
  await confirmImage();
  await expect(selectImage.locator('option')).toHaveText([
    '1. Motor front',
    '2. Motor housing side',
  ]);
  await expect(selectImage.locator('option:checked')).toHaveText(
    '2. Motor housing side',
  );
  await selectImage.selectOption({ label: '1. Motor front' });
  await gallery.getByRole('button', { name: 'Remove image' }).press('Enter');
  await confirmImage();
  const thumbnail = gallery.getByRole('img', { name: 'Motor housing side' });
  await expect(thumbnail).toHaveJSProperty('naturalWidth', 144);
  const uploaded = await page.request.get(`${articlePath}/images`, {
    headers,
  });
  expect(uploaded.status()).toBe(200);
  const { images_revision, primary_image_id } = await uploaded.json();
  const corrupt = await page.request.post(`${articlePath}/images`, {
    headers: { ...headers, 'Content-Type': 'image/png' },
    params: {
      expected_images_revision: images_revision,
      alt_text: 'Corrupt synthetic image',
    },
    data: motorImage.subarray(0, 8),
  });
  expect(corrupt.status()).toBe(422);
  const afterRejection = await page.request.get(`${articlePath}/images`, {
    headers,
  });
  expect(afterRejection.status()).toBe(200);
  expect(await afterRejection.json()).toMatchObject({
    images_revision,
    primary_image_id,
    items: [{ id: primary_image_id, alt_text: 'Motor housing side' }],
  });
  await policy.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-pim-detail-desktop.png'),
  });

  const replacements = main.getByRole('region', {
    name: 'Article replacements',
  });
  await expect(replacements).toContainText(
    'Master Data indicates that this Article needs a replacement.',
  );
  await replacements
    .getByRole('button', { name: 'Add replacement' })
    .press('Enter');
  await replacements.getByLabel('Exact replacement SKU').fill(target.sku);
  await replacements
    .getByRole('button', { name: 'Find replacement Article' })
    .press('Enter');
  await replacements
    .getByLabel('Reason')
    .fill('Compatible synthetic replacement');
  await replacements
    .getByRole('button', { name: 'Review change' })
    .press('Enter');
  await replacements
    .getByRole('button', { name: 'Confirm change' })
    .press('Enter');
  await expect(replacements).toContainText(
    'Change saved and confirmed by Master Data.',
  );
  await expect(
    replacements
      .getByRole('link', { name: `${target.sku} · ${target.name}` })
      .first(),
  ).toHaveAttribute('href', `/products/${target.id}?${scopeQuery}`);
  await replacements
    .getByRole('button', { name: `Edit replacement ${target.sku}` })
    .press('Enter');
  await replacements.getByLabel('Replacement status').selectOption('withdrawn');
  await replacements.getByLabel('Reason').fill('Withdrawn after review');
  await replacements
    .getByRole('button', { name: 'Review change' })
    .press('Enter');
  await replacements
    .getByRole('button', { name: 'Confirm change' })
    .press('Enter');
  await expect(replacements).toContainText(
    'Change saved and confirmed by Master Data.',
  );
  await expect(replacements).toContainText('Withdrawn after review');
  await page.setViewportSize({ width: 390, height: 844 });
  await thumbnail.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-pim-mobile.png'),
  });

  for (const denied of [
    { ...headers, Authorization: `Bearer ${reader}` },
    { ...headers, 'X-Erp4us-Tenant': otherTenant },
    { ...headers, 'X-Erp4us-Organization': otherOrganization },
  ]) {
    expect(
      (
        await page.request.post(`${articlePath}/set-policy`, {
          headers: denied,
          data: setPolicy(4, false),
        })
      ).status(),
    ).toBe(403);
  }
  for (const scope of [
    { 'X-Erp4us-Tenant': otherTenant },
    { 'X-Erp4us-Organization': otherOrganization },
  ]) {
    const foreign = { ...headers, Authorization: `Bearer ${reader}`, ...scope };
    for (const projection of ['management', 'images', 'substitutions']) {
      expect(
        (
          await page.request.get(`${articlePath}/${projection}`, {
            headers: foreign,
          })
        ).status(),
      ).toBe(404);
    }
    expect(
      (
        await page.request.get(
          `${articlePath}/images/${primary_image_id}/thumbnail`,
          { headers: foreign },
        )
      ).status(),
    ).toBe(404);
  }
  const noMedia = { ...headers, Authorization: `Bearer ${noMediaReader}` };
  for (const projection of [
    'images',
    `images/${primary_image_id}/thumbnail`,
    'substitutions',
  ]) {
    expect(
      (
        await page.request.get(`${articlePath}/${projection}`, {
          headers: noMedia,
        })
      ).status(),
    ).toBe(403);
  }
  await page.goto(detail);
  // Full navigation resets the in-memory demo session. Resume the bookmark in-app after sign-in.
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(reader);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  const company = page.getByLabel('Company and organization');
  await selectNovaMotion(company);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .press('Enter');
  await expect(page).toHaveURL(detail);
  await expect(main.getByRole('heading', { name: source.name })).toBeVisible();
  await openManagement();
  await expect(policy).toContainText('Replacing this synthetic test motor');
  await expect(
    policy.getByRole('button', { name: 'Edit company policy' }),
  ).toHaveCount(0);
  await expect(replacements).toContainText('Withdrawn after review');
  await expect(
    replacements.getByRole('button', { name: 'Add replacement' }),
  ).toHaveCount(0);
  await expect(thumbnail).toHaveJSProperty('naturalWidth', 144);
  await expect(
    gallery.getByRole('button', { name: 'Upload image' }),
  ).toHaveCount(0);
  await selectCompanyScope(company, otherTenant, organization);
  await expect(main).toContainText(
    'Select the company and organization from the link',
  );
  await expect(thumbnail).toHaveCount(0);
});
import {
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';
import {
  openArticleTab,
  openWorkspaceSearch,
} from './support/workspace-search';
