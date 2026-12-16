import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import { connectStockReader } from './support/stock-threshold-signin';
import { selectCompanyScope } from './support/workspace-preferences';
import {
  openWorkspaceSearch,
  workspaceGoal,
  workspaceSearchDialog,
} from './support/workspace-search';

const goal = '/v1/workspace/goals';
const sku = 'UI-ASSIST-MOTOR';
const name = 'DeskProof motor';
const question = 'Which parts mention DeskProof motor?';

test('real API: classical motor search, authorized assistant evidence, company switch and role denial', async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_WORKSPACE_ASSISTANT_E2E !== '1',
    'Requires the pinned Registry, Master Data and free loopback mock model.',
  );
  test.setTimeout(75_000);
  const { writer, reader, denied, tenant, organization, otherTenant } =
    JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_TENANT, token
print(json.dumps({
    "writer": token(subject="synthetic-ui-pim-steward"),
    "reader": token(subject="synthetic-ui-pim-reader"),
    "denied": token(subject="synthetic-planning-no-bom"),
    "tenant": TENANT,
    "organization": ORGANIZATION,
    "otherTenant": OTHER_TENANT,
}))
`,
        ],
        { cwd: '..', encoding: 'utf8', timeout: 20_000 },
      ),
    ) as Record<
      | 'writer'
      | 'reader'
      | 'denied'
      | 'tenant'
      | 'organization'
      | 'otherTenant',
      string
    >;
  const registered = await request.post('/v1/articles:register', {
    headers: {
      Authorization: `Bearer ${writer}`,
      'X-Erp4us-Tenant': tenant,
      'X-Erp4us-Organization': organization,
    },
    data: { sku, name },
  });
  expect(registered.status()).toBe(201);
  const { id } = (await registered.json()) as { id: string };
  const articlePath = `/products/${id}?tenant=${tenant}&organization=${organization}`;
  const company = page.getByLabel('Company and organization');
  const signIn = async (token: string) => {
    await connectStockReader(page, token, undefined, {
      workspaceAssistant: true,
    });
    await selectCompanyScope(company, tenant, organization);
  };
  // A question (ending in "?") goes to the assistant on Enter.
  const ask = async (text: string, selectedTenant = tenant) => {
    await openWorkspaceSearch(page);
    await prompt.fill(text);
    // A failed capability probe deliberately prevents the authenticated POST.
    const probe = page
      .waitForResponse(
        (response) =>
          new URL(response.url()).pathname === goal &&
          response.request().method() === 'HEAD',
        { timeout: 10_000 },
      )
      .then((response) => {
        expect(response.status(), 'assistant capability probe').toBe(204);
        expect(
          response.headers()['x-erp4us-workspace-assistant-contract'],
        ).toBe('assistant-v1');
      });
    const [, reply] = await Promise.all([
      probe,
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === goal &&
          response.request().method() === 'POST',
      ),
      prompt.press('Enter'),
    ]);
    const sent = reply.request().headers();
    expect(sent['x-erp4us-tenant']).toBe(selectedTenant);
    expect(sent['x-erp4us-organization']).toBe(organization);
    return reply;
  };
  const methods: string[] = [];
  page.on('request', (outgoing) => {
    if (new URL(outgoing.url()).pathname === goal)
      methods.push(outgoing.method());
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(reader);
  const prompt = workspaceGoal(page);
  const panel = workspaceSearchDialog(page).getByRole('region', {
    name: 'Workspace conversation',
  });
  const close = async () => {
    const dialog = workspaceSearchDialog(page);
    for (let step = 0; step < 3 && (await dialog.isVisible()); step++)
      await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  };
  // Other tests in this lane seed many motors in the same scope.
  const query = 'deskproof';
  await openWorkspaceSearch(page);
  await prompt.fill(query);
  await prompt.press('Enter');
  const searchParams = new URLSearchParams({ tenant, organization, q: query });
  await expect(page).toHaveURL(`/search/results?${searchParams}`);
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Extended Search' }),
  ).toBeVisible();
  const table = main.getByRole('table', { name: 'Articles', exact: true });
  const match = table.getByRole('row').filter({ hasText: name });
  await expect(
    match.getByRole('link', { name: sku, exact: true }),
  ).toHaveAttribute('href', articlePath);
  expect(methods).toEqual([]);

  const assisted = await ask(question);
  expect(assisted.status()).toBe(200);
  expect(assisted.headers()['cache-control']).toBe('no-store');
  const { kind, reason, grounding } = (await assisted.json()) as Record<
    string,
    unknown
  >;
  expect({ kind, reason, grounding }, 'Registry assistant outcome').toEqual({
    kind: 'assistant_answer',
    reason: undefined,
    grounding: 'verified',
  });
  await expect(
    panel.getByText(`${sku} is ${name}.`, { exact: true }),
  ).toBeVisible();
  const evidence = panel.getByRole('link', { name: `${sku} — ${name}` });
  await expect(evidence).toHaveAttribute('href', articlePath);
  const setup = `Live Registry and Master Data at Backend ${process.env.BACKEND_SHA ?? 'local source'}; synthetic signed session via browser PKCE fixture; free loopback mock model`;
  await captureDesignReference(
    page,
    testInfo,
    'workspace-assistant-live-desktop',
    setup,
  );
  await evidence.press('Escape');
  await expect(prompt).toBeFocused();
  await close();
  await page.setViewportSize({ width: 390, height: 844 });
  await ask(question);
  // The conversation keeps the first answer; use the latest one.
  const latest = evidence.last();
  await latest.focus();
  await expect(latest).toBeInViewport();
  await captureDesignReference(
    page,
    testInfo,
    'workspace-assistant-live-mobile',
    setup,
  );
  await latest.press('Enter');
  await expect(page).toHaveURL(articlePath);
  await expect(
    page.getByRole('main').getByRole('heading', { name }),
  ).toBeVisible();

  await selectCompanyScope(company, otherTenant, organization);
  await expect(panel).toBeHidden();
  await openWorkspaceSearch(page);
  await expect(prompt).toHaveValue('');
  await expect(evidence).toHaveCount(0);
  expect((await ask(question, otherTenant)).status()).toBe(200);
  await expect(panel.getByRole('status')).toHaveText(
    'Model assistance is disabled in this scope.',
  );

  await close();
  await selectCompanyScope(company, tenant, organization);
  await expect(panel).toBeHidden();
  await openWorkspaceSearch(page);
  await expect(prompt).toHaveValue('');
  const before = methods.length;
  await prompt.fill(`Find article with SKU ${sku}`);
  await prompt.press('Enter');
  await expect(
    main.getByRole('link', { name: new RegExp(sku) }),
  ).toHaveAttribute('href', articlePath);
  expect(methods).toHaveLength(before);

  await signIn(denied);
  await expect(evidence).toHaveCount(0);
  expect((await ask(question)).status()).toBe(403);
  await expect(panel.getByRole('status')).toHaveText(/denied/i);
  await expect(evidence).toHaveCount(0);
});
