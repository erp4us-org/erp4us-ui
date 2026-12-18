import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import configuredQuote from './fixtures/supplier-quote-configured-units.json';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import {
  openWorkspaceSearch,
  workspaceSearchTrigger,
} from './support/workspace-search';

const uuid = (index: number) =>
  `a0000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
const [
  tenant,
  organization,
  otherOrg,
  order,
  line,
  plan,
  proposal,
  policy,
  batchId,
  supplierA,
  supplierB,
  poA,
  poB,
  poLineA,
  poLineB,
] = Array.from({ length: 15 }, (_, i) => uuid(i + 1));
const reservation = `/v1/inventory/reservations/${order}/${line}`;
const proposalPath = `/v1/procurement/proposals/by-plan/${plan}`;
const termsPath = `${proposalPath}/terms`;
const reviewedTermsPath = termsPath.replace('/v1/', '/v2/');
const selectionPath = `${termsPath}/configured-quote`;
const discoveryPath = `${proposalPath}/configured-quote-drafts`;
const purchasePath = `${proposalPath}/purchase-orders`;
const pagePath = `/sales/orders/${order}/reservations/${line}`;
const draftLines = [
  { sku: 'NM-ENDPLATE', revision: null, unit: 'EA', pieces: '12' },
  { sku: 'NM-ENDPLATE', revision: 'A', unit: 'EA', pieces: '10' },
];
const suppliers = [
  { id: supplierA, code: 'SUP-PLATES', name: 'Preview Plates' },
  { id: supplierB, code: 'SUP-MOTORS', name: 'Preview Motors' },
];
const terms = {
  plan_id: plan,
  proposal_id: proposal,
  currency: 'EUR',
  status: 'draft',
  revision: 4,
  total: '105.14',
  lines: [
    {
      ...draftLines[0],
      supplier: suppliers[0],
      unit_price: '2.07',
      line_total: '24.84',
    },
    {
      ...draftLines[1],
      supplier: suppliers[1],
      unit_price: '8.03',
      line_total: '80.30',
    },
  ],
};
const request = {
  date: '2027-03-12',
  actor_id: uuid(41),
  terms_revision: 2,
};
const reviewedTerms = {
  ...terms,
  lines: terms.lines.map((row, i) => ({
    ...row,
    requested_delivery: i === 0 ? request : null,
  })),
};
const approval = {
  plan_id: plan,
  proposal_id: proposal,
  terms_revision: 4,
  currency: 'EUR',
  total: '105.14',
  policy_id: policy,
  policy_revision: 7,
  state: 'approved',
  stages: [
    { key: 'department', state: 'approved' },
    { key: 'budget', state: 'approved' },
  ],
};
const batch = {
  batch_id: batchId,
  plan_id: plan,
  proposal_id: proposal,
  order_id: order,
  line_id: line,
  terms_revision: 4,
  policy_id: policy,
  policy_revision: 7,
  state: 'issued',
  currency: 'EUR',
  total: '105.14',
  issued_at: '2026-10-01T12:00:00Z',
  purchase_orders: terms.lines.map(({ supplier, ...row }, i) => ({
    purchase_order_id: [poA, poB][i],
    supplier,
    total: row.line_total,
    lines: [{ purchase_line_id: [poLineA, poLineB][i], ...row }],
  })),
};
const basePermissions = [
  'sales.order.read',
  'inventory.reservation.read',
  'inventory.material-plan.read',
];
const readProposal = 'procurement.proposal.read';
const readBatch = 'procurement.purchase-order.read';
const issueBatch = 'procurement.purchase-order.issue';
const editor = ['master-data.partner.read', 'procurement.proposal.terms.write'];
const withoutRead = [...basePermissions, readProposal, issueBatch];

async function fixture(page: Page, plannedQuotes = false) {
  const calls: {
    method: string;
    path: string;
    org: string;
    token: string;
    body?: unknown;
    wireBody: string | null;
  }[] = [];
  const state = {
    approvals: approval,
    approvalsDown: false,
    termsDown: false,
    getTerms: (route: Route) =>
      route.fulfill(
        state.termsDown ? { status: 503 } : { json: reviewedTerms },
      ),
    postTerms: (route: Route) => route.fulfill({ status: 400 }),
    quoteRoute: (route: Route) => route.fulfill({ status: 404 }),
    postApproval: (route: Route) => route.fulfill({ status: 400 }),
    batch: null as typeof batch | null,
    getBatch: undefined as
      ((route: Route, org: string) => Promise<void>) | undefined,
    postBatch: (route: Route) => route.fulfill({ status: 201, json: batch }),
  };
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route(/\/v[12]\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const {
      authorization,
      'x-erp4us-organization': org,
      'x-erp4us-tenant': requestTenant,
    } = request.headers();
    const token = authorization?.replace(/^Bearer /, '') ?? '';
    if (path === '/v1/session') {
      const permissions =
        token === 'reader' || token === 'quote-reader'
          ? [
              ...basePermissions,
              readProposal,
              readBatch,
              ...(token === 'quote-reader'
                ? ['procurement.supplier-quote-draft.read']
                : []),
            ]
          : token === 'without-read'
            ? withoutRead
            : [
                ...basePermissions,
                readProposal,
                readBatch,
                issueBatch,
                ...editor,
                ...(plannedQuotes
                  ? [
                      'procurement.supplier-quote-draft.read',
                      'master-data.article.read',
                      'master-data.article-unit-roles.read',
                      'procurement.approval.budget',
                    ]
                  : []),
              ];
      return route.fulfill({
        json: {
          actor_id: uuid(40),
          grants: [
            { tenant_id: tenant, organization_id: organization, permissions },
            {
              tenant_id: tenant,
              organization_id: otherOrg,
              permissions: withoutRead,
            },
          ],
        },
      });
    }
    const method = request.method();
    if (
      path.startsWith('/v1/inventory/') ||
      path.startsWith('/v1/procurement/') ||
      path.startsWith('/v2/procurement/') ||
      path === '/v1/partners'
    ) {
      expect(requestTenant).toBe(tenant);
      expect([organization, otherOrg]).toContain(org);
    }
    calls.push({
      method,
      path,
      org,
      token,
      body: request.postDataJSON() ?? undefined,
      wireBody: request.postData(),
    });
    if (
      path === selectionPath ||
      path === discoveryPath ||
      path.startsWith('/v1/procurement/supplier-quote-drafts/')
    )
      return state.quoteRoute(route);
    if (method === 'POST') {
      expect(org).toBe(organization);
      expect(token).not.toBe('reader');
      expect(token).not.toBe('without-read');
      if (path === termsPath) return state.postTerms(route);
      if (path === `${proposalPath}/approval`) return state.postApproval(route);
      expect(path).toBe(purchasePath);
      return state.postBatch(route);
    }
    if (path === purchasePath) {
      expect(token).not.toBe('without-read');
      expect(org).toBe(organization);
      if (state.getBatch) return state.getBatch(route, org);
      return state.batch
        ? route.fulfill({ json: state.batch })
        : route.fulfill({ status: 404 });
    }
    if (path === reservation)
      return route.fulfill({
        json: {
          order_id: order,
          line_id: line,
          sku: 'NM-1000',
          product_revision: 'A',
          unit: 'EA',
          requested: '10',
          reserved: '0',
          outstanding: '10',
          warehouse_id: uuid(31),
          source_event_id: uuid(32),
        },
      });
    if (path === `${reservation}/material-plan`)
      return route.fulfill({
        json: {
          id: plan,
          production: [],
          materials: draftLines.map((row) => ({
            ...row,
            requested: row.pieces,
            reserved: '0',
            uncovered: row.pieces,
          })),
        },
      });
    if (path === `${reservation}/material-plan/procurement-handoff`) {
      return route.fulfill({
        json: { plan_id: plan, event_id: uuid(33), state: 'published' },
      });
    }
    if (path === proposalPath)
      return route.fulfill({
        json: {
          proposal_id: proposal,
          plan_id: plan,
          order_id: order,
          line_id: line,
          status: 'draft',
          bom: { sku: 'NM-1000', revision: 'A' },
          lines: draftLines,
        },
      });
    if (path === reviewedTermsPath) return state.getTerms(route);
    if (path === termsPath) {
      return route.fulfill(state.termsDown ? { status: 503 } : { json: terms });
    }
    if (path === `${proposalPath}/approval`) {
      return route.fulfill(
        state.approvalsDown ? { status: 503 } : { json: state.approvals },
      );
    }
    if (path === '/v1/partners') {
      const lookup = new URL(request.url()).searchParams.has('limit');
      const items = lookup
        ? [suppliers[1], suppliers[0]].map((supplier) => ({
            ...supplier,
            tenant_id: tenant,
            organization_id: organization,
            roles: ['supplier'],
          }))
        : suppliers;
      return route.fulfill({ json: { items, next_after: null } });
    }
    return route.fulfill({ status: 404 });
  });
  return {
    state,
    calls,
    posts: () =>
      calls.filter((call) => call.method === 'POST').map((call) => call.body),
  };
}

async function signInOnReservation(page: Page, token: string) {
  await page.goto(pagePath);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(token);
  const verified = page.waitForResponse((response) =>
    response.url().endsWith('/v1/session'),
  );
  await page.getByRole('button', { name: 'Use for this session' }).click();
  expect((await verified).ok()).toBe(true);
  await page.goBack();
}

const review = (page: Page) =>
  page.getByRole('button', { name: 'Review purchase issuance', exact: true });
const confirm = (page: Page) =>
  page.getByRole('button', {
    name: 'Issue local purchase orders',
    exact: true,
  });
const check = (page: Page) =>
  page.getByRole('button', {
    name: 'Check for issued purchase orders',
    exact: true,
  });
const issued = (page: Page) =>
  page.getByRole('region', { name: 'Issued purchase orders', exact: true });

const issuedLink = `/issued-purchases/${plan}/${batchId}?tenant=${tenant}&organization=${organization}`;
const batchEvidence = (page: Page) =>
  page
    .getByRole('main')
    .getByText(`Purchase order ID: ${poA}`, { exact: false });

async function openInSession(page: Page, target: string) {
  await page.evaluate((path) => {
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, target);
}

test('fixture: the issued result links to the read-only batch after history, refresh and sign-in', async ({
  page,
}) => {
  const api = await fixture(page);
  api.state.batch = batch;
  await signInOnReservation(page, 'reader');
  await page.setViewportSize({ width: 320, height: 900 });
  await setWorkspaceLanguage(page, 'de');
  const link = page.getByRole('link', {
    name: 'Ausgelöste Bestellungen ansehen',
  });
  await expect(link).toHaveAttribute('href', issuedLink);
  await link.press('Enter');
  await expect(page).toHaveURL(issuedLink);
  const main = page.getByRole('main');
  const table = main.getByRole('table', {
    name: 'SUP-PLATES · Preview Plates',
  });
  await expect(table).toContainText('12 EA');
  await expect(main.locator('erp-purchase-receipt-status')).toHaveCount(0);
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(
    'Ausgelöste Bestellungen',
  );
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  await expect(
    page.getByText('Hilfe zum geplanten Einkauf und Wareneingang', {
      exact: true,
    }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await setWorkspaceLanguage(page, 'en');
  await expect(workspaceSearchTrigger(page)).toBeVisible();
  await expect(batchEvidence(page)).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(pagePath);
  await page.goForward();
  await expect(page).toHaveURL(issuedLink);
  await expect(batchEvidence(page)).toBeVisible();
  await page.reload();
  await expect(main).toContainText(
    'Sign in to open this issued purchase review.',
  );
  await expect(batchEvidence(page)).toHaveCount(0);
  await openWorkspaceAccess(page, { keyboard: true });
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(issuedLink);
  await page.getByLabel('Demo token').fill('reader');
  await page
    .getByRole('button', { name: 'Use for this session' })
    .press('Enter');
  await page
    .getByRole('link', { name: 'Return to the requested view' })
    .press('Enter');
  await expect(page).toHaveURL(issuedLink);
  await expect(batchEvidence(page)).toBeVisible();
  expect(api.posts()).toEqual([]);
});

test('fixture: direct issued review distinguishes failures and cancels obsolete scoped reads', async ({
  page,
}) => {
  const api = await fixture(page);
  const main = page.getByRole('main');
  const batchReads = () =>
    api.calls.filter((call) => call.path === purchasePath);
  await page.goto(issuedLink);
  await expect(main).toContainText(
    'Sign in to open this issued purchase review.',
  );
  expect(batchReads()).toEqual([]);
  await signInOnReservation(page, 'without-read');
  await openInSession(page, issuedLink);
  await expect(main).toContainText(
    'where you have permission to open this record',
  );
  await openInSession(page, `${issuedLink}&prompt=unsaved-text`);
  await expect(main).toContainText(
    'where you have permission to open this record',
  );
  await openWorkspaceAccess(page, { keyboard: true });
  expect(new URL(page.url()).searchParams.has('returnTo')).toBe(false);
  expect(batchReads()).toEqual([]);

  await signInOnReservation(page, 'reader');
  await expect(check(page)).toBeEnabled();
  api.calls.length = 0;
  for (const target of [
    issuedLink.replace(`tenant=${tenant}`, `tenant=${uuid(91)}`),
    issuedLink.replace(
      `organization=${organization}`,
      `organization=${otherOrg}`,
    ),
    `${issuedLink}&tenant=${tenant}`,
  ]) {
    await openInSession(page, target);
    await expect(main).toContainText(
      'where you have permission to open this record',
    );
  }
  expect(batchReads()).toEqual([]);

  const scope = page.getByLabel('Company and organization');
  await scope.selectOption('1');
  await openInSession(page, issuedLink);
  await expect(main).toContainText(
    'Select the company and organization from the link',
  );
  for (const [status, message] of [
    [403, 'Purchase order access was denied'],
    [404, 'The linked issued purchase batch was not found.'],
    [503, 'The issued purchase review is unavailable.'],
  ] as const) {
    api.state.getBatch = (route) => route.fulfill({ status });
    await scope.selectOption('0');
    await expect(main).toContainText(message);
    await expect(batchEvidence(page)).toHaveCount(0);
    if (status !== 503) await scope.selectOption('1');
  }
  api.state.getBatch = (route) => route.fulfill({ json: batch });
  await check(page).press('Enter');
  await expect(batchEvidence(page)).toBeVisible();
  await openInSession(page, issuedLink.replace(batchId, uuid(92)));
  await expect(main).toContainText(
    'The linked issued purchase batch was not found.',
  );
  await expect(batchEvidence(page)).toHaveCount(0);

  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.state.getBatch = async (route) => {
    await delayed;
    await route.fulfill({ json: batch });
  };
  const requested = page.waitForRequest(`**${purchasePath}`);
  await openInSession(page, issuedLink);
  await requested;
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => new URL(request.url()).pathname === purchasePath,
  });
  try {
    await scope.selectOption('1');
    await aborted;
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
    await expect(batchEvidence(page)).toHaveCount(0);
  } finally {
    release();
  }
  expect(batchReads().map(({ method, org }) => [method, org])).toEqual(
    Array.from({ length: 6 }, () => ['GET', organization]),
  );
  expect(api.posts()).toEqual([]);
});

test('issuance requires all stages, matching terms and both purchase grants', async ({
  page,
}) => {
  const api = await fixture(page);
  api.state.approvals = {
    ...approval,
    state: 'pending',
    stages: [approval.stages[0], { key: 'budget', state: 'pending' }],
  };
  await signInOnReservation(page, 'issuer');
  await expect(
    page.getByText('Budget approval · Pending', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('March 12, 2027', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Review delivery dates/ }),
  ).toHaveCount(0);
  await expect(check(page)).toBeEnabled();
  await expect(review(page)).toHaveCount(0);

  api.state.approvals = { ...approval, terms_revision: 3 };
  await page.getByRole('button', { name: 'Refresh approvals' }).click();
  await expect(
    page.getByText('The terms or approval policy changed.', { exact: false }),
  ).toBeVisible();
  await expect(review(page)).toHaveCount(0);

  api.state.approvals = approval;
  await page.getByRole('button', { name: 'Refresh approvals' }).click();
  await expect(review(page)).toBeVisible();
  await signInOnReservation(page, 'reader');
  await expect(
    page.getByText('All required stages are approved.', { exact: false }),
  ).toBeVisible();
  await expect(check(page)).toBeEnabled();
  await expect(page.getByLabel(/^New requested delivery date/)).toHaveCount(0);
  await expect(review(page)).toHaveCount(0);

  await signInOnReservation(page, 'without-read');
  await expect(
    page.getByText('All required stages are approved.', { exact: false }),
  ).toBeVisible();
  await expect(check(page)).toHaveCount(0);
  await expect(review(page)).toHaveCount(0);
  expect(api.posts()).toEqual([]);
});

const saveTerms = (page: Page) =>
  page.getByRole('button', { name: 'Save draft purchase terms' });
const revisedDate = (page: Page) =>
  page.getByLabel('New requested delivery date NM-ENDPLATE · A', {
    exact: true,
  });

test('requested date stays on its exact SKU revision and an unknown save retries the exact command', async ({
  page,
}) => {
  const api = await fixture(page);
  await signInOnReservation(page, 'issuer');
  const saved = page.getByRole('table', { name: 'Saved draft purchase terms' });
  const unrevisioned = saved.getByRole('row', {
    name: /^NM-ENDPLATE SUP-PLATES/,
  });
  const revisionA = saved.getByRole('row', { name: /^NM-ENDPLATE · A/ });
  await expect(unrevisioned).toContainText('March 12, 2027');
  await expect(unrevisioned).toContainText('Recorded by: Another user');
  await expect(unrevisioned).not.toContainText(request.actor_id);
  await expect(unrevisioned).toContainText('Terms revision of the request: 2');
  await expect(revisionA).toContainText('No requested date recorded');
  await expect(saveTerms(page)).toBeDisabled();
  const oldDate = page.getByLabel('New requested delivery date NM-ENDPLATE', {
    exact: true,
  });
  await oldDate.fill(request.date);
  await expect(saveTerms(page)).toBeDisabled();
  await oldDate.fill('');
  await page
    .getByLabel('Unit price (EUR) NM-ENDPLATE · A', { exact: true })
    .press('Tab');
  await expect(revisedDate(page)).toBeFocused();
  await revisedDate(page).fill('2027-03-17');
  await expect(review(page)).toHaveCount(0);
  expect(api.posts()).toEqual([]);

  api.state.postTerms = (route) => route.abort('connectionreset');
  await saveTerms(page).press('Enter');
  const retry = page.getByRole('button', { name: 'Retry the same draft save' });
  await expect(retry).toBeEnabled();
  await expect(revisedDate(page)).toBeDisabled();
  expect(api.posts()).toEqual([
    {
      command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      expected_revision: 4,
      lines: [
        {
          sku: 'NM-ENDPLATE',
          revision: null,
          supplier_id: supplierA,
          unit_price: '2.07',
        },
        {
          sku: 'NM-ENDPLATE',
          revision: 'A',
          supplier_id: supplierB,
          unit_price: '8.03',
          requested_delivery_date: '2027-03-17',
        },
      ],
    },
  ]);
  api.state.postTerms = (route) =>
    route.fulfill({ json: { ...terms, revision: 5 } });
  api.state.getTerms = (route) => {
    expect(
      new URL(route.request().url()).searchParams.get('expected_revision'),
    ).toBe('5');
    return route.fulfill({ status: 503 });
  };
  await retry.press('Enter');
  const verify = page.getByRole('button', { name: 'Verify saved draft terms' });
  await expect(verify).toBeEnabled();
  await expect(revisionA).toContainText('No requested date recorded');
  expect(api.posts()).toHaveLength(2);
  const saves = api.calls.filter(
    ({ method, path }) => method === 'POST' && path === termsPath,
  );
  expect(saves[1].wireBody).toBe(saves[0].wireBody);
  api.state.getTerms = (route) =>
    route.fulfill({
      json: {
        ...reviewedTerms,
        revision: 5,
        lines: [
          reviewedTerms.lines[0],
          {
            ...reviewedTerms.lines[1],
            requested_delivery: {
              date: '2027-03-17',
              actor_id: uuid(40),
              terms_revision: 5,
            },
          },
        ],
      },
    });
  await verify.press('Enter');
  await expect(revisionA).toContainText('March 17, 2027');
  await expect(revisionA).toContainText('Terms revision of the request: 5');
  await expect(unrevisioned).toContainText('March 12, 2027');
  await expect(unrevisioned).toContainText('Terms revision of the request: 2');
  await expect(saveTerms(page)).toBeDisabled();
  expect(api.posts()).toHaveLength(2);

  await page.setViewportSize({ width: 320, height: 800 });
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByLabel('Neuer gewünschter Liefertermin NM-ENDPLATE · A'),
  ).toBeVisible();
  await expect(page.getByText('12. März 2027', { exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('.terms').analyze()).violations,
  ).toEqual([]);
});

test('stale or denied date save requires a fresh scoped read and review', async ({
  page,
}) => {
  const api = await fixture(page);
  await signInOnReservation(page, 'issuer');
  await revisedDate(page).fill('2027-03-17');
  api.state.postTerms = (route) => route.fulfill({ status: 409 });
  await saveTerms(page).click();
  await expect(
    page.getByText(/The draft changed. Reload and review/),
  ).toBeVisible();
  await expect(revisedDate(page)).toHaveCount(0);
  expect(api.posts()).toHaveLength(1);

  api.state.getTerms = (route) =>
    route.fulfill({ json: { ...reviewedTerms, revision: 6 } });
  const reload = page.getByRole('button', {
    name: 'Reload draft purchase terms',
  });
  await reload.click();
  await expect(revisedDate(page)).toHaveValue('');
  await expect(saveTerms(page)).toBeDisabled();
  await expect(
    page.getByText('Revision: 6 · Draft total: EUR 105.14'),
  ).toBeVisible();
  expect(api.posts()).toHaveLength(1);
  await revisedDate(page).fill('2027-03-17');
  api.state.postTerms = (route) => route.fulfill({ status: 403 });
  await saveTerms(page).click();
  await expect(
    page.getByText('Procurement denied access to the draft terms.'),
  ).toBeVisible();
  await expect(revisedDate(page)).toHaveCount(0);
  expect(api.posts()[1]).toMatchObject({ expected_revision: 6 });
  expect(api.posts()[1]).not.toEqual(api.posts()[0]);
});

for (const [failure, reply] of [
  ['denied', { status: 403 }],
  ['unavailable', { status: 503 }],
  ['missing route', { status: 404 }],
  ['missing request evidence', { json: terms }],
  [
    'duplicate row',
    {
      json: {
        ...reviewedTerms,
        lines: [reviewedTerms.lines[0], reviewedTerms.lines[0]],
      },
    },
  ],
  [
    'future provenance',
    {
      json: {
        ...reviewedTerms,
        lines: [
          {
            ...reviewedTerms.lines[0],
            requested_delivery: { ...request, terms_revision: 5 },
          },
          reviewedTerms.lines[1],
        ],
      },
    },
  ],
] as const) {
  test(`cannot edit date terms with ${failure}`, async ({ page }) => {
    const api = await fixture(page);
    api.state.getTerms = (route) => route.fulfill(reply);
    await signInOnReservation(page, 'issuer');
    await expect(
      page.getByText(
        failure === 'denied'
          ? 'Procurement denied access to the draft terms.'
          : 'Verified draft purchase terms are unavailable. Reload before editing.',
      ),
    ).toBeVisible();
    await expect(revisedDate(page)).toHaveCount(0);
    await expect(saveTerms(page)).toHaveCount(0);
    expect(api.posts()).toEqual([]);
  });
}

test('explicit local issuance reconciles an uncertain result and retries the same command', async ({
  page,
}) => {
  const api = await fixture(page);
  await signInOnReservation(page, 'issuer');
  await expect(
    page.getByRole('button', { name: 'Save draft purchase terms' }),
  ).toBeVisible();
  await review(page).press('Enter');
  await expect(
    page.getByRole('region', { name: 'Confirm purchase issuance' }),
  ).toContainText('EUR 105.14');
  await page
    .getByRole('button', { name: 'Cancel purchase issuance review' })
    .click();
  await expect(confirm(page)).toHaveCount(0);
  expect(api.posts()).toEqual([]);

  api.state.postBatch = (route) => route.abort('connectionreset');
  await review(page).click();
  await confirm(page).click();
  await expect(
    page.getByText('The issuance outcome is unknown.', { exact: false }),
  ).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  expect(api.posts()).toEqual([
    {
      command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      terms_revision: 4,
      policy_id: policy,
      policy_revision: 7,
    },
  ]);

  await check(page).click();
  await expect(
    page.getByText('Retrying these terms reuses the original command.', {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: 'Saved customer order', exact: true })
    .click();
  await page.goBack();
  await expect(
    page.getByText('Retrying these terms reuses the original command.', {
      exact: false,
    }),
  ).toBeVisible();
  // The original commit completes after reconciliation saw no batch. The POST
  // returns the idempotent 200 and must receive the exact original command.
  api.state.batch = batch;
  api.state.postBatch = (route) =>
    route.fulfill({ status: 200, json: api.state.batch });
  await page
    .getByRole('button', {
      name: 'Review purchase issuance retry',
      exact: true,
    })
    .click();
  expect(api.posts()).toHaveLength(1);
  await page
    .getByRole('button', {
      name: 'Retry the same purchase issuance',
      exact: true,
    })
    .click();
  await expect(issued(page)).toBeVisible();
  expect(api.posts()).toHaveLength(2);
  expect(api.posts()[0]).toEqual(api.posts()[1]);
  await expect(issued(page)).toContainText(`Issuance batch ID: ${batchId}`);
  await expect(issued(page)).toContainText('Issued batch total: EUR 105.14');
  await expect(issued(page)).toContainText('Nothing is sent to suppliers.');
  const plates = issued(page).getByRole('table', {
    name: 'SUP-PLATES · Preview Plates',
  });
  await expect(
    plates.getByRole('row', { name: /NM-ENDPLATE/ }).getByRole('cell'),
  ).toHaveText(['12 EA', 'EUR 2.07', 'EUR 24.84']);
  const motors = issued(page).getByRole('table', {
    name: 'SUP-MOTORS · Preview Motors',
  });
  await expect(
    motors.getByRole('row', { name: /NM-ENDPLATE · A/ }).getByRole('cell'),
  ).toHaveText(['10 EA', 'EUR 8.03', 'EUR 80.30']);
  await expect(issued(page).getByRole('table')).toHaveCount(2);
  await expect(
    page.getByRole('button', { name: 'Save draft purchase terms' }),
  ).toHaveCount(0);
  await expect(review(page)).toHaveCount(0);
});

test('a read-only actor reopens the persisted record after reload without approval or terms', async ({
  page,
}) => {
  const api = await fixture(page);
  await signInOnReservation(page, 'issuer');
  api.state.postBatch = (route) => {
    api.state.batch = batch;
    return route.abort('connectionreset');
  };
  await review(page).click();
  await confirm(page).click();
  await expect(
    page.getByText('The issuance outcome is unknown.', { exact: false }),
  ).toBeVisible();

  api.state.termsDown = true;
  api.state.approvalsDown = true;
  await check(page).click();
  await expect(issued(page)).toContainText(batchId);
  await signInOnReservation(page, 'reader');
  await expect(issued(page)).toContainText(batchId);
  await expect(issued(page).getByRole('table')).toHaveCount(2);
  await expect(review(page)).toHaveCount(0);
  expect(api.posts()).toHaveLength(1);
  expect(
    api.calls
      .filter((call) => call.path === purchasePath && call.token === 'reader')
      .map((call) => call.method),
  ).toEqual(['GET']);
});

test('a reader opens the exact issued line without supplying confirmation evidence or writing', async ({
  page,
}) => {
  const api = await fixture(page);
  api.state.batch = batch;
  await signInOnReservation(page, 'reader');
  const confirmationRequests: string[] = [];
  await page.route('**/v2/procurement/**', (route) => {
    confirmationRequests.push(route.request().method());
    return route.fulfill({ status: 404 });
  });
  const target = issued(page).getByRole('link', {
    name: 'Review delivery dates: NM-ENDPLATE · A',
  });
  await expect(target).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .include('.purchase-issuance')
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await target.press('Enter');
  await expect(page.getByLabel('How to enter the confirmation')).toHaveValue(
    'direct',
  );
  // The line's IDs come with the link and stay out of the form.
  const ids = page.locator('details.record-provenance');
  for (const id of [plan, poB, poLineB]) await expect(ids).toContainText(id);
  await expect(page.getByLabel('Purchase order ID')).toHaveCount(0);
  await expect(page.getByLabel('Supplier code')).toHaveValue('');
  await expect(page.getByLabel('Entered quantity')).toHaveValue('');
  await expect(page.getByLabel('Proposed confirmed date')).toHaveValue('');
  await expect(
    page.getByRole('region', { name: 'Review the supplier confirmation' }),
  ).toHaveCount(0);
  expect(confirmationRequests).toEqual([]);
  expect(api.posts()).toEqual([]);
});

test('an expired credential removes an already-open confirmation', async ({
  page,
}) => {
  await page.clock.install();
  const api = await fixture(page);
  const exp = Math.floor((await page.evaluate(() => Date.now())) / 1000) + 120;
  const token = `fixture.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.placeholder`;
  await signInOnReservation(page, token);
  await review(page).click();
  await expect(confirm(page)).toBeVisible();
  await page.clock.fastForward(121_000);
  await expect(confirm(page)).toHaveCount(0);
  await expect(review(page)).toHaveCount(0);
  await expect(
    page.getByText(
      'You do not have permission to read reservations in this organization.',
    ),
  ).toBeVisible();
  expect(api.posts()).toEqual([]);
});

test('scope switching prevents a delayed issued record from appearing in another scope', async ({
  page,
}) => {
  const api = await fixture(page);
  let release: (() => void) | undefined;
  api.state.getBatch = async (route) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route.fulfill({ json: batch }).catch(() => {}); // The browser may already have aborted this request.
  };
  await signInOnReservation(page, 'issuer');
  await expect.poll(() => !!release).toBe(true);
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(
    page.getByText('All required stages are approved.', { exact: false }),
  ).toBeVisible();
  await expect(check(page)).toHaveCount(0);
  release?.();
  await expect(issued(page)).toHaveCount(0);
  await expect(review(page)).toHaveCount(0);
  expect(api.posts()).toEqual([]);
});

const reviewOnlyQuote = {
  ...configuredQuote,
  calculation: {
    ...configuredQuote.calculation,
    terms: {
      ...configuredQuote.calculation.terms,
      supplier_id: supplierB,
      unit_price: {
        amount: '0.875',
        currency: 'EUR',
        per: { value: '100', unit: 'EA' },
      },
    },
    supplier: suppliers[1],
    unit_roles: {
      ...configuredQuote.calculation.unit_roles,
      tenant_id: tenant,
      organization_id: organization,
      purchase: { unit: 'CASE', increment: '1', stock_per_unit: '5' },
    },
    stock_quantity: { value: '10', unit: 'EA' },
    unrounded_net: { numerator: '7', denominator: '80', decimal: '0.0875' },
    rounded_net: { amount: '0.09', currency: 'EUR' },
  },
};
const compatibleQuote = {
  ...reviewOnlyQuote,
  draft_id: uuid(44),
  calculation: {
    ...reviewOnlyQuote.calculation,
    terms: {
      ...reviewOnlyQuote.calculation.terms,
      unit_price: {
        amount: '8.03',
        currency: 'EUR',
        per: { value: '1', unit: 'EA' },
      },
    },
    unrounded_net: { numerator: '803', denominator: '10', decimal: '80.3' },
    rounded_net: { amount: '80.30', currency: 'EUR' },
  },
};
const quotePanel = (page: Page) =>
  page.getByRole('region', {
    name: 'Configured quote on the planned purchase line',
  });
const confirmQuote = (page: Page) =>
  quotePanel(page).getByRole('button', { name: 'Confirm quote selection' });
const findOffers = (page: Page) =>
  quotePanel(page).getByRole('button', { name: 'Find saved offers' });

function offerSummary(quote: typeof compatibleQuote) {
  const { terms, stock_quantity, rounded_net } = quote.calculation;
  return { draft_id: quote.draft_id, ...terms, stock_quantity, rounded_net };
}

async function signInForQuoteSelection(
  page: Page,
  actor: string,
  workspaceIntentGateway = false,
) {
  await connectStockReader(page, actor, undefined, {
    plannedQuoteSelection: true,
    workspaceIntentGateway,
  });
  // Open the existing workspace route within the verified in-memory session.
  await openInSession(page, pagePath);
}

test('fixture: the German Workspace saved-offer question guides the buyer from orders to classic discovery', async ({
  page,
}) => {
  const api = await fixture(page, true);
  api.state.quoteRoute = (route) =>
    new URL(route.request().url()).pathname === discoveryPath
      ? route.fulfill({
          json: { items: [offerSummary(compatibleQuote)], truncated: false },
        })
      : route.fulfill({ json: [] });
  await page.route('**/v1/sales/orders*', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: order,
            customer: { id: uuid(51), code: 'DEMO', name: 'Demo Buyer' },
            status: 'confirmed',
            revision: 1,
            currency: 'EUR',
            total: '12.00',
            line: {
              id: line,
              sku: 'NM-1000',
              product_revision: 'A',
              pieces: '1',
              unit_price: '12.00',
              unit: 'EA',
            },
          },
        ],
        next_after: null,
      },
    }),
  );
  await page.route('**/v1/sales/order-directory?*', (route) =>
    route.fulfill({ status: 404 }),
  );
  await connectStockReader(page, 'issuer', undefined, {
    plannedQuoteSelection: true,
  });
  await setWorkspaceLanguage(page, 'de');
  const question =
    'Zeige gespeicherte Lieferantenangebote für diese geplante Einkaufsposition';
  // The search suggests the example once the text shares a word with it;
  // choosing it submits the goal.
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Lieferantenangebote');
  await page.getByRole('option', { name: question }).click();
  await expect(page).toHaveURL(/\/sales\/orders$/);
  await expect(
    page.getByText('Öffnen Sie für die Angebotssuche', { exact: false }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Reservierung prüfen' }).click();
  await expect(page).toHaveURL(
    `${pagePath}?tenant=${tenant}&organization=${organization}`,
  );
  const picker = page.getByLabel('Genaue geplante Einkaufsposition');
  await expect(picker).toBeFocused();
  await expect(picker).toHaveValue('');
  await expect(picker).toHaveAccessibleDescription(
    /passende Artikelnummer und Materialrevision.*Wählen Sie im Einkaufsentwurf/,
  );
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  await expect(
    page.getByRole('complementary', {
      name: 'Hilfe zum geplanten Einkauf und Wareneingang',
    }),
  ).toContainText(/holen Sie alle erforderlichen Freigaben erneut ein/);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Gespeicherte Angebote suchen' }),
  ).toHaveCount(0);
  await picker.selectOption('NM-ENDPLATE/A');
  await page
    .getByRole('button', { name: 'Gespeicherte Angebote suchen' })
    .click();
  await expect(
    page.getByRole('table', { name: /Gespeicherte Lieferantenangebote/ }),
  ).toContainText('80,30');
  expect(api.calls.filter(({ path }) => path === discoveryPath)).toMatchObject([
    { method: 'GET', org: organization },
  ]);
  expect(
    api.calls.filter(({ path }) => path === '/v1/workspace/goals'),
  ).toEqual([]);
  expect(api.posts()).toEqual([]);
});

test('fixture: the English Workspace question sends only the selected scoped filters to the provider-off gateway', async ({
  page,
}) => {
  const api = await fixture(page, true);
  api.state.quoteRoute = (route) => route.fulfill({ json: [] });
  const question = 'Show saved supplier quotes for this planned purchase line?';
  const offer = offerSummary(compatibleQuote);
  const gateway = '/v1/workspace/goals';
  let marker = true;
  let status = 200;
  let expectedRevision: string | null = 'A';
  let expectedSupplier: string | undefined;
  let evidenceOverride: string | undefined;
  let data: unknown = { items: [offer], truncated: false };
  let sends = 0;
  await page.route(`**${gateway}`, (route) => {
    const request = route.request();
    const headers = request.headers();
    if (request.method() === 'HEAD') {
      expect(headers.authorization).toBeUndefined();
      expect(headers['x-erp4us-tenant']).toBeUndefined();
      expect(headers['x-erp4us-organization']).toBeUndefined();
      return route.fulfill({
        status: 204,
        headers: marker
          ? { 'X-Erp4us-Workspace-Intent-Contract': 'read-v1' }
          : {},
      });
    }
    sends++;
    expect(request.method()).toBe('POST');
    expect(headers.authorization).toBe('Bearer issuer');
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    // The goal is answered in the app's language.
    expect(headers['accept-language']).toBe('en');
    expect(request.postDataJSON()).toEqual({
      text: question,
      allow_model: false,
      planned_purchase_line: {
        plan_id: plan,
        sku: 'NM-ENDPLATE',
        revision: expectedRevision,
        ...(expectedSupplier ? { supplier_id: expectedSupplier } : {}),
        limit: 20,
      },
    });
    if (status !== 200) return route.fulfill({ status });
    const revision = expectedRevision ? `&revision=${expectedRevision}` : '';
    const supplier = expectedSupplier ? `&supplier_id=${expectedSupplier}` : '';
    return route.fulfill({
      json: {
        kind: 'answer',
        source: 'deterministic',
        evidence:
          evidenceOverride ??
          `${discoveryPath}?sku=NM-ENDPLATE${revision}${supplier}&limit=20`,
        data,
      },
    });
  });
  await signInForQuoteSelection(page, 'issuer', true);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(question);
  await goal.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${pagePath}$`));
  const panel = quotePanel(page);
  const picker = panel.getByLabel('Exact planned purchase line');
  const offers = panel.getByRole('table', { name: /Saved supplier offers/ });
  await expect(picker).toBeFocused();
  expect(sends).toBe(0);
  await picker.selectOption('NM-ENDPLATE/A');
  await findOffers(page).click();
  await expect(offers).toContainText('80.30');

  await picker.selectOption('NM-ENDPLATE/');
  await expect(offers).toHaveCount(0);
  expectedRevision = null;
  expectedSupplier = supplierB;
  await panel
    .getByText('Filter by supplier (optional)', { exact: true })
    .click();
  const lookup = panel.locator('erp-supplier-quote-reference');
  await lookup.getByRole('button', { name: 'Choose supplier' }).click();
  await page.getByRole('dialog').getByLabel('Supplier code').fill('SUP-MOTORS');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Matching suppliers')
    .selectOption(supplierB);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Use selected record' })
    .click();
  data = { items: [], truncated: false };
  await findOffers(page).click();
  await expect(panel.getByText(/No saved offers match/)).toBeVisible();

  data = {
    items: Array.from({ length: 20 }, (_, i) => ({
      ...offer,
      draft_id: uuid(100 + i),
    })),
    truncated: true,
  };
  await findOffers(page).click();
  await expect(panel.getByText(/Only the first 20 offers/)).toBeVisible();
  await expect(offers.getByRole('row')).toHaveCount(21);

  evidenceOverride = `${discoveryPath}?sku=NM-ENDPLATE&revision=A&supplier_id=${supplierB}&limit=20`;
  await findOffers(page).click();
  await expect(panel.getByText(/invalid or mismatched evidence/)).toBeVisible();
  await expect(offers).toHaveCount(0);
  evidenceOverride = undefined;
  for (const badOffer of [
    { ...offer, supplier_id: supplierA },
    { ...offer, organization_id: otherOrg },
  ]) {
    data = { items: [badOffer], truncated: false };
    await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === gateway &&
          response.request().method() === 'POST',
      ),
      findOffers(page).click(),
    ]);
    await expect(
      panel.getByText(/invalid or mismatched evidence/),
    ).toBeVisible();
    await expect(offers).toHaveCount(0);
  }
  for (const [failure, message] of [
    [403, /Access to saved offers was denied/],
    [503, /Saved offers are unavailable/],
    [404, /selected planned purchase line was not found/],
  ] as const) {
    status = failure;
    await findOffers(page).click();
    await expect(panel.getByText(message)).toBeVisible();
    await expect(offers).toHaveCount(0);
  }
  marker = false;
  await findOffers(page).click();
  await expect(
    panel.getByText(/workspace gateway route is unavailable/),
  ).toBeVisible();
  expect(sends).toBe(9);
  marker = true;
  status = 200;
  data = { items: [offer], truncated: false };
  await findOffers(page).click();
  await expect(offers).toContainText('80.30');
  expect(api.calls.filter(({ path }) => path === discoveryPath)).toEqual([]);
  expect(api.posts()).toEqual([]);
  await page.getByLabel('Company and organization').selectOption('1');
  await expect(panel).toHaveCount(0);
  await openWorkspaceSearch(page);
  await goal.fill(question);
  await goal.press('Enter');
  await expect(
    page.getByText(/This goal is not available in the selected access scope/),
  ).toBeVisible();
  expect(sends).toBe(10);
});

