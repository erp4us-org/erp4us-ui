import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

test('real API: workspace previews English and German requests, then saves and reopens a manual draft', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_MANUAL_DRAFT_E2E !== '1',
    'Requires disposable Procurement and Master Data owners',
  );
  const token = execFileSync(
    'python3',
    ['tests/integration/identity_fixture.py', 'token'],
    {
      cwd: '..',
      encoding: 'utf8',
    },
  ).trim();
  const headers = {
    Authorization: `Bearer ${token}`,
    'X-Erp4us-Tenant': 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
    'X-Erp4us-Organization': '3e793fb5-75a7-45f6-8f66-45a58fcec674',
  };
  const sku = `PD-${randomUUID().slice(0, 8).toUpperCase()}`;
  const name = `Test sockets ${sku}`;
  const registered = await page.request.post('/v1/articles:register', {
    headers,
    data: { sku, name },
  });
  expect(registered.status()).toBe(201);
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill(token);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await openWorkspaceConversation(page);
  await page.getByRole('link', { name: 'Prepare a purchase draft' }).click();

  const input = page.getByRole('textbox', {
    name: 'Describe what you need to buy',
  });
  const preview = page.getByRole('button', { name: 'Preview request' });
  let draftPath = '';
  for (const prompt of [
    `Order twenty new ${name} for the machine.`,
    `Bestelle zwanzig neue ${name} für die Maschine.`,
    `Bestelle 20 ${name}`,
  ]) {
    if (prompt.startsWith('Bestelle 20 ')) {
      const goal = page.getByLabel('What do you want to do?');
      await goal.fill(prompt);
      await goal.press('Enter');
      await expect(input).toHaveValue(prompt);
    } else {
      await input.fill(prompt);
    }
    const request = page.waitForRequest((request) =>
      request.url().endsWith('/v1/procurement/manual-draft-preview'),
    );
    await preview.click();
    const { draft_id } = (await request).postDataJSON();
    expect(draft_id).toMatch(/^[a-f0-9-]{36}$/);
    draftPath = `/v1/procurement/manual-drafts/${draft_id}`;
    await expect(
      page.getByRole('link', { name: `${sku} — ${name}` }),
    ).toBeVisible();
    await expect(page.getByText('20 EA')).toBeVisible();
    await expect(
      page.getByText('Supplier and unit price are unresolved.'),
    ).toBeVisible();
    expect((await page.request.get(draftPath, { headers })).status()).toBe(404);
  }

  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Draft saved.');
  const stored = await page.request.get(draftPath, { headers });
  expect(stored.status()).toBe(200);
  expect(await stored.json()).toMatchObject({
    revision: 1,
    status: 'draft',
    line: {
      description: name,
      quantity: '20',
      unit: 'EA',
      supplier: null,
      price: null,
    },
    missing_details: ['supplier', 'price'],
  });
  const wrongScope = await page.request.get(draftPath, {
    headers: { ...headers, 'X-Erp4us-Organization': randomUUID() },
  });
  expect(wrongScope.status()).toBe(403);
  const link = page.getByRole('link', { name: 'Open saved draft' });
  const target = `/purchase-drafts/${draftPath.split('/').at(-1)}?tenant=${headers['X-Erp4us-Tenant']}&organization=${headers['X-Erp4us-Organization']}`;
  await expect(link).toHaveAttribute('href', target);
  const reads: string[] = [];
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.startsWith('/v1/procurement/manual-draft')
    )
      reads.push(request.method());
  });
  await link.click();
  await expect(page).toHaveURL(target);
  await expect(page.getByRole('status')).toHaveText('Draft opened.');
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Prepare another draft' }).click();
  await page.goBack();
  await expect(page).toHaveURL(target);
  await expect(page.getByText(name, { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('main')).toContainText(
    'Sign in to open this purchase draft.',
  );
  expect(reads).toEqual(['GET', 'GET']);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(token);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const reopened = page.waitForResponse(
    (response) => new URL(response.url()).pathname === draftPath,
  );
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
  await expect(page).toHaveURL(target);
  const response = await reopened;
  expect(response.status()).toBe(200);
  expect(response.request().headers()['x-erp4us-tenant']).toBe(
    headers['X-Erp4us-Tenant'],
  );
  expect(response.request().headers()['x-erp4us-organization']).toBe(
    headers['X-Erp4us-Organization'],
  );
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  expect(reads).toEqual(['GET', 'GET', 'GET']);
});
import { openWorkspaceConversation } from './support/workspace-preferences';
