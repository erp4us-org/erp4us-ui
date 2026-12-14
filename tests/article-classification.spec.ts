import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  openWorkspaceAccess,
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { openWorkspaceSearch } from './support/workspace-search';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const otherTenant = '67d93148-98a5-4c6e-98ef-178aab0a6288';
const catalog = '/products/classifications';
const owner = '/v1/classification';
const uuid = (number: number) =>
  `bf8e6e2b-62eb-41b8-8dc6-${String(number).padStart(12, '0')}`;
const screw = uuid(26);
const material = uuid(101);
const mass = uuid(102);
const poles = uuid(103);
const thread = uuid(104);
const finish = uuid(105);
const drive = uuid(106);
const grade = uuid(107);
const galvanized = uuid(108);
const treatments = uuid(109);
const exact = `/classes/${screw}/revisions/2`;
const scope = `tenant=${tenant}&organization=${organization}`;
const localizedBookmark = `${catalog}/${screw}/revisions/2?${scope}`;
const bookmark = `${localizedBookmark}&view=canonical`;
const slot = (attribute_id: string, required: boolean) => ({
  attribute_id,
  required,
});
const screwRevision = {
  name: 'Screw',
  attributes: [slot(material, true), slot(mass, false), slot(thread, true)],
};
const definitions = {
  [material]: {
    name: 'Material',
    constraint: { type: 'enum', allowed_values: ['Stainless steel', 'Brass'] },
  },
  [mass]: { name: 'Nominal mass', constraint: { type: 'decimal', unit: 'KG' } },
  [poles]: { name: 'Pole pairs', constraint: { type: 'integer' } },
  [thread]: { name: 'Thread designation', constraint: { type: 'text' } },
  [finish]: { name: 'Finish', constraint: { type: 'text' } },
  [drive]: { name: 'Drive', constraint: { type: 'text' } },
  [grade]: { name: 'Grade', constraint: { type: 'text' } },
  [galvanized]: { name: 'Galvanized', constraint: { type: 'boolean' } },
  [treatments]: {
    name: 'Surface treatments',
    constraint: {
      type: 'multi_select',
      allowed_ids: ['oiled', 'sanded'],
      max_selections: 2,
    },
  },
};
const combinedRevision = {
  ...screwRevision,
  attributes: [
    ...screwRevision.attributes,
    ...[finish, drive, grade].map((id) => slot(id, false)),
  ],
};

async function openSession(page: Page, allowed = true, articleRead = false) {
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: uuid(1000),
        grants: [organization, otherOrganization].map((id) => ({
          tenant_id: tenant,
          organization_id: id,
          permissions:
            allowed || id === otherOrganization
              ? [
                  'master-data.classification.read',
                  ...(articleRead ? ['master-data.article.read'] : []),
                ]
              : [],
        })),
      },
    }),
  );
}

async function connect(page: Page) {
  await page.locator('#credential').fill('synthetic-classification-reader');
  await page.locator('#credential').press('Enter');
  await expect(
    page.getByLabel(/Company and organization|Mandant und Organisation/),
  ).toBeVisible();
}

function ownerRead(route: Route) {
  const request = route.request();
  expect(request.method()).toBe('GET');
  expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
  expect(request.headers()['x-erp4us-organization']).toBe(organization);
  const url = new URL(request.url());
  const path = url.pathname.slice(owner.length);
  if (!path.endsWith('/articles'))
    expect(request.headers()['x-erp4us-classification-types']).toBe(
      path.startsWith('/attributes') ? 'boolean' : undefined,
    );
  return { path, query: url.searchParams };
}

function openReturnLink(page: Page) {
  return page
    .getByRole('link', { name: 'Return to the requested view' })
    .click();
}

function missing(route: Route) {
  return route.fulfill({
    status: 404,
    contentType: 'application/problem+json',
    body: JSON.stringify({
      status: 404,
      detail: 'Classification resource not found',
    }),
  });
}

