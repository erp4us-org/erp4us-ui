import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route } from '@playwright/test';
import { forgetWorkspaceSignIn } from './support/preview-browser';
import { shortPurchaseInput } from '../src/manual-purchase-input';
import {
  missingWorkspaceField,
  parseWorkspaceGoal,
} from '../src/workspace-goal';
import { recordNumberQuery } from '../src/record-number-search';
import { connectStockReader } from './support/stock-threshold-signin';
import { line, order, plan } from './support/supplier-confirmation-fixture';
import { capture, test } from './support/ui-audit';
import {
  openWorkspaceAccess,
  personalSettings,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import {
  closeWorkspaceSearch,
  openWorkspaceSearch,
  workspaceGoal,
  workspaceSearchDialog,
  workspaceSearchTrigger,
} from './support/workspace-search';

test('recognizes explicit English and German workspace goals', () => {
  expect(parseWorkspaceGoal('Find article NM-1000')).toEqual({
    kind: 'article',
    filter: { kind: 'sku', value: 'NM-1000' },
  });
  expect(parseWorkspaceGoal('Zeige Artikel namens "Platte A"')).toEqual({
    kind: 'article',
    filter: { kind: 'name', value: 'Platte A' },
  });
  for (const text of [
    'Bestelle 20 Eingangsbuchsen',
    'Order twenty new input sockets for the machine.',
    'Bestell mir bitte zwanzig neue Eingangsbuchsen für die Maschine.',
  ]) {
    expect(parseWorkspaceGoal(text)).toEqual({ kind: 'purchase', text });
  }
  for (const text of [
    'Record supplier confirmation',
    'Lieferantenbestätigung erfassen',
  ]) {
    expect(parseWorkspaceGoal(text)).toEqual({
      kind: 'confirmation',
      selection: null,
    });
    expect(parseWorkspaceGoal(`${text} ${plan} ${order} ${line}.`)).toEqual({
      kind: 'confirmation',
      selection: { plan, order, line },
    });
    expect(parseWorkspaceGoal(`${text} ${plan} ${order}`)).toBeNull();
    expect(parseWorkspaceGoal(`${text} ${plan} ${order} 20`)).toBeNull();
  }
  expect(parseWorkspaceGoal('Materialengpässe erklären.')).toEqual({
    kind: 'shortages',
    selection: null,
  });
  expect(shortPurchaseInput('Bestelle 20 Eingangsbuchsen')).toEqual({
    kind: 'exact_name',
    name: 'Eingangsbuchsen',
    quantity: 20,
  });
});

test('purchase order numbers open the directory from the global input in either language', () => {
  expect(parseWorkspaceGoal('PO-00000001')).toEqual({
    kind: 'purchase-orders',
    number: 'PO-00000001',
  });
  for (const text of ['Find purchase orders', 'Bestellungen finden']) {
    expect(parseWorkspaceGoal(text)).toEqual({
      kind: 'purchase-orders',
      number: undefined,
    });
    expect(parseWorkspaceGoal(`${text} po-00000042`)).toEqual({
      kind: 'purchase-orders',
      number: 'PO-00000042',
    });
    expect(parseWorkspaceGoal(`${text} PO-1`), text).toBeNull();
    expect(parseWorkspaceGoal(`${text} VECTOR`), text).toBeNull();
  }
  expect(parseWorkspaceGoal('PO-1')).toBeNull();
  expect(parseWorkspaceGoal('po-00000001')).toBeNull();
});

test('quotation numbers and phrases open Sales quotations in either language', () => {
  expect(parseWorkspaceGoal('SQ-00000001')).toEqual({
    kind: 'sales-quotations',
    number: 'SQ-00000001',
  });
  for (const text of [
    'Find quotations',
    'Find sales quotations',
    'Angebote finden',
  ]) {
    expect(parseWorkspaceGoal(text)).toEqual({
      kind: 'sales-quotations',
      number: undefined,
    });
    expect(parseWorkspaceGoal(`${text} sq-00000042`)).toEqual({
      kind: 'sales-quotations',
      number: 'SQ-00000042',
    });
    expect(parseWorkspaceGoal(`${text} SQ-00000000`), text).toBeNull();
    expect(parseWorkspaceGoal(`${text} ATLAS`), text).toBeNull();
  }
  expect(parseWorkspaceGoal('SQ-1')).toBeNull();
});

test('business number prefixes are read as record searches, padded when they name one number', () => {
  expect(recordNumberQuery('sq-0000')).toEqual({
    kind: 'quotation',
    prefix: 'SQ-0000',
    exact: null,
  });
  expect(recordNumberQuery('SO-7')).toEqual({
    kind: 'sales-order',
    prefix: 'SO-7',
    exact: 'SO-00000007',
  });
  expect(recordNumberQuery('po12')).toEqual({
    kind: 'purchase-order',
    prefix: 'PO-12',
    exact: 'PO-00000012',
  });
  expect(recordNumberQuery('PO-')?.exact).toBeNull();
  for (const text of ['so', 'SO-1A', 'Find SO-1', 'SX-1'])
    expect(recordNumberQuery(text), text).toBeNull();
});

test('execution goals require one exact owner selector in either language', () => {
  for (const phrase of ['Show saved shipment', 'Zeige gespeicherten Versand']) {
    expect(parseWorkspaceGoal(`${phrase} ${order} ${line}`)).toEqual({
      kind: 'saved-shipment',
      ref: { order, line },
    });
    for (const invalid of [
      `${phrase} ${plan}`,
      `${phrase} ${order} ${line} ${plan}`,
    ]) {
      expect(parseWorkspaceGoal(invalid)).toBeNull();
      expect(missingWorkspaceField(invalid)).toBe('shipment-selectors');
    }
  }
  for (const phrase of [
    'Show saved production run',
    'Zeige gespeicherten Fertigungslauf',
  ]) {
    expect(parseWorkspaceGoal(`${phrase} ${order} ${line} NM-1000/A`)).toEqual({
      kind: 'saved-run',
      ref: { order, line, sku: 'NM-1000', plan: null },
    });
    for (const invalid of [
      `${phrase} ${order} ${line}`,
      `${phrase} ${order} ${line} NM-1000/B`,
      `${phrase} ${order} ${line} NM-1000/A or NM-1200/A`,
    ]) {
      expect(parseWorkspaceGoal(invalid)).toBeNull();
      expect(missingWorkspaceField(invalid)).toBe('run-selectors');
    }
  }
});

test('requires clarification for unsupported, ambiguous and oversized goals', () => {
  for (const text of [
    '',
    'Help',
    'NM-1000',
    'How much stock is available?',
    'Find article NM-1000 or NM-2000',
    'Find article with SKU',
    'Find article named',
    'Bestelle 20 Buchsen oder Platten',
    'Order 20 sockets and 5 plates',
    'Order 20 new input sockets',
    'Order zero sockets for the machine',
    'Record supplier confirmation for PO-1',
    'Explain material shortages NM-1000',
    'Materialengpässe erklären 242a290f-4bbc-438e-aefe-e3697a8bcd16',
    'Find article NM-1000\nRecord supplier confirmation',
    `Bestelle 20 ${'ß'.repeat(280)}`,
    `Order 20 new ${'A'.repeat(121)} for the machine`,
  ]) {
    expect(parseWorkspaceGoal(text), text).toBeNull();
  }
});

test('only offers a missing field for a whole, incomplete read-only phrase', () => {
  for (const [text, field] of [
    ['Find article with SKU?', 'article-sku'],
    ['Finde Artikel', 'article-sku'],
    ['Find article named ""', 'article-name'],
    ['Zeige Artikel namens', 'article-name'],
    ['Which items have fewer than?', 'stock-threshold'],
    ['Welche Artikel haben weniger als Stück auf Lager?', 'stock-threshold'],
  ] as const) {
    expect(parseWorkspaceGoal(text), text).toBeNull();
    expect(missingWorkspaceField(text), text).toBe(field);
  }
  for (const text of [
    'Help',
    'Find article NM-1000 or NM-2000',
    'Find article with SKU and update it',
    'Reorder which items have fewer than 10 pieces available?',
    'Welche Artikel haben weniger als Stück auf Lager und sollen nachbestellt werden?',
    'Which items have at most 10 pieces available?',
    'Find article\nwith SKU',
  ]) {
    expect(missingWorkspaceField(text), text).toBeNull();
  }
});

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const article = {
  id: '242a290f-4bbc-438e-aefe-e3697a8bcd16',
  sku: 'NM-1000',
  name: 'Eingangsbuchsen',
  revision: 1,
};

async function openWorkspace(page: Page, workspaceArticleSearch = false) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: [
              'master-data.article.read',
              'procurement.manual-draft.write',
              'procurement.purchase-order.read',
            ],
          },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: ['master-data.article.read'],
          },
          {
            tenant_id: tenant,
            organization_id: 'fc16349a-e728-4d85-9e45-108da6091b25',
            permissions: ['master-data.partner.read'],
          },
        ],
      },
    }),
  );
  if (workspaceArticleSearch) {
    await connectStockReader(page, 'synthetic-workspace-buyer', undefined, {
      workspaceArticleSearch,
    });
  } else {
    await page.goto('/local-access');
    await page.getByLabel(/Demo[ -][Tt]oken/).fill('synthetic-workspace-buyer');
    await page
      .getByRole('button', {
        name: /Use for this session|Für diese Sitzung verwenden/,
      })
      .click();
  }
  await page.getByRole('link', { name: 'erp4us', exact: true }).click();
  // The access page's header trigger disappears when home takes over search.
  await expect(page.locator('.search-home-input')).toBeVisible();
}

