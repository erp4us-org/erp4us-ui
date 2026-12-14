import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { personalSettings } from './support/workspace-preferences';
import { openWorkspaceSearch } from './support/workspace-search';

const classes = '/products/classifications';
const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const scope = `tenant=${tenant}&organization=${organization}`;
const pole = 'ddb965aa-c865-437d-adf7-9e11916fedde';
const power = 'bee9f529-06f3-4f4b-b8e9-508d01751620';
const poles = {
  name: 'Pole pairs',
  constraint: { type: 'integer', range: { min: 1, max: 12 } },
};
const ratedPower = {
  name: 'Rated power',
  constraint: { type: 'decimal', unit: 'KW', range: { min: '0', max: '7.5' } },
};

async function signIn(page: Page, destination: string, canDefine = true) {
  const read = 'master-data.classification.read';
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: 'bf8e6e2b-62eb-41b8-8dc6-000000000221',
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: canDefine
              ? [read, 'master-data.classification.define']
              : [read],
          },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: [read],
          },
        ],
      },
    }),
  );
  await page.goto(destination);
  await personalSettings(page).click();
  const access = page.getByRole('banner').getByRole('link', {
    name: 'Workspace access',
  });
  await expect(access).toHaveAttribute(
    'href',
    `/local-access?returnTo=${encodeURIComponent(destination)}`,
  );
  await access.click();
  await page.getByLabel('Demo token').fill('synthetic-class-composer');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  const returnLink = page.getByRole('link', {
    name: 'Return to the requested view',
  });
  await expect(returnLink).toHaveAttribute('href', destination);
  await returnLink.click();
}

async function definitions(
  page: Page,
  options: { ambiguous?: boolean; poleStatus?: number } = {},
) {
  await page.route('**/v1/classification/attributes/**', async (route) => {
    const url = new URL(route.request().url());
    const headers = route.request().headers();
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    expect(headers['x-erp4us-classification-constraints']).toBe(
      'numeric-range',
    );
    if (url.pathname.endsWith('/resolve')) {
      const term = url.searchParams.get('term');
      const isPower = term === 'Rated power';
      const first = {
        id: isPower ? power : pole,
        label: isPower ? 'Rated power' : 'Pole-pair count',
        revision: 1,
      };
      return route.fulfill({
        json:
          options.ambiguous && !isPower
            ? {
                outcome: 'ambiguous',
                matches: [
                  { id: power, label: 'Pole-pair count', revision: 1 },
                  first,
                ],
              }
            : { outcome: 'unique', matches: [first] },
      });
    }
    const isPole = url.pathname.includes(pole);
    if (isPole && options.poleStatus)
      return route.fulfill({
        status: options.poleStatus,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: options.poleStatus,
          detail: 'Classification resource not found',
        }),
      });
    const resource = isPole ? poles : ratedPower;
    return route.fulfill({
      json: url.pathname.endsWith('/localized')
        ? {
            locale: url.searchParams.get('locale'),
            label: resource.name,
            synonyms: [],
            resource,
          }
        : resource,
    });
  });
}

async function find(page: Page, term: string) {
  await page.getByLabel('Exact term').fill(term);
  await page.getByRole('button', { name: 'Find definitions' }).press('Enter');
}

async function review(page: Page) {
  await page.getByLabel('Canonical name').fill('Motor');
  await page
    .getByRole('button', { name: 'Review class revision' })
    .press('Enter');
}

test('mobile keyboard composition reviews exact scope and posts once before opening the published revision', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await definitions(page, { ambiguous: true });
  let written = '';
  let puts = 0;
  const resource = {
    name: 'Motor',
    attributes: [
      { attribute_id: pole, required: true },
      { attribute_id: power, required: false },
    ],
  };
  await page.route('**/v1/classification/classes/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (request.method() === 'PUT') {
      puts++;
      written = url.pathname;
      expect(written).toMatch(/\/classes\/[a-f0-9-]{36}\/revisions\/1$/);
      expect(request.postDataJSON()).toEqual({
        ...resource,
        localizations: {
          en: { label: 'Drive motor', synonyms: ['Electric motor'] },
        },
      });
      return route.fulfill({ status: 201, json: resource });
    }
    expect(url.pathname).toBe(`${written}/localized`);
    const locale = url.searchParams.get('locale');
    return route.fulfill({
      json: {
        locale,
        resource,
        label: locale === 'en' ? 'Drive motor' : 'Motor',
        synonyms: locale === 'en' ? ['Electric motor'] : [],
      },
    });
  });
  await signIn(page, '/products');
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Compose an Article class');
  await goal.press('Enter');
  await expect(page).toHaveURL(`${classes}/new?${scope}`);
  await find(page, 'Pole-pair count');
  await expect(
    page.getByRole('button', { name: /Add definition: Pole-pair count/ }),
  ).toHaveCount(2);
  await page
    .getByRole('button', { name: new RegExp(`Add definition:.*${pole}`) })
    .press('Enter');
  await expect(page.getByText('Definition added as optional.')).toBeVisible();
  await page
    .getByRole('checkbox', { name: 'Required: Pole-pair count' })
    .press('Space');
  await page
    .getByRole('button', { name: new RegExp(`Add definition:.*${pole}`) })
    .press('Enter');
  await expect(
    page.getByText('This definition is already in the class.'),
  ).toBeVisible();
  await find(page, 'Rated power');
  await page
    .getByRole('button', { name: /Add definition: Rated power/ })
    .press('Enter');
  await expect(
    page.getByText(/KW.*Lower bound: 0.*Upper bound: 7.5/),
  ).toBeVisible();
  const english = page.getByRole('group', { name: 'English (EN)' });
  await english.getByLabel('Label (optional)').fill('Drive motor');
  await english.getByLabel('Synonyms').fill('Electric motor');
  await review(page);
  await expect(
    page.getByRole('heading', { name: 'Review class revision' }),
  ).toBeFocused();
  expect(puts).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .getByRole('button', { name: 'Publish class revision' })
    .press('Enter');
  const exact = page.getByRole('link', { name: 'Open exact class revision' });
  await expect(exact).toBeVisible();
  const bookmark = `${classes}/${written.split('/').slice(-3).join('/')}?${scope}`;
  await expect(exact).toHaveAttribute('href', bookmark);
  await exact.press('Enter');
  await expect(
    page.getByRole('heading', { name: /Drive motor · Revision 1/ }),
  ).toBeVisible();
  await signIn(page, bookmark, false);
  await expect(
    page.getByRole('heading', { name: /Drive motor · Revision 1/ }),
  ).toBeVisible();
  expect(puts).toBe(1);
});

