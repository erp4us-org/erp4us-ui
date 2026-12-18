import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import {
  applyPageFilters,
  enterWorkspaceGoal,
  openPageFilters,
  openWorkspaceSearch,
  searchPage,
  workspaceSearchDialog,
} from './support/workspace-search';
import { selectCompanyScope } from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const actor = '2fe61841-322a-452b-8663-88c08a69ce61';
const otherActor = '6a1c3f2e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';
const customer = {
  id: '00000010-0000-4000-8000-000000000001',
  code: 'FIX-CUS',
  name: 'Fixture Customer GmbH',
};
const read = 'sales.quotation.read';
const allGrants = [
  read,
  'sales.quotation.draft.write',
  'sales.quotation.issue',
  'sales.quotation.record-decision',
  'sales.quotation.convert',
  'sales.order.draft.create',
  'sales.order.read',
  'master-data.partner.read',
  'manufacturing.plan.read',
];
const ids = {
  draft: '50000000-0000-4000-8000-000000000001',
  issued: '50000000-0000-4000-8000-000000000002',
  accepted: '50000000-0000-4000-8000-000000000003',
  expired: '50000000-0000-4000-8000-000000000004',
};
const future = '2099-01-01T00:00:00Z';
const offer = (sku: string, pieces: string, total: string) => ({
  customer: { ...customer, revision: 1, profile: { currency: 'EUR' } },
  line: {
    id: '51000000-0000-4000-8000-000000000001',
    sku,
    product_revision: 'A',
    name: `Fixture ${sku}`,
    unit: 'EA',
    pieces,
    unit_price: '10.00',
  },
  currency: 'EUR',
  total,
});
// The Sales 3.0 multi-line offer shape from the contract example.
const money = (amount: string) => ({ amount, currency: 'EUR' });
const multiLineOffer = {
  customer: { ...customer, revision: 1, profile: { currency: 'EUR' } },
  lines: [
    [
      '51000000-0000-4000-8000-000000000011',
      'NM-1000',
      'Synthetic module',
      '3',
      '2490.5',
      null,
      '7471.50',
    ],
    [
      '51000000-0000-4000-8000-000000000012',
      'NM-2000',
      'Synthetic frame kit',
      '7',
      '890',
      '12.5',
      '5451.25',
    ],
    [
      '51000000-0000-4000-8000-000000000013',
      'NM-2000',
      'Synthetic frame kit',
      '1',
      '10.5',
      null,
      '0.10',
    ],
  ].map(([id, sku, name, pieces, price, discount, net]) => ({
    id,
    sku,
    // Line 2 is a Master Data article without a product revision (Sales 4.1).
    ...(id === '51000000-0000-4000-8000-000000000012'
      ? {
          article_version: {
            article_id: '68000000-0000-4000-8000-000000000001',
            version_id: '68000000-0000-4000-8000-000000000002',
            label: 'v1.7',
          },
        }
      : { product_revision: 'A' }),
    name,
    quantity: { value: pieces, unit: 'EA' },
    // Line 3 is priced per 100 EA (erp4us#673); Sales computes its net.
    unit_price: {
      ...money(price!),
      per: {
        value: id === '51000000-0000-4000-8000-000000000013' ? '100' : '1',
        unit: 'EA',
      },
    },
    ...(discount ? { discount_percent: discount } : {}),
    net: money(net!),
    // Line 2 reached a quantity break; line 3 has a price entered for it
    // (erp4us#803).
    ...(id === '51000000-0000-4000-8000-000000000012'
      ? { price_break_from: { value: '5', unit: 'EA' } }
      : {}),
    ...(id === '51000000-0000-4000-8000-000000000013'
      ? { manual_price: true }
      : {}),
  })),
  currency: 'EUR',
  subtotal: money('12922.85'),
  discount: { percent: '2.5', amount: money('323.07') },
  total: money('12599.78'),
};
const multiLine = {
  draft: '50000000-0000-4000-8000-000000000011',
  accepted: '50000000-0000-4000-8000-000000000012',
};

const issuance = (number: string, revision: number, validUntil = future) => ({
  quotation_number: number,
  issued_at: '2026-12-01T09:00:00Z',
  issued_by: actor,
  issued_revision: revision,
  valid_until: validUntil,
});

function seed() {
  return new Map<string, Record<string, unknown>>(
    [
      {
        id: ids.draft,
        revision: 1,
        status: 'draft',
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
        offer: offer('FIX-A', '5', '50.00'),
      },
      {
        id: ids.issued,
        revision: 2,
        status: 'issued',
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T09:00:00Z',
        offer: offer('FIX-B', '3', '30.00'),
        ...issuance('SQ-00000001', 2),
      },
      {
        id: ids.accepted,
        revision: 3,
        status: 'accepted',
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-02T09:00:00Z',
        offer: offer('FIX-C', '7', '70.00'),
        ...issuance('SQ-00000002', 2),
        decision: {
          outcome: 'accepted',
          decided_at: '2026-12-02T09:00:00Z',
          recorded_by: otherActor,
          recorded_by_name: 'Jordan Example',
          revision: 3,
        },
      },
      {
        id: ids.expired,
        revision: 2,
        status: 'expired',
        created_at: '2026-11-01T08:00:00Z',
        updated_at: '2026-11-01T09:00:00Z',
        offer: offer('FIX-D', '1', '10.00'),
        ...issuance('SQ-00000003', 2, '2026-11-15T00:00:00Z'),
      },
    ].map((row) => [row.id, row]),
  );
}

type Call = { method: string; path: string; query: string; body: unknown };