const articleSearch = '/v1/articles:search';
// Typing runs read-only live lookups; goals themselves must not read owners.
const liveLookup = (path: string) =>
  path === '/v1/articles:catalog' || path.startsWith('/v1/partners');
const motor = { ...article, name: 'Motor 48V', sku: 'NM-1010' };
const gearbox = {
  ...article,
  id: '08e19151-a21b-4d15-beaf-e60cb20b723b',
  name: 'Getriebe',
};

function rankedArticles(matches = [motor], truncated = false) {
  return { matches, truncated };
}

async function interceptArticleSearch(
  page: Page,
  reply: (route: Route, query: string) => Promise<void>,
) {
  // The live lookup while typing uses the combined catalog when available.
  await page.route('**/v1/articles:catalog', (route) =>
    route.fulfill({ status: 406 }),
  );
  await page.route(`**${articleSearch}-page`, (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route(`**${articleSearch}`, (route) => {
    const request = route.request();
    const headers = request.headers();
    expect(new URL(request.url()).search).toBe('');
    expect(request.method()).toBe('POST');
    expect(headers['authorization']).toBe('Bearer synthetic-workspace-buyer');
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    const body = request.postDataJSON();
    expect(body).toEqual({
      query: expect.any(String),
      limit: 20,
    });
    return reply(route, body.query);
  });
}

test('fixture: the model-off Workspace shows owner-ranked typo and prefix results with keyboard links', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const queries: string[] = [];
  let detailReads = 0;
  await page.route(`**/v1/articles/${motor.id}`, (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    detailReads++;
    return route.fulfill({ json: motor });
  });
  await interceptArticleSearch(page, (route, query) => {
    queries.push(query);
    const matches =
      query === 'Motro 48V'
        ? [motor]
        : query === 'Getribe'
          ? [gearbox]
          : [motor, gearbox];
    return route.fulfill({ json: rankedArticles(matches) });
  });
  await openWorkspace(page, true);
  const en = await openWorkspaceSearch(page);
  const notice = page.locator('#workspace-goal-notice');
  await expect(en).toHaveAccessibleDescription(/Try part of an article no\./);
  await en.fill('  Motro 48V  ');
  await en.press('Enter');
  await expect(notice).toHaveText('Matching articles');
  await expect(
    page.getByRole('link', { name: 'NM-1010 — Motor 48V' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Show all results' }),
  ).toHaveAttribute(
    'href',
    `/search/results?tenant=${tenant}&organization=${organization}`,
  );
  await expect(page).toHaveURL(/\/$/);

  await closeWorkspaceSearch(page);
  await setWorkspaceLanguage(page, 'de');
  const de = await openWorkspaceSearch(page);
  await de.fill('Getribe');
  await de.press('Enter');
  await expect(notice).toHaveText('Passende Artikel');
  await expect(
    page.getByRole('link', { name: 'Alle Ergebnisse anzeigen' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'NM-1000 — Getriebe' }),
  ).toBeVisible();
  await de.fill('nm-10');
  await de.press('Enter');
  const results = page.getByRole('region', { name: 'Suchergebnisse' });
  const links = results.getByRole('link');
  await expect(links).toHaveText(['NM-1010 — Motor 48V', 'NM-1000 — Getriebe']);
  await expect(results.getByText('nm-10', { exact: true })).toBeVisible();
  expect(await page.locator('html').evaluate((root) => root.scrollWidth)).toBe(
    320,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(de).toBeFocused();
  const detail = `/products/${motor.id}?tenant=${tenant}&organization=${organization}`;
  await expect(links.first()).toHaveAttribute('href', detail);
  await links.first().press('Enter');
  await expect(page).toHaveURL(detail);
  await expect(results).toBeHidden();
  const heading = page.getByRole('heading', { name: motor.name });
  await expect(heading).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(results).toBeHidden();
  await page.goForward();
  await expect(page).toHaveURL(detail);
  await expect(heading).toBeVisible();
  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(heading).toHaveCount(0);
  // Each visit reads the article for the page and its commercial section.
  expect(detailReads).toBe(4);
  await openWorkspaceAccess(page);
  await page.getByRole('button', { name: /Keycloak/ }).click();
  await expect(page).toHaveURL(detail);
  await expect(heading).toBeVisible();
  await expect.poll(() => detailReads).toBe(6);
  // The live lookup while typing may read a term once more.
  expect([...new Set(queries)]).toEqual(['Motro 48V', 'Getribe', 'nm-10']);
});

test('fixture: literal article search distinguishes incomplete, empty, rejected and unavailable evidence without another read', async ({
  page,
}) => {
  const businessRequests: string[] = [];
  const cases: {
    text: string;
    status?: number;
    json?: object;
    message: string;
    links: number;
  }[] = [
    {
      text: 'Just missing',
      json: rankedArticles([]),
      message: 'No matching articles in this organization.',
      links: 0,
    },
    {
      text: 'Broad empty',
      json: rankedArticles([], true),
      message: 'Search results may be incomplete.',
      links: 0,
    },
    {
      text: 'Broad ranked',
      json: rankedArticles([motor], true),
      message: 'Search results may be incomplete.',
      links: 1,
    },
    {
      text: 'Denied',
      status: 403,
      message: 'Article search requires a verified read permission.',
      links: 0,
    },
    {
      text: 'Unavailable',
      status: 503,
      message: 'Article search unavailable.',
      links: 0,
    },
    {
      text: 'Old owner',
      status: 404,
      message: 'Article search unavailable.',
      links: 0,
    },
    {
      text: 'One two three four five six seven eight nine',
      status: 422,
      message: 'Enter an article no. or name',
      links: 0,
    },
    {
      text: 'Wrong scope',
      json: {
        matches: [{ ...motor, organization_id: otherOrganization }],
        truncated: false,
      },
      message: 'Article search unavailable.',
      links: 0,
    },
    {
      text: 'Malformed result',
      json: { matches: [motor], truncated: 'unknown' },
      message: 'Article search unavailable.',
      links: 0,
    },
  ];
  await interceptArticleSearch(page, (route, query) => {
    const example = cases.find(({ text }) => text === query);
    if (!example) throw new Error('Unexpected fixture query');
    return route.fulfill({ status: example.status ?? 200, json: example.json });
  });
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session')
      businessRequests.push(`${request.method()} ${path}`);
  });
  await openWorkspace(page, true);
  const input = await openWorkspaceSearch(page);
  const notice = page.locator('#workspace-goal-notice');
  const results = page.getByRole('region', { name: 'Search results' });
  for (const { text, message, links } of cases) {
    await input.fill(text);
    await input.press('Enter');
    await expect(notice).toContainText(message);
    await expect(results.getByRole('link')).toHaveCount(links);
  }
  await closeWorkspaceSearch(page);
  await page
    .getByLabel('Company and organization')
    .selectOption({ value: '2' });
  await openWorkspaceSearch(page);
  await input.fill('Motro 48V');
  await input.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Extended Search' }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toContainText(
    'Choose Customer or Supplier to search this phrase with the bounded partner lookup.',
  );
  // Live lookups while typing go to the combined catalog first.
  expect(
    businessRequests.filter((request) => !request.endsWith(':catalog')),
  ).toEqual(
    cases.flatMap(() => [
      `POST ${articleSearch}-page`,
      `POST ${articleSearch}`,
    ]),
  );
});

test('fixture: a late article answer cannot survive a scope change and a purchase goal still opens only its form', async ({
  page,
}) => {
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let finish = () => {};
  const replied = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const requests: string[] = [];
  await interceptArticleSearch(page, async (route, query) => {
    expect(query).toBe('Motro 48V');
    await delayed;
    try {
      await route.fulfill({ json: rankedArticles() });
    } finally {
      finish();
    }
  });
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session')
      requests.push(`${request.method()} ${path}`);
  });
  await openWorkspace(page, true);
  const input = await openWorkspaceSearch(page);
  const scope = page.getByLabel('Company and organization');
  await input.fill('Motro 48V');
  const received = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === articleSearch &&
      request.method() === 'POST',
  );
  await input.press('Enter');
  await received;
  try {
    await closeWorkspaceSearch(page);
    await scope.selectOption({ value: '1' });
    await openWorkspaceSearch(page);
    await expect(input).toHaveValue('');
  } finally {
    release();
  }
  await replied;
  await expect(page.getByRole('link', { name: /Motor 48V/ })).toHaveCount(0);
  await closeWorkspaceSearch(page);
  await scope.selectOption({ value: '0' });
  await openWorkspaceSearch(page);
  await input.fill('Order 20 input sockets');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/purchase-drafts$/);
  await expect(page.getByLabel('Describe what you need to buy')).toHaveValue(
    'Order 20 input sockets',
  );
  expect(requests.filter((request) => !request.endsWith(':catalog'))).toEqual([
    `POST ${articleSearch}-page`,
    `POST ${articleSearch}`,
  ]);
});

