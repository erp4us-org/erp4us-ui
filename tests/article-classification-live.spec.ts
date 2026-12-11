import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('real API: Workspace finds only the stainless M8 screw in the pinned Master Data catalog', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the isolated pinned Article lane with the legacy NovaMotion seed.',
  );
  const { bearer, tenant, organization, classId, articleId } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from article_classification import CATALOG_READER
from identity_fixture import TENANT, ORGANIZATION, token
from novamotion_classification import seed
from smoke import request

status, _, _ = request("/v1/articles:register",
                       json.dumps({"sku": "NM-SCREW", "name": "Fastening screw"}).encode(),
                       method="POST")
assert status in (201, 409), f"Could not register the synthetic screw: HTTP {status}"
fixture = seed(request)
print(json.dumps({
    "bearer": token(subject=CATALOG_READER), "tenant": TENANT,
    "organization": ORGANIZATION, "classId": fixture["class_id"],
    "articleId": fixture["articles"][0]["id"],
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    bearer: string;
    tenant: string;
    organization: string;
    classId: string;
    articleId: string;
  };
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Find Articles by classification');
  await goal.press('Enter');
  const scope = `tenant=${tenant}&organization=${organization}`;
  const classLink = page.getByRole('link', {
    name: /NovaMotion machine screw/,
  });
  await expect(classLink).toHaveAttribute(
    'href',
    `/products/classifications/${classId}/revisions/1?${scope}`,
  );
  await classLink.press('Enter');
  const catalog = page.getByRole('region', {
    name: 'Find Articles by classification',
  });
  const find = catalog.getByRole('button', {
    name: 'Find Articles',
    exact: true,
  });

  await find.press('Enter');
  const screw = catalog.getByRole('link', { name: /^NM-SCREW/ });
  const brass = catalog.getByRole('link', { name: /^NM-CLASS-SCREW-BRASS/ });
  const unknown = catalog.getByRole('link', {
    name: /^NM-CLASS-SCREW-UNKNOWN/,
  });
  await expect(screw).toBeVisible();
  await expect(brass).toBeVisible();
  await expect(unknown).toBeVisible();
  const first = catalog.getByRole('group', { name: 'Filter 1' });
  await first
    .getByLabel('Attribute filter')
    .selectOption({ label: 'NovaMotion thread' });
  await first.getByLabel('Exact value').fill('M8');
  await find.press('Enter');
  await expect(brass).toBeVisible();
  await expect(unknown).toHaveCount(0);

  await catalog.getByRole('button', { name: 'Add filter' }).press('Enter');
  const second = catalog.getByRole('group', { name: 'Filter 2' });
  await second
    .getByLabel('Attribute filter')
    .selectOption({ label: 'NovaMotion screw material' });
  await second.getByLabel('Exact value').selectOption('Stainless steel');
  await find.press('Enter');
  await expect(screw).toHaveAttribute(
    'href',
    `/products/${articleId}?${scope}`,
  );
  await expect(catalog.getByRole('link')).toHaveCount(1);
  await expect(catalog.getByText('Assignment revision: 1')).toBeVisible();

  await first.getByLabel('Exact value').fill(' m8 ');
  await find.press('Enter');
  await expect(
    catalog.getByText('No Articles match this page and filter.'),
  ).toBeVisible();
  await expect(screw).toHaveCount(0);
});