// A Sales stand-in that follows the quotation contract for the routes used.
async function serveQuotations(
  page: Page,
  options: {
    failConversion?: number;
    refuseConversion?: boolean;
    staleDecision?: boolean;
    multiLine?: boolean;
  } = {},
) {
  const records = seed();
  if (options.multiLine) {
    records.set(multiLine.draft, {
      id: multiLine.draft,
      revision: 1,
      status: 'draft',
      created_at: '2026-12-01T08:00:00Z',
      updated_at: '2026-12-01T08:00:00Z',
      offer: multiLineOffer,
    });
    records.set(multiLine.accepted, {
      id: multiLine.accepted,
      revision: 3,
      status: 'accepted',
      created_at: '2026-12-01T08:00:00Z',
      updated_at: '2026-12-02T09:00:00Z',
      offer: multiLineOffer,
      ...issuance('SQ-00000011', 2),
      decision: {
        outcome: 'accepted',
        decided_at: '2026-12-02T09:00:00Z',
        recorded_by: otherActor,
        revision: 3,
      },
    });
  }
  const calls: Call[] = [];
  let failures = options.failConversion ?? 0;
  await page.route('**/v1/sales/quotations**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    const body = request.postData() ? request.postDataJSON() : undefined;
    calls.push({
      method: request.method(),
      path: url.pathname,
      query: url.search.slice(1),
      body,
    });
    const [, , , , id, action] = url.pathname.split('/');
    if (request.method() === 'GET' && !id) {
      const exact = url.searchParams.get('quotation_number');
      const prefix = url.searchParams.get('number_prefix');
      const items = [...records.values()].filter(({ quotation_number }) =>
        exact !== null
          ? quotation_number === exact
          : prefix === null || String(quotation_number).startsWith(prefix),
      );
      return route.fulfill({ json: { items, next_after: null } });
    }
    if (request.method() === 'POST' && !id) {
      const row = {
        id: body.id,
        revision: 1,
        status: 'draft',
        created_at: '2026-12-14T08:00:00Z',
        updated_at: '2026-12-14T08:00:00Z',
        offer: offer(
          body.offer.lines[0].sku,
          body.offer.lines[0].quantity.value,
          '20.00',
        ),
      };
      records.set(row.id, row);
      return route.fulfill({ status: 201, json: row });
    }
    const row = records.get(id);
    if (!row) return route.fulfill({ status: 404, json: {} });
    if (request.method() === 'GET' && action === 'pdf')
      return row.status === 'draft'
        ? route.fulfill({ status: 409, json: {} })
        : route.fulfill({
            contentType: 'application/pdf',
            body: '%PDF-1.7\n% synthetic quotation\n%%EOF\n',
          });
    if (request.method() === 'GET') return route.fulfill({ json: row });
    if (body.expected_revision !== row.revision)
      return route.fulfill({ status: 409, json: {} });
    const revision = (row.revision as number) + 1;
    if (request.method() === 'PUT' && !action) {
      // Sales re-prices the draft; the stand-in keeps its first line only.
      const [first] = body.offer.lines;
      Object.assign(row, {
        revision,
        offer: offer(first.sku, first.quantity.value, '30.00'),
      });
      return route.fulfill({ json: row });
    }
    if (action === 'issue') {
      Object.assign(row, {
        status: 'issued',
        revision,
        ...issuance('SQ-00000009', revision, body.valid_until),
      });
      return route.fulfill({ json: row });
    }
    if (action === 'accept' || action === 'decline') {
      if (options.staleDecision)
        return route.fulfill({ status: 409, json: {} });
      const outcome = action === 'accept' ? 'accepted' : 'declined';
      Object.assign(row, {
        status: outcome,
        revision,
        decision: {
          outcome,
          decided_at: '2026-12-14T10:00:00Z',
          recorded_by: actor,
          revision,
        },
      });
      return route.fulfill({ json: row });
    }
    if (action === 'conversion') {
      if (failures-- > 0) return route.fulfill({ status: 503, json: {} });
      if (options.refuseConversion)
        return route.fulfill({ status: 422, json: {} });
      row.conversion = {
        order_id: body.order_id,
        converted_at: '2026-12-14T11:00:00Z',
        converted_by: actor,
      };
      return route.fulfill({
        status: 201,
        json: { id: body.order_id, status: 'draft' },
      });
    }
    return route.fulfill({ status: 501, json: {} });
  });
  await page.route('**/v1/manufacturing/products', (route) =>
    route.fulfill({
      json: [
        { sku: 'FIX-A', revision: 'A', name: 'Fixture A', price_eur: '10.00' },
        { sku: 'FIX-B', revision: 'A', name: 'Fixture B', price_eur: '10.00' },
      ],
    }),
  );
  await page.route('**/v1/partners?*', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...customer,
            roles: ['customer'],
            tenant_id: tenant,
            organization_id: organization,
          },
        ],
        next_after: null,
      },
    }),
  );
  return calls;
}

async function signIn(page: Page, grants: string[]) {
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        actor_id: actor,
        grants: [
          {
            tenant_id: tenant,
            organization_id: organization,
            permissions: grants,
          },
        ],
      },
    }),
  );
  await page.goto('/local-access');
  await page.getByLabel('Demo token').fill('synthetic-quotation-demo');
  await page.getByRole('button', { name: 'Use for this session' }).click();
  await selectCompanyScope(
    page.getByLabel('Company and organization'),
    tenant,
    organization,
  );
}

const scope = `tenant=${tenant}&organization=${organization}`;