test('fixture: Extended Search opens by Enter, restores a safe bookmark and keeps phrases out of history', async ({
  page,
}) => {
  const reads: string[] = [];
  await page.route(/\/v1\/articles:(?:search-page|catalog)$/, async (route) => {
    const request = route.request();
    const { query } = request.postDataJSON();
    reads.push(query);
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    expect(new URL(request.url()).search).toBe('');
    if (new URL(request.url()).pathname.endsWith(':catalog'))
      return route.fulfill({ status: 406 });
    return route.fulfill({
      json: { items: [motor], next_after: null, truncated: false },
    });
  });
  await openWorkspace(page, true);
  const input = await openWorkspaceSearch(page);
  const main = page.getByRole('main');
  const heading = main.getByRole('heading', { name: 'Extended Search' });
  await input.fill('motor');
  await input.press('Enter');
  const fullResults = page.getByRole('link', { name: 'Show all results' });
  await expect(fullResults).toBeVisible();
  await expect(input).toBeFocused();
  await input.press('Enter');
  await expect(heading).toBeVisible();
  await expect(main.getByRole('link', { name: motor.sku })).toBeVisible();
  await expect(main).toContainText('Results may be partial.');
  await main.getByRole('link', { name: 'Articles', exact: true }).click();
  await main.getByLabel('Lifecycle', { exact: true }).selectOption('active');
  await main.getByRole('button', { name: 'Apply filters' }).click();
  const unsupported = main.getByText(
    'This Master Data runtime cannot serve the combined catalog.',
  );
  await expect(unsupported).toBeVisible();
  await expect(main.getByRole('link', { name: motor.sku })).toHaveCount(0);
  const bookmark = page.url();
  expect(new URL(bookmark).searchParams.get('lifecycle')).toBe('active');
  const before = reads.length;
  await page.reload();
  await expect(main.getByRole('link', { name: motor.sku })).toHaveCount(0);
  expect(reads).toHaveLength(before);
  await openWorkspaceAccess(page);
  await page.getByRole('button', { name: /Keycloak/ }).click();
  await expect(page).toHaveURL(bookmark);
  await expect(main.getByLabel('Lifecycle', { exact: true })).toHaveValue(
    'active',
  );
  await expect(unsupported).toBeVisible();

  await openWorkspaceSearch(page);
  await input.fill('Motro 48V');
  await input.press('Enter');
  await fullResults.press('Enter');
  await expect(heading).toBeVisible();
  await expect(main.getByRole('link', { name: motor.sku })).toBeVisible();
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  expect(
    await page.evaluate(() => JSON.stringify(history.state)),
  ).not.toContain('Motro 48V');
  await page.goBack();
  await expect(page).toHaveURL(bookmark);
  await expect(unsupported).toBeVisible();
  await page.goForward();
  await expect(main).toContainText('Enter a keyword or business reference');
  await expect(main.getByRole('link', { name: motor.sku })).toHaveCount(0);
});

