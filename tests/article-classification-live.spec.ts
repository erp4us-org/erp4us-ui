import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { openWorkspaceSearch } from './support/workspace-search';

test('real API: Workspace resolves localized classifications and opens the exact scoped records', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the isolated pinned Article lane with localized Master Data reads.',
  );
  const { bearer, tenant, organization, attribute, motor, other } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
from uuid import uuid4

sys.path.insert(0, "tests/integration")
from identity_fixture import (
    EXTERNAL_ORGANIZATION, TENANT, ORGANIZATION, OTHER_TENANT, OTHER_ORGANIZATION, token,
)
from smoke import request

steward = token(subject="synthetic-classification-steward")
reader = token(subject="synthetic-classification-reader")
attribute, motor, other = [str(uuid4()) for _ in range(3)]

def publish(path, body):
    status, _, _ = request("/v1/classification/" + path, json.dumps(body).encode(),
                           method="PUT", bearer=steward)
    assert status == 201, f"Could not publish isolated classification fixture: HTTP {status}"

publish(f"attributes/{attribute}", {
    "name": "Thread",
    "constraint": {"type": "text"},
    "localizations": {
        "de": {"label": "Gewinde"},
        "en": {"label": "Thread designation", "synonyms": ["Thread size"]},
    },
})
slots = [{"attribute_id": attribute, "required": True}]
publish(f"classes/{motor}/revisions/1", {
    "name": "Old motor", "attributes": slots,
    "localizations": {"de": {"label": "Alter Elektromotor"}},
})
publish(f"classes/{motor}/revisions/2", {
    "name": "Motor", "attributes": slots,
    "localizations": {
        "de": {"label": "Elektromotor"},
        "en": {"label": "Electric motor", "synonyms": ["Drive motor"]},
    },
})
publish(f"classes/{other}/revisions/1", {"name": "Drive motor", "attributes": slots})

search = "/v1/classification/classes/resolve?locale=de&term=Elektromotor"
assert request(search, bearer=steward)[0] == 403
assert request(search, bearer=reader, scope=(TENANT, EXTERNAL_ORGANIZATION))[0] == 403
for foreign_scope in ((TENANT, OTHER_ORGANIZATION), (OTHER_TENANT, ORGANIZATION)):
    status, _, value = request(search, bearer=reader, scope=foreign_scope)
    assert (status, value) == (200, {"outcome": "none", "matches": []})

print(json.dumps({
    "bearer": reader, "tenant": TENANT, "organization": ORGANIZATION,
    "attribute": attribute, "motor": motor, "other": other,
}))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    bearer: string;
    tenant: string;
    organization: string;
    attribute: string;
    motor: string;
    other: string;
  };
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  let goal = await openWorkspaceSearch(page);
  await goal.fill('Browse Article classes');
  await goal.press('Enter');
  const scope = `tenant=${tenant}&organization=${organization}`;
  const catalog = '/products/classifications';
  const term = page.getByLabel('Exact term');
  await term.fill('Drive motor');
  await term.press('Enter');
  await expect(page.getByText(/The term is ambiguous/)).toBeVisible();
  await expect(page).toHaveURL(catalog);
  await expect(
    page.getByRole('link', { name: /^Drive motor/ }),
  ).toHaveAttribute('href', `${catalog}/${other}/revisions/1?${scope}`);
  const motorLink = page.getByRole('link', { name: /^Electric motor/ });
  await expect(motorLink).toHaveAttribute(
    'href',
    `${catalog}/${motor}/revisions/2?${scope}`,
  );
  await motorLink.press('Enter');
  await expect(
    page.getByRole('heading', { name: /Electric motor · Revision 2/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('row', { name: /Thread designation/ }),
  ).toContainText('Required');
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Article classes', exact: true })
    .click();
  await page
    .getByRole('link', { name: 'Reusable attribute definitions' })
    .click();
  await expect(page).toHaveURL(`${catalog}/attributes`);
  await expect(
    page.getByRole('heading', { name: 'Reusable attribute definitions' }),
  ).toBeVisible();
  await expect(term).toHaveValue('');
  await term.fill('Thread size');
  const [resolution] = await Promise.all([
    page.waitForResponse(
      new URL(
        '/v1/classification/attributes/resolve?locale=en&term=Thread+size',
        page.url(),
      ).href,
    ),
    term.press('Enter'),
  ]);
  expect(resolution.status()).toBe(200);
  expect(await resolution.json()).toEqual({
    outcome: 'unique',
    matches: [{ id: attribute, revision: 1, label: 'Thread designation' }],
  });
  const attributeLink = page.getByRole('link', { name: /^Thread designation/ });
  await expect(attributeLink).toHaveAttribute(
    'href',
    `${catalog}/attributes/${attribute}/revisions/1?${scope}`,
  );
  await attributeLink.press('Enter');
  await expect(
    page.getByRole('heading', { name: /Thread designation · Revision 1/ }),
  ).toBeVisible();
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByRole('heading', { name: /Gewinde · Revision 1/ }),
  ).toBeVisible();

  await page
    .getByRole('link', { name: 'Wiederverwendbare Attributdefinitionen' })
    .click();
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Artikelklassen', exact: true })
    .click();
  await expect(page).toHaveURL(catalog);
  await expect(
    page.getByRole('heading', { name: 'Artikelklassen', exact: true }),
  ).toBeVisible();
  const exactTerm = page.getByLabel('Exakter Begriff');
  await expect(exactTerm).toHaveValue('');
  await exactTerm.fill('Alter Elektromotor');
  await exactTerm.press('Enter');
  await expect(page.getByText(/keine Treffer/)).toBeVisible();
  await exactTerm.fill('Elektromotor');
  await exactTerm.press('Enter');
  await expect(
    page.getByRole('link', { name: /^Elektromotor/ }),
  ).toHaveAttribute('href', `${catalog}/${motor}/revisions/2?${scope}`);
  await page.goto(`${catalog}/${motor}/revisions/1?${scope}`);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo-Token').fill(bearer);
  await page
    .getByRole('button', { name: 'Für diese Sitzung verwenden' })
    .press('Enter');
  await page
    .getByRole('link', { name: 'Zur angeforderten Ansicht zurückkehren' })
    .click();
  await expect(
    page.getByRole('heading', { name: /Alter Elektromotor · Revision 1/ }),
  ).toBeVisible();
});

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
  const goal = await openWorkspaceSearch(page);
  goal = await openWorkspaceSearch(page);
  await goal.fill('Find Articles by classification');
  await goal.press('Enter');
  const term = page.getByLabel('Exact term');
  await term.fill('NovaMotion machine screw');
  await term.press('Enter');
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