// The demo credential lives in memory: navigate inside the running app.
async function visit(page: Page, target: string) {
  await page.evaluate((path) => {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, target);
}

test('Quotation directory lists owner states, searches loaded rows and opens records by goal', async ({
  page,
}) => {
  await serveQuotations(page);
  await signIn(page, allGrants);
  await enterWorkspaceGoal(page, 'Find quotations');
  await expect(page).toHaveURL(
    new RegExp(
      `/sales/quotations\\?tenant=${tenant}&organization=${organization}$`,
    ),
  );
  const main = page.getByRole('main');
  const table = main.getByRole('table', { name: 'Sales quotations' });
  await expect(table.getByRole('row')).toHaveCount(5);
  const total = table.getByRole('button', { name: 'Offer total' });
  const rows = table.locator('tbody tr');
  await total.press('Enter');
  await expect(rows.first()).toContainText('SQ-00000003');
  await total.press('Enter');
  await expect(rows.first()).toContainText('SQ-00000002');
  const validity = table.getByRole('button', { name: 'Valid until' });
  await validity.click();
  await expect(rows.last()).toContainText('Draft quotation');
  await validity.click();
  await expect(rows.last()).toContainText('Draft quotation');
  await page.setViewportSize({ width: 390, height: 844 });
  await main
    .getByRole('combobox', { name: 'Column sorting: Sales quotations' })
    .selectOption('ascending:total');
  await expect(rows.first()).toContainText('SQ-00000003');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(
    table.getByRole('columnheader', { name: 'Offer total' }),
  ).toHaveAttribute('aria-sort', 'ascending');
  // The browser tab names the page, and on a record the record first.
  await expect(page).toHaveTitle('Quotations · erp4us');
  await expect(table.getByRole('row', { name: /SQ-00000003/ })).toContainText(
    'Expired',
  );
  await expect(
    table.getByRole('row', { name: /Draft quotation/ }),
  ).toContainText('Set on issue');
  const searchHint = page.getByText(
    'Search and status filters apply to all quotations loaded so far',
  );
  await expect(searchHint).toBeHidden();
  await page.getByRole('button', { name: 'View help' }).click();
  await expect(searchHint).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(searchHint).toBeHidden();

  await searchPage(page, 'SQ-00000001');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(page).toHaveURL(/[?&]q=SQ-00000001$/);
  await expect(page.locator('#workspace-goal')).toHaveValue('SQ-00000001');

  const filters = await openPageFilters(page);
  await filters.getByLabel('Status', { exact: true }).selectOption('accepted');
  await applyPageFilters(page);
  await expect(main.getByText('No loaded quotation matches')).toBeVisible();
  await main
    .getByRole('button', { name: 'Remove filter: “SQ-00000001”' })
    .click();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table.getByRole('row', { name: /SQ-00000002/ })).toBeVisible();

  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);

  // A quotation number elsewhere opens the directory filtered by it.
  await visit(page, `/sales/orders?${scope}`);
  await expect(page).toHaveTitle('Orders · erp4us');
  await enterWorkspaceGoal(page, 'SQ-00000001');
  await expect(page).toHaveURL(/\/sales\/quotations\?.*q=SQ-00000001/);
  await expect(table.getByRole('row')).toHaveCount(2);
  await table.getByRole('link', { name: 'SQ-00000001' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/sales/quotations/${ids.issued}\\?${scope}$`),
  );
  await expect(
    page.getByRole('heading', { name: 'SQ-00000001', level: 1 }),
  ).toBeVisible();
  await expect(page).toHaveTitle('SQ-00000001 · Quotations · erp4us');
  // Partner readers open the customer as its partner record in this scope.
  await expect(
    page.getByRole('main').getByRole('link', { name: customer.name }),
  ).toHaveAttribute('href', `/partners/${customer.id}?${scope}`);
});

test('Loading another batch fills the filtered page before advancing and keeps the remaining matches', async ({
  page,
}) => {
  const reads: (string | null)[] = [];
  const issued = seed().get(ids.issued);
  const items = Array.from({ length: 35 }, (_, i) => ({
    ...issued,
    id: `50000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    quotation_number: `SQ-${String(i + 1).padStart(8, '0')}`,
    offer: offer(i < 21 ? 'FIX-A' : 'FIX-B', '3', '30.00'),
  }));
  await page.route('**/v1/sales/quotations?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('limit')).toBe('25');
    const after = params.get('after');
    reads.push(after);
    return route.fulfill({
      json: after
        ? { items: items.slice(25), next_after: null }
        : { items: items.slice(0, 25), next_after: items[24].id },
    });
  });
  await signIn(page, allGrants);
  await visit(page, `/sales/quotations?${scope}`);
  const main = page.getByRole('main');
  const rows = main.locator('tbody tr');
  await expect(rows).toHaveCount(25);
  await main.getByLabel('Per page').selectOption('10');
  await searchPage(page, 'FIX-B');
  await expect(rows).toHaveCount(4);
  expect(reads).toEqual([null]);
  await main
    .getByRole('button', { name: 'Load more quotations' })
    .press('Enter');
  await expect(main.getByText('Page 1 of 2')).toBeVisible();
  await expect(rows).toHaveCount(10);
  await expect(rows.last()).toContainText('SQ-00000031');
  await main.getByRole('button', { name: 'Next page' }).press('Enter');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('SQ-00000032');
  expect(reads).toEqual([null, items[24].id]);
});

test('A quotation number prefix lists matching quotations and pads a short number', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  await signIn(page, allGrants);
  const goal = await openWorkspaceSearch(page);
  const hits = workspaceSearchDialog(page).getByRole('listbox', {
    name: 'Sales quotations',
  });
  await goal.fill('sq-0000');
  await expect(hits.getByRole('option')).toHaveText([
    /^SQ-00000001/,
    /^SQ-00000002/,
    /^SQ-00000003/,
  ]);
  expect(calls).toContainEqual(
    expect.objectContaining({ query: 'limit=25&number_prefix=SQ-0000' }),
  );
  await goal.fill('SQ-2');
  await expect(hits.getByRole('option')).toHaveText([/^SQ-00000002/]);
  expect(calls).toContainEqual(
    expect.objectContaining({
      query: 'limit=25&quotation_number=SQ-00000002',
    }),
  );
  await hits.getByRole('option').click();
  await expect(page).toHaveURL(
    new RegExp(`/sales/quotations/${ids.accepted}\\?${scope}$`),
  );
});

