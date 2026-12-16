import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';
import {
  openArticleTab,
  openWorkspaceSearch,
  searchThisPage,
} from './support/workspace-search';

test('real API: a scoped Workspace steward saves typed nominal values and finds them by exact mixed criteria', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the isolated pinned article lane with its synthetic Workspace steward.',
  );
  const { bearer, tenant, organization, article, classId, comparisons } =
    JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          `
import json
import sys
from urllib.parse import urlencode
from uuid import uuid4

sys.path.insert(0, "tests/integration")
from identity_fixture import ORGANIZATION, OTHER_ORGANIZATION, OTHER_TENANT, TENANT, token
from smoke import request

owner = token(subject="synthetic-classification-steward")
steward = token(subject="synthetic-ui-classification-steward")
class_id, thread, mass, count, galvanized, coated = [str(uuid4()) for _ in range(6)]
opt_in = {"X-Erp4us-Classification-Types": "boolean"}
range_opt_in = {"X-Erp4us-Classification-Constraints": "numeric-range"}
exact_mass = "9007199254740993.000001"

def send(path, body, method, bearer, accepted=(201,), headers=None):
    status, _, value = request(path, json.dumps(body).encode(), method=method,
                               bearer=bearer, extra_headers=headers)
    assert status in accepted, f"Unexpected owner status {status} for {path}"
    return value

def register(name):
    sku = f"UI-NOMINAL-{uuid4().hex[:12].upper()}"
    return send("/v1/articles:register", {"sku": sku, "name": name}, "POST", token())

article = register("Nominal proof screw")
send("/v1/units:register", {"code": "G"}, "POST", owner, (201, 409))
for key, name, constraint in [
    (thread, "Proof thread", {"type": "text"}),
    (mass, "Proof mass", {"type": "decimal", "unit": "G",
                          "range": {"min": exact_mass, "max": "9007199254740993.000002"}}),
    (count, "Proof count", {"type": "integer", "range": {"min": 0, "max": 12}}),
    (galvanized, "Proof galvanized", {"type": "boolean"}),
    (coated, "Proof coated", {"type": "boolean"}),
]:
    send(f"/v1/classification/attributes/{key}", {"name": name, "constraint": constraint},
          "PUT", owner, headers={**opt_in, **range_opt_in})
send(f"/v1/classification/classes/{class_id}/revisions/1", {
    "name": "Nominal proof class",
    "attributes": [
        {"attribute_id": thread, "required": True},
        {"attribute_id": mass, "required": False},
        {"attribute_id": count, "required": False},
        {"attribute_id": galvanized, "required": False},
        {"attribute_id": coated, "required": False},
    ],
}, "PUT", owner, headers=opt_in)

def value(attribute, kind, value, **fields):
    return {"attribute_id": attribute, "nominal": {"type": kind, "value": value, **fields}}

def comparison(name, flag, weight):
    row = register(name)
    values = [
        value(thread, "text", "M8"),
        value(count, "integer", 0),
        value(mass, "decimal", weight, unit="G"),
        value(coated, "boolean", False),
    ]
    if flag is not None:
        values.append(value(galvanized, "boolean", flag))
    send(f"/v1/articles/{row['id']}/classification/revisions/1",
         {"class_id": class_id, "class_revision": 1, "values": values},
         "PUT", steward, headers=opt_in)
    return row

comparisons = {
    "yes": comparison("Explicitly galvanized", True, exact_mass),
    "unknown": comparison("Galvanization unknown; coated is No", None, exact_mass),
    "adjacent": comparison("Ungalvanized with adjacent mass", False, "9007199254740993.000002"),
}
query = urlencode({"criteria": json.dumps([{"attribute_id": galvanized, "type": "boolean", "value": False}])})
catalog = f"/v1/classification/classes/{class_id}/revisions/1/articles?{query}"
assert request(catalog, bearer=steward)[0] == 422
assert request(catalog, bearer=token(subject="synthetic-classification-reader"), extra_headers=opt_in)[0] == 403
for foreign_scope in ((TENANT, OTHER_ORGANIZATION), (OTHER_TENANT, ORGANIZATION)):
    assert request(catalog, bearer=steward, scope=foreign_scope, extra_headers=opt_in)[0] == 403

print(json.dumps({
    "bearer": steward,
    "tenant": TENANT, "organization": ORGANIZATION, "article": article, "classId": class_id,
    "comparisons": {key: row["sku"] for key, row in comparisons.items()},
}))
`,
        ],
        { cwd: '..', encoding: 'utf8', timeout: 20_000 },
      ),
    ) as {
      bearer: string;
      tenant: string;
      organization: string;
      article: { id: string; sku: string; name: string };
      classId: string;
      comparisons: { yes: string; unknown: string; adjacent: string };
    };
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  let goal = await openWorkspaceSearch(page);
  await goal.fill('Assign article classification');
  await goal.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Assign article classification' }),
  ).toBeVisible();
  goal = await openWorkspaceSearch(page);
  await goal.fill(`Find article ${article.sku}`);
  await goal.press('Enter');
  await page
    .getByRole('link', { name: `${article.sku} — ${article.name}` })
    .press('Enter');
  const detail = `/products/${article.id}?tenant=${tenant}&organization=${organization}`;
  await expect(page).toHaveURL(detail);
  await openArticleTab(page, 'Classification');
  await expect(
    page.getByText('No classification has been assigned to this article.'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Edit nominal assignment' })
    .press('Enter');
  await page
    .getByRole('combobox', { name: 'Select a published class revision' })
    .selectOption(classId);
  await page.getByRole('button', { name: 'Use class revision' }).press('Enter');
  await page.getByLabel('Proof thread').fill('M8');
  const mass = page.getByLabel('Proof mass');
  await expect(mass).toHaveAccessibleDescription(
    /Inclusive bounds: 9007199254740993\.000001 – 9007199254740993\.000002/,
  );
  await mass.fill('9007199254740993.000003');
  await page.getByLabel('Proof count').fill('0');
  await page.getByLabel('Proof galvanized').selectOption({ label: 'No' });
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT')
      writes.push(new URL(request.url()).pathname);
  });
  const review = page.getByRole('button', { name: 'Review assignment' });
  const apply = page.getByRole('button', { name: 'Apply assignment' });
  const target = `/v1/articles/${article.id}/classification/revisions/1`;
  await review.press('Enter');
  expect(writes).toEqual([]);
  await apply.press('Enter');
  await expect(
    page.getByText(/a nominal value is outside the definition bounds/),
  ).toBeVisible();
  expect(writes).toEqual([target]);

  await mass.fill('9007199254740993.000001');
  await review.press('Enter');
  await expect(
    page.getByRole('definition').filter({ hasText: /^No$/ }),
  ).toBeVisible();
  expect(writes).toEqual([target]);
  await apply.press('Enter');
  await expect(
    page.getByText('Master Data saved the assignment.'),
  ).toBeVisible();
  expect(writes).toEqual([target, target]);
  const exact = page.getByRole('link', {
    name: 'Open exact assignment revision',
  });
  await expect(exact).toHaveAttribute(
    'href',
    `${detail}&assignment=1#classification`,
  );
  const legacyRead = await page.request.get(
    `/v1/articles/${article.id}/classification/revisions/1`,
    {
      headers: {
        Authorization: `Bearer ${bearer}`,
        'X-Erp4us-Tenant': tenant,
        'X-Erp4us-Organization': organization,
      },
    },
  );
  expect(legacyRead.status()).toBe(406);
  await exact.press('Enter');
  await expect(
    page
      .getByRole('definition')
      .filter({ hasText: /^9007199254740993\.000001 G$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: /^Unknown$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: /^No$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('definition').filter({ hasText: /^0$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit nominal assignment' }),
  ).toHaveCount(0);

  await page
    .getByRole('link', { name: 'Published class revision: 1' })
    .press('Enter');
  const catalog = page.getByRole('region', {
    name: 'Find articles by classification',
  });
  const find = catalog.getByRole('button', {
    name: 'Apply filters',
    exact: true,
  });
  const add = catalog.getByRole('button', { name: 'Add filter' });
  const row = (index: number) =>
    catalog.getByRole('group', { name: `Filter ${index}` });
  const result = (sku: string) =>
    catalog.getByRole('link', { name: new RegExp(`^${sku} ·`) });
  await find.press('Enter');
  await expect(result(comparisons.unknown)).toBeVisible();

  await row(1)
    .getByLabel('Attribute filter')
    .selectOption({ label: 'Proof count' });
  await row(1).getByLabel('Exact value').fill('0');
  await find.press('Enter');
  await expect(result(article.sku)).toBeVisible();
  await expect(catalog.getByRole('link')).toHaveCount(4);

  await row(1)
    .getByLabel('Attribute filter')
    .selectOption({ label: 'Proof galvanized' });
  await row(1).getByLabel('Exact value').selectOption({ label: 'Yes' });
  await find.press('Enter');
  await expect(result(comparisons.yes)).toBeVisible();
  await expect(catalog.getByRole('link')).toHaveCount(1);
  await row(1).getByLabel('Exact value').selectOption({ label: 'No' });
  await find.press('Enter');
  await expect(result(comparisons.adjacent)).toBeVisible();
  await expect(catalog.getByRole('link')).toHaveCount(2);

  for (const [index, label, value] of [
    [2, 'Proof mass', '9007199254740993.000001'],
    [3, 'Proof count', '0'],
    [4, 'Proof thread', 'M8'],
  ] as const) {
    await add.press('Enter');
    await row(index).getByLabel('Attribute filter').selectOption({ label });
    await row(index).getByLabel('Exact value').fill(value);
  }
  await find.press('Enter');
  await expect(result(article.sku)).toHaveAttribute('href', detail);
  await expect(catalog.getByRole('link')).toHaveCount(1);

  await catalog.getByLabel('Sort by').selectOption({ label: 'Name' });
  await row(2).getByLabel('Match a range (inclusive)').check();
  await row(2).getByLabel('Minimum').fill('9007199254740993.000001');
  await row(2).getByLabel('Maximum').fill('9007199254740993.000001');
  const search = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
      `/v1/classification/classes/${classId}/revisions/1/articles:search`,
  );
  // The text comes from the central search and applies the page filters.
  await searchThisPage(page, 'Nominal scr');
  const combined = await search;
  expect(combined.status()).toBe(200);
  expect(combined.request().postDataJSON()).toMatchObject({
    query: 'Nominal scr',
    sort: 'name',
    criteria: [
      { type: 'boolean', value: false },
      {
        type: 'decimal_interval',
        min: '9007199254740993.000001',
        max: '9007199254740993.000001',
        unit: 'G',
      },
      { type: 'integer', value: 0 },
      { type: 'text', value: 'M8' },
    ],
  });
  await expect(result(article.sku)).toHaveAttribute('href', detail);
  await expect(catalog.getByRole('link')).toHaveCount(1);
  await catalog.getByLabel('Lifecycle', { exact: true }).selectOption('active');
  await catalog
    .getByLabel('Preferred part', { exact: true })
    .selectOption('no');
  // The central search's own suggestions may still be answering.
  const pimSearch = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/articles:catalog' &&
      response.request().postDataJSON()?.filters?.lifecycle !== undefined,
  );
  await find.press('Enter');
  const pim = await pimSearch;
  expect(pim.status()).toBe(200);
  expect(pim.request().postDataJSON()).toMatchObject({
    query: 'Nominal scr',
    sort: 'name',
    filters: { lifecycle: ['active'], preferred: false },
    classification: {
      class_id: classId,
      class_revision: 1,
      criteria: combined.request().postDataJSON().criteria,
    },
  });
  await expect(result(article.sku)).toHaveAttribute('href', detail);
  await expect(catalog.getByRole('link')).toHaveCount(1);
  await result(article.sku).scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-classified.png'),
  });

  await row(2).getByLabel('Minimum').fill('9007199254740993.000002');
  await row(2).getByLabel('Maximum').fill('9007199254740993.000003');
  await find.press('Enter');
  await expect(
    catalog.getByText('No articles match this page and filter.'),
  ).toBeVisible();
  expect(writes).toEqual([target, target]);
});
