import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import {
  expectDatasheetDownload,
  uploadDatasheet,
} from './support/article-datasheet';
import { captureDesignReference } from './support/design-reference';
import {
  openWorkspaceAccess,
  selectCompanyScope,
} from './support/workspace-preferences';
import { openWorkspaceSearch } from './support/workspace-search';

test('real API: from motor search to published PDF versions, exact reader downloads and foreign scope denial', async ({
  page,
}, testInfo) => {
  const identity = process.env.ERP4US_DOCUMENTS_FIXTURE_IDENTITY;
  const seededArticle = process.env.ERP4US_DOCUMENTS_FIXTURE_ARTICLE;
  test.skip(
    !identity || !seededArticle,
    'Requires the pinned Documents and Master Data owners with private Garage and MongoDB.',
  );
  if (!identity || !seededArticle) return;
  test.setTimeout(90_000);
  const article = JSON.parse(seededArticle) as {
    id: string;
    sku: string;
    name: string;
  };
  const {
    author,
    reader,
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
from pathlib import Path
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_TENANT, OTHER_ORGANIZATION, token
key = Path(sys.argv[1]) / "issuer-test.key"
print(json.dumps({
    "author": token(subject="synthetic-doc-author", key=key),
    "reader": token(subject="synthetic-doc-reader", key=key),
    "tenant": TENANT, "organization": ORGANIZATION,
    "otherTenant": OTHER_TENANT, "otherOrganization": OTHER_ORGANIZATION,
}))
`,
        identity,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as Record<
    | 'author'
    | 'reader'
    | 'tenant'
    | 'organization'
    | 'otherTenant'
    | 'otherOrganization',
    string
  >;
  const headers = (bearer: string, company = tenant, org = organization) => ({
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': company,
    'X-Erp4us-Organization': org,
  });
  const linked = `/products/${article.id}?${new URLSearchParams({ tenant, organization })}`;
  const company = page.getByLabel('Company and organization');
  const signIn = async (bearer: string) => {
    await openWorkspaceAccess(page);
    await page.getByLabel('Demo token').fill(bearer);
    await page
      .getByRole('button', { name: 'Use for this session' })
      .press('Enter');
    await selectCompanyScope(company, tenant, organization);
  };
  const capture = (name: string) =>
    captureDesignReference(
      page,
      testInfo,
      `article-documents-live-${name}`,
      `Real isolated Documents, Master Data, MongoDB and private Garage; synthetic signed identities; Backend ${process.env.BACKEND_SHA}`,
    );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await signIn(author);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Find article named "${article.name}"`);
  await goal.press('Enter');
  const main = page.getByRole('main');
  await page
    .getByRole('link', { name: `${article.sku} — ${article.name}` })
    .press('Enter');
  await expect(page).toHaveURL(linked);
  await page
    .getByRole('navigation', { name: 'Article sections' })
    .getByRole('link', { name: 'Files', exact: true })
    .press('Enter');
  await expect(
    main.getByText('No files yet. Drop drawings, quotes or data sheets here.'),
  ).toBeVisible();
  const title = 'Servo motor PDF datasheet';
  await uploadDatasheet(page, 'A', title);
  await expect(
    main.getByText('Documents confirmed the publication.'),
  ).toBeVisible();
  // The files list reloads; the new file's versions open from its row.
  await main.getByRole('link', { name: `All versions · ${title}` }).click();
  await expect(main.getByRole('heading', { name: title })).toBeVisible();
  await capture('published');
  const bookmark = page.url();
  const documentId = new URL(bookmark).hash.slice('#document-'.length);
  expect(documentId).toMatch(/^[a-f0-9-]{36}$/);
  await uploadDatasheet(page, 'B');
  await expect(
    main.getByText('Documents confirmed the new version.'),
  ).toBeVisible();
  await expect(
    main.getByRole('list', { name: 'Version history' }).getByRole('listitem'),
  ).toHaveCount(2);
  await capture('history');

  await selectCompanyScope(company, tenant, otherOrganization);
  await expect(
    main.getByText('Select the company and organization from the link', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(main.getByRole('heading', { name: title })).toHaveCount(0);
  for (const [foreignTenant, foreignOrganization] of [
    [tenant, otherOrganization],
    [otherTenant, organization],
  ]) {
    const foreign = headers(author, foreignTenant, foreignOrganization);
    const directory = await page.request.get(
      `/v1/documents?entity_kind=article&entity_id=${article.id}`,
      { headers: foreign },
    );
    expect(directory.status()).toBe(404);
    const exact = await page.request.get(`/v1/documents/${documentId}`, {
      headers: foreign,
    });
    expect(exact.status()).toBe(404);
  }

  await page.reload();
  await signIn(reader);
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .press('Enter');
  await expect(page).toHaveURL(bookmark);
  await expect(main.getByRole('heading', { name: title })).toBeVisible();
  await expect(
    main.getByRole('button', { name: /Add new version|Edit details/ }),
  ).toHaveCount(0);
  await expectDatasheetDownload(page, 1, 'A');
  await expectDatasheetDownload(page, 2, 'B');
  expect(
    (
      await page.request.post('/v1/documents/uploads', {
        headers: headers(reader),
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(page.context().pages()).toHaveLength(1);
});