test('Quotation lifecycle sends reviewed revisions and keeps stale decisions explicit', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  await signIn(page, allGrants);
  const main = page.getByRole('main');

  await visit(page, `/sales/quotations/${ids.draft}?${scope}`);
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Record acceptance' }),
  ).toHaveCount(0);
  await main.getByRole('button', { name: 'Issue quotation' }).click();
  await main.getByLabel('Valid through').fill('2000-01-01');
  await main.getByRole('button', { name: 'Issue with this validity' }).click();
  await expect(
    main.getByText('Choose a validity date that is today or later.'),
  ).toBeVisible();
  expect(calls.filter(({ method }) => method === 'POST')).toEqual([]);
  await main.getByLabel('Valid through').fill('2098-12-31');
  await main.getByRole('button', { name: 'Issue with this validity' }).click();
  await expect(
    page.getByRole('heading', { name: 'SQ-00000009', level: 1 }),
  ).toBeVisible();
  const issue = calls.find(({ path }) => path.endsWith('/issue'));
  expect(issue?.body).toEqual({
    expected_revision: 1,
    valid_until: new Date(2099, 0, 1).toISOString(),
  });
  await expect(main.getByText('through Dec 31, 2098')).toBeVisible();

  await main.getByRole('button', { name: 'Record acceptance' }).click();
  await expect(
    main.getByText('Record that the customer accepted'),
  ).toBeVisible();
  await main.getByRole('button', { name: 'Customer accepted' }).click();
  await expect(
    main.getByText('Accepted', { exact: true }).first(),
  ).toBeVisible();
  expect(calls.find(({ path }) => path.endsWith('/accept'))?.body).toEqual({
    expected_revision: 2,
  });
  await expect(
    main.getByRole('button', { name: 'Create order draft' }),
  ).toBeVisible();

  // An expired offer accepts no decision, even with the grant.
  await visit(page, `/sales/quotations/${ids.expired}?${scope}`);
  await expect(main.getByText('The validity date has passed.')).toBeVisible();
  await expect(
    main.getByRole('button', { name: 'Record acceptance' }),
  ).toHaveCount(0);
});

test('A stale decision asks for a fresh read instead of guessing', async ({
  page,
}) => {
  await serveQuotations(page, { staleDecision: true });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${ids.issued}?${scope}`);
  await main.getByRole('button', { name: 'Record refusal' }).click();
  await main.getByRole('button', { name: 'Customer declined' }).click();
  await expect(main.getByText('Sales rejected the step')).toBeVisible();
  await expect(main.getByText('Issued', { exact: true }).first()).toBeVisible();
  await main.getByRole('button', { name: 'Read current quotation' }).click();
  await expect(main.getByText('Sales rejected the step')).toHaveCount(0);
});

test('Conversion retries with the same command and links the order draft', async ({
  page,
}) => {
  const calls = await serveQuotations(page, { failConversion: 1 });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${ids.accepted}?${scope}`);
  await main.getByRole('button', { name: 'Create order draft' }).click();
  await expect(
    main.getByText('The order still needs its own confirmation.'),
  ).toBeVisible();
  await main
    .getByLabel('Requested delivery date (optional)')
    .fill('2099-03-01');
  await main.getByRole('button', { name: 'Create the order draft' }).click();
  await expect(main.getByText(/Request failed/)).toBeVisible();
  await main.getByRole('button', { name: 'Create the order draft' }).click();
  await expect(
    main
      .getByRole('navigation', { name: 'Tasks' })
      .getByRole('link', { name: /^Order draft/ }),
  ).toBeVisible();
  const sent = calls
    .filter(({ path }) => path.endsWith('/conversion'))
    .map(({ body }) => body as { order_id: string; command_id: string });
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(sent[0]).toMatchObject({ delivery_date: '2099-03-01' });
  await expect(
    main
      .getByRole('navigation', { name: 'Tasks' })
      .getByRole('link', { name: /^Order draft/ }),
  ).toHaveAttribute('href', `/sales/orders/${sent[0].order_id}?${scope}`);
});

test('A refused conversion names the delivery date and older Sales versions', async ({
  page,
}) => {
  await serveQuotations(page, { refuseConversion: true });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${ids.accepted}?${scope}`);
  await main.getByRole('button', { name: 'Create order draft' }).click();
  await main.getByRole('button', { name: 'Create the order draft' }).click();
  await expect(main.getByText('Sales refused the conversion.')).toBeVisible();
  await expect(
    main
      .getByRole('navigation', { name: 'Tasks' })
      .getByRole('link', { name: /^Order draft/ }),
  ).toHaveCount(0);
});

test('Multi-line quotations show lines and totals and convert as a whole', async ({
  page,
}) => {
  await serveQuotations(page, { multiLine: true });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  const directory = main.getByRole('table', { name: 'Sales quotations' });
  await expect(
    directory.getByRole('row', { name: /SQ-00000011/ }),
  ).toContainText('NM-1000 (A) · 3 EA + 2 more lines');

  await visit(page, `/sales/quotations/${multiLine.draft}?${scope}`);
  const lines = main.getByRole('table', { name: 'Lines' });
  await expect(lines.getByRole('row')).toHaveCount(4);
  await expect(lines.getByRole('row').nth(2)).toContainText('NM-2000 v1.7');
  await expect(lines.getByRole('row').nth(2)).not.toContainText('NM-2000 /');
  await expect(lines.getByRole('row').nth(3)).toContainText('NM-2000 / A');
  await expect(lines.getByRole('row').nth(3)).not.toContainText('v1.7');
  await expect(lines.getByRole('row').nth(2)).toContainText('12.5');
  await expect(lines.getByRole('row').nth(2)).toContainText('5,451.25');
  await expect(lines.getByRole('row').nth(2)).not.toContainText(' / 1 EA');
  await expect(lines.getByRole('row').nth(3)).toContainText(
    'EUR 10.50 / 100 EA',
  );
  await expect(lines.getByRole('row').nth(3)).toContainText('0.10');
  await expect(lines.getByRole('row').nth(2)).toContainText(/Price from 5\sEA/);
  await expect(lines.getByRole('row').nth(3)).toContainText(
    'Price entered manually',
  );
  // The totals follow the owner's figures, not a browser recalculation.
  const totals = main.getByRole('region', { name: 'Lines' }).locator('dl');
  await expect(totals).toHaveText(
    /^Subtotal\s*EUR\s12,922\.85\s*Document discount \(2\.5%\)\s*− EUR\s323\.07\s*Offer total\s*EUR\s12,599\.78\s*$/,
  );
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);

  await visit(page, `/sales/quotations/${multiLine.accepted}?${scope}`);
  // Sales converts every line and discount since erp4us#657.
  await expect(
    main.getByRole('button', { name: 'Create order draft' }),
  ).toBeVisible();
  await expect(lines.getByRole('row').nth(2)).toContainText('NM-2000 v1.7');
});

test('A multi-line draft is edited line by line without copying saved prices', async ({
  page,
}) => {
  const calls = await serveQuotations(page, { multiLine: true });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${multiLine.draft}?${scope}`);
  await main.getByRole('button', { name: 'Edit draft' }).click();
  const form = main.locator('form', {
    has: page.getByRole('heading', { name: 'Edit draft' }),
  });
  await expect(form.getByRole('group', { name: /^Line \d+$/ })).toHaveCount(3);
  const second = form.getByRole('group', { name: 'Line 2' });
  await expect(second.getByLabel('Pieces')).toHaveValue('7');
  await expect(second.getByLabel('Line discount in % (optional)')).toHaveValue(
    '12.5',
  );
  // The saved price is a reference, not an override the actor did not enter.
  await expect(second.getByLabel('Unit price in EUR (optional)')).toHaveValue(
    '',
  );
  await expect(
    second.getByLabel('Unit price in EUR (optional)'),
  ).toHaveAccessibleDescription(/Saved price: EUR\s890\.00/);
  await expect(
    form.getByLabel('Document discount in % (optional)'),
  ).toHaveValue('2.5');
  await form.getByRole('button', { name: 'Remove line 3' }).click();
  await expect(form.getByRole('group', { name: /^Line \d+$/ })).toHaveCount(2);
  await second.getByLabel('Unit price in EUR (optional)').fill('1.1234567');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    form.getByText('Sales did not accept this offer.'),
  ).toBeVisible();
  expect(calls.filter(({ method }) => method === 'PUT')).toEqual([]);
  await second.getByLabel('Unit price in EUR (optional)').fill('875,50');
  await form.getByLabel('Document discount in % (optional)').fill('');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toHaveCount(0);
  const put = calls.find(({ method }) => method === 'PUT');
  expect(put?.body).toEqual({
    expected_revision: 1,
    offer: {
      customer_id: customer.id,
      lines: [
        {
          sku: 'NM-1000',
          product_revision: 'A',
          quantity: { value: '3', unit: 'EA' },
        },
        {
          sku: 'NM-2000',
          quantity: { value: '7', unit: 'EA' },
          unit_price: {
            amount: '875.5',
            currency: 'EUR',
            per: { value: '1', unit: 'EA' },
          },
          discount_percent: '12.5',
        },
      ],
    },
  });
});