async function lookupPlannedQuote(page: Page, id: string) {
  const panel = quotePanel(page);
  await panel
    .getByLabel('Exact planned purchase line')
    .selectOption('NM-ENDPLATE/A');
  await panel.getByLabel('Saved draft ID').fill(id);
  await panel
    .getByRole('button', { name: 'Read saved configured quote' })
    .click();
  await expect(confirmQuote(page)).toBeVisible();
}

test('fixture: an explicit exact-line selection gates approval and issuance using frozen owner evidence', async ({
  page,
}) => {
  const api = await fixture(page, true);
  const snapshots = new Map<number, object>();
  let latest = 4;
  api.state.getTerms = (route) =>
    route.fulfill({ json: { ...reviewedTerms, revision: latest } });
  api.state.quoteRoute = (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === discoveryPath) {
      expect(request.method()).toBe('GET');
      expect(Object.fromEntries(url.searchParams)).toEqual({
        sku: 'NM-ENDPLATE',
        revision: 'A',
      });
      return route.fulfill({
        json: {
          items: [
            { ...offerSummary(reviewOnlyQuote), quote_reference: 'PACK-OFFER' },
            { ...offerSummary(compatibleQuote), quote_reference: 'EA-OFFER' },
          ],
          truncated: false,
        },
      });
    }
    if (url.pathname.endsWith(`/${reviewOnlyQuote.draft_id}/configured-units`))
      return route.fulfill({ json: reviewOnlyQuote });
    if (url.pathname.endsWith(`/${compatibleQuote.draft_id}/configured-units`))
      return route.fulfill({ json: compatibleQuote });
    if (request.method() === 'GET') {
      const selected = snapshots.get(
        Number(url.searchParams.get('terms_revision')),
      );
      return route.fulfill({ json: selected ? [selected] : [] });
    }
    const compatible = latest === 5;
    const quote = compatible ? compatibleQuote : reviewOnlyQuote;
    expect(request.postDataJSON()).toEqual({
      command_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      expected_revision: latest,
      sku: 'NM-ENDPLATE',
      revision: 'A',
      quote_draft_id: quote.draft_id,
    });
    const selected = {
      plan_id: plan,
      terms_revision: ++latest,
      sku: 'NM-ENDPLATE',
      revision: 'A',
      quote_draft_id: quote.draft_id,
      calculation: quote.calculation,
      compatible_with_issuance: compatible,
    };
    snapshots.set(latest, selected);
    api.state.approvals = {
      ...approval,
      terms_revision: latest,
      state: 'pending',
      stages: [approval.stages[0], { key: 'budget', state: 'pending' }],
    };
    return route.fulfill({ status: 201, json: selected });
  };
  await signInForQuoteSelection(page, 'issuer');
  await expect(review(page)).toBeVisible();
  const panel = quotePanel(page);
  await panel
    .getByLabel('Exact planned purchase line')
    .selectOption('NM-ENDPLATE/A');
  await findOffers(page).press('Enter');
  const offers = panel.getByRole('table', { name: /Saved supplier offers/ });
  const packOffer = offers.getByRole('row', { name: /PACK-OFFER/ });
  await expect(offers.getByRole('row')).toHaveCount(3);
  await expect(packOffer).toContainText('SUP-MOTORS · Preview Motors');
  await expect(packOffer).toContainText('2 CASE');
  await expect(packOffer).toContainText('10 EA');
  await expect(packOffer).toContainText('EUR 0.875 / 100 EA');
  await expect(packOffer).toContainText('EUR 0.09');
  await expect(confirmQuote(page)).toHaveCount(0);
  expect(api.posts()).toEqual([]);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(offers).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('erp-planned-quote').analyze())
      .violations,
  ).toEqual([]);
  await packOffer
    .getByRole('button', { name: 'Review offer: PACK-OFFER' })
    .press('Enter');
  await expect(confirmQuote(page)).toBeVisible();
  await expect(
    panel.getByRole('heading', { name: /Review the quote for this line/ }),
  ).toBeFocused();
  for (const value of [
    'EUR 0.875 / 100 EA',
    'EUR 0.0875',
    '2 CASE',
    '10 EA',
    'SUP-MOTORS · Preview Motors',
  ]) {
    await expect(
      panel.getByText(value, { exact: true }).and(panel.locator('dd')),
    ).toBeVisible();
  }
  expect(api.posts()).toEqual([]);
  await confirmQuote(page).press('Enter');
  await expect(
    panel.getByText(/Procurement marked this quote review-only/),
  ).toBeVisible();
  await expect(
    page.getByText(/verified the frozen selection on terms revision 5/),
  ).toBeVisible();
  await expect(review(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Approve stage/ })).toHaveCount(
    0,
  );
  expect(api.posts()).toHaveLength(1);

  await page.setViewportSize({ width: 320, height: 800 });
  await setWorkspaceLanguage(page, 'de');
  await expect(
    page.getByText(/Der Einkauf hat das Angebot als nur zur Prüfung/),
  ).toBeVisible();
  await expect(page.getByText('EUR 0,0875', { exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).include('erp-planned-quote').analyze())
      .violations,
  ).toEqual([]);
  await setWorkspaceLanguage(page, 'en');
  await lookupPlannedQuote(page, compatibleQuote.draft_id);
  await confirmQuote(page).click();
  await expect(
    panel.getByText(/Procurement confirmed compatibility with issuance/),
  ).toBeVisible();
  await expect(review(page)).toHaveCount(0);
  api.state.postApproval = (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      terms_revision: 6,
      stage_key: 'budget',
    });
    return route.fulfill({ json: { ...approval, terms_revision: 6 } });
  };
  await page.getByRole('button', { name: /Approve.*Budget approval/ }).click();
  api.state.postBatch = (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ terms_revision: 6 });
    return route.fulfill({
      status: 201,
      json: { ...batch, terms_revision: 6 },
    });
  };
  await review(page).click();
  expect(api.posts()).toHaveLength(3);
  await confirm(page).click();
  await expect(issued(page)).toBeVisible();
  await expect(
    panel.getByRole('heading', {
      name: 'Frozen selections on terms revision 6',
    }),
  ).toBeVisible();
  await expect(confirmQuote(page)).toHaveCount(0);

  await panel.locator('summary').click();
  await panel.getByLabel('Historical terms revision').fill('5');
  await panel
    .getByRole('button', { name: 'Read frozen quote history' })
    .click();
  await expect(
    panel.getByRole('heading', {
      name: 'Frozen selections on historical terms revision 5',
    }),
  ).toBeVisible();
  await expect(
    panel.getByText(/Procurement marked this quote review-only/),
  ).toBeVisible();
  expect(
    api.calls.filter(({ path }) => path.includes('/supplier-quote-drafts/')),
  ).toHaveLength(2);
  expect(api.posts()).toHaveLength(4);
});