test('fixture: localized discovery shows exact scoped candidates and reopens their immutable records', async ({
  page,
}) => {
  const reads: string[] = [];
  const attributePath = `/attributes/${thread}/localized`;
  const attributeBookmark = `${catalog}/attributes/${thread}/revisions/1?${scope}`;
  const motor = uuid(28);
  const motorPath = `/classes/${motor}/revisions/3/localized`;
  const motorBookmark = `${catalog}/${motor}/revisions/3?${scope}`;
  await openSession(page);
  await page.route(`**${owner}/**`, async (route) => {
    const { path, query } = ownerRead(route);
    reads.push(`${path}?${query}`);
    const locale = query.get('locale');
    const term = query.get('term');
    if (path === '/classes/resolve') {
      if (locale === 'en' && term === 'Drive motor')
        return route.fulfill({
          json: {
            outcome: 'ambiguous',
            matches: [
              { id: screw, revision: 2, label: 'Drive motor' },
              { id: motor, revision: 3, label: 'Electric motor' },
            ],
          },
        });
      if (locale === 'de' && term === 'Elektromotor')
        return route.fulfill({
          json: {
            outcome: 'unique',
            matches: [{ id: motor, revision: 3, label: 'Elektromotor' }],
          },
        });
      return route.fulfill({ json: { outcome: 'none', matches: [] } });
    }
    if (path === '/attributes/resolve') {
      expect([locale, term]).toEqual(['de', 'Gewinde']);
      return route.fulfill({
        json: {
          outcome: 'unique',
          matches: [{ id: thread, revision: 1, label: 'Gewinde' }],
        },
      });
    }
    if (path === motorPath) {
      expect(locale).toBe('en');
      return route.fulfill({
        json: {
          locale,
          label: 'Electric motor',
          synonyms: ['Drive motor'],
          resource: {
            name: 'Motor',
            attributes: [slot(thread, true), slot(mass, false)],
          },
        },
      });
    }
    if (path === attributePath)
      return route.fulfill({
        json: {
          locale,
          label: locale === 'de' ? 'Gewinde' : 'Thread label',
          synonyms: locale === 'de' ? [] : ['Thread size'],
          resource: definitions[thread],
        },
      });
    expect(path).toBe(`/attributes/${mass}/localized`);
    return route.fulfill({
      json: {
        locale,
        label: 'Nominal mass',
        synonyms: [],
        resource: definitions[mass],
      },
    });
  });
  await page.goto('/local-access');
  await connect(page);
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Browse Article classes');
  await goal.press('Enter');
  const term = page.getByLabel('Exact term');
  await term.fill(' Drive motor ');
  await term.press('Enter');
  await expect(
    page.getByText('No candidates match this exact term in this scope.'),
  ).toBeVisible();
  expect(reads).toEqual(['/classes/resolve?locale=en&term=+Drive+motor+']);

  await term.fill('Drive motor');
  await term.press('Enter');
  await expect(page.getByText(/The term is ambiguous/)).toBeVisible();
  await expect(page).toHaveURL(catalog);
  const first = page.getByRole('link', { name: /^Drive motor/ });
  const second = page.getByRole('link', { name: /^Electric motor/ });
  await expect(first).toHaveAttribute('href', localizedBookmark);
  await expect(second).toHaveAttribute('href', motorBookmark);
  expect(reads).toHaveLength(2);
  await second.press('Enter');
  await expect(
    page.getByRole('heading', { name: /Electric motor · Revision 3/ }),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: /Thread label/ })).toContainText(
    'Required',
  );
  await expect(page.getByRole('row', { name: /Nominal mass/ })).toContainText(
    'KG',
  );
  expect(reads.slice(2).sort()).toEqual(
    [
      `${motorPath}?locale=en`,
      `${attributePath}?locale=en`,
      `/attributes/${mass}/localized?locale=en`,
    ].sort(),
  );

  await page
    .getByRole('main')
    .getByRole('link', { name: 'Article classes', exact: true })
    .click();
  await setWorkspaceLanguage(page, 'de');
  await page.setViewportSize({ width: 360, height: 800 });
  const germanTerm = page.getByLabel('Exakter Begriff');
  await germanTerm.fill('Elektromotor');
  await germanTerm.press('Enter');
  await expect(
    page.getByRole('link', { name: /^Elektromotor/ }),
  ).toHaveAttribute('href', motorBookmark);
  await page
    .getByRole('link', { name: 'Wiederverwendbare Attributdefinitionen' })
    .click();
  await expect(page).toHaveURL(`${catalog}/attributes`);
  await expect(
    page.getByRole('heading', {
      name: 'Wiederverwendbare Attributdefinitionen',
    }),
  ).toBeVisible();
  await expect(germanTerm).toHaveValue('');
  await germanTerm.fill('Gewinde');
  await germanTerm.press('Enter');
  const definition = page.getByRole('link', { name: /^Gewinde/ });
  await expect(definition).toHaveAttribute('href', attributeBookmark);
  expect(reads.at(-1)).toBe('/attributes/resolve?locale=de&term=Gewinde');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await definition.press('Enter');
  await expect(
    page.getByRole('heading', { name: /Gewinde · Revision 1/ }),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: /Gewinde/ })).toContainText(
    'Text',
  );
  await page.reload();
  await openWorkspaceAccess(page);
  await connect(page);
  await page.getByRole('link', { name: /angeforderten Ansicht/ }).click();
  await expect(page).toHaveURL(attributeBookmark);
  await expect(
    page.getByRole('heading', { name: /Gewinde · Revision 1/ }),
  ).toBeVisible();
});

