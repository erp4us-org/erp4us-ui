import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('real API: a scoped Workspace steward appends a nominal assignment and reopens its immutable revision', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the isolated pinned Article lane with its synthetic Workspace steward.',
  );
  const { bearer, tenant, organization, article, classId } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
from uuid import uuid4

sys.path.insert(0, "tests/integration")
from identity_fixture import ORGANIZATION, TENANT, token
from smoke import request

owner = token(subject="synthetic-classification-steward")
class_id, thread, mass, count = [str(uuid4()) for _ in range(4)]
sku = f"UI-NOMINAL-{uuid4().hex[:12].upper()}"

def send(path, body, method, bearer, accepted=(201,)):
    status, _, value = request(path, json.dumps(body).encode(), method=method, bearer=bearer)
    assert status in accepted, f"Unexpected owner status {status} for {path}"
    return value

article = send("/v1/articles:register", {"sku": sku, "name": "Nominal proof screw"}, "POST", token())
send("/v1/units:register", {"code": "G"}, "POST", owner, (201, 409))
for key, name, constraint in [
    (thread, "Proof thread", {"type": "text"}),
    (mass, "Proof mass", {"type": "decimal", "unit": "G"}),
    (count, "Proof count", {"type": "integer"}),
]:
    send(f"/v1/classification/attributes/{key}", {"name": name, "constraint": constraint}, "PUT", owner)
send(f"/v1/classification/classes/{class_id}/revisions/1", {
    "name": "Nominal proof class",
    "attributes": [
        {"attribute_id": thread, "required": True},
        {"attribute_id": mass, "required": False},
        {"attribute_id": count, "required": False},
    ],
}, "PUT", owner)
print(json.dumps({
    "bearer": token(subject="synthetic-ui-classification-steward"),
    "tenant": TENANT, "organization": ORGANIZATION, "article": article, "classId": class_id,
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
  };
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await expect(page.getByLabel('Company and organization')).toBeVisible();
  const goal = page.getByLabel('What do you want to do?');
  await goal.fill('Assign Article classification');
  await goal.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Assign Article classification' }),
  ).toBeVisible();
  await goal.fill(`Find article ${article.sku}`);
  await goal.press('Enter');
  await page
    .getByRole('link', { name: `${article.sku} — ${article.name}` })
    .press('Enter');
  const detail = `/products/${article.id}?tenant=${tenant}&organization=${organization}`;
  await expect(page).toHaveURL(detail);
  await expect(
    page.getByText('No classification has been assigned to this Article.'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Edit nominal assignment' })
    .press('Enter');
  await page
    .getByRole('combobox', { name: 'Select a published class revision' })
    .selectOption(classId);
  await page.getByRole('button', { name: 'Use class revision' }).press('Enter');
  await page.getByLabel('Proof thread').fill('M8');
  await page.getByLabel('Proof mass').fill('9007199254740993.000001');
  await page.getByRole('button', { name: 'Review assignment' }).press('Enter');
  const apply = page.getByRole('button', { name: 'Apply assignment' });
  await apply.press('Enter');
  await expect(
    page.getByText('Master Data saved the assignment.'),
  ).toBeVisible();
  const exact = page.getByRole('link', {
    name: 'Open exact assignment revision',
  });
  await expect(exact).toHaveAttribute('href', `${detail}&assignment=1`);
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
    page.getByRole('button', { name: 'Edit nominal assignment' }),
  ).toHaveCount(0);
});