test('fixture: filters saved offers by an explicitly chosen supplier and distinguishes discovery outcomes', async ({
  page,
}) => {
  const api = await fixture(page, true);
  const offer = offerSummary(compatibleQuote);
  let status = 200;
  let items = [offer];
  let truncated = false;
  let expectedSupplier: string | null = null;
  api.state.quoteRoute = (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== discoveryPath) return route.fulfill({ json: [] });
    expect(route.request().method()).toBe('GET');
    expect(url.searchParams.get('sku')).toBe('NM-ENDPLATE');
    expect(url.searchParams.has('revision')).toBe(false);
    expect(url.searchParams.get('supplier_id')).toBe(expectedSupplier);
    return route.fulfill(
      status === 200 ? { json: { items, truncated } } : { status },
    );
  };
  await signInForQuoteSelection(page, 'issuer');
  const panel = quotePanel(page);
  await panel
    .getByLabel('Exact planned purchase line')
    .selectOption('NM-ENDPLATE/');
  await panel
    .getByText('Filter by supplier (optional)', { exact: true })
    .click();
  const picker = panel.locator('erp-supplier-quote-reference');
  await picker.getByRole('button', { name: 'Choose supplier' }).click();
  await page.getByRole('dialog').getByLabel('Supplier code').fill('sup-motors');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Matching suppliers')
    .selectOption(supplierB);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Use selected record' })
    .click();
  await expect(picker.getByRole('status').last()).toContainText(
    'Preview Motors',
  );
  expect(api.calls.filter(({ path }) => path === discoveryPath)).toHaveLength(
    0,
  );
  expectedSupplier = supplierB;
  await findOffers(page).click();
  const offers = panel.getByRole('table', { name: /Saved supplier offers/ });
  await expect(offers).toContainText('SUP-MOTORS · Preview Motors');
  await picker.getByRole('button', { name: 'Clear selection' }).click();
  await expect(offers).toHaveCount(0);
  await picker.getByRole('button', { name: 'Choose supplier' }).click();
  await page.getByRole('dialog').getByLabel('Find by').selectOption('name');
  await page.getByRole('dialog').getByRole('textbox').fill('Preview Plates');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Matching suppliers')
    .selectOption(supplierA);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Use selected record' })
    .click();
  expectedSupplier = supplierA;
  items = [];
  await findOffers(page).click();
  await expect(panel.getByText(/No saved offers match/)).toBeVisible();
  await picker.getByRole('button', { name: 'Clear selection' }).click();
  expectedSupplier = null;
  items = Array.from({ length: 20 }, (_, i) => ({
    ...offer,
    draft_id: uuid(100 + i),
  }));
  truncated = true;
  await findOffers(page).click();
  await expect(panel.getByText(/Only the first 20 offers/)).toBeVisible();
  await expect(offers.getByRole('row')).toHaveCount(21);
  for (const [failure, message] of [
    [403, /Access to saved offers was denied/],
    [503, /Saved offers are unavailable/],
    [404, /The planned line could not be found/],
  ] as const) {
    status = failure;
    await findOffers(page).click();
    await expect(panel.getByText(message)).toBeVisible();
    await expect(offers).toHaveCount(0);
  }
  status = 200;
  items = [{ ...offer, rounded_net: { amount: 'invalid', currency: 'EUR' } }];
  truncated = false;
  await findOffers(page).click();
  await expect(panel.getByText(/Saved offers are unavailable/)).toBeVisible();
  await expect(offers).toHaveCount(0);
  await expect(panel.getByLabel('Saved draft ID')).toBeVisible();
  expect(api.posts()).toEqual([]);
});