test('fixture: a missing localized route never widens the search or automatically reads canonical data', async ({
  page,
}) => {
  let resolution = 'old';
  const paths: string[] = [];
  await openSession(page);
  await page.route(`**${owner}/**`, (route) => {
    const { path } = ownerRead(route);
    paths.push(path);
    if (path === '/classes/resolve') {
      if (resolution === 'denied') return route.fulfill({ status: 403 });
      if (resolution === 'invalid')
        return route.fulfill({ json: { outcome: 'ambiguous', matches: [] } });
      return route.fulfill({ status: 404, body: '' });
    }
    if (path === '/classes')
      return route.fulfill({
        json: { items: [{ id: screw, revision: 2, class: screwRevision }] },
      });
    if (path.endsWith('/localized'))
      return route.fulfill({ status: 404, body: '' });
    if (path === exact) return route.fulfill({ json: screwRevision });
    return route.fulfill({
      json: definitions[path.slice('/attributes/'.length)],
    });
  });
  await page.goto(catalog);
  await openWorkspaceAccess(page);
  await connect(page);
  await openReturnLink(page);
  const term = page.getByLabel('Exact term');
  await term.fill('Drive motor');
  await term.press('Enter');
  const unavailable = page.getByText(/Exact term search is unavailable/);
  await expect(unavailable).toBeVisible();
  expect(paths).toEqual(['/classes/resolve']);
  await expect(page.getByText(/No candidates match/)).toHaveCount(0);
  resolution = 'denied';
  await term.press('Enter');
  await expect(
    page.getByText('Classification access was denied.'),
  ).toBeVisible();
  resolution = 'invalid';
  await term.press('Enter');
  await expect(unavailable).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(paths).toEqual(Array<string>(3).fill('/classes/resolve'));
  await page
    .getByRole('button', { name: 'Browse canonical names' })
    .press('Enter');
  await expect(page.getByRole('link', { name: /^Screw/ })).toHaveAttribute(
    'href',
    bookmark,
  );
  expect(paths.at(-1)).toBe('/classes');

  await page.goto(localizedBookmark);
  await openWorkspaceAccess(page);
  await connect(page);
  await openReturnLink(page);
  await expect(
    page.getByText('The localized read is unavailable for this record.'),
  ).toBeVisible();
  expect(paths.slice(4)).toEqual([`${exact}/localized`]);
  await page
    .getByRole('link', { name: 'Read this record with canonical names' })
    .press('Enter');
  await expect(page).toHaveURL(bookmark);
  await expect(
    page.getByRole('heading', { name: /Screw · Revision 2/ }),
  ).toBeVisible();
  await page.route(`**${owner}${exact}/localized?*`, missing);
  await page
    .getByRole('link', { name: 'Read this record with localized labels' })
    .press('Enter');
  await expect(page).toHaveURL(localizedBookmark);
  await expect(
    page.getByText('This class revision was not found in the linked scope.'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Read this record with canonical names' }),
  ).toHaveCount(0);
});

test('fixture: page through published classes and open an exact revision from Products by keyboard', async ({
  page,
}) => {
  const reads: string[] = [];
  await openSession(page);
  await page.route(`**${owner}/**`, async (route) => {
    const { path, query } = ownerRead(route);
    reads.push(`${path}?${query}`);
    if (path === exact) return route.fulfill({ json: screwRevision });
    if (path.startsWith('/attributes/'))
      return route.fulfill({
        json: definitions[path.slice('/attributes/'.length)],
      });
    expect(path).toBe('/classes');
    expect(query.get('limit')).toBe('25');
    const current = { id: screw, revision: 2, class: screwRevision };
    if (query.has('name'))
      return route.fulfill({
        json: { items: query.get('name') === 'Screw' ? [current] : [] },
      });
    if (query.has('after')) {
      expect(query.get('after')).toBe(uuid(25));
      return route.fulfill({ json: { items: [current] } });
    }
    return route.fulfill({
      json: {
        items: Array.from({ length: 25 }, (_, index) => ({
          id: uuid(index + 1),
          revision: 1,
          class: {
            name: `Motor ${index + 1}`,
            attributes: [slot(poles, true)],
          },
        })),
        next_after: uuid(25),
      },
    });
  });
  await page.goto('/local-access');
  await connect(page);
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Open products' }).click();
  // Workflow links live on the start page of the central search; Backspace
  // in the empty field leaves the Products page scope.
  const goal = await openWorkspaceSearch(page);
  await goal.press('Backspace');
  await page
    .getByRole('navigation', { name: 'Workspace workflows' })
    .getByRole('link', { name: 'Browse Article classes' })
    .press('Enter');
  await page
    .getByRole('button', { name: 'Browse canonical names' })
    .press('Enter');
  await expect(page.getByRole('link', { name: /Motor 25/ })).toBeVisible();
  expect(reads).toEqual(['/classes?limit=25']);

  const next = page.getByRole('button', { name: 'Next page' });
  await next.press('Enter');
  await expect(page.getByRole('link', { name: /Screw/ })).toBeVisible();
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Previous page' }).press('Enter');
  await expect(page.getByRole('link', { name: /Motor 25/ })).toBeVisible();

  const filter = page.getByLabel('Exact name');
  await filter.fill(' screw ');
  await filter.press('Enter');
  await expect(
    page.getByText('No entries match this page and filter.'),
  ).toBeVisible();
  expect(reads.at(-1)).toBe('/classes?limit=25&name=+screw+');
  await expect(page).toHaveURL(catalog);
  await filter.fill('Screw');
  await filter.press('Enter');
  const selection = page.getByRole('link', { name: /Screw/ });
  await expect(selection).toHaveAttribute('href', bookmark);
  await selection.press('Enter');
  await expect(page).toHaveURL(bookmark);
  await expect(
    page.getByRole('heading', { name: /Screw · Revision 2/ }),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: /Material/ })).toContainText(
    /Required.*Enumeration.*Stainless steel/,
  );
  await expect(page.getByRole('row', { name: /Nominal mass/ })).toContainText(
    /Optional.*Exact decimal.*KG/,
  );
  await expect(
    page.getByRole('row', { name: /Thread designation/ }),
  ).toContainText('Text');
  expect(reads.slice(-4).sort()).toEqual(
    [
      `${exact}?`,
      ...[material, mass, thread].map((id) => `/attributes/${id}?`),
    ].sort(),
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('fixture: Workspace link and goal converge; the German definition catalog fits a narrow dark view', async ({
  page,
}) => {
  await openSession(page);
  const gateway: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/v1/workspace/goals')
      gateway.push(request.method());
  });
  await page.route(`**${owner}/**`, (route) => {
    const { path, query } = ownerRead(route);
    expect(query.get('limit')).toBe('25');
    if (path === '/classes') return route.fulfill({ json: { items: [] } });
    expect(path).toBe('/attributes');
    const items = Object.entries(definitions)
      .filter(
        ([, definition]) =>
          !query.has('name') || query.get('name') === definition.name,
      )
      .map(([id, definition]) => ({ id, definition }));
    return route.fulfill({ json: { items } });
  });
  await page.goto('/local-access');
  await connect(page);
  await openWorkspaceSearch(page);
  await page
    .getByRole('navigation', { name: 'Workspace workflows' })
    .getByRole('link', { name: 'Browse Article classes' })
    .press('Enter');
  await expect(page).toHaveURL(catalog);
  await page
    .getByRole('button', { name: 'Browse canonical names' })
    .press('Enter');
  const filter = page.getByLabel('Exact name');
  await filter.fill('Screw');
  await filter.press('Enter');
  await expect(page.getByText('Filtered by exact name:')).toBeVisible();
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Browse Article classes');
  await goal.press('Enter');
  await expect(filter).toHaveValue('');
  await expect(page).toHaveURL(catalog);
  expect(gateway).toEqual([]);
  await page
    .getByRole('link', { name: 'Reusable attribute definitions' })
    .click();
  await page
    .getByRole('button', { name: 'Browse canonical names' })
    .press('Enter');
  await expect(page.getByRole('row', { name: /Pole pairs/ })).toContainText(
    'Integer',
  );
  await expect(page.getByRole('row', { name: /Galvanized/ })).toContainText(
    'Boolean',
  );
  await setWorkspaceLanguage(page, 'de');
  const settings = personalSettings(page);
  await settings.click();
  await page.getByLabel('Farbschema').selectOption('dark');
  await settings.click();
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(
    page.getByRole('heading', {
      name: 'Wiederverwendbare Attributdefinitionen',
    }),
  ).toBeVisible();
  await expect(page.getByRole('row', { name: /Galvanized/ })).toContainText(
    'Ja/Nein',
  );
  const localizedFilter = page.getByLabel('Exakter Name');
  await localizedFilter.fill('Nominal mass');
  await localizedFilter.press('Enter');
  await expect(page.getByRole('row', { name: /Nominal mass/ })).toContainText(
    /Exakte Dezimalzahl.*Einheit: KG/,
  );
  await expect(page.getByRole('row', { name: /Pole pairs/ })).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('fixture: a bookmark waits for the linked scope and cancels pending definitions on a scope change', async ({
  page,
}) => {
  await openSession(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const reads: string[] = [];
  const localizedClass = `${exact}/localized`;
  const localizedSlot = `/attributes/${mass}/localized`;
  const slotPath = `${owner}${localizedSlot}`;
  await page.route(`**${owner}/**`, async (route) => {
    const { path } = ownerRead(route);
    reads.push(path);
    if (path === localizedClass)
      return route.fulfill({
        json: {
          locale: 'en',
          label: 'Screw',
          synonyms: [],
          resource: { ...screwRevision, attributes: [slot(mass, false)] },
        },
      });
    expect(path).toBe(localizedSlot);
    await held;
    await route
      .fulfill({
        json: {
          locale: 'en',
          label: 'Nominal mass',
          synonyms: [],
          resource: definitions[mass],
        },
      })
      .catch(() => {});
  });
  await page.goto(localizedBookmark);
  await expect(
    page.getByText(/Sign in through Workspace access/),
  ).toBeVisible();
  await openWorkspaceAccess(page);
  await connect(page);
  const selected = page.getByLabel('Company and organization');
  await selected.selectOption('1');
  await openReturnLink(page);
  await expect(
    page.getByText(/Select the company and organization/),
  ).toBeVisible();
  expect(reads).toEqual([]);
  const requested = page.waitForRequest(
    (request) => new URL(request.url()).pathname === slotPath,
  );
  const aborted = page.waitForEvent(
    'requestfailed',
    (request) => new URL(request.url()).pathname === slotPath,
  );
  try {
    await selected.selectOption('0');
    await requested;
    await selected.selectOption('1');
    await aborted;
    await expect(
      page.getByText(/Select the company and organization/),
    ).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole('main').getByText('Nominal mass')).toHaveCount(0);
  expect(reads).toEqual([localizedClass, localizedSlot]);

  await page.goto(localizedBookmark.replace(tenant, otherTenant));
  await openWorkspaceAccess(page);
  await connect(page);
  await openReturnLink(page);
  await expect(
    page.getByText(
      /does not identify a company and organization where you have permission/,
    ),
  ).toBeVisible();
  expect(reads).toEqual([localizedClass, localizedSlot]);
});

test('fixture: unverified permission, old routes, owner denial and missing definitions are distinct', async ({
  page,
}) => {
  await openSession(page, false);
  const requests: string[] = [];
  let state: 'old' | 'denied' | 'unknown' | 'partial' = 'old';
  await page.route(`**${owner}/**`, (route) => {
    const { path } = ownerRead(route);
    requests.push(path);
    if (state === 'old') return route.fulfill({ status: 404, body: '' });
    if (state === 'denied') return route.fulfill({ status: 403 });
    if (path === '/classes') return route.fulfill({ json: { items: [] } });
    if (state === 'unknown' || path.endsWith(material)) return missing(route);
    if (path === exact) return route.fulfill({ json: screwRevision });
    if (path.endsWith(mass))
      return route.fulfill({
        json: { ...definitions[mass], organization_id: otherOrganization },
      });
    return route.fulfill({ json: definitions[thread] });
  });
  await page.goto(catalog);
  await openWorkspaceAccess(page);
  await connect(page);
  await openReturnLink(page);
  await expect(
    page.getByText(
      'The selected scope does not grant classification read access.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Browse Article classes' }),
  ).toHaveCount(0);
  expect(requests).toEqual([]);

  await openSession(page);
  await page.goto(bookmark);
  await openWorkspaceAccess(page);
  await connect(page);
  await openReturnLink(page);
  const unavailable = page.getByText(
    'Classification data is unavailable from Master Data.',
  );
  await expect(unavailable).toBeVisible();
  state = 'denied';
  await page
    .getByRole('button', { name: 'Retry classification read' })
    .press('Enter');
  await expect(
    page.getByText('Classification access was denied.'),
  ).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);

  state = 'old';
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Article classes', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Article classes' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Browse canonical names' })
    .press('Enter');
  await expect(unavailable).toBeVisible();
  state = 'unknown';
  await page.goBack();
  await expect(
    page.getByText('This class revision was not found in the linked scope.'),
  ).toBeVisible();

  state = 'partial';
  await page.goForward();
  await page.goBack();
  await expect(
    page.getByText('Definition not found in this scope.'),
  ).toBeVisible();
  await expect(page.getByText('Definition unavailable.')).toBeVisible();
  await expect(page.getByText('Thread designation')).toBeVisible();
  await expect(page.getByRole('main').getByText('Nominal mass')).toHaveCount(0);
});

const articleCatalogPath = `${exact}/articles`;
const matchingArticle = {
  id: uuid(226),
  sku: 'NM-SCREW',
  name: 'Stainless screw',
  revision: 1,
  assignment_revision: 3,
};

async function catalogFixture(
  page: Page,
  read: (route: Route, query: URLSearchParams) => Promise<void>,
  revision = screwRevision,
  facets?: (route: Route, query: URLSearchParams) => Promise<void>,
) {
  await page.route(`**${owner}/**`, (route) => {
    const url = new URL(route.request().url());
    // Owners before erp4us#550 have no facet route.
    if (url.pathname === `${owner}${exact}/facets`)
      return facets
        ? facets(route, url.searchParams)
        : route.fulfill({ status: 404 });
    const { path, query } = ownerRead(route);
    if (path === exact) return route.fulfill({ json: revision });
    if (path.startsWith('/attributes/'))
      return route.fulfill({
        json: definitions[path.slice('/attributes/'.length)],
      });
    if (path === '/classes')
      return route.fulfill({
        json: { items: [{ id: screw, revision: 2, class: revision }] },
      });
    expect(path).toBe(articleCatalogPath);
    return read(route, query);
  });
}

async function connectToBookmark(page: Page) {
  await page.goto(bookmark);
  await openWorkspaceAccess(page);
  await connect(page);
  await openReturnLink(page);
  await expect(page).toHaveURL(bookmark);
}

test('fixture: Workspace finds M8 with an exact predicate, pages by Article ID, and opens the scoped Article by keyboard', async ({
  page,
}) => {
  await openSession(page, true, true);
  const queries: string[] = [];
  const firstPage = Array.from({ length: 25 }, (_, index) => ({
    ...matchingArticle,
    id: uuid(201 + index),
    sku: `M8-SCREW-${index + 1}`,
  }));
  await catalogFixture(page, (route, query) => {
    queries.push(query.toString());
    if (query.get('value') !== 'M8')
      return route.fulfill({ json: { items: [] } });
    if (query.has('after'))
      return route.fulfill({ json: { items: [matchingArticle] } });
    return route.fulfill({
      json: { items: firstPage, next_after: uuid(225) },
    });
  });
  await page.route(`**/v1/articles/${matchingArticle.id}`, (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    const { id, sku, name, revision } = matchingArticle;
    return route.fulfill({ json: { id, sku, name, revision } });
  });
  await page.goto('/local-access');
  await connect(page);
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Find Articles by classification');
  await goal.press('Enter');
  await page
    .getByRole('button', { name: 'Browse canonical names' })
    .press('Enter');
  await page.getByRole('link', { name: /Screw.*Class ID/ }).press('Enter');
  await expect(page).toHaveURL(bookmark);
  const results = page.getByRole('region', {
    name: 'Find Articles by classification',
  });
  expect(queries).toEqual([]);
  await results
    .getByLabel('Attribute filter')
    .selectOption({ label: 'Thread designation' });
  const value = results.getByLabel('Exact value');
  await value.fill(' m8 ');
  await value.press('Enter');
  await expect(
    results.getByText('No Articles match this page and filter.'),
  ).toBeVisible();
  await value.fill('M8');
  await value.press('Enter');
  const first = results.getByRole('link', { name: /M8-SCREW-25/ });
  await expect(first).toBeVisible();
  const next = results.getByRole('button', { name: 'Next page' });
  await next.press('Enter');
  const article = results.getByRole('link', { name: /NM-SCREW/ });
  const target = `/products/${matchingArticle.id}?tenant=${tenant}&organization=${organization}`;
  await expect(article).toHaveAttribute('href', target);
  await expect(results.getByText('Assignment revision: 3')).toBeVisible();
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await results.getByRole('button', { name: 'Previous page' }).press('Enter');
  await expect(first).toBeVisible();
  await next.press('Enter');
  await article.press('Enter');
  await expect(page).toHaveURL(target);
  await expect(
    page.getByRole('heading', { name: 'Stainless screw', exact: true }),
  ).toBeVisible();
  const prefix = `limit=25&attribute_id=${thread}&type=text&value=`;
  expect(queries).toEqual([
    `${prefix}+m8+`,
    `${prefix}M8`,
    `${prefix}M8&after=${uuid(225)}`,
    `${prefix}M8`,
    `${prefix}M8&after=${uuid(225)}`,
  ]);
});

test('fixture: attribute counts follow the applied filters, not paging, and malformed counts stay unavailable', async ({
  page,
}) => {
  await openSession(page, true, true);
  const facetQueries: (string | null)[] = [];
  let malformed = false;
  await catalogFixture(
    page,
    (route) => route.fulfill({ json: { items: [matchingArticle] } }),
    screwRevision,
    (route, query) => {
      const headers = route.request().headers();
      expect(headers['x-erp4us-tenant']).toBe(tenant);
      expect(headers['x-erp4us-classification-types']).toBe('boolean');
      expect(headers['x-erp4us-classification-constraints']).toBe(
        'numeric-range',
      );
      expect(headers['x-erp4us-classification-multi-select']).toBe('true');
      facetQueries.push(query.get('criteria'));
      return route.fulfill({
        json: {
          class_id: screw,
          class_revision: 2,
          articles: 3,
          attributes: [
            {
              attribute_id: material,
              name: 'Material',
              type: 'enum',
              required: true,
              recorded: 3,
              unknown: 0,
              values: [
                { value: 'Stainless steel', count: 3 },
                { value: 'Brass', count: 0 },
              ],
            },
            {
              attribute_id: mass,
              name: 'Nominal mass',
              type: 'decimal',
              required: false,
              recorded: 2,
              unknown: malformed ? 0 : 1,
              unit: 'KG',
              min: '0.004',
              max: '0.012',
            },
            {
              attribute_id: thread,
              name: 'Thread designation',
              type: 'text',
              required: true,
              recorded: 3,
              unknown: 0,
            },
          ],
        },
      });
    },
  );
  await connectToBookmark(page);
  const results = page.getByRole('region', {
    name: 'Find Articles by classification',
  });
  await results
    .getByLabel('Attribute filter')
    .selectOption({ label: 'Thread designation' });
  await results.getByLabel('Exact value').fill('M8');
  await results.getByLabel('Exact value').press('Enter');
  const counts = results.getByRole('region', { name: 'Attribute counts' });
  await expect(
    counts.getByText(
      '3 Articles of this class revision match the attribute filters.',
    ),
  ).toBeVisible();
  await expect(counts.getByText('Stainless steel: 3')).toBeVisible();
  await expect(counts.getByText('Brass: 0')).toBeVisible();
  await expect(counts.getByText('0.004 – 0.012 KG')).toBeVisible();
  await expect(
    counts.getByText('With a value: 2 · Without a value: 1'),
  ).toBeVisible();
  expect(facetQueries).toEqual([
    JSON.stringify([{ attribute_id: thread, type: 'text', value: 'M8' }]),
  ]);

  malformed = true;
  await results.getByLabel('Exact value').fill('M10');
  await results.getByLabel('Exact value').press('Enter');
  await expect(
    counts.getByText('Attribute counts are unavailable.'),
  ).toBeVisible();
  await expect(counts.getByText('Stainless steel: 3')).toHaveCount(0);
  expect(facetQueries).toHaveLength(2);
});

test('fixture: German Workspace combines exact decimal, integer, boolean and text on mobile', async ({
  page,
}) => {
  await openSession(page, true, true);
  const queries: string[] = [];
  await catalogFixture(
    page,
    (route, query) => {
      queries.push(query.toString());
      expect(route.request().headers()['x-erp4us-classification-types']).toBe(
        queries.length === 3 ? 'boolean' : undefined,
      );
      return route.fulfill({
        json: {
          items:
            query.has('attribute_id') || query.has('criteria')
              ? [matchingArticle]
              : [
                  {
                    ...matchingArticle,
                    sku: 'THREAD-UNCONFIRMED',
                    name: 'Unconfirmed thread',
                  },
                ],
        },
      });
    },
    {
      ...screwRevision,
      attributes: [
        ...screwRevision.attributes,
        slot(poles, false),
        slot(galvanized, false),
      ],
    },
  );
  await page.goto('/local-access');
  await connect(page);
  await setWorkspaceLanguage(page, 'de');
  await page.setViewportSize({ width: 360, height: 800 });
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Artikel nach Klassifikation finden');
  await goal.press('Enter');
  await page
    .getByRole('button', { name: 'Kanonische Namen durchsuchen' })
    .press('Enter');
  await page.getByRole('link', { name: /Screw.*Klassen-ID/ }).press('Enter');
  const catalogRegion = page.getByRole('region', {
    name: 'Artikel nach Klassifikation finden',
  });
  const attribute = catalogRegion.getByLabel('Attributfilter');
  const find = catalogRegion.getByRole('button', { name: 'Artikel finden' });
  await find.press('Enter');
  await expect(
    catalogRegion.getByRole('link', { name: /THREAD-UNCONFIRMED/ }),
  ).toBeVisible();
  await expect(
    catalogRegion.getByText(/Unbekannte Werte erfüllen keinen exakten Filter/),
  ).toBeVisible();
  await attribute.selectOption({ label: 'Nominal mass' });
  const value = catalogRegion.getByLabel('Exakter Wert');
  await expect(value).toHaveAccessibleDescription(/Exakte Dezimalzahl \(KG\)/);
  await value.fill('1e3');
  await find.press('Enter');
  await expect(value).toBeFocused();
  await expect(value).toHaveAttribute('aria-invalid', 'true');
  await value.fill('9007199254740993,000001');
  await find.press('Enter');
  await expect(
    catalogRegion.getByRole('link', { name: /NM-SCREW/ }),
  ).toBeVisible();
  const add = catalogRegion.getByRole('button', { name: 'Filter hinzufügen' });
  const row = (index: number) =>
    catalogRegion.getByRole('group', { name: `Filter ${index}` });
  await add.press('Enter');
  const second = row(2).getByLabel('Attributfilter');
  await expect(second).toBeFocused();
  await expect(
    second.getByRole('option', { name: 'Nominal mass' }),
  ).toBeDisabled();
  await second.selectOption(poles);
  await row(2).getByLabel('Exakter Wert').fill('0');
  await add.press('Enter');
  await row(3).getByLabel('Attributfilter').selectOption(galvanized);
  const boolean = row(3).getByLabel('Exakter Wert');
  await find.press('Enter');
  await expect(boolean).toBeFocused();
  await boolean.selectOption({ label: 'Nein' });
  await add.press('Enter');
  await expect(add).toBeDisabled();
  await row(4).getByLabel('Attributfilter').selectOption(thread);
  const exactThread = row(4).getByLabel('Exakter Wert');
  await exactThread.fill(' M8 ');
  await exactThread.press('Enter');
  await expect(
    catalogRegion.getByText('Angewendeter Bereich:', { exact: false }),
  ).toContainText('Screw');
  await expect(
    catalogRegion.getByRole('link', { name: /NM-SCREW/ }),
  ).toBeVisible();
  await expect(
    catalogRegion.getByText('9007199254740993.000001 KG', { exact: true }),
  ).toBeVisible();
  await expect(
    catalogRegion.locator('bdi').filter({ hasText: /^Nein$/ }),
  ).toBeVisible();
  const decimal = {
    attribute_id: mass,
    type: 'decimal',
    value: '9007199254740993.000001',
    unit: 'KG',
  };
  expect(queries).toEqual([
    'limit=25',
    new URLSearchParams({
      limit: '25',
      criteria: JSON.stringify([decimal]),
    }).toString(),
    new URLSearchParams({
      limit: '25',
      criteria: JSON.stringify([
        decimal,
        { attribute_id: poles, type: 'integer', value: 0 },
        { attribute_id: galvanized, type: 'boolean', value: false },
        { attribute_id: thread, type: 'text', value: ' M8 ' },
      ]),
    }).toString(),
  ]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('fixture: exact conjunctions keep their cursor, reject incomplete and duplicate filters, and clear stale pages on edit or reset', async ({
  page,
}) => {
  await openSession(page, true, true);
  const queries: URLSearchParams[] = [];
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const continuation = { ...matchingArticle, sku: 'NM-NEXT', id: uuid(227) };
  await catalogFixture(
    page,
    async (route, query) => {
      queries.push(query);
      if (query.has('after')) {
        await held;
        return route
          .fulfill({ json: { items: [continuation] } })
          .catch(() => {});
      }
      if (!query.has('criteria')) return route.fulfill({ json: { items: [] } });
      return route.fulfill({
        json: {
          items: Array.from({ length: 25 }, (_, index) => ({
            ...matchingArticle,
            id: uuid(202 + index),
            sku: index === 24 ? matchingArticle.sku : `FIXTURE-${index}`,
          })),
          next_after: matchingArticle.id,
        },
      });
    },
    combinedRevision,
  );
  await connectToBookmark(page);
  const results = page.getByRole('region', {
    name: 'Find Articles by classification',
  });
  const row = (index: number) =>
    results.getByRole('group', { name: `Filter ${index}` });
  const attribute = (index: number) =>
    row(index).getByLabel('Attribute filter');
  const value = (index: number) => row(index).getByLabel('Exact value');
  const add = results.getByRole('button', { name: 'Add filter' });
  const find = results.getByRole('button', {
    name: 'Find Articles',
    exact: true,
  });

  await attribute(1).selectOption(thread);
  await value(1).fill('M8 & +');
  await add.press('Enter');
  await expect(attribute(2)).toBeFocused();
  await find.press('Enter');
  await expect(attribute(2)).toBeFocused();
  await expect(attribute(2)).toHaveAttribute('aria-invalid', 'true');
  await expect(
    attribute(2).getByRole('option', { name: 'Thread designation' }),
  ).toBeDisabled();
  // Exercise the guard separately from the native disabled option.
  await attribute(2).evaluate((element, id) => {
    if (!(element instanceof HTMLSelectElement))
      throw new Error('Expected select');
    element.value = id;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, thread);
  await find.press('Enter');
  await expect(
    results.getByText('Choose a different attribute for each filter.'),
  ).toBeVisible();
  await attribute(2).selectOption(material);
  await row(2)
    .getByRole('combobox', { name: 'Exact value', exact: true })
    .selectOption('Stainless steel');
  await add.press('Enter');
  await attribute(3).selectOption(finish);
  await value(3).fill('   ');
  await find.press('Enter');
  await expect(value(3)).toBeFocused();
  await expect(value(3)).toHaveAttribute('aria-invalid', 'true');
  expect(queries).toHaveLength(0);
  await value(3).fill('  Matte  ');
  await find.press('Enter');
  await expect(results.getByRole('link', { name: /NM-SCREW/ })).toBeVisible();
  expect(JSON.parse(queries[0].get('criteria') ?? '')).toEqual([
    { attribute_id: thread, type: 'text', value: 'M8 & +' },
    { attribute_id: material, type: 'enum', value: 'Stainless steel' },
    { attribute_id: finish, type: 'text', value: '  Matte  ' },
  ]);
  await add.press('Enter');
  await attribute(4).selectOption(drive);
  await value(4).fill('TX');
  await expect(add).toBeDisabled();
  await find.press('Enter');
  const article = results.getByRole('link', { name: /NM-SCREW/ });
  await expect(article).toHaveAttribute(
    'href',
    `/products/${matchingArticle.id}?tenant=${tenant}&organization=${organization}`,
  );
  const four = JSON.stringify([
    { attribute_id: thread, type: 'text', value: 'M8 & +' },
    { attribute_id: material, type: 'enum', value: 'Stainless steel' },
    { attribute_id: finish, type: 'text', value: '  Matte  ' },
    { attribute_id: drive, type: 'text', value: 'TX' },
  ]);
  expect([...queries[1]]).toEqual([
    ['limit', '25'],
    ['criteria', four],
  ]);
  const endpoint = (url: string) => new URL(url).searchParams.has('after');
  const aborted = page.waitForEvent('requestfailed', (request) =>
    endpoint(request.url()),
  );
  try {
    await results.getByRole('button', { name: 'Next page' }).press('Enter');
    await expect.poll(() => queries.length).toBe(3);
    expect([...queries[2]]).toEqual([
      ['limit', '25'],
      ['criteria', four],
      ['after', matchingArticle.id],
    ]);
    await value(4).fill(' tx ');
    await aborted;
    await expect(
      results.getByText('Applied scope:', { exact: false }),
    ).toHaveCount(0);
    await expect(results.getByRole('link', { name: /NM-NEXT/ })).toHaveCount(0);
  } finally {
    release();
  }
  await row(2).getByRole('button', { name: 'Remove filter 2' }).press('Enter');
  await expect(attribute(2)).toBeFocused();
  await expect(value(2)).toHaveValue('  Matte  ');
  await find.press('Enter');
  await expect(article).toBeVisible();
  expect([...queries[3]]).toEqual([
    ['limit', '25'],
    [
      'criteria',
      JSON.stringify([
        { attribute_id: thread, type: 'text', value: 'M8 & +' },
        { attribute_id: finish, type: 'text', value: '  Matte  ' },
        { attribute_id: drive, type: 'text', value: ' tx ' },
      ]),
    ],
  ]);
  await results.getByRole('button', { name: 'Reset filters' }).press('Enter');
  await expect(attribute(1)).toBeFocused();
  await expect(attribute(1)).toHaveValue('');
  await expect(article).toHaveCount(0);
  expect(queries).toHaveLength(4);
  await find.press('Enter');
  await expect(
    results.getByText('No Articles match this page and filter.'),
  ).toBeVisible();
  expect(queries[4].toString()).toBe('limit=25');
});

test('fixture: catalog bookmark requires both grants and cancels an in-flight conjunction on scope change', async ({
  page,
}) => {
  await openSession(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await catalogFixture(page, async (route, query) => {
    calls++;
    expect(query.has('criteria')).toBe(true);
    await held;
    await route.fulfill({ json: { items: [matchingArticle] } }).catch(() => {});
  });
  await connectToBookmark(page);
  await expect(
    page.getByText(/also requires Article read access/),
  ).toBeVisible();
  expect(calls).toBe(0);

  await openSession(page, true, true);
  await connectToBookmark(page);
  const endpoint = (url: string) =>
    new URL(url).pathname === `${owner}${articleCatalogPath}`;
  const requested = page.waitForRequest((request) => endpoint(request.url()));
  const aborted = page.waitForEvent('requestfailed', (request) =>
    endpoint(request.url()),
  );
  try {
    const first = page.getByRole('group', { name: 'Filter 1' });
    await first.getByLabel('Attribute filter').selectOption(thread);
    await first.getByLabel('Exact value').fill('M8');
    await page.getByRole('button', { name: 'Add filter' }).press('Enter');
    const second = page.getByRole('group', { name: 'Filter 2' });
    await second.getByLabel('Attribute filter').selectOption(material);
    await second.getByLabel('Exact value').selectOption('Stainless steel');
    await page
      .getByRole('button', { name: 'Find Articles', exact: true })
      .press('Enter');
    await requested;
    const scope = page.getByLabel('Company and organization');
    await scope.selectOption('1');
    await aborted;
    await expect(
      page.getByText(/Select the company and organization/),
    ).toBeVisible();
    await scope.selectOption('0');
    const catalog = page.getByRole('region', {
      name: 'Find Articles by classification',
    });
    await expect(catalog.getByLabel('Attribute filter')).toHaveValue('');
    await expect(page.getByRole('link', { name: /NM-SCREW/ })).toHaveCount(0);
    expect(calls).toBe(1);
  } finally {
    release();
  }
});

test('fixture: exact membership is a single scoped filter, distinguishes denial and cancels on scope change', async ({
  page,
}) => {
  await openSession(page, true, true);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await catalogFixture(
    page,
    async (route, query) => {
      expect([...query]).toEqual([
        ['limit', '25'],
        ['attribute_id', treatments],
        ['type', 'multi_select'],
        ['value', 'oiled'],
      ]);
      expect(
        route.request().headers()['x-erp4us-classification-multi-select'],
      ).toBe('true');
      expect(
        route.request().headers()['x-erp4us-classification-types'],
      ).toBeUndefined();
      calls++;
      if (calls === 2) return route.fulfill({ status: 403 });
      if (calls === 3) await held;
      await route
        .fulfill({ json: { items: [matchingArticle] } })
        .catch(() => {});
    },
    {
      ...screwRevision,
      attributes: [...screwRevision.attributes, slot(treatments, false)],
    },
  );

  await connectToBookmark(page);
  const catalog = page.getByRole('region', {
    name: 'Find Articles by classification',
  });
  const firstFilter = catalog.getByRole('group', { name: 'Filter 1' });
  const secondFilter = catalog.getByRole('group', { name: 'Filter 2' });
  const attribute = firstFilter.getByLabel('Attribute filter');
  const add = catalog.getByRole('button', { name: 'Add filter' });
  const find = catalog.getByRole('button', {
    name: 'Find Articles',
    exact: true,
  });
  const result = catalog.getByRole('link', { name: /NM-SCREW/ });
  await add.press('Enter');
  await expect(secondFilter.getByLabel('Attribute filter')).toBeFocused();
  await expect(
    firstFilter.getByRole('option', { name: 'Surface treatments' }),
  ).toBeDisabled();
  await secondFilter
    .getByRole('button', { name: 'Remove filter 2' })
    .press('Enter');
  await expect(secondFilter).toHaveCount(0);
  await expect(attribute).toBeFocused();
  await attribute.selectOption(treatments);
  await expect(add).toBeDisabled();
  await catalog.getByLabel('Exact choice ID').selectOption('oiled');
  await find.press('Enter');
  await expect(
    catalog.getByText('Surface treatments contains oiled'),
  ).toBeVisible();
  await expect(result).toBeVisible();
  await find.press('Enter');
  await expect(
    catalog.getByText('Article catalog access was denied.'),
  ).toBeVisible();
  await expect(result).toHaveCount(0);

  const endpoint = (url: string) =>
    new URL(url).pathname === `${owner}${articleCatalogPath}`;
  const requested = page.waitForRequest((request) => endpoint(request.url()));
  const aborted = page.waitForEvent('requestfailed', (request) =>
    endpoint(request.url()),
  );
  try {
    await find.press('Enter');
    await requested;
    const scope = page.getByLabel('Company and organization');
    await scope.selectOption('1');
    await aborted;
    await expect(
      page.getByText(/Select the company and organization/),
    ).toBeVisible();
    await scope.selectOption('0');
    await expect(attribute).toHaveValue('');
    await expect(result).toHaveCount(0);
    expect(calls).toBe(3);
  } finally {
    release();
  }
});

test('fixture: catalog separates unavailable, denied, missing, incompatible and malformed owner evidence', async ({
  page,
}) => {
  await openSession(page, true, true);
  let state:
    | 'old'
    | 'denied'
    | 'missing'
    | 'incompatible'
    | 'unsupported'
    | 'malformed'
    | 'legacy-query' = 'old';
  const queries: URLSearchParams[] = [];
  await catalogFixture(page, (route, query) => {
    queries.push(query);
    switch (state) {
      case 'old':
        return route.fulfill({ status: 404, body: '' });
      case 'legacy-query':
        return route.fulfill({ status: 400 });
      case 'unsupported':
        return route.fulfill({ status: 406 });
      case 'denied':
        return route.fulfill({ status: 403 });
      case 'missing':
        return missing(route);
      case 'incompatible':
        return route.fulfill({ status: 422 });
      case 'malformed':
        return route.fulfill({
          json: { items: [matchingArticle], next_after: matchingArticle.id },
        });
    }
  });
  await connectToBookmark(page);
  const find = page.getByRole('button', { name: 'Find Articles', exact: true });
  const unavailable = page.getByText(
    'The Article catalog is unavailable from Master Data.',
  );
  await find.press('Enter');
  await expect(unavailable).toBeVisible();
  state = 'denied';
  await page
    .getByRole('button', { name: 'Retry Article catalog read' })
    .press('Enter');
  await expect(
    page.getByText('Article catalog access was denied.'),
  ).toBeVisible();
  state = 'missing';
  await find.press('Enter');
  await expect(
    page.getByText('This class revision was not found in the linked scope.'),
  ).toBeVisible();
  state = 'incompatible';
  await page.getByLabel('Attribute filter').selectOption({ label: 'Material' });
  await page.getByLabel('Exact value').selectOption('Stainless steel');
  await find.press('Enter');
  await expect(
    page.getByText(/Master Data rejected this attribute or value/),
  ).toBeVisible();
  state = 'malformed';
  await find.press('Enter');
  await expect(unavailable).toBeVisible();
  state = 'unsupported';
  await find.press('Enter');
  const unsupported = page.getByText(
    'Master Data does not support the requested Article catalog filters.',
  );
  await expect(unsupported).toBeVisible();
  await page.getByRole('button', { name: 'Add filter' }).press('Enter');
  const second = page.getByRole('group', { name: 'Filter 2' });
  await second.getByLabel('Attribute filter').selectOption(thread);
  await second.getByLabel('Exact value').fill('M8');
  state = 'legacy-query';
  const beforeUnsupported = queries.length;
  await find.press('Enter');
  await expect(unsupported).toBeVisible();
  await expect(page.getByText('Matching all of these filters:')).toBeVisible();
  await expect(page.getByRole('link', { name: /NM-SCREW/ })).toHaveCount(0);
  await expect(
    page.getByText('No Articles match this page and filter.'),
  ).toHaveCount(0);
  expect(
    queries.slice(beforeUnsupported).map((query) => query.has('criteria')),
  ).toEqual([true]);
});