for (const status of [404, 406]) {
  test(`definition selection fails closed on ${status}`, async ({ page }) => {
    await definitions(page, { poleStatus: status });
    await signIn(page, `${classes}/new`);
    await find(page, 'Pole-pair count');
    await page
      .getByRole('button', { name: /Add definition: Pole-pair count/ })
      .click();
    await expect(
      page.getByText(
        status === 404
          ? /Definition not found/
          : /does not support the requested/,
      ),
    ).toBeVisible();
    await review(page);
    await expect(
      page.getByRole('button', { name: 'Publish class revision' }),
    ).toHaveCount(0);
  });
}

test('uncertain writes stay read-only and a later read can resolve a conflicting exact revision', async ({
  page,
}) => {
  await definitions(page);
  let writes = 0;
  let readable = false;
  await page.route('**/v1/classification/classes/**', (route) => {
    if (route.request().method() === 'PUT') {
      writes++;
      return route.abort();
    }
    if (!readable) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: {
        locale: new URL(route.request().url()).searchParams.get('locale'),
        label: 'Other motor',
        synonyms: [],
        resource: {
          name: 'Other motor',
          attributes: [{ attribute_id: pole, required: true }],
        },
      },
    });
  });
  await signIn(page, `${classes}/new`);
  await find(page, 'Pole-pair count');
  await page
    .getByRole('button', { name: /Add definition: Pole-pair count/ })
    .click();
  await expect(page.getByText('Definition added as optional.')).toBeVisible();
  await review(page);
  await page.getByRole('button', { name: 'Publish class revision' }).click();
  await expect(page.getByText(/could not be confirmed/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Publish class revision' }),
  ).toHaveCount(0);
  readable = true;
  await page
    .getByRole('button', { name: 'Check exact class revision again' })
    .click();
  await expect(page.getByText(/contains different details/)).toBeVisible();
  expect(writes).toBe(1);
});

test('owner validation returns to editing and a scope change clears the reviewed draft', async ({
  page,
}) => {
  await definitions(page);
  const methods: string[] = [];
  await page.route('**/v1/classification/classes/**', (route) => {
    methods.push(route.request().method());
    return route.fulfill({ status: 422 });
  });
  await signIn(page, `${classes}/new`);
  await find(page, 'Pole-pair count');
  await page
    .getByRole('button', { name: /Add definition: Pole-pair count/ })
    .click();
  await expect(page.getByText('Definition added as optional.')).toBeVisible();
  await review(page);
  await page.getByRole('button', { name: 'Publish class revision' }).click();
  await expect(
    page.getByText(/Master Data rejected the proposal/),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to editing' }).click();
  await expect(page.getByLabel('Canonical name')).toHaveValue('Motor');
  await review(page);
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ index: 1 });
  await expect(
    page.getByText(/does not grant permission to define/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Publish class revision' }),
  ).toHaveCount(0);
  await scope.selectOption({ index: 0 });
  await expect(page.getByLabel('Canonical name')).toHaveValue('');
  await expect(page.getByRole('checkbox', { name: /Required:/ })).toHaveCount(
    0,
  );
  expect(methods).toEqual(['PUT']);
});

test('a reader cannot compose through a direct URL or an exact successor in another scope', async ({
  page,
}) => {
  const ownerRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/v1/classification/'))
      ownerRequests.push(request.method());
  });
  await signIn(page, `${classes}/new`, false);
  await expect(
    page.getByText(/does not grant permission to define/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Review class revision' }),
  ).toHaveCount(0);
  await signIn(
    page,
    `${classes}/${pole}/revisions/1/new?tenant=${tenant}&organization=${otherOrganization}`,
    false,
  );
  await expect(
    page.getByText(/where you have permission to open this record/),
  ).toBeVisible();
  expect(ownerRequests).toEqual([]);
});