test('fixture: late offer responses cannot cross a line change or organization switch', async ({
  page,
}) => {
  const api = await fixture(page, true);
  const delayed: Route[] = [];
  api.state.quoteRoute = async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== discoveryPath) return route.fulfill({ json: [] });
    if (url.searchParams.get('revision') === 'A') {
      delayed.push(route);
      return;
    }
    return route.fulfill({ json: { items: [], truncated: false } });
  };
  await signInForQuoteSelection(page, 'issuer');
  const panel = quotePanel(page);
  const lineChoice = panel.getByLabel('Exact planned purchase line');
  async function startDelayed(count: number) {
    await lineChoice.selectOption('NM-ENDPLATE/A');
    await findOffers(page).click();
    await expect.poll(() => delayed.length).toBe(count);
  }
  async function finishDelayed(index: number) {
    await delayed[index].fulfill({
      json: {
        items: [
          { ...offerSummary(compatibleQuote), quote_reference: 'STALE-OFFER' },
        ],
        truncated: false,
      },
    });
  }
  await startDelayed(1);
  await lineChoice.selectOption('NM-ENDPLATE/');
  await findOffers(page).click();
  await expect(panel.getByText(/No saved offers match/)).toBeVisible();
  await finishDelayed(0);
  await expect(panel.getByText(/No saved offers match/)).toBeVisible();
  await expect(page.getByText('STALE-OFFER')).toHaveCount(0);

  await startDelayed(2);
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(panel).toHaveCount(0);
  await finishDelayed(1);
  await page.getByLabel('Company and organization').selectOption({ index: 0 });
  await expect(lineChoice).toHaveValue('');
  await expect(page.getByText('STALE-OFFER')).toHaveCount(0);
  expect(
    api.calls
      .filter(({ path }) => path === discoveryPath)
      .map(({ org }) => org),
  ).toEqual([organization, organization, organization]);
  expect(api.posts()).toEqual([]);
});

