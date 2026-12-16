import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';

test('real API: page customers and suppliers, register and edit a partner, and recover from a stale revision', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.ERP4US_CLASSIFIED_CATALOG_E2E !== '1',
    'Requires the pinned Master Data catalog lane.',
  );
  test.setTimeout(90_000);
  const { bearer, tenant, organization, otherOrganization } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import json
import sys
sys.path.insert(0, "tests/integration")
from identity_fixture import TENANT, ORGANIZATION, OTHER_ORGANIZATION, token
print(json.dumps(dict(bearer=token(), tenant=TENANT, organization=ORGANIZATION,
                      otherOrganization=OTHER_ORGANIZATION)))
`,
      ],
      { cwd: '..', encoding: 'utf8', timeout: 20_000 },
    ),
  ) as {
    bearer: string;
    tenant: string;
    organization: string;
    otherOrganization: string;
  };
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(bearer);
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const scope = page.getByLabel('Company and organization');
  await selectNovaMotion(scope);
  const headers = {
    Authorization: `Bearer ${bearer}`,
    'X-Erp4us-Tenant': tenant,
    'X-Erp4us-Organization': organization,
  };
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const codePrefix = `UI-${suffix}`;
  const partnerName = `Catalog ${suffix}`;
  const partnerCode = (index: number) =>
    `${codePrefix}-${String(index).padStart(3, '0')}`;
  const address = {
    street: '1 Fixture Lane',
    postal_code: '10115',
    city: 'Berlin',
    country: 'DE',
  };
  for (let index = 1; index <= 27; index++) {
    const response = await page.request.post('/v1/partners:register', {
      headers,
      data: {
        code: partnerCode(index),
        name: `${partnerName} ${index === 27 ? 'Avenue' : 'Common'}`,
        roles: index === 27 ? ['customer', 'supplier'] : ['customer'],
        ...(index === 27
          ? {
              profile: {
                contact: 'Synthetic Dispatch',
                address,
                delivery_address: address,
                payment_days: 30,
                currency: 'EUR',
                language: 'de',
              },
            }
          : {}),
      },
    });
    expect(response.status(), `Seed partner ${index}`).toBe(201);
  }

  const catalog = `/partners?tenant=${tenant}&organization=${organization}`;
  const main = page.getByRole('main');
  let goal = await openWorkspaceSearch(page);
  await goal.fill('avenue');
  await goal.press('Enter');
  await main
    .getByRole('link', { name: 'Business partners', exact: true })
    .click();
  const lookup = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/v1/partners' &&
      url.searchParams.get('query') === 'avenue' &&
      url.searchParams.get('role') === 'supplier'
    );
  });
  const searchResults = main.getByRole('region', {
    name: 'Business partners',
    exact: true,
  });
  await searchResults
    .getByLabel('Role', { exact: true })
    .selectOption('supplier');
  await searchResults.getByRole('button', { name: 'Apply filters' }).click();
  expect((await lookup).status()).toBe(200);
  await expect(main.getByRole('link', { name: partnerCode(27) })).toBeVisible();
  await expect(main.getByRole('searchbox')).toHaveCount(0);

  goal = await openWorkspaceSearch(page);
  await goal.fill('Browse customers');
  await goal.press('Enter');
  await expect(page).toHaveURL(`${catalog}&role=customer`);
  // Search, role and sort for this page live in the central search.
  const table = main.getByRole('table');
  await searchPage(page, partnerName);
  await (
    await openPageFilters(page)
  )
    .getByLabel('Sort by')
    .selectOption({ label: 'Name' });
  await closeWorkspaceSearch(page);
  await expect(table.getByRole('link')).toHaveText([
    partnerCode(27),
    ...Array.from({ length: 24 }, (_, index) => partnerCode(index + 1)),
  ]);
  const cursorRead = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/v1/partners' &&
      url.searchParams.get('after') === partnerCode(24) &&
      url.searchParams.get('after_name') === `${partnerName} Common`
    );
  });
  await main.getByRole('button', { name: 'Next page' }).click();
  expect((await cursorRead).status()).toBe(200);
  await expect(table.getByRole('link')).toHaveText([
    partnerCode(25),
    partnerCode(26),
  ]);
  await main.getByRole('button', { name: 'Previous page' }).click();
  await expect(table.getByRole('link').first()).toHaveText(partnerCode(27));
  await page.screenshot({
    path: testInfo.outputPath('catalog-customers-desktop.png'),
  });

  await (
    await openPageFilters(page)
  )
    .getByLabel('Role', { exact: true })
    .selectOption('supplier');
  await expect(page).toHaveURL(/[?&]role=supplier(?:&|$)/);
  await closeWorkspaceSearch(page);
  await searchPage(page, codePrefix.toLowerCase());
  await expect(table.getByRole('link')).toHaveText([partnerCode(27)]);
  await table.getByRole('link').click();
  await expect(
    main.getByRole('heading', { name: `${partnerName} Avenue` }),
  ).toBeVisible();
  await main.getByRole('button', { name: 'Edit partner details' }).click();
  await expect(main.getByLabel('Name', { exact: true })).toBeFocused();
  await main.getByLabel('Contact', { exact: true }).fill('Synthetic Receiving');
  await main.getByLabel('Payment term in days').fill('45');
  await main.getByRole('button', { name: 'Save partner' }).click();
  await expect(
    main.getByText('Partner details saved and read back.'),
  ).toBeVisible();
  await expect(
    main.getByText('Synthetic Receiving', { exact: true }),
  ).toBeVisible();
  await expect(main.locator('#partner-addresses address')).toContainText(
    '1 Fixture Lane',
  );
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: 'Business partners' })
    .click();

  await page.setViewportSize({ width: 360, height: 800 });
  const code = `${codePrefix}-NEW`;
  const name = `Synthetic ${suffix} Workshop`;
  await main.getByRole('button', { name: 'Register partner' }).click();
  const codeField = main.getByRole('textbox', {
    name: 'Partner code',
    exact: true,
  });
  await expect(codeField).toBeFocused();
  await codeField.fill(code);
  await main.getByLabel('Name', { exact: true }).fill(name);
  await expect(main.getByRole('checkbox', { name: 'Supplier' })).toBeChecked();
  await main.getByRole('checkbox', { name: 'Customer' }).check();
  const registration = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/v1/partners:register' &&
      response.request().method() === 'POST',
    { timeout: 15_000 },
  );
  await main.getByRole('button', { name: 'Save partner' }).click();
  const created = await registration;
  expect(created.status(), 'Master Data acknowledged registration').toBe(201);
  const ownerDetail = (await created.headerValue('location')) ?? '';
  expect(ownerDetail).toMatch(/^\/v1\/partners\/[0-9a-f-]{36}$/);
  await expect(page).toHaveURL(
    `${ownerDetail.slice(3)}?${new URL(catalog, page.url()).searchParams}&role=supplier`,
  );
  await expect(main.getByRole('heading', { name })).toBeVisible();
  await expect(main.locator('.roles')).toHaveText(/Customer\s*Supplier/);
  const detail = page.url();

  const edit = main.getByRole('button', { name: 'Edit partner details' });
  const save = main.getByRole('button', { name: 'Save partner' });
  await edit.click();
  await main.getByLabel('Name', { exact: true }).fill(`${name} updated`);
  await save.click();
  await expect(
    main.getByText('Partner details saved and read back.'),
  ).toBeVisible();
  await expect(
    main.getByRole('heading', { name: `${name} updated` }),
  ).toBeVisible();
  expect(await page.locator('html').evaluate((root) => root.scrollWidth)).toBe(
    360,
  );
  await main
    .getByRole('heading', { name: `${name} updated` })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath('catalog-partner-mobile.png'),
  });

  await edit.click();
  await main.getByLabel('Name', { exact: true }).fill(`${name} stale draft`);
  const update = `${ownerDetail}/update-details`;
  expect(
    (
      await page.request.post(update, {
        headers,
        data: { expected_revision: 2, name: `${name} reviewed` },
      })
    ).status(),
  ).toBe(204);
  const stale = page.waitForResponse(
    (response) => new URL(response.url()).pathname === update,
  );
  await save.click();
  expect((await stale).status()).toBe(409);
  await expect(
    main.getByText(/The partner changed before this edit could be saved/),
  ).toBeVisible();
  await expect(
    main.getByRole('heading', { name: `${name} reviewed` }),
  ).toBeVisible();
  await expect(save).toHaveCount(0);

  await selectCompanyScope(scope, tenant, otherOrganization);
  await expect(page).toHaveURL(detail);
  await expect(
    main.getByText(/Select the company and organization from the link/),
  ).toBeVisible();
  await expect(edit).toHaveCount(0);
  const foreign = { ...headers, 'X-Erp4us-Organization': otherOrganization };
  expect(
    (await page.request.get(ownerDetail, { headers: foreign })).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post(update, {
        headers: foreign,
        data: { expected_revision: 3, name: `${name} denied` },
      })
    ).status(),
  ).toBe(403);
  await selectNovaMotion(scope);
  await expect(
    main.getByRole('heading', { name: `${name} reviewed` }),
  ).toBeVisible();
});
import {
  selectCompanyScope,
  selectNovaMotion,
} from './support/workspace-preferences';
import {
  closeWorkspaceSearch,
  openPageFilters,
  openWorkspaceSearch,
  searchPage,
} from './support/workspace-search';