test('fixture: the mobile global input opens the scoped article read and clears it on scope change', async ({
  page,
}) => {
  if (!test.info().project.metadata.uiAuditSourceSha)
    await page.setViewportSize({ width: 320, height: 720 });
  const methods: string[] = [];
  const intentRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/v1/workspace/goals') {
      intentRequests.push(request.method());
    }
  });
  await page.route('**/v1/articles:find-by-sku**', async (route) => {
    const request = route.request();
    methods.push(request.method());
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (request.method() === 'HEAD') {
      await route.fulfill({ status: 204 });
      return;
    }
    expect(new URL(request.url()).searchParams.get('sku')).toBe(article.sku);
    await route.fulfill({ json: article });
  });
  await openWorkspace(page);
  const scope = page.getByLabel('Company and organization');
  expect(await page.locator('html').evaluate((el) => el.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
  const input = await openWorkspaceSearch(page);
  await expect(input).toHaveAccessibleDescription(
    /Search by article no\. or name/,
  );
  // Neither example records nor unrelated commands fill an empty search.
  await expect(workspaceSearchDialog(page).getByRole('option')).toHaveCount(0);
  await input.fill('NM');
  await expect(workspaceSearchDialog(page).getByRole('option')).toHaveCount(0);
  await input.clear();
  const scan = await new AxeBuilder({ page })
    .include('dialog.search-center')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations).toEqual([]);
  await input.fill('Find article NM-1000');
  await expect(page).toHaveURL(/\/$/);
  expect(methods).toEqual([]);
  await capture(page, 'workspace-global-prompt');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('main')).toBeFocused();
  const result = page.getByRole('link', { name: 'NM-1000 — Eingangsbuchsen' });
  await expect(
    page.getByRole('heading', { name: 'Search results' }),
  ).toBeVisible();
  await expect(result).toBeVisible();
  await expect(
    page.getByText('Interpreted filter', { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('main dd', {
      hasText: /^Company \(1\)$/,
    }),
  ).toBeVisible();
  await capture(page, 'search-from-global-prompt');
  // From the phone's help button, traverse the breadcrumb bar to the result.
  const toggle = page.getByRole('button', { name: 'Hide settings and help' });
  await page.getByRole('button', { name: 'View help' }).focus();
  const crumbs = page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link');
  for (const crumb of await crumbs.all()) {
    await page.keyboard.press('Tab');
    await expect(crumb).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(result).toBeFocused();
  await expect(result).toBeInViewport();
  await expect(
    page.getByRole('link', { name: 'Search ERP', exact: true }),
  ).toHaveCount(0);
  expect(methods).toEqual(['HEAD', 'GET']);
  await scope.selectOption({ value: '1' });
  await expect(result).toHaveCount(0);
  await openWorkspaceSearch(page);
  await expect(input).toHaveValue('');
  expect(methods).toEqual(['HEAD', 'GET']);
  expect(intentRequests).toEqual([]);
});

test('fixture: incomplete article goals ask for missing details in the same field', async ({
  page,
}) => {
  const businessRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session' && !liveLookup(path))
      businessRequests.push(path);
  });
  await openWorkspace(page);
  const input = await openWorkspaceSearch(page);
  const notice = page.locator('#workspace-goal-notice');
  await input.fill('Find article with SKU');
  await input.press('Enter');
  await expect(input).toHaveValue('Find article with SKU');
  await expect(input).toHaveAccessibleDescription(/Add the exact article no\./);
  await expect(input).toBeFocused();
  await input.fill('Find article with SKU and update it');
  await input.press('Enter');
  await expect(notice).toContainText('did not match a supported goal');

  await closeWorkspaceSearch(page);
  await setWorkspaceLanguage(page, 'de');
  const germanInput = await openWorkspaceSearch(page);
  await germanInput.fill('Zeige Artikel namens');
  await germanInput.press('Enter');
  await expect(notice).toContainText('Ergänze die genaue Artikelbezeichnung');
  await expect(germanInput).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
  await expect(germanInput).toHaveValue('Zeige Artikel namens');

  await closeWorkspaceSearch(page);
  await setWorkspaceLanguage(page, 'en');
  await page
    .getByLabel('Company and organization')
    .selectOption({ value: '2' });
  await openWorkspaceSearch(page);
  await expect(input).toHaveValue('');
  await expect(notice).toBeEmpty();
  await expect(
    page.getByRole('option', { name: 'Find article NM-1000' }),
  ).toHaveCount(0);
  await input.fill('Find article named');
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  expect(businessRequests).toEqual([]);
});