test('An issued quotation opens the owner PDF from memory', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${ids.draft}?${scope}`);
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  await expect(main.getByRole('button', { name: 'Open PDF' })).toHaveCount(0);
  await visit(page, `/sales/quotations/${ids.issued}?${scope}`);
  const popup = page.waitForEvent('popup');
  await main.getByRole('button', { name: 'Open PDF' }).click();
  // Headless Chromium has no PDF viewer; a new tab is what the actor gets.
  await popup;
  expect(
    calls
      .filter(({ path }) => path.endsWith('/pdf'))
      .map(({ method }) => method),
  ).toEqual(['GET']);
});

test('Reloading the quotation list preserves the reviewed draft and its retry ID', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  await page.route(
    '**/v1/sales/quotations?*',
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 1 },
  );
  let release!: () => void;
  const response = new Promise<void>((resolve) => {
    release = resolve;
  });
  let firstAttempt: unknown;
  await page.route(
    '**/v1/sales/quotations',
    async (route) => {
      firstAttempt = route.request().postDataJSON();
      await response;
      return route.fulfill({ status: 503, json: {} });
    },
    { times: 1 },
  );
  await signIn(page, allGrants);
  await visit(page, `/sales/quotations?${scope}`);
  const main = page.getByRole('main');
  const retry = main.getByRole('button', { name: 'Reload quotations' });
  await expect(retry).toBeVisible();
  const open = main.getByRole('button', { name: 'New quotation' });
  await open.press('Enter');
  const heading = main.getByRole('heading', { name: 'New quotation' });
  await expect(heading).toBeFocused();
  await main.getByRole('button', { name: 'Cancel' }).press('Enter');
  await expect(open).toBeFocused();
  await open.press('Enter');
  await chooseCustomer(page);
  const line = main.getByRole('group', { name: 'Line 1' });
  await chooseProduct(page, line, 'FIX-A', /^FIX-A · Fixture A \(A\)/);
  await line.getByLabel('Pieces').fill('7');
  const save = main.getByRole('button', { name: 'Save quotation draft' });
  await save.click();
  try {
    await expect(line.getByRole('combobox')).toBeDisabled();
    await expect(line.getByLabel('Pieces')).toBeDisabled();
    await expect(
      main.getByLabel('Document discount in % (optional)'),
    ).toBeDisabled();
  } finally {
    release();
  }
  const warning = main.getByText('Saving could not be confirmed');
  await expect(warning).toBeVisible();
  await expect(line.getByRole('combobox')).toBeEditable();
  await expect(line.getByLabel('Pieces')).toBeEditable();
  await retry.click();
  await expect(main.getByRole('row', { name: /SQ-00000001/ })).toBeVisible();
  await expect(warning).toBeVisible();
  await expect(line.getByLabel('Pieces')).toHaveValue('7');
  expect(calls.filter(({ method }) => method === 'POST')).toHaveLength(0);
  await save.click();
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  expect(
    calls.filter(({ method }) => method === 'POST').map((call) => call.body),
  ).toEqual([firstAttempt]);
});

test('New quotations are created once from the actor’s explicit offer', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  await main.getByRole('button', { name: 'New quotation' }).click();
  await main.getByRole('button', { name: 'Save quotation draft' }).click();
  await expect(
    main.getByText('Find and choose a customer first.').first(),
  ).toBeVisible();
  await chooseCustomer(page);
  const first = main.getByRole('group', { name: 'Line 1' });
  await chooseProduct(page, first, 'FIX-B', /^FIX-B · Fixture B \(A\)/);
  await first.getByLabel('Pieces').fill('2');
  await expect(first.getByRole('button', { name: /Remove line/ })).toHaveCount(
    0,
  );
  await main.getByRole('button', { name: 'Add line' }).click();
  const second = main.getByRole('group', { name: 'Line 2' });
  await chooseProduct(page, second, 'FIX-A', /^FIX-A · Fixture A \(A\)/);
  await second.getByLabel('Pieces').fill('3');
  await second.getByLabel('Unit price in EUR (optional)').fill('12,50');
  await second.getByLabel('Line discount in % (optional)').fill('5.0');
  await main.getByLabel('Document discount in % (optional)').fill('2.50');
  await main.getByRole('button', { name: 'Save quotation draft' }).click();
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  const created = calls.filter(
    ({ method, path }) => method === 'POST' && path === '/v1/sales/quotations',
  );
  expect(created).toHaveLength(1);
  expect(created[0].body).toEqual({
    id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    offer: {
      customer_id: customer.id,
      lines: [
        {
          sku: 'FIX-B',
          product_revision: 'A',
          quantity: { value: '2', unit: 'EA' },
        },
        {
          sku: 'FIX-A',
          product_revision: 'A',
          quantity: { value: '3', unit: 'EA' },
          unit_price: {
            amount: '12.5',
            currency: 'EUR',
            per: { value: '1', unit: 'EA' },
          },
          discount_percent: '5',
        },
      ],
      discount_percent: '2.5',
    },
  });
  await expect(page).toHaveURL(
    new RegExp(
      `/sales/quotations/${(created[0].body as { id: string }).id}\\?`,
    ),
  );
});

test('A Master Data article is quoted by SKU without a product revision', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  const lookups: string[] = [];
  await page.route('**/v1/articles:find-by-sku?*', (route) => {
    const sku = new URL(route.request().url()).searchParams.get('sku') ?? '';
    lookups.push(sku);
    if (sku === 'PRT-3028')
      return route.fulfill({
        json: {
          id: '52000000-0000-4000-8000-000000003028',
          sku,
          name: 'Synthetic cable tie',
          revision: 2,
          commercial: {
            kind: 'bought_in_part',
            sales_price: {
              amount: '23.78',
              currency: 'EUR',
              per: { value: '100', unit: 'EA' },
            },
          },
        },
      });
    if (sku === 'MCH-0001')
      return route.fulfill({
        json: {
          id: '52000000-0000-4000-8000-000000000001',
          sku,
          name: 'Synthetic machine',
          revision: 1,
        },
      });
    return route.fulfill({ status: 404, json: {} });
  });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  await main.getByRole('button', { name: 'New quotation' }).click();
  await chooseCustomer(page);
  const first = main.getByRole('group', { name: 'Line 1' });
  const product = first.getByRole('combobox', { name: 'Article and revision' });
  const listbox = page.getByRole('listbox');
  // No catalog product matches, so the exact SKU is asked of Master Data.
  await product.fill('PRT-9999');
  await expect(
    page.getByText('Master Data has no article with this number.'),
  ).toBeVisible();
  await product.fill('MCH-0001');
  await expect(
    page.getByText('This article has no EUR sales price per EA or per hour'),
  ).toBeVisible();
  await product.fill('PRT-3028');
  await listbox
    .getByRole('option', {
      name: /^PRT-3028 · Synthetic cable tie · EUR\s23\.78\s\/\s100\sEA$/,
    })
    .click();
  await expect(product).toHaveValue(
    /^PRT-3028 · Synthetic cable tie · EUR\s23\.78\s\/\s100\sEA$/,
  );
  await first.getByLabel('Pieces').fill('250');
  expect(lookups).toEqual(['PRT-9999', 'MCH-0001', 'PRT-3028']);
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);
  await main.getByRole('button', { name: 'Save quotation draft' }).click();
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  const created = calls.filter(
    ({ method, path }) => method === 'POST' && path === '/v1/sales/quotations',
  );
  expect(created).toHaveLength(1);
  // No product revision: Sales prices the article from Master Data.
  expect(
    (created[0].body as { offer: { lines: unknown[] } }).offer.lines,
  ).toEqual([{ sku: 'PRT-3028', quantity: { value: '250', unit: 'EA' } }]);
});

// The unchanged standard sales role from the Registry access catalog: no
// planning read, so no manufacturing product list (erp4us-ui#515).
const salesRole = [
  'sales.quotation.read',
  'sales.quotation.draft.write',
  'sales.quotation.issue',
  'sales.quotation.record-decision',
  'sales.quotation.convert',
  'sales.order.read',
  'sales.order.draft.create',
  'sales.order.confirm',
  'sales.order.change',
  'sales.order.cancel',
  'sales.order.dispatch',
  'sales.order.service-done',
  'sales.invoice.read',
  'sales.invoice.issue',
  'sales.payment.record',
  'sales.invoice.export',
  'inventory.warehouse.read',
  'inventory.warehouse-stock.read',
  'inventory.warehouse-stock.directory.read',
  'inventory.reservation.read',
  'inventory.warehouse-stock.reservation.read',
  'inventory.instance.read',
  'master-data.article.read',
  'master-data.article-image.read',
  'master-data.article-pack-rule.read',
  'master-data.article-substitution.read',
  'master-data.article-unit-roles.read',
  'master-data.unit.read',
  'master-data.classification.read',
  'master-data.partner.read',
  'master-data.partner.register',
  'master-data.partner.details.write',
  'master-data.partner.addresses.write',
  'master-data.partner.roles.assign',
  'master-data.company-profile.read',
  'documents.directory.read',
  'documents.document.read',
  'documents.version.read',
  'documents.upload',
  'documents.metadata.write',
  'documents.link.write',
  'documents.mail.read',
  'documents.mail.send',
  'documents.mail.process',
];

test('The standard sales role quotes a catalog article without planning read', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  const planning: string[] = [];
  await page.route('**/v1/manufacturing/**', (route) => {
    planning.push(route.request().url());
    return route.fulfill({ status: 403, json: {} });
  });
  await page.route('**/v1/articles:find-by-sku?*', (route) => {
    const sku = new URL(route.request().url()).searchParams.get('sku');
    return sku === 'NM-SENSOR'
      ? route.fulfill({
          json: {
            id: '52000000-0000-4000-8000-000000000042',
            sku,
            name: 'Synthetic sensor',
            revision: 1,
            commercial: {
              kind: 'spare_part',
              sales_price: {
                amount: '21.9',
                currency: 'EUR',
                per: { value: '1', unit: 'EA' },
              },
            },
          },
        })
      : route.fulfill({ status: 404, json: {} });
  });
  await signIn(page, salesRole);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  await main.getByRole('button', { name: 'New quotation' }).click();
  await chooseCustomer(page);
  const first = main.getByRole('group', { name: 'Line 1' });
  const product = first.getByRole('combobox', { name: 'Article and revision' });
  await expect(product).toHaveAttribute('placeholder', 'Enter the article no.');
  // A lower-case entry finds the same article number.
  await product.fill('nm-sensor');
  await page
    .getByRole('listbox')
    .getByRole('option', { name: /^NM-SENSOR · Synthetic sensor/ })
    .click();
  await first.getByLabel('Pieces').fill('4');
  await main.getByRole('button', { name: 'Save quotation draft' }).click();
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  const created = calls.filter(
    ({ method, path }) => method === 'POST' && path === '/v1/sales/quotations',
  );
  expect(
    (created[0].body as { offer: { lines: unknown[] } }).offer.lines,
  ).toEqual([{ sku: 'NM-SENSOR', quantity: { value: '4', unit: 'EA' } }]);
  // The draft can be edited with the same role.
  await expect(main.getByRole('button', { name: 'Edit draft' })).toBeVisible();
  // Nothing asked Manufacturing, so nothing was refused.
  expect(planning).toEqual([]);
});

test('A Master Data service is quoted in hours with decimals', async ({
  page,
}) => {
  const calls = await serveQuotations(page);
  await page.route('**/v1/articles:find-by-sku?*', (route) =>
    route.fulfill({
      json: {
        id: '52000000-0000-4000-8000-000000000684',
        sku: 'SRV-COMM',
        name: 'Synthetic commissioning',
        revision: 1,
        commercial: {
          kind: 'service',
          sales_price: {
            amount: '95',
            currency: 'EUR',
            per: { value: '1', unit: 'H' },
          },
        },
      },
    }),
  );
  // Sales prices the hours; the stand-in answers with the service line.
  let created: unknown;
  await page.route('**/v1/sales/quotations**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      route.request().method() === 'GET' &&
      created &&
      path.endsWith((created as { id: string }).id)
    )
      return route.fulfill({ json: created });
    if (route.request().method() !== 'POST' || path !== '/v1/sales/quotations')
      return route.fallback();
    const body = route.request().postDataJSON();
    const row = {
      id: body.id,
      revision: 1,
      status: 'draft',
      created_at: '2026-12-14T08:00:00Z',
      updated_at: '2026-12-14T08:00:00Z',
      offer: {
        customer: { ...customer, revision: 1, profile: { currency: 'EUR' } },
        lines: [
          {
            id: '51000000-0000-4000-8000-000000000684',
            sku: 'SRV-COMM',
            name: 'Synthetic commissioning',
            quantity: { value: '2.5', unit: 'H' },
            unit_price: { ...money('95.00'), per: { value: '1', unit: 'H' } },
            net: money('237.50'),
          },
        ],
        currency: 'EUR',
        subtotal: money('237.50'),
        total: money('237.50'),
      },
    };
    calls.push({
      method: 'POST',
      path: '/v1/sales/quotations',
      query: '',
      body,
    });
    created = row;
    return route.fulfill({ status: 201, json: row });
  });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  await main.getByRole('button', { name: 'New quotation' }).click();
  await chooseCustomer(page);
  const first = main.getByRole('group', { name: 'Line 1' });
  await first
    .getByRole('combobox', { name: 'Article and revision' })
    .fill('SRV-COMM');
  await page
    .getByRole('listbox')
    .getByRole('option', {
      name: /^SRV-COMM · Synthetic commissioning · EUR\s95\.00\s\/\sh$/,
    })
    .click();
  await first.getByLabel('Hours').fill('2.5');
  await main.getByRole('button', { name: 'Save quotation draft' }).click();
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  await expect(main).toContainText('2.5 h');
  await expect(main).toContainText('EUR 95.00 / h');
  const posts = calls.filter(
    ({ method, path }) => method === 'POST' && path === '/v1/sales/quotations',
  );
  expect(posts).toHaveLength(1);
  expect(
    (posts[0].body as { offer: { lines: unknown[] } }).offer.lines,
  ).toEqual([{ sku: 'SRV-COMM', quantity: { value: '2.5', unit: 'H' } }]);
});

test('Read-only and missing grants show no quotation commands', async ({
  page,
}) => {
  await serveQuotations(page);
  await signIn(page, [read]);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  await expect(
    main.getByRole('table', { name: 'Sales quotations' }),
  ).toBeVisible();
  await expect(main.getByRole('button', { name: 'New quotation' })).toHaveCount(
    0,
  );
  await visit(page, `/sales/quotations/${ids.draft}?${scope}`);
  await expect(
    page.getByRole('heading', { name: 'Draft quotation', level: 1 }),
  ).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Next step' })).toHaveCount(0);
  await expect(main.getByText(customer.name).first()).toBeVisible();
  await expect(main.getByRole('link', { name: customer.name })).toHaveCount(0);
});

test('Without the quotation read grant the directory explains the missing permission', async ({
  page,
}) => {
  await serveQuotations(page);
  await signIn(page, ['sales.order.read']);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations?${scope}`);
  await expect(
    main.getByText(
      'Reading quotations requires the sales quotation read permission',
    ),
  ).toBeVisible();
});

