import { expect, test } from '@playwright/test';
import { captureDesignReference } from './support/design-reference';
import { connectStockReader } from './support/stock-threshold-signin';
import { selectCompanyScope } from './support/workspace-preferences';
import {
  openWorkspaceSearch,
  workspaceGoal,
  workspaceSearchDialog,
} from './support/workspace-search';

const path = '/v1/workspace/goals';

test('real API: pinned Registry verifies scoped Article evidence and the bookmark rereads Master Data', async ({
  page,
  request,
}, testInfo) => {
  const fixture = process.env.ERP4US_ARTICLE_EVIDENCE_FIXTURE;
  test.skip(
    !fixture,
    'Run with the disposable pinned Registry and Master Data rehearsal.',
  );
  if (!fixture) return;
  test.setTimeout(60_000);
  const {
    backendSha,
    id,
    hiddenId,
    query,
    sku,
    tenant,
    organization,
    otherOrganization,
    actor,
    reader,
    denied,
  } = JSON.parse(fixture) as Record<
    | 'backendSha'
    | 'id'
    | 'hiddenId'
    | 'query'
    | 'sku'
    | 'tenant'
    | 'organization'
    | 'otherOrganization'
    | 'actor'
    | 'reader'
    | 'denied',
    string
  >;
  const selectors = (token: string, org = organization) => ({
    Authorization: `Bearer ${token}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': org,
  });
  const data = { text: query, mode: 'article_evidence_v1', allow_model: false };
  const deniedByRole = await request.post(path, {
    headers: selectors(denied),
    data,
  });
  expect(deniedByRole.status()).toBe(403);
  const deniedByScope = await request.post(path, {
    headers: selectors(reader, otherOrganization),
    data,
  });
  expect(deniedByScope.status()).toBe(403);

  await page.setViewportSize({ width: 1440, height: 900 });
  await connectStockReader(page, actor, undefined, {
    workspaceArticleEvidence: true,
  });
  const company = page.getByLabel('Company and organization');
  await selectCompanyScope(company, tenant, organization);
  const prompt = workspaceGoal(page);
  const section = page.getByRole('region', {
    name: 'Article evidence preview',
  });
  const preview = section.getByRole('button', {
    name: 'Preview synthetic evidence',
  });
  const status = section.getByRole('status');
  const link = section.getByRole('link', { name: `${sku} — ${query}` });
  const articlePath = `/products/${id}?tenant=${tenant}&organization=${organization}`;
  // The preview shares the conversation view, opened from the search results.
  const previewRead = async () => {
    await openWorkspaceSearch(page);
    await prompt.fill(query);
    await page
      .getByRole('option', { name: `Ask the assistant: “${query}”` })
      .click();
    const response = page.waitForResponse(
      (reply) =>
        new URL(reply.url()).pathname === path &&
        reply.request().method() === 'POST',
    );
    await preview.press('Enter');
    const reply = await response;
    expect(reply.status()).toBe(200);
    expect(reply.request().postDataJSON()).toEqual(data);
    return reply.json();
  };
  const goalCalls: string[] = [];
  page.on('request', (outgoing) => {
    if (new URL(outgoing.url()).pathname === path)
      goalCalls.push(outgoing.method());
  });
  await openWorkspaceSearch(page);
  await prompt.fill(query);
  await prompt.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Extended Search' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: sku, exact: true }),
  ).toHaveAttribute('href', articlePath);
  expect(goalCalls).toEqual([]);
  const result = await previewRead();
  expect(result.kind).toBe('article_evidence');
  expect(result.retrieval).toEqual({
    coverage: 'complete',
    items: [
      {
        article_id: id,
        profile: 'catalog',
        revision: 1,
        source: `/v1/articles/${id}`,
        observed_at_unix_seconds: expect.any(Number),
      },
    ],
  });
  expect(JSON.stringify(result)).not.toContain(hiddenId);
  await expect(link).toHaveAttribute('href', articlePath);
  await expect(status).toHaveText('Complete within the preview limits.');
  expect(goalCalls).toEqual(['HEAD', 'POST']);
  const setup = `Live Registry and Master Data at Backend ${backendSha}; synthetic signed session via browser PKCE fixture; in-process Article evidence only`;
  await captureDesignReference(
    page,
    testInfo,
    'article-evidence-live-desktop',
    setup,
  );

  const currentName = `${query} renamed by Master Data`;
  const rename = await request.post(`/v1/articles/${id}/rename`, {
    headers: selectors(actor),
    data: { expectedRevision: 1, name: currentName },
  });
  expect(rename.status()).toBe(200);
  await link.press('Enter');
  await expect(page).toHaveURL(articlePath);
  await expect(page.getByRole('heading', { name: currentName })).toBeVisible();
  expect((await previewRead()).retrieval).toEqual({
    coverage: 'incomplete',
    items: [],
  });
  await expect(status).toHaveText(
    'Incomplete: some evidence could not be verified or included.',
  );
  await expect(section.locator('time')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await preview.focus();
  await captureDesignReference(
    page,
    testInfo,
    'article-evidence-live-mobile',
    setup,
  );

  const dialog = workspaceSearchDialog(page);
  for (let step = 0; step < 3 && (await dialog.isVisible()); step++)
    await page.keyboard.press('Escape');
  await selectCompanyScope(company, tenant, otherOrganization);
  await expect(section).toBeHidden();
  await openWorkspaceSearch(page);
  await expect(prompt).toHaveValue('');
  expect((await previewRead()).retrieval).toEqual({
    coverage: 'disabled',
    items: [],
  });
  await expect(status).toHaveText(
    'Synthetic evidence is disabled for this scope.',
  );
});