test('fixture: stale, missing-scope and uncertain selections have distinct recovery paths', async ({
  page,
}) => {
  const api = await fixture(page, true);
  let status = 409;
  let latest = 4;
  let frozenReady = false;
  const selected = {
    plan_id: plan,
    terms_revision: 7,
    sku: 'NM-ENDPLATE',
    revision: 'A',
    quote_draft_id: compatibleQuote.draft_id,
    calculation: compatibleQuote.calculation,
    compatible_with_issuance: true,
  };
  api.state.getTerms = (route) =>
    route.fulfill({ json: { ...reviewedTerms, revision: latest } });
  api.state.quoteRoute = (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname !== selectionPath)
      return route.fulfill({ json: compatibleQuote });
    if (request.method() === 'GET') {
      if (url.searchParams.get('terms_revision') !== '7')
        return route.fulfill({ json: [] });
      return route.fulfill(
        frozenReady ? { json: [selected] } : { status: 503 },
      );
    }
    if (status === 200) return route.fulfill({ json: selected });
    return route.fulfill({ status });
  };
  await signInForQuoteSelection(page, 'issuer');
  const panel = quotePanel(page);
  await lookupPlannedQuote(page, compatibleQuote.draft_id);
  await confirmQuote(page).click();
  await expect(
    panel.getByText(/terms or article evidence may be stale/),
  ).toBeVisible();
  await expect(confirmQuote(page)).toHaveCount(0);
  await expect(review(page)).toHaveCount(0);

  latest = 5;
  status = 404;
  const reload = panel.getByRole('button', {
    name: 'Reload draft purchase terms',
  });
  await reload.click();
  await lookupPlannedQuote(page, compatibleQuote.draft_id);
  await confirmQuote(page).click();
  await expect(
    panel.getByText(/not found in the selected scope/),
  ).toBeVisible();
  await expect(confirmQuote(page)).toHaveCount(0);

  latest = 6;
  status = 503;
  await reload.click();
  await lookupPlannedQuote(page, compatibleQuote.draft_id);
  await confirmQuote(page).click();
  await expect(panel.getByText(/Selection outcome unknown/)).toBeVisible();
  await expect(revisedDate(page)).toBeDisabled();
  const retry = panel.getByRole('button', {
    name: 'Retry the same quote selection',
  });
  status = 403;
  await retry.click();
  await expect(panel.getByText(/Procurement denied the retry/)).toBeVisible();
  await expect(revisedDate(page)).toBeDisabled();
  status = 200;
  latest = 7;
  await retry.click();
  await expect(panel.getByText(/Selection acknowledged/)).toBeVisible();
  frozenReady = true;
  await panel
    .getByRole('button', { name: 'Check the saved selection' })
    .click();
  await expect(
    panel.getByText(/Procurement confirmed compatibility/),
  ).toBeVisible();
  const commands = api.calls.filter(
    ({ method, path }) => method === 'POST' && path === selectionPath,
  );
  expect(commands).toHaveLength(5);
  expect(commands[2].body).toMatchObject({ expected_revision: 6 });
  expect(commands[3].wireBody).toBe(commands[2].wireBody);
  expect(commands[4].wireBody).toBe(commands[2].wireBody);
  expect(commands[1].wireBody).not.toBe(commands[0].wireBody);
});

test('fixture: quote inspection stays read-only for a scoped reader and clears on scope change', async ({
  page,
}) => {
  const api = await fixture(page, true);
  api.state.quoteRoute = (route) => route.fulfill({ json: [] });
  await signInForQuoteSelection(page, 'quote-reader');
  const panel = quotePanel(page);
  await expect(
    panel.getByText('No configured quotes selected on this terms revision.'),
  ).toBeVisible();
  await panel
    .getByLabel('Exact planned purchase line')
    .selectOption('NM-ENDPLATE/A');
  await expect(
    panel.getByText(/Access to saved offers was denied/),
  ).toBeVisible();
  await expect(findOffers(page)).toHaveCount(0);
  expect(api.calls.some(({ path }) => path === discoveryPath)).toBe(false);
  await expect(panel.getByLabel('Saved draft ID')).toHaveCount(0);
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByText(/All required stages are approved/),
  ).toBeVisible();
  const quotes = api.calls.filter(({ path }) => path === selectionPath);
  expect(quotes).not.toHaveLength(0);
  expect(
    quotes.every((call) => call.org === organization && call.method === 'GET'),
  ).toBe(true);
});