test('The quotation shows its sales flow and owner-backed tasks without implying progress', async ({
  page,
}) => {
  await serveQuotations(page);
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${ids.issued}?${scope}`);
  const flow = main.getByRole('navigation', { name: 'Quotation steps' });
  await expect(
    page
      .getByRole('navigation', { name: 'Breadcrumbs' })
      .getByRole('link', { name: 'Quotations', exact: true }),
  ).toHaveAttribute('href', `/sales/quotations?${scope}`);
  await expect(flow.locator('[aria-current="step"]')).toHaveText(
    /Quotation\s*·\s*in progress/,
  );
  // No conversion is recorded: the order stage is neither a link nor done.
  await expect(flow.getByRole('link', { name: /Order/ })).toHaveCount(0);
  await expect(flow.getByText('Order', { exact: true })).toBeVisible();
  await expect(flow).toContainText('not available for this record');

  const tasks = main.getByRole('navigation', { name: 'Tasks' });
  await expect(tasks.getByRole('listitem')).toHaveText([
    /Draft\s*Done/,
    /Issue\s*Done/,
    /Customer decision\s*Open/,
    /Order draft\s*Not available/,
  ]);
  await expect(tasks.getByRole('link', { name: 'Order draft' })).toHaveCount(0);
  // The current step carries its commands and done steps say when.
  await expect(tasks.locator('[aria-current="step"]')).toHaveText(
    'Customer decision',
  );
  await expect(
    tasks.getByRole('button', { name: 'Record acceptance' }),
  ).toBeInViewport();
  await expect(tasks.getByRole('listitem').nth(1)).toContainText('by');
  expect(
    (await new AxeBuilder({ page }).include('main').analyze()).violations,
  ).toEqual([]);

  // The accepted, converted quotation links its order draft from the flow.
  await visit(page, `/sales/quotations/${ids.accepted}?${scope}`);
  await expect(flow.locator('[aria-current="step"]')).toHaveText(
    /Quotation\s*·\s*recorded as done/,
  );
  // The finished quotation phase folds into one line; the current phase
  // stays in full.
  const phase = tasks.getByRole('button', { name: /^Quotation/ });
  await expect(phase).toHaveAttribute('aria-expanded', 'false');
  await expect(phase).toHaveText(
    /^Quotation · Done · 3 steps · Accepted · by Jordan Example$/,
  );
  // Two lines in the narrow steps column: the phase, then a muted summary
  // that ends in an ellipsis rather than wrapping; the title has it all.
  await expect(phase).toHaveAttribute(
    'title',
    'Quotation · 3 steps · Accepted · by Jordan Example',
  );
  const summaryLine = phase.getByText('3 steps · Accepted · by Jordan Example');
  await expect(summaryLine).toHaveCSS('text-overflow', 'ellipsis');
  await expect(summaryLine).toHaveCSS('white-space', 'nowrap');
  const phaseBox = await phase.boundingBox();
  const summaryBox = await summaryLine.boundingBox();
  if (!phaseBox || !summaryBox) throw new Error('phase not laid out');
  expect(summaryBox.height).toBeLessThan(20);
  expect(phaseBox.height).toBeLessThan(44);
  await expect(tasks.getByRole('listitem').nth(1)).toHaveText(
    /Order draft\s*Open/,
  );
  await phase.click();
  await expect(phase).toHaveAttribute('aria-expanded', 'true');
  // Sales records the actor's name with the step (erp4us#699); a step
  // without one names only the current actor.
  await expect(tasks.getByRole('listitem').nth(2)).toContainText('by you');
  await expect(tasks.getByRole('listitem').nth(3)).toContainText(
    'Accepted · by Jordan Example',
  );

  // The breadcrumb bar and the process bar stay in place while the body
  // scrolls, and an anchor stops below the bars.
  const crumbs = page.locator('erp-breadcrumb-bar');
  const strip = page.locator('erp-process-strip');
  const scroller = page.locator('.shell-scroll');
  await page.setViewportSize({ width: 1280, height: 480 });
  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(crumbs).toBeInViewport();
  await expect(strip).toBeInViewport();
  const crumbBox = await crumbs.boundingBox();
  const stripBox = await strip.boundingBox();
  if (!crumbBox || !stripBox) throw new Error('bars not laid out');
  expect(crumbBox.height).toBeLessThanOrEqual(32);
  expect(Math.abs(stripBox.y - crumbBox.y - crumbBox.height)).toBeLessThan(2);
  await tasks.getByRole('link', { name: 'Draft', exact: true }).click();
  await expect(page.locator('#quotation-offer')).toBeFocused();
  const target = await page.locator('#quotation-offer').boundingBox();
  if (!target) throw new Error('offer not laid out');
  expect(target.y).toBeGreaterThanOrEqual(stripBox.y + stripBox.height);
});

test('On a phone the task list starts collapsed and keeps an accessible toggle', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveQuotations(page, { multiLine: true });
  await signIn(page, allGrants);
  const main = page.getByRole('main');
  await visit(page, `/sales/quotations/${ids.draft}?${scope}`);
  // The task list collapses to the current step and keeps its commands.
  const toggle = main.locator('[aria-controls="quotation-tasks-list"]');
  await expect(toggle).toHaveAccessibleName(/^Step 2 of 4: Issue/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(
    main.getByRole('button', { name: 'Issue quotation' }),
  ).toBeVisible();
  await expect(
    main.getByRole('link', { name: 'Draft', exact: true }),
  ).toBeHidden();
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(
    main.getByRole('link', { name: 'Draft', exact: true }),
  ).toBeVisible();

  // The process bar collapses to its location and opens all steps.
  const steps = main.getByRole('button', {
    name: /^Business flow: Quotation/,
  });
  await expect(steps).toHaveAttribute('aria-expanded', 'false');
  await expect(main.getByText('Reservation', { exact: true })).toBeHidden();
  await steps.click();
  await expect(steps).toHaveAttribute('aria-expanded', 'true');
  await expect(
    main
      .getByRole('navigation', { name: 'Quotation steps' })
      .getByRole('listitem'),
  ).toHaveCount(5);

  // Wide lines scroll inside their table; the page itself never overflows.
  await visit(page, `/sales/quotations/${multiLine.accepted}?${scope}`);
  const lines = main.getByRole('table', { name: 'Lines' });
  await expect(lines).toBeVisible();
  expect(
    await main.evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBe(0);
});

async function chooseCustomer(page: Page) {
  await page
    .getByRole('main')
    .getByRole('combobox', { name: 'Customer name or code' })
    .fill('FIX');
  await page.getByRole('option', { name: /FIX-CUS/ }).click();
}

async function chooseProduct(
  page: Page,
  line: Locator,
  search: string,
  option: RegExp,
) {
  await line
    .getByRole('combobox', { name: 'Article and revision' })
    .fill(search);
  await page.getByRole('option', { name: option }).click();
}