test('fixture: the compact Workspace search opens and closes by keyboard on every page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await openWorkspace(page);
  await setWorkspaceLanguage(page, 'de');
  const trigger = workspaceSearchTrigger(page);
  await trigger.press('Enter');
  const dialog = workspaceSearchDialog(page);
  await expect(workspaceGoal(page)).toBeFocused();
  await expect(
    dialog.getByRole('link', { name: 'Lieferbestätigung', exact: true }),
  ).toBeVisible();
  await workspaceGoal(page).press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations).toEqual([]);

  await page.getByRole('button', { name: 'Menü', exact: true }).click();
  await page.getByRole('link', { name: 'Stammdaten', exact: true }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(trigger).toBeVisible();
  await trigger.press('Enter');
  await expect(workspaceGoal(page)).toBeFocused();
  expect(await page.locator('html').evaluate((el) => el.scrollWidth)).toBe(360);
});

test('fixture: write goals only open existing review forms, and ambiguous or denied goals stay put', async ({
  page,
}) => {
  const businessRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/v[12]\//.test(path) && path !== '/v1/session' && !liveLookup(path))
      businessRequests.push(`${request.method()} ${path}`);
  });
  const previewPath = '/v1/procurement/manual-draft-preview';
  await page.route(`**${previewPath}`, async (route) => {
    expect(route.request().postDataJSON().input).toEqual({
      kind: 'exact_name',
      quantity: 20,
      name: article.name,
    });
    await route.fulfill({
      json: {
        tenant_id: tenant,
        organization_id: organization,
        actor_id: '254474cf-c105-473e-9843-38dd023d8a39',
        quantity: '20',
        unit: 'EA',
        resolution: {
          status: 'ambiguous',
          candidates: [
            article,
            {
              ...article,
              sku: 'NM-2000',
              id: '08e19151-a21b-4d15-beaf-e60cb20b723b',
            },
          ],
          has_more: false,
        },
      },
    });
  });
  await openWorkspace(page);
  const input = await openWorkspaceSearch(page);
  const notice = page.locator('#workspace-goal-notice');
  await expect(notice).toHaveAttribute('aria-live', 'polite');
  await input.press('Enter');
  await expect(notice).toHaveText('Enter a goal.');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  for (const text of [
    'How much stock is available?',
    'Find article NM-1000 or NM-2000',
    'Reorder which items have fewer than 10 pieces available?',
  ]) {
    await input.fill(text);
    await expect(notice).toBeEmpty();
    await input.press('Enter');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(text);
    await expect(input).toHaveAccessibleDescription(
      /did not match a supported goal/,
    );
    await expect(notice).toContainText('did not match a supported goal');
    await expect(page).toHaveURL(/\/$/);
    expect(businessRequests).toEqual([]);
  }

  // Never propose a made-up order quantity or article. Only the user's
  // complete request opens the review form.
  const prompt = 'Bestelle 20 Eingangsbuchsen';
  await closeWorkspaceSearch(page);
  await setWorkspaceLanguage(page, 'de');
  const germanInput = await openWorkspaceSearch(page);
  await germanInput.fill('Bestelle');
  await expect(page.getByRole('option', { name: prompt })).toHaveCount(0);
  await germanInput.fill(prompt);
  await germanInput.press('Enter');
  await expect(page).toHaveURL(/\/purchase-drafts$/);
  const purchaseInput = page.getByLabel(
    /^(Describe what you need to buy|Beschreibe, was du einkaufen möchtest)$/,
  );
  await expect(purchaseInput).toHaveValue(prompt);
  expect(
    await page.evaluate(() => JSON.stringify(history.state)),
  ).not.toContain(prompt);
  expect(businessRequests).toEqual([]);
  await setWorkspaceLanguage(page, 'en');
  await purchaseInput.press('Enter');
  await expect(
    page.getByRole('button', { name: 'NM-1000 — Eingangsbuchsen' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0);
  expect(businessRequests).toEqual([`POST ${previewPath}`]);

  await setWorkspaceLanguage(page, 'de');
  await openWorkspaceSearch(page);
  await germanInput.fill('Lieferantenbestätigung erfassen');
  await germanInput.press('Enter');
  await expect(page).toHaveURL(/\/supplier-confirmations$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Liefer');
  expect(businessRequests).toEqual([`POST ${previewPath}`]);

  // Without a purchase order line there is nothing to type in.
  await expect(page.getByRole('main')).toContainText('Öffne eine Bestellung');
  await expect(page.getByLabel('Quellauszug')).toHaveCount(0);
  await openWorkspaceSearch(page);
  await germanInput.fill(
    `Lieferantenbestätigung erfassen ${plan} ${order} ${line}`,
  );
  await germanInput.press('Enter');
  const ids = page.locator('details.record-provenance');
  for (const id of [plan, order, line]) await expect(ids).toContainText(id);
  await expect(page).toHaveURL(/\/supplier-confirmations$/);
  await page.getByLabel('Art der Erfassung').selectOption('paste');
  await expect(page.getByLabel('Quellauszug')).toHaveValue('');
  // Only the order read that labels the line follows the earlier preview.
  await expect
    .poll(() => businessRequests)
    .toEqual([`POST ${previewPath}`, 'GET /v1/procurement/purchase-orders']);

  await setWorkspaceLanguage(page, 'en');
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption({ value: '1' });
  await openWorkspaceSearch(page);
  await expect(input).toHaveValue('');
  await input.fill(prompt);
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL(/\/supplier-confirmations$/);
  await expect(
    page.getByRole('link', { name: 'Prepare a purchase draft' }),
  ).toHaveCount(0);
  await closeWorkspaceSearch(page);
  await scope.selectOption({ value: '2' });
  await openWorkspaceSearch(page);
  await expect(input).toHaveValue('');
  await input.fill('Find article NM-1000');
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await input.fill(`Record supplier confirmation ${plan} ${order} ${line}`);
  await input.press('Enter');
  await expect(notice).toContainText(
    'not available in the selected access scope',
  );
  await closeWorkspaceSearch(page);
  await scope.selectOption({ value: '0' });
  // A scope change drops the linked line along with its form.
  await expect(page.getByLabel('How to enter the confirmation')).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('Open a purchase order');
  expect(businessRequests).toEqual([
    `POST ${previewPath}`,
    'GET /v1/procurement/purchase-orders',
  ]);
});
